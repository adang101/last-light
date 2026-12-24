/**
 * The M3b3 scripted Landfall player: a first-time player following the short tips on Eden. It plays three short
 * sessions a day like the M2f new player (`tests/colony/newPlayer.ts`, which still runs the ship in the same
 * sessions): found the Landfall Base, send colonists down, build a Farm and a Mine, then spread out by building
 * on the edge of the held land. It uses only the public colony API and picks every move with `applyAction`, so
 * it can never do anything the rules would refuse.
 *
 * Its rule for crews is the one the tips teach: never start a Farm, Mine or Dig Site the settlement cannot
 * crew (2 colonists living there for each), and send more colonists down first. Cheap Roads fill the time a
 * crew is on its way.
 */
import {
  CREWED_IMPROVEMENTS,
  IMPROVEMENT_IDS,
  getImprovementDef,
} from '../../src/data/eden/improvements';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import { newLog } from '../colony/idlePlayer';
import type { PlayerLog } from '../colony/idlePlayer';
import { NEW_PLAYER_OFFSETS, SAMPLE_STEP, newPlayerSession } from '../colony/newPlayer';
import type { ColonyAction, ColonyState, ImprovementId } from '../../src/shared/colony/types';
import { hexDistance, hexKey } from '../../src/shared/eden/hex';
import {
  crewOf,
  edenIndex,
  heldKeys,
  housingOf,
  settlementPops,
} from '../../src/shared/eden/rules';
import { Rng } from '../../src/shared/rng';
import { weakestHexes } from '../../src/shared/aegis';

/** Colonists the player sends down on the first visit (four crews). */
export const FIRST_LANDING = 8;
/** Colonists sent per later trip. */
export const TOP_UP = 2;

export interface LandfallSample {
  minute: number;
  held: number;
  pop: number;
  hungry: boolean;
  /** Finished Farms and Mines, and how many of them are crewed right now. */
  crewable: number;
  crewed: number;
  shipHungry: boolean;
}

export interface LandfallRun {
  seed: number;
  start: ColonyState;
  state: ColonyState;
  log: PlayerLog;
  endMinute: number;
  /** Minutes (sampled every 5) the Landfall Base was Hungry. */
  minutesHungry: number;
  /** Minutes the ship was Hungry. */
  minutesShipHungry: number;
  /** Samples at which a finished Farm or Mine was not crewed. */
  uncrewedSamples: LandfallSample[];
  startHeld: number;
  endHeld: number;
  /** The held land after each session. */
  heldAfter: number[];
  built: { minute: number; improvement: ImprovementId; hex: string; edge: boolean }[];
  sample: LandfallSample;
}

const home = (s: ColonyState) => s.eden.settlements[0];

function sample(s: ColonyState): LandfallSample {
  const h = home(s);
  if (!h) {
    return {
      minute: s.minute,
      held: 0,
      pop: 0,
      hungry: false,
      crewable: 0,
      crewed: 0,
      shipHungry: s.hungry,
    };
  }
  const index = edenIndex(s.eden);
  const crew = crewOf(s, h);
  const done = h.held.filter((k) => {
    const imp = index.get(k)?.improvement;
    return imp === 'farm' || imp === 'mine';
  });
  return {
    minute: s.minute,
    held: h.held.length,
    pop: settlementPops(s.colonists).get(h.id) ?? 0,
    hungry: h.hungry,
    crewable: done.length,
    crewed: done.filter((k) => crew.has(k)).length,
    shipHungry: s.hungry,
  };
}

/** Colonists who can go down now, the least useful aboard first (idle hands, then the weakest). */
function sendable(s: ColonyState, keepSoldiers = false): string[] {
  const queued = new Set(s.eden.shuttle.down);
  return s.colonists
    .filter(
      (c) =>
        c.settlementId === null &&
        !queued.has(c.id) &&
        !c.building &&
        !(keepSoldiers && c.soldier?.active),
    )
    .sort(
      (a, b) =>
        Number(b.roomId === null) - Number(a.roomId === null) ||
        Object.values(a.skills).reduce((x, y) => x + y, 0) -
          Object.values(b.skills).reduce((x, y) => x + y, 0) ||
        a.id.length - b.id.length ||
        (a.id < b.id ? -1 : 1),
    )
    .map((c) => c.id);
}

function act(s: ColonyState, action: ColonyAction, minute: number, log: PlayerLog): ColonyState {
  const r = applyAction(s, action, minute);
  log.events.push(...r.events);
  if (!r.ok) log.failures.push({ minute, action: action.type, error: r.error as string });
  return r.state;
}

/** Improvements the settlement has finished or has under way, per kind. */
function countOf(s: ColonyState, kind: ImprovementId): number {
  const h = home(s)!;
  const index = edenIndex(s.eden);
  return (
    h.held.filter((k) => index.get(k)?.improvement === kind).length +
    (h.job?.improvement === kind ? 1 : 0)
  );
}

/** Every (hex, improvement) the rules would accept right now, with whether the hex is new land. */
function options(
  s: ColonyState,
  minute: number,
): { hex: string; id: ImprovementId; edge: boolean }[] {
  const h = home(s)!;
  const held = heldKeys(s.eden);
  const out: { hex: string; id: ImprovementId; edge: boolean }[] = [];
  for (const hx of s.eden.hexes) {
    if (!hx.revealed) continue;
    const key = hexKey(hx.q, hx.r);
    for (const id of IMPROVEMENT_IDS) {
      const r = applyAction(
        s,
        { type: 'improve', settlementId: h.id, hex: key, improvement: id },
        minute,
      );
      if (r.ok) out.push({ hex: key, id, edge: !held.has(key) });
    }
  }
  return out;
}

/** The nearest first, then by key: the player looks near the base before far. */
const byNear =
  (s: ColonyState) =>
  (a: { hex: string }, b: { hex: string }): number => {
    const c = home(s)!;
    const da = hexDistance(c, parseKey(a.hex));
    const db = hexDistance(c, parseKey(b.hex));
    return da - db || (a.hex < b.hex ? -1 : 1);
  };

function parseKey(key: string): { q: number; r: number } {
  const [q, r] = key.split(',').map(Number) as [number, number];
  return { q, r };
}

/** Walls and Turret Nests the sensible player raises for every other build once its first Farm and Mine stand. */
const FORTIFY_PER_BUILD = 2;

/** Knobs for the scripted player (the default is the sensible first-timer the tips describe). */
export interface LandfallOptions {
  /** Station two soldiers and answer strikes with Auto (default true; false is the idle player who never answers). */
  garrison?: boolean;
  /** Spend every few builds on a Wall or Turret Nest where the Aegis would hit first (default true). */
  fortify?: boolean;
  /** Called at every visit, with the state before the player acts (for measuring). */
  onSession?: (s: ColonyState, minute: number) => void;
  /** Called with each strike in its warning, just before the Auto answer. */
  onWarning?: (s: ColonyState, a: ColonyState['aegis']['attacks'][number], minute: number) => void;
  /** Build no more Mines: a player keeping quiet with its stores already full (Act II). */
  noMoreMines?: (s: ColonyState) => boolean;
  /**
   * Play to the story's "crew the land" goal: build a Farm when there is no ground for a Mine, and when the Farm or Mine
   * the crew could staff costs more than is in hand, wait for it rather than spend the Alloys on a Road each visit.
   */
  saveForCrews?: boolean;
}

/** Soldiers the player keeps at the Landfall Base (M3d: the tips teach garrisoning before the first strike). */
export const GARRISON_SOLDIERS = 2;

/**
 * The Aegis answers: once the base has a crew, enlist a couple of idle hands as soldiers and station them there, and
 * answer any warning with Auto (the Defend, Auto and Leave strip). Uses only the public colony API.
 */
function garrison(
  s: ColonyState,
  id: string,
  minute: number,
  log: PlayerLog,
  on: LandfallOptions,
): ColonyState {
  on.onSession?.(s, minute);
  if (on.garrison === false) return s; // the idle player: nobody stationed, no strike ever answered
  const landed = settlementPops(s.colonists).get(id) ?? 0;
  if (landed >= 4) {
    const posted = s.colonists.filter((c) => c.soldier?.active && c.soldier.stationedAt === id);
    if (posted.length < GARRISON_SOLDIERS) {
      const free = s.colonists.filter(
        (c) =>
          c.settlementId === null &&
          !s.eden.shuttle.down.includes(c.id) &&
          !c.soldier?.active &&
          !c.building &&
          c.roomId === null,
      );
      for (const c of free.slice(0, GARRISON_SOLDIERS - posted.length)) {
        s = act(s, { type: 'enlist', colonistId: c.id, classId: 'rifleman' }, minute, log);
        s = act(s, { type: 'station', settlementId: id, soldierIds: [c.id] }, minute, log);
      }
    }
  }
  for (const a of s.aegis.attacks) {
    if (a.status === 'warning') {
      on.onWarning?.(s, a, minute);
      s = act(s, { type: 'respond', attackId: a.id, response: 'auto' }, minute, log);
    }
  }
  return s;
}

/**
 * One visit to Eden (the ship's own chores are done by the caller): found the base, send colonists, start the
 * next build. Returns the state after it.
 */
export function landfallEdenSession(
  state: ColonyState,
  minute: number,
  log: PlayerLog,
  built: LandfallRun['built'],
  on: LandfallOptions & { mineFirst?: boolean } = {},
): ColonyState {
  let s = state;
  if (s.eden.settlements.length === 0) {
    s = act(s, { type: 'found', q: 0, r: 0 }, minute, log);
  }
  const base = home(s);
  if (!base) return s;

  const pops = settlementPops(s.colonists);
  const landed = pops.get(base.id) ?? 0;
  const queuedDown = s.eden.shuttle.down.filter(
    (id) => s.eden.shuttle.bound[id] === base.id,
  ).length;

  // People: the first trip fills four crews; later, two more whenever the next Farm or Mine would be short.
  const crewables = CREWED_IMPROVEMENTS.reduce((n, k) => n + countOf(s, k), 0);
  const wanted =
    landed + queuedDown === 0
      ? FIRST_LANDING
      : Math.max(0, 2 * (crewables + 1) - (landed + queuedDown));
  const room = housingOf(s, base) - landed - queuedDown;
  const count = Math.min(
    wanted > 0 && landed + queuedDown > 0 ? Math.max(wanted, TOP_UP) : wanted,
    room,
  );
  if (count > 0) {
    const ids = sendable(s, on.mineFirst === true).slice(0, count);
    if (ids.length > 0) {
      s = act(s, { type: 'sendDown', colonistIds: ids, settlementId: base.id }, minute, log);
    }
  }

  s = garrison(s, base.id, minute, log, on);

  // Build: one job at a time, and nothing the crew could not staff.
  if (base.job || landed < 1) return s;
  const canCrew = landed >= 2 * (crewables + 1);
  const farms = countOf(s, 'farm');
  const mines = countOf(s, 'mine');
  // A player who saves reads the build sheet's prices: what they cannot pay for yet is still on it.
  const seen = on.saveForCrews ? { ...s, resources: { ...s.resources, alloys: 1e6 } } : s;
  const all = options(seen, minute)
    .filter((o) => o.id !== 'mine' || mines === 0 || on.noMoreMines?.(s) !== true)
    .sort(byNear(s));
  const pick = (id: ImprovementId, edgeFirst = true) => {
    const of = all.filter((o) => o.id === id);
    return (edgeFirst ? of.find((o) => o.edge) : undefined) ?? of[0];
  };
  let want: { hex: string; id: ImprovementId; edge: boolean } | undefined;
  // The story player (M3e) starts with a Mine: Alloys are what the ship is short of, and its stores already hold food.
  if (canCrew && on.mineFirst && mines === 0) want = pick('mine');
  else if (canCrew && farms === 0) want = pick('farm');
  else if (canCrew && mines === 0) want = pick('mine');
  else if (canCrew)
    want = (farms <= mines ? pick('farm') : undefined) ?? pick('mine') ?? pick('farm');
  // No ground for a Mine in reach: a Farm is crewed land too, and better than a Road to nowhere.
  if (on.saveForCrews && canCrew) want ??= pick('farm');
  // Fortify: every few builds, a Wall (or, now and then, a crewed Turret Nest) on the hex the Aegis would hit first.
  if (on.fortify !== false && on.garrison !== false) {
    const standing = countOf(s, 'wall') + countOf(s, 'turret_nest');
    if (
      built.length >= 6 &&
      farms > 0 &&
      mines > 0 &&
      standing <
        Math.floor(
          built.filter((b) => b.improvement !== 'wall' && b.improvement !== 'turret_nest').length *
            FORTIFY_PER_BUILD,
        )
    ) {
      for (const w of weakestHexes(s)) {
        const turret = standing % 3 === 2 && s.resources.alloys >= 150;
        const pickIt = all.find(
          (o) => o.hex === w.hex && o.id === (turret ? 'turret_nest' : 'wall'),
        );
        if (pickIt && getImprovementDef(pickIt.id).cost <= s.resources.alloys) {
          want = pickIt;
          break;
        }
      }
      // Nothing weak is free to wall: claim the next edge hex with a Wall instead of a Road.
      if (!want || (want.id !== 'wall' && want.id !== 'turret_nest')) {
        const edge = all.find((o) => o.id === 'wall' && o.edge);
        if (edge && getImprovementDef('wall').cost <= s.resources.alloys) want = edge;
      }
    }
  }
  // Not enough hands (or nothing suited): a Road on the edge costs 20 and still claims a hex.
  // The wallet is thin after a lost shuttle (300 Alloys): a Road still claims a hex while the Alloys come back.
  if (want && getImprovementDef(want.id).cost > s.resources.alloys) {
    if (on.saveForCrews && (want.id === 'farm' || want.id === 'mine')) return s;
    want = undefined;
  }
  want ??= pick('road') ?? pick('landing_pad');
  if (!want || (on.saveForCrews && getImprovementDef(want.id).cost > s.resources.alloys)) return s;
  const before = s;
  s = act(
    s,
    { type: 'improve', settlementId: base.id, hex: want.hex, improvement: want.id },
    minute,
    log,
  );
  if (s !== before && home(s)?.job) {
    built.push({ minute, improvement: want.id, hex: want.hex, edge: want.edge });
  }
  return s;
}

/**
 * Play `days` days of three sessions from `startMinute`, then on to the next morning's first session (like
 * `runPlayer`). The ship is run by the M2f new player's session; Eden is the Landfall player's. The colony is
 * sampled every `SAMPLE_STEP` minutes.
 */
export function runLandfall(
  seed: number,
  days: number,
  opts: { startMinute?: number } & LandfallOptions = {},
): LandfallRun {
  const startMinute = opts.startMinute ?? 0;
  const start = createColony(seed, startMinute);
  let s = start;
  const log = newLog();
  const rng = new Rng(seed * 7919 + 13);
  const built: LandfallRun['built'] = [];
  const heldAfter: number[] = [];
  const uncrewed: LandfallSample[] = [];
  let minutesHungry = 0;
  let minutesShipHungry = 0;

  const advance = (to: number): void => {
    while (s.minute < to) {
      const step = simulate(s, Math.min(to, s.minute + SAMPLE_STEP));
      s = step.state;
      log.events.push(...step.events); // what happened while the player was away (the Aegis's answers too)
      const p = sample(s);
      if (p.hungry) minutesHungry += SAMPLE_STEP;
      if (p.shipHungry) minutesShipHungry += SAMPLE_STEP;
      if (p.crewed < p.crewable) uncrewed.push(p);
    }
  };

  let end = startMinute;
  for (let d = 0; d <= days; d++) {
    for (const offset of NEW_PLAYER_OFFSETS) {
      const minute = startMinute + d * 1440 + offset;
      advance(minute);
      if (d === days) {
        end = minute;
        break;
      }
      // The tip: collect the trays, pay for Eden first (a new shuttle can cost 300 Alloys), then the ship's chores.
      s = act(s, { type: 'collectAll' }, minute, log);
      s = landfallEdenSession(s, minute, log, built, opts);
      s = newPlayerSession(s, minute, log, rng);
      advance(s.minute);
      heldAfter.push(home(s)?.held.length ?? 0);
    }
  }
  return {
    seed,
    start,
    state: s,
    log,
    endMinute: end,
    minutesHungry,
    minutesShipHungry,
    uncrewedSamples: uncrewed,
    startHeld: heldAfter[0] ?? 0,
    endHeld: home(s)?.held.length ?? 0,
    heldAfter,
    built,
    sample: sample(s),
  };
}
