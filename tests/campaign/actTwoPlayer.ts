/**
 * The M4g scripted Act II player: a player who finished Act I, playing on with three short sessions a day. It starts
 * from the Act I player's end state, presses Begin Act II, and follows Wren's objectives: it runs the ship as the
 * new player does, keeps the Landfall Base as the Landfall player does, settles the basin and links it by road, and
 * answers whatever the story asks. It uses only the public colony API (`applyAction`) and the story's read models,
 * looks only at revealed ground, and resolves every fight on Auto except the Plough, which is capped at 50% on Auto.
 * It gets ready for that one as a sensible player would (a second Heavy, ability picks, the Training Range and Mk II
 * gear bought with the Alloys that would sit idle) and then fights it for real: the battle engine, the scripted
 * battle player (`ploughBot.ts`), and whoever falls stays fallen. It keeps the colony quiet as the act teaches: a
 * staffed Dampener Core, Pylons over its noisiest ground and the wrecks' beacons hushed (`actTwoWorks.ts`).
 */
import { MARK_COST } from '../../src/data/gear/items';
import { MAX_SQUAD, MIN_SQUAD, RANK_LEVEL } from '../../src/data/missions/balance';
import { getRoomDef } from '../../src/data/colony/rooms';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { markSeen } from '../../src/shared/aegis/online';
import {
  campaignView,
  convoyView,
  objectives,
  pendingEvent,
  storySites,
  wreckView,
} from '../../src/shared/campaign';
import { isCinder } from '../../src/shared/ground/rules';
import { applyAction } from '../../src/shared/colony/actions';
import { isAboard } from '../../src/shared/colony/colonists';
import { simulate } from '../../src/shared/colony/sim';
import type {
  ColonyAction,
  ColonyState,
  Colonist,
  ConvoyRoute,
  EdenHex,
  MissionKind,
  Settlement,
} from '../../src/shared/colony/types';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../../src/shared/eden/hex';
import { hasRoad, linkedGroups } from '../../src/shared/eden/roads';
import { aegisZoneKeys, edenIndex, housingOf, settlementPops } from '../../src/shared/eden/rules';
import { briefingOdds, missionBattleSpec } from '../../src/shared/missions';
import { soldierStrength } from '../../src/shared/missions/squad';
import { notReady, rosterCap } from '../../src/shared/soldiers/readiness';
import { isWrecked } from '../../src/shared/vault';
import { Rng } from '../../src/shared/rng';
import { newLog } from '../colony/idlePlayer';
import type { PlayerLog } from '../colony/idlePlayer';
import {
  AS_THE_APP_DOES,
  NEW_PLAYER_OFFSETS,
  SAMPLE_STEP,
  newPlayerSession,
} from '../colony/newPlayer';
import { landfallEdenSession } from '../eden/landfallPlayer';
import type { LandfallRun } from '../eden/landfallPlayer';
import { runActOne } from './actOnePlayer';
import {
  arm,
  fightThePlough,
  noRecruits,
  ploughSquad,
  quiet,
  readyForThePlough,
  works,
} from './actTwoWorks';
import type { Hand } from './actTwoWorks';

export type Mode = 'vault' | 'eden' | 'battle';

/** The war table's actions; the Research and Squads tabs and the story's own cards belong to the vault. */
const EDEN_ACTIONS = new Set<string>([
  'goQuiet',
  'found',
  'improve',
  'sendDown',
  'recall',
  'cancelShuttle',
  'crewOrder',
  'station',
  'relieve',
  'respond',
  'launchMission',
  'runOrder',
  'upgradeShuttle',
  'rebuildShuttle',
  'restore',
  'startConvoy',
  'abortConvoy',
  'dropToDefend',
]);
const BATTLE_ACTIONS = new Set<string>(['openBattle', 'reportBattle']);
export const modeOf = (type: string): Mode =>
  BATTLE_ACTIONS.has(type) ? 'battle' : EDEN_ACTIONS.has(type) ? 'eden' : 'vault';

export const MAX_ACT_TWO_SESSIONS = 40;
/** Visits the player will spend getting a squad ready before going to the Plough with what it has. */
const PREPARE_VISITS = 18;
const FULL_ALLOYS = 700;
/** How long a player stays at the screen with the column on the road, in one sitting. */
const WATCH_MINUTES = 60;
const BASIN_SETTLERS = 8;
/** Settlers before the new land has a farm or a road home. */
const BASIN_FIRST_SETTLERS = 3;
const BASIN_GARRISON = 3;
/** How far from the base a player settles without first looking harder. */
const FOUND_WITHIN = 6;
const FOUND_PATIENCE = 6;
/** The roster a player keeps once the Barracks stands: two garrisons and two squads' worth. */
const ROSTER_WANTED = 13;

/** Mines are loud: once Act II's colony has Alloys to spare, it digs no more. */
const storesFull = (s: ColonyState): boolean =>
  s.campaign.act === 2 && s.resources.alloys >= FULL_ALLOYS;

export const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

const ends = new Map<number, ColonyState>();
/** The Act I gate player's end state for a seed (played once per test file). */
export function actOneEnd(seed: number): ColonyState {
  let s = ends.get(seed);
  if (!s) {
    const run = runActOne(seed, { startMinute: startOf(seed) });
    if (run.finishedSession === null) throw new Error(`Act I did not finish for seed ${seed}`);
    s = run.state;
    ends.set(seed, s);
  }
  return structuredClone(s);
}

export interface SessionRecord {
  index: number;
  minute: number;
  phase: string;
  chapter: number;
  modes: Mode[];
}

export interface ActTwoRun {
  seed: number;
  state: ColonyState;
  log: PlayerLog;
  sessions: SessionRecord[];
  /** The 1-based session (counted from Begin Act II) in which the act completed, or null. */
  finishedSession: number | null;
  /** The session each chapter (and the finale's two phases, as 9 and 10) was first seen in. */
  chapterAt: Record<number, number>;
  longestHungry: number;
  maxDetection: number;
  /** Detection as each Act II session opened. */
  openedAt: number[];
  fights: { won: boolean; dead: number }[];
}

class Player implements Hand {
  s: ColonyState;
  log = newLog();
  modes = new Set<Mode>();
  built: LandfallRun['built'] = [];
  spell = 0;
  longest = 0;
  /** Hexes whose sheet has said "Aegis zone": no road goes there, seen source or not. */
  barred = new Set<string>();
  /** Visits spent waiting for somewhere near enough to settle. */
  waited = 0;
  /** Visits with the Plough standing and no battle sent yet. */
  stalled = 0;
  /** The hand-fought battles: won or lost, and how many fell. */
  fights: { won: boolean; dead: number }[] = [];
  maxDetection = 0;
  rng: Rng;
  constructor(
    s: ColonyState,
    readonly seed: number,
  ) {
    this.s = s;
    this.rng = new Rng(seed * 7919 + 53);
  }

  act(action: ColonyAction, minute: number): boolean {
    const r = applyAction(this.s, action, minute);
    this.log.events.push(...r.events);
    if (!r.ok) {
      this.log.failures.push({ minute, action: action.type, error: r.error as string });
      return false;
    }
    this.s = r.state;
    this.modes.add(modeOf(action.type));
    return true;
  }

  /** Would the rules take this now? (What a greyed-out button tells a player.) */
  can(action: ColonyAction, minute: number): boolean {
    return applyAction(this.s, action, minute).ok;
  }

  advance(to: number): void {
    while (this.s.minute < to) {
      const step = simulate(this.s, Math.min(to, this.s.minute + SAMPLE_STEP));
      this.s = step.state;
      this.log.events.push(...step.events);
      if (this.s.hungry || this.s.eden.settlements.some((x) => x.hungry)) {
        this.spell += SAMPLE_STEP;
        this.longest = Math.max(this.longest, this.spell);
      } else this.spell = 0;
      this.maxDetection = Math.max(this.maxDetection, this.s.signal?.detection ?? 0);
    }
  }

  // ---- the ship ------------------------------------------------------------------------------------------------------

  ship(minute: number): void {
    for (const room of this.s.rooms.filter(isWrecked)) {
      this.act({ type: 'repairRoom', roomId: room.id }, minute);
    }
    // Anything burning or boarded gets the best idle hands.
    for (const incident of this.s.vault.incidents) {
      const skill = incident.kind === 'boarding' ? 'combat' : 'engineering';
      const ids = this.s.colonists
        .filter(
          (c) =>
            isAboard(this.s, c) &&
            !c.building &&
            (c.injuredUntil ?? 0) <= minute &&
            !this.s.vault.responders.some((r) => r.id === c.id),
        )
        .sort((a, b) => b.skills[skill] - a.skills[skill] || (a.id < b.id ? -1 : 1))
        .slice(0, 3)
        .map((c) => c.id);
      if (ids.length > 0)
        this.act({ type: 'sendCrew', roomId: incident.roomId, colonistIds: ids }, minute);
    }
    const ev = pendingEvent(this.s);
    if (ev) {
      const pick = ev.choices.find((c) => c.affordable && !c.safe) ?? ev.choices[0]!;
      this.act({ type: 'answerEvent', eventId: ev.id, choice: pick.index }, minute);
    }
    const wreck = wreckView(this.s);
    if (wreck?.choiceOpen) {
      this.act({ type: 'chooseWreck', choice: this.seed % 2 === 0 ? 'strip' : 'bury' }, minute);
    }
  }

  answerWarnings(minute: number): void {
    for (const a of this.s.aegis.attacks) {
      if (a.status === 'warning')
        this.act({ type: 'respond', attackId: a.id, response: 'auto' }, minute);
    }
  }

  // ---- soldiers ------------------------------------------------------------------------------------------------------

  roster(): Colonist[] {
    return this.s.colonists.filter((c) => c.soldier?.active);
  }

  ready(minute: number): Colonist[] {
    return this.roster()
      .filter(
        (c) =>
          isAboard(this.s, c) &&
          (c.injuredUntil ?? 0) <= minute &&
          c.soldier!.woundedUntil <= minute &&
          notReady(c.soldier!, minute) === null,
      )
      .sort(
        (a, b) =>
          soldierStrength(b.soldier!, minute) - soldierStrength(a.soldier!, minute) ||
          (a.id < b.id ? -1 : 1),
      );
  }

  /** A squad of up to five: an Engineer if the job needs one, the best leader, then the strongest. */
  squad(pool: Colonist[], engineer: boolean): string[] | null {
    const out: Colonist[] = [];
    const take = (c: Colonist | undefined) => {
      if (c && !out.includes(c)) out.push(c);
    };
    if (engineer) {
      const e = pool.find((c) => c.soldier!.classId === 'engineer');
      if (!e) return null;
      take(e);
    }
    take([...pool].sort((a, b) => RANK_LEVEL[b.soldier!.rank] - RANK_LEVEL[a.soldier!.rank])[0]);
    for (const c of pool) if (out.length < MAX_SQUAD) take(c);
    return out.length >= MIN_SQUAD ? out.map((c) => c.id) : null;
  }

  /** A free spot in the open decks for a room of `cells`. */
  spot(cells: number): { layer: number; x: number } | null {
    for (let layer = 1; layer <= this.s.layersOpen; layer++) {
      for (let x = 0; x + cells <= AFT_COLUMNS; x++) {
        if (!this.s.rooms.some((r) => r.layer === layer && x < r.x + r.cells && r.x < x + cells)) {
          return { layer, x };
        }
      }
    }
    return null;
  }

  /** A Barracks in Act II: the two new garrisons need more than the eight places the ship starts with. */
  barracks(minute: number): void {
    if (this.s.campaign.act !== 2 || this.s.rooms.some((r) => r.type === 'barracks')) return;
    const def = getRoomDef('barracks');
    const at = this.spot(def.minCells);
    const builder = this.s.colonists.find(
      (p) => isAboard(this.s, p) && !p.building && !p.locked && !p.soldier?.active,
    );
    if (!at) {
      const dig = { type: 'dig' } as const;
      if (this.can(dig, minute)) this.act(dig, minute);
      return;
    }
    if (!builder) return;
    this.act(
      { type: 'build', roomType: 'barracks', ...at, cells: def.minCells, builderId: builder.id },
      minute,
    );
  }

  /** A squad is wanted and too few are aboard: recall the new land's garrison. */
  muster(minute: number): void {
    if (this.ready(minute).length >= MAX_SQUAD) return;
    const base = this.s.eden.settlements[0]?.id;
    const out = this.roster().filter(
      (c) => c.soldier!.stationedAt && c.soldier!.stationedAt !== base,
    );
    if (out.length > 0) this.act({ type: 'relieve', soldierIds: out.map((c) => c.id) }, minute);
  }

  /** A full roster, one of them an Engineer (a Capture needs one). */
  recruit(minute: number): void {
    const s = this.s;
    const spare = s.colonists
      .filter((c) => isAboard(s, c) && !c.building && !c.locked && !c.soldier?.active)
      .filter((c) => s.eden.shuttle.pilot !== c.id && (c.injuredUntil ?? 0) <= minute)
      .sort((a, b) => b.skills.combat - a.skills.combat || (a.id < b.id ? -1 : 1));
    if (!this.roster().some((c) => c.soldier!.classId === 'engineer')) {
      const fresh = spare.find((c) => c.soldier === undefined);
      if (!fresh) return;
      if (this.roster().length >= rosterCap(this.s)) {
        const weakest = this.ready(minute)
          .reverse()
          .find((c) => c.named === undefined);
        if (weakest) this.act({ type: 'standDown', colonistId: weakest.id }, minute);
      }
      this.act({ type: 'enlist', colonistId: fresh.id, classId: 'engineer' }, minute);
      return;
    }
    for (const c of spare) {
      if (this.roster().length >= Math.min(ROSTER_WANTED, rosterCap(this.s))) return;
      this.act({ type: 'enlist', colonistId: c.id, classId: 'rifleman' }, minute);
    }
  }

  // ---- research and rooms --------------------------------------------------------------------------------------------

  research(minute: number): void {
    const c = this.s.campaign;
    if (c.act !== 2) return;
    // Mk II armor is the one node the Plough asks for beyond what Act I left.
    const want: string[] = ['body_armor_i'];
    if (c.chapter >= 7) want.push('oast_program');
    if (c.chapter >= 8) want.push('ash_restoration');
    // The open decks are full and Dig says it needs research: without it there is no Foundry, so no Mk II armor.
    if (!this.spot(getRoomDef('foundry').minCells)) want.unshift('deck_restoration');
    for (const nodeId of want) {
      const a = { type: 'queueResearch', nodeId } as const;
      if (this.can(a, minute)) this.act(a, minute);
    }
    // With nothing the story needs, a tier 2 node of the officers' trees keeps the labs busy.
    if (
      c.chapter < 7 &&
      this.s.research.active.length === 0 &&
      this.s.research.queue.length === 0
    ) {
      for (const nodeId of ['ballistics_ii', 'body_armor_ii', 'settler_charter']) {
        const a = { type: 'queueResearch', nodeId } as const;
        if (this.can(a, minute)) {
          this.act(a, minute);
          return;
        }
      }
    }
  }

  dropBay(minute: number): void {
    const c = this.s.campaign;
    if (c.act !== 2 || c.chapter < 7 || this.s.rooms.some((r) => r.type === 'drop_bay')) return;
    const def = getRoomDef('drop_bay');
    let x = 0;
    while (
      x + def.minCells <= AFT_COLUMNS &&
      this.s.rooms.some((r) => r.layer === 0 && x < r.x + r.cells && r.x < x + def.minCells)
    ) {
      x++;
    }
    const builder = this.s.colonists.find(
      (p) => isAboard(this.s, p) && !p.building && !p.locked && !p.soldier?.active,
    );
    if (!builder) return;
    this.act(
      {
        type: 'build',
        roomType: 'drop_bay',
        layer: 0,
        x,
        cells: def.minCells,
        builderId: builder.id,
      },
      minute,
    );
  }

  /** Once a Drop Bay stands, Hale's team takes the course: four more, the strongest first. */
  train(minute: number): void {
    if (this.s.campaign.chapter < 7 || this.s.campaign.act !== 2) return;
    const cinders = () =>
      this.roster().filter((c) => isCinder(c) || c.soldier!.cinderUntil !== undefined).length;
    for (const c of this.ready(minute)) {
      if (cinders() >= MAX_SQUAD) return;
      const a = { type: 'trainCinder', colonistId: c.id } as const;
      if (!isCinder(c) && this.can(a, minute)) this.act(a, minute);
    }
  }

  // ---- missions --------------------------------------------------------------------------------------------------------

  private launch(
    minute: number,
    kind: MissionKind,
    hex: string,
    ids: string[],
    more: { mode?: 'auto' | 'manual'; drop?: boolean; need?: number },
  ): boolean {
    const m = { kind, hex, soldierIds: ids, supportId: null, doctrine: 'standard' as const };
    if (briefingOdds(this.s, m, minute).chance < (more.need ?? 60)) return false;
    const action = {
      type: 'launchMission' as const,
      kind,
      hex,
      soldierIds: ids,
      mode: more.mode ?? ('auto' as const),
      ...(more.drop ? { drop: true } : {}),
    };
    return this.can(action, minute) && this.act(action, minute);
  }

  missions(minute: number): void {
    if (this.s.campaign.act !== 2) return;
    // The Plough can wait, so the new land keeps its garrison for it.
    if (storySites(this.s).some((x) => x.open && !x.boss)) this.muster(minute);
    // A squad out answering Eden (M4k) is not the story's: with a second squad allowed, the story still goes.
    if (this.s.missions.some((m) => m.callId === undefined)) return;
    for (const site of storySites(this.s).filter((x) => x.open)) {
      const pool = this.ready(minute).filter((c) => !site.drop || isCinder(c));
      const ids = site.boss ? ploughSquad(this, minute) : this.squad(pool, site.kind === 'capture');
      if (!ids) continue;
      // The Plough waits for a squad that can beat it, though not for ever.
      if (
        site.boss &&
        !readyForThePlough(this, ids) &&
        (this.stalled++ < PREPARE_VISITS || !noRecruits(this, ids))
      )
        continue;
      const need = site.boss ? 0 : site.kind === 'scout' ? 20 : 60;
      if (
        this.launch(minute, site.kind, site.hex, ids, {
          need,
          drop: site.drop,
          mode: site.boss ? 'manual' : 'auto',
        })
      ) {
        return;
      }
    }
    // Between the story's errands: bring home a wreck the fog has given up.
    const ids = this.squad(this.ready(minute), false);
    if (!ids) return;
    for (const k of this.s.kindlings.wing) {
      if (k.status !== 'located' || k.hex === null) continue;
      if (this.launch(minute, 'recovery', k.hex, ids, { need: 72 })) return;
    }
    // Mk II gear for the Plough takes salvage, and a squad that was lost took its gear with it: Gather for more.
    if (this.wantsSalvage() && this.gather(minute, ids)) return;
    // And scout toward the wrecks Wren hears, or for Data.
    for (const k of this.s.kindlings.wing) {
      if (k.status !== 'heard' || k.fix === null) continue;
      if (this.launch(minute, 'scout', k.fix, ids, { need: 20 })) return;
    }
  }

  private wantsSalvage(): boolean {
    return (
      this.s.campaign.phase === 'plough' &&
      this.s.resources.salvage < MARK_COST[2].salvage &&
      this.roster().some((c) => c.soldier!.weaponMark < 2 || c.soldier!.armorMark < 2)
    );
  }

  /** A Gather on the nearest ground the hex sheet offers it. */
  private gather(minute: number, ids: string[]): boolean {
    const origin = { q: 0, r: 0 };
    return [...this.s.eden.hexes]
      .filter((h) => h.revealed && h.feature === undefined)
      .sort((a, b) => hexDistance(a, origin) - hexDistance(b, origin) || a.q - b.q || a.r - b.r)
      .some((h) => this.launch(minute, 'gather', hexKey(h.q, h.r), ids, { need: 72 }));
  }

  // ---- Eden ------------------------------------------------------------------------------------------------------------

  basin(): Settlement | undefined {
    const index = edenIndex(this.s.eden);
    return this.s.eden.settlements.find(
      (x) => index.get(hexKey(x.q, x.r))?.region !== 'ashfall_canyon',
    );
  }

  /** The Aegis zones round the works the player has seen. */
  private seenZones(): Set<string> {
    return aegisZoneKeys(this.s.eden.hexes.filter((h) => h.revealed));
  }

  /** The cheapest line of hexes toward `to` a road could take, the end left out. */
  line(to: string): string[] {
    const index = edenIndex(this.s.eden);
    const zone = this.seenZones();
    const base = this.s.eden.settlements[0]!;
    const from = hexKey(base.q, base.r);
    const centres = new Set(this.s.eden.settlements.map((x) => hexKey(x.q, x.r)));
    // Fogged ground is unknown: the line runs through it as if it were open, and bends when the fog lifts.
    const open = (h: EdenHex): boolean =>
      !zone.has(hexKey(h.q, h.r)) &&
      !this.barred.has(hexKey(h.q, h.r)) &&
      !centres.has(hexKey(h.q, h.r)) &&
      (!h.revealed || (h.feature === undefined && h.terrain !== 'ash'));
    const best = new Map([[from, { cost: 0, path: [] as string[] }]]);
    const todo = [from];
    while (todo.length > 0) {
      todo.sort((a, b) => best.get(a)!.cost - best.get(b)!.cost || (a < b ? -1 : 1));
      const key = todo.shift()!;
      const here = best.get(key)!;
      if (key === to) return here.path.slice(0, -1);
      for (const n of neighbours(parseHexKey(key)!)) {
        const next = hexKey(n.q, n.r);
        const h = index.get(next);
        if (!h || (next !== to && !open(h))) continue;
        const cost = here.cost + (hasRoad(h) ? 1 : 100);
        if (cost >= (best.get(next)?.cost ?? Infinity)) continue;
        best.set(next, { cost, path: [...here.path, next] });
        todo.push(next);
      }
    }
    return [];
  }

  /** The next Road along the line: whichever settlement can lay it. */
  road(to: string, minute: number): boolean {
    const index = edenIndex(this.s.eden);
    for (const hex of this.line(to)) {
      if (hasRoad(index.get(hex)!)) continue;
      for (const x of this.s.eden.settlements) {
        const a = { type: 'improve', settlementId: x.id, hex, improvement: 'road' } as const;
        if (x.job) continue;
        const why = applyAction(this.s, a, minute).error;
        if (why === undefined) return this.act(a, minute);
        if (why === 'colony.error.eden_aegis_zone') this.barred.add(hex);
      }
    }
    return false;
  }

  private sendPeople(to: Settlement, want: number, minute: number): void {
    const landed = settlementPops(this.s.colonists).get(to.id) ?? 0;
    const queued = this.s.eden.shuttle.down.filter(
      (id) => this.s.eden.shuttle.bound[id] === to.id,
    ).length;
    const n = Math.min(want, housingOf(this.s, to)) - landed - queued;
    if (n <= 0) return;
    // A Contested centre makes nothing and its road is cut: nobody goes down to empty stores there.
    const centre = edenIndex(this.s.eden).get(hexKey(to.q, to.r));
    if (centre?.contested !== undefined && to.stockpile.rations < 1) return;
    const ids = this.s.colonists
      .filter(
        (c) =>
          isAboard(this.s, c) &&
          !c.building &&
          !c.soldier?.active &&
          this.s.eden.shuttle.pilot !== c.id,
      )
      .sort((a, b) => Number(b.roomId === null) - Number(a.roomId === null))
      .slice(0, n)
      .map((c) => c.id);
    if (ids.length > 0)
      this.act({ type: 'sendDown', colonistIds: ids, settlementId: to.id }, minute);
  }

  settle(minute: number): void {
    const s = this.s;
    if (s.campaign.act !== 2 || s.eden.settlements.length === 0) return;
    let basin = this.basin();
    if (!basin) {
      const origin = { q: 0, r: 0 };
      const spots = s.eden.hexes
        .filter((h) => h.region === 'silverrun_basin')
        .sort(
          (a, b) =>
            Number(b.revealed && b.terrain !== 'canyon') -
              Number(a.revealed && a.terrain !== 'canyon') ||
            hexDistance(a, origin) - hexDistance(b, origin) ||
            a.q - b.q ||
            a.r - b.r,
        );
      // The nearer by road the better: every hex of road is one more the Aegis can contest.
      const road = (h: EdenHex) => this.line(hexKey(h.q, h.r)).length || 99;
      const home = this.s.eden.settlements[0]!;
      // Land that can feed itself (the hex sheet shows the terrain), then the shortest road. A centre makes what its
      // ground gives, and a new settlement has no stores: flats feed the first settlers before there is a Farm.
      const feeds = (h: EdenHex) => Number(h.terrain === 'flats');
      const fields = (h: EdenHex) =>
        Math.min(
          2,
          neighbours(h).filter((n) => {
            const x = edenIndex(s.eden).get(hexKey(n.q, n.r));
            return x?.revealed === true && x.terrain === 'flats' && x.feature === undefined;
          }).length,
        );
      const at = spots
        .filter(
          (h) =>
            h.revealed &&
            // Not out at the far end of the basin while the near side is still in fog.
            (hexDistance(h, home) <= FOUND_WITHIN || this.waited >= FOUND_PATIENCE) &&
            this.can({ type: 'found', q: h.q, r: h.r }, minute),
        )
        .sort(
          (a, b) =>
            feeds(b) - feeds(a) ||
            fields(b) - fields(a) ||
            road(a) - road(b) ||
            hexDistance(a, home) - hexDistance(b, home),
        )[0];
      if (at) this.act({ type: 'found', q: at.q, r: at.r }, minute);
      else {
        this.waited++;
        const near = [...spots]
          .filter((h) => !h.revealed || h.feature === undefined)
          .sort((a, b) => hexDistance(a, origin) - hexDistance(b, origin))[0]!;
        this.road(hexKey(near.q, near.r), minute);
      }
      basin = this.basin();
    }
    if (!basin) return;
    // A garrison for the new land, then settlers, a road home and its own fields.
    const posted = () =>
      this.s.colonists.filter((c) => c.soldier?.stationedAt === basin!.id).length;
    for (const c of this.ready(minute).reverse()) {
      if (posted() >= BASIN_GARRISON) break;
      if (c.named !== undefined || c.soldier!.classId === 'engineer' || c.soldier!.cinder) continue;
      if (this.ready(minute).length <= MAX_SQUAD + 1) break;
      this.act({ type: 'station', settlementId: basin.id, soldierIds: [c.id] }, minute);
    }
    const base = this.s.eden.settlements[0]!;
    const linked = () =>
      linkedGroups(this.s.eden).some((g) => g.some((x) => x.id === base.id) && g.length > 1);
    const fed = () => {
      const index = edenIndex(this.s.eden);
      return linked() || this.basin()!.held.some((k) => index.get(k)?.improvement === 'farm');
    };
    // The road first: a new settlement with no stores is Hungry. When the road can go no further from this end,
    // a few hands go down to lay it from the other, and the full crew once it can eat.
    const laid = !linked() && this.road(hexKey(basin.q, basin.r), minute);
    if (fed()) this.sendPeople(basin, BASIN_SETTLERS, minute);
    else if (!laid) this.sendPeople(basin, BASIN_FIRST_SETTLERS, minute);
    this.fields(minute);
  }

  /** Every settlement off the canyon gets its own farm, then a mine. */
  fields(minute: number): void {
    const index = edenIndex(this.s.eden);
    const off = this.s.eden.settlements.filter(
      (x) => index.get(hexKey(x.q, x.r))?.region !== 'ashfall_canyon',
    );
    for (const { id } of off) {
      const home = this.s.eden.settlements.find((x) => x.id === id)!;
      if (home.job || (settlementPops(this.s.colonists).get(id) ?? 0) < 2) continue;
      for (const improvement of ['farm', 'mine'] as const) {
        if (improvement === 'mine' && storesFull(this.s)) continue;
        if (home.held.some((k) => index.get(k)?.improvement === improvement)) continue;
        const hex = home.held.find((h) =>
          this.can({ type: 'improve', settlementId: id, hex: h, improvement }, minute),
        );
        if (hex !== undefined) {
          this.act({ type: 'improve', settlementId: id, hex, improvement }, minute);
          break;
        }
      }
    }
  }

  /** Chapter 8's other half: restore an ash hex, laying roads out to one if none is beside the land. */
  restore(minute: number): void {
    const c = this.s.campaign;
    if (c.act !== 2 || !objectives(this.s).some((g) => g.id === 'ash' && !g.done)) return;
    if (this.s.eden.hexes.some((h) => h.restoring !== undefined)) return;
    const ash = this.s.eden.hexes.filter(
      (h) => h.terrain === 'ash' && h.feature === undefined && h.revealed,
    );
    for (const h of ash) {
      const a = { type: 'restore', hex: hexKey(h.q, h.r) } as const;
      if (this.can(a, minute)) {
        this.act(a, minute);
        return;
      }
    }
    if (!this.s.research.done.includes('ash_restoration') || this.s.resources.alloys < 300) return;
    // The hex sheet says why not (too far from the land): lay a road out toward the nearest ash.
    const zone = this.seenZones();
    const near = ash
      .filter((h) => !zone.has(hexKey(h.q, h.r)))
      .map((h) => ({ h, way: this.line(hexKey(h.q, h.r)) }))
      .filter((x) => x.way.length > 0)
      .sort((a, b) => a.way.length - b.way.length || a.h.q - b.h.q || a.h.r - b.h.r);
    if (near[0]) this.road(hexKey(near[0].h.q, near[0].h.r), minute);
  }

  // ---- the finale -------------------------------------------------------------------------------------------------------

  /** Send the column, and stay at the screen with it for a while, answering each ambush on Auto. */
  convoy(minute: number): number {
    let v = convoyView(this.s);
    if (!v || this.s.campaign.phase !== 'convoy') return minute;
    if (v.status === 'ready') {
      this.muster(minute);
      const ids = this.squad(this.ready(minute), false);
      if (!ids) return minute;
      const route: ConvoyRoute = this.seed % 2 === 0 ? 'highway' : 'river';
      if (!this.act({ type: 'startConvoy', route, soldierIds: ids }, minute)) return minute;
    }
    let now = minute;
    while (now < minute + WATCH_MINUTES) {
      v = convoyView(this.s);
      if (v?.status !== 'moving') break;
      now += SAMPLE_STEP;
      this.advance(now);
      markSeen(this.s, now);
      this.answerWarnings(now);
    }
    return now;
  }

  /** The Plough by hand: open the waiting battle, fight it and report what happened. */
  plough(minute: number): boolean {
    let fought = false;
    for (const m of this.s.missions) {
      if (m.story !== 'plough' || m.status !== 'awaiting_battle') continue;
      const spec = missionBattleSpec(this.s, m.id)!;
      if (!this.act({ type: 'openBattle', missionId: m.id }, minute)) continue;
      const result = fightThePlough(spec);
      const dead = result.soldiers.filter((x) => x.dead).length;
      this.fights.push({ won: result.outcome !== 'failure', dead });
      this.stalled = 0;
      this.act({ type: 'reportBattle', missionId: m.id, result }, minute);
      fought = true;
    }
    return fought;
  }

  /** One ordinary visit: the ship and the war table. */
  session(minute: number): number {
    this.act({ type: 'collectAll' }, minute);
    if (campaignView(this.s).canBeginActTwo) this.act({ type: 'beginActTwo' }, minute);
    this.ship(minute);
    if (this.s.eden.shuttle.destroyed && !this.act({ type: 'rebuildShuttle' }, minute)) {
      this.act({ type: 'rebuildShuttle', salvage: true }, minute);
    }
    this.answerWarnings(minute);
    // Before anything else takes a settlement's one job: the Pylons the act asks for.
    if (this.s.campaign.act === 2) quiet(this, minute);
    this.settle(minute);
    this.restore(minute); // the chapter's road goes ahead of another field
    const log = newLog();
    this.s = landfallEdenSession(this.s, minute, log, this.built, {
      mineFirst: true,
      noMoreMines: storesFull,
    });
    this.log.events.push(...log.events);
    this.modes.add('eden');
    this.research(minute);
    this.barracks(minute);
    this.dropBay(minute);
    this.recruit(minute);
    if (this.s.campaign.act === 2) {
      works(this, minute);
      arm(this, minute);
    }
    // With the column waiting, it goes first; side errands would take its escort.
    const later = this.convoy(minute);
    this.missions(minute);
    this.train(minute);
    // The column may have come in while the player watched: the next errand is on the table at once.
    if (later > minute) this.missions(later);
    this.s = newPlayerSession(this.s, later, this.log, this.rng, AS_THE_APP_DOES);
    this.modes.add('vault');
    this.advance(this.s.minute);
    return later;
  }
}

export interface ActTwoOptions {
  maxSessions?: number;
  /** Play from this state instead of the Act I end. */
  from?: ColonyState;
  /** Stop before acting in the first session that opens with this true. */
  before?: (s: ColonyState) => boolean;
  /** Called at the end of an attended session, after the story has had its pick of the squads. */
  after?: (s: ColonyState) => void;
  /** Skip the session when this says so (a player who stays away). */
  attend?: (index: number) => boolean;
}

export function runActTwo(seed: number, opts: ActTwoOptions = {}): ActTwoRun {
  const start = opts.from ?? actOneEnd(seed);
  const p = new Player(start, seed);
  const sessions: SessionRecord[] = [];
  const chapterAt: Record<number, number> = {};
  let finished: number | null = null;
  const openedAt: number[] = [];
  const max = opts.maxSessions ?? MAX_ACT_TWO_SESSIONS;
  const record = (minute: number): void => {
    const c = p.s.campaign;
    sessions.push({
      index: sessions.length + 1,
      minute,
      phase: c.phase,
      chapter: c.chapter,
      modes: [...p.modes],
    });
    if (c.act === 2) {
      const n = c.phase === 'plough' ? 10 : c.chapter;
      chapterAt[n] ??= sessions.length;
      if (c.phase === 'complete') finished ??= sessions.length;
    }
  };
  const firstDay = Math.floor(start.minute / 1440);
  let index = 0;
  for (let day = firstDay; sessions.length < max && finished === null; day++) {
    for (const offset of NEW_PLAYER_OFFSETS) {
      if (sessions.length >= max || finished !== null) break;
      const minute = day * 1440 + (startOf(seed) % 1440) + offset;
      if (minute < p.s.minute) continue;
      // The Plough is fought by hand: the game pings the player at contact and they come in for the battle.
      for (const m of [...p.s.missions]) {
        if (m.story !== 'plough' || m.status !== 'outbound' || m.arriveAt > minute) continue;
        p.advance(m.arriveAt + 1);
        p.modes = new Set<Mode>();
        if (p.plough(p.s.minute)) record(p.s.minute);
      }
      if (finished !== null) break;
      p.advance(minute);
      if (opts.before?.(p.s)) {
        return result();
      }
      if (opts.attend && !opts.attend(index++)) continue;
      p.modes = new Set<Mode>();
      if (p.s.campaign.act === 2) openedAt.push(p.s.signal?.detection ?? 0);
      const end = p.session(minute);
      opts.after?.(p.s);
      record(end);
    }
    if (day - firstDay > max) break;
  }
  return result();

  function result(): ActTwoRun {
    return {
      seed,
      state: p.s,
      log: p.log,
      sessions,
      finishedSession: finished,
      chapterAt,
      longestHungry: p.longest,
      maxDetection: p.maxDetection,
      openedAt,
      fights: p.fights,
    };
  }
}
