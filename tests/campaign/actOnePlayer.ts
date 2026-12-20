/**
 * The M3e scripted Act I player: a first-time player following the short tips, three short sessions a day (like the
 * M2f new player). Each session it collects, answers whatever the story asks (the prologue, an event card, the wake,
 * Hold the Landfall), plays the Landfall player's Eden visit, sends the story missions its soldiers can win, and runs
 * the ship with the new player's chores. It uses only the public colony API (`applyAction`), so it can never do
 * anything the rules would refuse, and it plays every fight on Auto: it never opens a battle.
 *
 * The three modes a session can touch are the vault (rooms, repairs, the story's cards), Eden (the war table:
 * founding, shuttle, improvements, soldiers, missions) and the battle (never, here).
 */
import { HOLD_SACRIFICE_FROM_WAVE, WAKE_BATCH } from '../../src/data/campaign/balance';
import { freeBeds } from '../../src/shared/campaign/people';
import { MAX_RESPONDERS } from '../../src/data/vault/balance';
import { MAX_SQUAD, MIN_SQUAD, ROSTER_MAX } from '../../src/data/missions/balance';
import { GRID_WIDTH } from '../../src/data/colony/balance';
import { getRoomDef } from '../../src/data/colony/rooms';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { isAboard } from '../../src/shared/colony/colonists';
import { createColony } from '../../src/shared/colony/state';
import { canHoldRearguard, storySites, pendingEvent } from '../../src/shared/campaign';
import { briefingOdds } from '../../src/shared/missions';
import { researchView } from '../../src/shared/research';
import { soldierStrength } from '../../src/shared/missions/squad';
import { isWrecked } from '../../src/shared/vault';
import { canRespond } from '../../src/shared/vault/incidents';
import { newLog } from '../colony/idlePlayer';
import type { PlayerLog } from '../colony/idlePlayer';
import {
  NEW_PLAYER_OFFSETS,
  SAMPLE_STEP,
  builderRules,
  newPlayerSession,
} from '../colony/newPlayer';
import { landfallEdenSession } from '../eden/landfallPlayer';
import type { LandfallRun } from '../eden/landfallPlayer';
import type { ColonyAction, ColonyState, RoomTypeId } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';

export type Mode = 'vault' | 'eden' | 'battle';

const EDEN_ACTIONS = new Set<string>([
  'found',
  'improve',
  'sendDown',
  'recall',
  'cancelShuttle',
  'crewOrder',
  'enlist',
  'standDown',
  'station',
  'relieve',
  'respond',
  'launchMission',
  'runOrder',
  'upgradeShuttle',
  'rebuildShuttle',
]);
const BATTLE_ACTIONS = new Set<string>(['openBattle', 'reportBattle']);

export const modeOf = (type: string): Mode =>
  BATTLE_ACTIONS.has(type) ? 'battle' : EDEN_ACTIONS.has(type) ? 'eden' : 'vault';

export interface SessionRecord {
  index: number;
  minute: number;
  chapter: number;
  phase: string;
  modes: Mode[];
}

export interface ActOneRun {
  seed: number;
  state: ColonyState;
  log: PlayerLog;
  sessions: SessionRecord[];
  /** The 1-based session in which Act I completed, or null. */
  finishedSession: number | null;
  /** Session in which each chapter began (index = chapter). */
  chapterAt: Record<number, number>;
  minutesShipHungry: number;
  minutesBaseHungry: number;
  /** The longest unbroken Hungry spell, in minutes, ship or base. */
  longestHungry: number;
  /** The player's failed attempts at an action (a mistake the rules refused), by error. */
  refused: Record<string, number>;
}

const MAX_SESSIONS = 40;
/** The chance a first-time player wins the hand-played finale in one go. */
const HAND_WIN_PERCENT = 80;

class Played {
  s: ColonyState;
  log = newLog();
  modes = new Set<Mode>();
  refused: Record<string, number> = {};
  constructor(s: ColonyState) {
    this.s = s;
  }
  act(action: ColonyAction, minute: number): boolean {
    const r = applyAction(this.s, action, minute);
    this.log.events.push(...r.events);
    if (!r.ok) {
      const key = `${action.type}:${r.error as string}`;
      this.refused[key] = (this.refused[key] ?? 0) + 1;
      this.log.failures.push({ minute, action: action.type, error: r.error as string });
      return false;
    }
    this.s = r.state;
    this.modes.add(modeOf(action.type));
    return true;
  }
}

/** The prologue: drag the crew into the first room the strikes hit, then repair what burnt. */
function prologue(p: Played, minute: number): void {
  const s = p.s;
  if (s.campaign.mode === 'unstarted') p.act({ type: 'beginStory' }, minute);
  const pr = p.s.vault.prologue;
  if (pr && pr.saved === null) {
    const room = pr.roomIds[0]!;
    const ids = p.s.colonists
      .filter((c) => canRespond(p.s, c.id, minute))
      .slice(0, MAX_RESPONDERS)
      .map((c) => c.id);
    if (ids.length > 0) p.act({ type: 'sendCrew', roomId: room, colonistIds: ids }, minute);
  }
}

function repairs(p: Played, minute: number): void {
  // Food first, then the beds, then the rest.
  const order = ['hydroponics', 'quarters'];
  const wrecked = p.s.rooms
    .filter(isWrecked)
    .sort((a, b) => ((order.indexOf(a.type) + 9) % 9) - ((order.indexOf(b.type) + 9) % 9));
  for (const room of wrecked) {
    p.act({ type: 'repairRoom', roomId: room.id }, minute);
  }
}

/** Event cards: pick the first choice the ship can afford (the safe one when it cannot afford any better). */
function answerEvents(p: Played, minute: number): void {
  const ev = pendingEvent(p.s);
  if (!ev) return;
  const pick = ev.choices.find((c) => c.affordable && !c.safe) ?? ev.choices.find((c) => c.safe)!;
  p.act({ type: 'answerEvent', eventId: ev.id, choice: pick.index }, minute);
}

/**
 * Soldiers: once the missions open, keep a roster of six (two to garrison the base, four to send out): idle hands
 * first, then the Bridge's crew, then whoever the ship can spare.
 */
function soldiers(p: Played, minute: number): void {
  const s = p.s;
  if (s.campaign.mode !== 'story' || !s.campaign.unlocks.includes('missions')) return;
  let n = s.colonists.filter((c) => c.soldier?.active).length;
  const bridge = s.rooms.find((r) => r.type === 'command_bunker')?.id;
  const rank = (c: ColonistLike): number => (c.roomId === null ? 0 : c.roomId === bridge ? 1 : 2);
  const pool = s.colonists
    .filter((c) => isAboard(s, c) && !c.building && !c.locked && !c.soldier?.active)
    .sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? 1 : -1));
  for (const c of pool) {
    if (n >= rosterTarget(s)) break;
    if (p.act({ type: 'enlist', colonistId: c.id, classId: 'rifleman' }, minute)) n++;
  }
}

type ColonistLike = { roomId: string | null };
/** Two garrison, one squad, and from chapter 3 a second squad ready to go again when the first is hurt. */
const rosterTarget = (s: ColonyState): number =>
  s.campaign.chapter >= 3 || s.campaign.phase !== 'chapter' ? ROSTER_MAX : MIN_SQUAD + 2;

function missions(p: Played, minute: number): void {
  const s = p.s;
  if (s.campaign.mode !== 'story' || !s.campaign.unlocks.includes('missions')) return;
  const ready = s.colonists
    .filter(
      (c) =>
        c.soldier?.active &&
        isAboard(s, c) &&
        c.soldier.woundedUntil <= minute &&
        (c.injuredUntil ?? 0) <= minute &&
        true,
    )
    .sort(
      (a, b) =>
        soldierStrength(b.soldier!, minute) - soldierStrength(a.soldier!, minute) ||
        (a.id < b.id ? -1 : 1),
    );
  for (const site of storySites(s).filter((x) => x.open)) {
    if (p.s.missions.some((m) => m.hex === site.hex)) continue;
    const squad = ready.slice(0, MAX_SQUAD).map((c) => c.id);
    if (squad.length < MIN_SQUAD) return;
    const m = {
      kind: site.kind,
      hex: site.hex,
      soldierIds: squad,
      supportId: null,
      doctrine: 'standard' as const,
    };
    const odds = briefingOdds(p.s, m, minute);
    // The finale is capped at 50% on Auto, so the player fights it by hand (the battle itself is in the engine's tests).
    const need = site.kind === 'scout' ? 20 : site.boss ? 0 : 72;
    if (odds.chance < need) continue;
    if (
      p.act(
        {
          type: 'launchMission',
          kind: site.kind,
          hex: site.hex,
          soldierIds: squad,
          mode: site.boss ? 'manual' : 'auto',
        },
        minute,
      )
    ) {
      ready.splice(0, squad.length);
    }
  }
}

/**
 * Kindling recoveries (M4j): the lost wing's wrecks that the player's own exploring has Located are the next errand once
 * the story's squad is home. The same squad rules as `missions`: a healthy squad, odds of at least 72% on Auto, at most
 * one recovery at a time so the story's own sites keep their soldiers.
 */
function recoveries(p: Played, minute: number): void {
  const s = p.s;
  if (s.campaign.mode !== 'story' || !s.campaign.unlocks.includes('missions')) return;
  if (s.missions.length > 0) return;
  const ready = s.colonists
    .filter(
      (c) =>
        c.named !== 'hale' &&
        c.soldier?.active &&
        isAboard(s, c) &&
        c.soldier.woundedUntil <= minute &&
        (c.injuredUntil ?? 0) <= minute,
    )
    .sort(
      (a, b) =>
        soldierStrength(b.soldier!, minute) - soldierStrength(a.soldier!, minute) ||
        (a.id < b.id ? -1 : 1),
    );
  const squad = ready.slice(0, MAX_SQUAD).map((c) => c.id);
  if (squad.length < MIN_SQUAD) return;
  for (const k of s.kindlings.wing) {
    if (k.status !== 'located' || k.hex === null) continue;
    const m = {
      kind: 'recovery' as const,
      hex: k.hex,
      soldierIds: squad,
      supportId: null,
      doctrine: 'standard' as const,
    };
    if (briefingOdds(s, m, minute).chance < 72) continue;
    if (
      p.act(
        { type: 'launchMission', kind: 'recovery', hex: k.hex, soldierIds: squad, mode: 'auto' },
        minute,
      )
    ) {
      return;
    }
  }
}

/**
 * The hand-played finale: open the waiting battle and report it (a first-time player wins it four times in five; a loss
 * wounds the squad and they go again). Returns true when a battle was fought this session.
 */
function handBattle(p: Played, minute: number, rng: Rng): boolean {
  let fought = false;
  for (const m of p.s.missions) {
    if (!m.story || m.status !== 'awaiting_battle') continue;
    if (!p.act({ type: 'openBattle', missionId: m.id }, minute)) continue;
    const win = rng.chance(HAND_WIN_PERCENT);
    const soldiers = m.soldierIds.map((id, i) => ({
      id,
      hp: win ? 6 : 0,
      maxHp: 10,
      wounded: !win || i === 0,
      dead: false,
      kills: win ? 2 : 0,
    }));
    if (!win) for (const x of soldiers) x.hp = 1;
    p.act(
      {
        type: 'reportBattle',
        missionId: m.id,
        result: { battleSeed: m.battleSeed, outcome: win ? 'success' : 'failure', soldiers },
      },
      minute,
    );
    fought = true;
  }
  return fought;
}

/**
 * Research (from chapter 3, when the story opens it): the player follows the officers' advice, one node a visit. They
 * take the recommended tier 1 node of the next of the three trees that need no salvage (in turn), if the Data to start
 * it is there and nothing is running or waiting.
 */
function research(p: Played, minute: number): void {
  const s = p.s;
  if (s.campaign.mode !== 'story') return;
  const view = researchView(s);
  if (!view.open || view.active.length > 0 || view.queue.length > 0) return;
  const trees = view.trees.filter((t) => t.tree !== 'precursor');
  for (let i = 0; i < trees.length; i++) {
    const tree = trees[(s.research.done.length + i) % trees.length]!;
    const pick = tree.nodes.find(
      (n) => n.tier === 1 && n.status === 'available' && n.recommended && n.affordable,
    );
    if (pick && p.act({ type: 'queueResearch', nodeId: pick.id }, minute)) return;
  }
}

/** The goal asks for a Mine Shaft and a Lab aboard: build what is missing, with a builder taken from the Bridge if nobody is idle. */
function salvage(p: Played, minute: number): void {
  const s = p.s;
  if (s.campaign.mode !== 'story' || (s.campaign.chapter !== 3 && s.campaign.chapter !== 4)) return;
  // The wake needs beds: when the sleepers cannot thaw for want of them, build Quarters (one at a time).
  const wanted: RoomTypeId[] = s.campaign.chapter === 3 ? ['mine_shaft', 'lab'] : [];
  const w = s.campaign.wake;
  if (w && w.remaining > 0 && freeBeds(s) < WAKE_BATCH && !s.rooms.some((r) => r.construction)) {
    wanted.push('quarters');
  }
  for (const type of wanted) {
    if (type !== 'quarters' && p.s.rooms.some((r) => r.type === type)) continue;
    const def = getRoomDef(type);
    const spot = freeSpot(p.s, def.minCells);
    const idle = p.s.colonists.filter(
      (c) => c.roomId === null && !c.building && isAboard(p.s, c) && !c.soldier?.active,
    );
    const bridge = p.s.rooms.find((r) => r.type === 'command_bunker');
    const builder =
      idle[0] ??
      p.s.colonists.find(
        (c) => c.roomId === bridge?.id && !c.building && !c.locked && isAboard(p.s, c),
      ) ??
      p.s.colonists.find((c) => !c.building && !c.locked && isAboard(p.s, c) && !c.soldier?.active);
    if (!spot || !builder || p.s.resources.alloys < def.cost * def.minCells) continue;
    p.act(
      {
        type: 'build',
        roomType: type,
        layer: spot.layer,
        x: spot.x,
        cells: def.minCells,
        builderId: builder.id,
      },
      minute,
    );
  }
}

function freeSpot(s: ColonyState, cells: number): { layer: number; x: number } | null {
  for (let layer = 1; layer <= s.layersOpen; layer++) {
    for (let x = 0; x + cells <= GRID_WIDTH; x++) {
      if (!s.rooms.some((r) => r.layer === layer && x < r.x + r.cells && r.x < x + cells)) {
        return { layer, x };
      }
    }
  }
  return null;
}

function wakeAndHold(p: Played, minute: number): void {
  const c = p.s.campaign;
  if (c.mode !== 'story') return;
  if (c.phase === 'chapter' && c.chapter === 4 && c.choices.wake === undefined) {
    p.act({ type: 'chooseWake', choice: 'needed' }, minute);
  }
  if (c.phase === 'hold' && c.hold?.status === 'ready' && p.s.eden.settlements.length > 0) {
    // The tips: call the night with the garrison posted and at least four soldiers aboard.
    p.act({ type: 'startHold' }, minute);
  }
  const h = p.s.campaign.hold;
  // The sacrifice opens from the second wave, and the rearguard is a soldier already posted at the base.
  if (h?.status === 'running' && !h.sacrifice && h.waves >= HOLD_SACRIFICE_FROM_WAVE) {
    const volunteer = p.s.colonists.find((x) => canHoldRearguard(p.s, x, minute));
    if (volunteer)
      p.act({ type: 'holdSacrifice', kind: 'rearguard', target: volunteer.id }, minute);
  }
}

/** Hold the Landfall is one tense hour: the player stays at the screen, answers each warning on Auto and gives what the last wave asks. */
function stayForTheNight(p: Played, minute: number, advance: (to: number) => void): number {
  let now = minute;
  for (let i = 0; i < 40 && p.s.campaign.hold?.status === 'running'; i++) {
    now += 5;
    advance(now);
    markSeen(p.s, now);
    for (const a of p.s.aegis.attacks) {
      if (a.status === 'warning') p.act({ type: 'respond', attackId: a.id, response: 'auto' }, now);
    }
    wakeAndHold(p, now);
  }
  return now;
}

/** Run an Act I player from a fresh colony until the act completes (or `MAX_SESSIONS` sessions pass). */
export function runActOne(
  seed: number,
  opts: {
    startMinute?: number;
    maxSessions?: number;
    /** Stop at the end of the first session in which this holds (for tests that need a mid-story state). */
    until?: (s: ColonyState) => boolean;
    /** Stop before acting in the first session that opens with this true (the state as the player finds it). */
    before?: (s: ColonyState) => boolean;
  } = {},
): ActOneRun {
  builderRules.strict = true;
  const startMinute = opts.startMinute ?? 0;
  const p = new Played(createColony(seed, startMinute));
  const rng = new Rng(seed * 7919 + 13);
  const sessions: SessionRecord[] = [];
  const chapterAt: Record<number, number> = {};
  const built: LandfallRun['built'] = [];
  let minutesShipHungry = 0;
  let minutesBaseHungry = 0;
  let spell = 0;
  let longest = 0;
  let finished: number | null = null;
  let pings = 0;
  const max = opts.maxSessions ?? MAX_SESSIONS;

  const advance = (to: number): void => {
    while (p.s.minute < to) {
      const step = simulate(p.s, Math.min(to, p.s.minute + SAMPLE_STEP));
      p.s = step.state;
      p.log.events.push(...step.events);
      const base = p.s.eden.settlements[0];
      const ship = p.s.hungry;
      const eden = base?.hungry === true;
      if (ship) minutesShipHungry += SAMPLE_STEP;
      if (eden) minutesBaseHungry += SAMPLE_STEP;
      if (ship || eden) {
        spell += SAMPLE_STEP;
        longest = Math.max(longest, spell);
      } else spell = 0;
    }
  };

  for (let index = 0; index < max && finished === null; index++) {
    const day = Math.floor(index / NEW_PLAYER_OFFSETS.length);
    let minute = startMinute + day * 1440 + NEW_PLAYER_OFFSETS[index % NEW_PLAYER_OFFSETS.length]!;
    // The finale is hand-played: the game pings the player at contact and they come in for the battle (an extra session).
    for (const m of [...p.s.missions]) {
      if (!m.story || m.mode !== 'manual' || m.status !== 'outbound' || m.arriveAt > minute)
        continue;
      advance(m.arriveAt + 1);
      p.modes = new Set<Mode>(['battle']);
      if (handBattle(p, p.s.minute, rng)) {
        pings++;
        sessions.push({
          index: sessions.length + 1,
          minute: p.s.minute,
          chapter: p.s.campaign.chapter,
          phase: p.s.campaign.phase,
          modes: ['battle'],
        });
      }
    }
    advance(minute);
    if (opts.before?.(p.s)) break;
    p.modes = new Set<Mode>();
    p.act({ type: 'collectAll' }, minute);
    prologue(p, minute);
    repairs(p, minute);
    answerEvents(p, minute);
    wakeAndHold(p, minute);
    const stayed = stayForTheNight(p, minute, advance);
    if (stayed > minute) minute = stayed;
    if (p.s.campaign.phase !== 'prologue') {
      // The Eden visit (found, send colonists, build, garrison and answer warnings); its own act() is the landfall player's.
      // A shot-down shuttle stays down until the player rebuilds it (the Bay's Rebuild: 300 Alloys, 6 hours).
      if (p.s.eden.shuttle.destroyed) p.act({ type: 'rebuildShuttle' }, minute);
      const log = newLog();
      p.s = landfallEdenSession(p.s, minute, log, built, { mineFirst: true });
      p.log.events.push(...log.events);
      p.log.failures.push(...log.failures);
      p.modes.add('eden');
    }
    salvage(p, minute);
    research(p, minute);
    soldiers(p, minute);
    missions(p, minute);
    recoveries(p, minute);
    p.s = newPlayerSession(p.s, minute, p.log, rng);
    p.modes.add('vault');
    advance(p.s.minute);
    if (index === 0) {
      // The prologue is the tutorial: the first session stays until the fires are out, then repairs what burnt.
      const stay = Math.max(p.s.minute, minute + 15);
      advance(stay);
      repairs(p, stay);
      p.s = newPlayerSession(p.s, stay, p.log, rng);
      advance(p.s.minute);
    }
    const c = p.s.campaign;
    if (chapterAt[c.chapter] === undefined) chapterAt[c.chapter] = index + 1;
    sessions.push({
      index: index + 1,
      minute,
      chapter: c.chapter,
      phase: c.phase,
      modes: [...p.modes],
    });
    if (c.phase === 'complete' && c.mode === 'story') finished = index + 1 + pings;
    if (opts.until?.(p.s)) break;
  }
  builderRules.strict = false;
  return {
    seed,
    state: p.s,
    log: p.log,
    sessions,
    finishedSession: finished,
    chapterAt,
    minutesShipHungry,
    minutesBaseHungry,
    longestHungry: longest,
    refused: p.refused,
  };
}
