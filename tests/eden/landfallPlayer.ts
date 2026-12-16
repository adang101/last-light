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

/** Soldiers the player keeps at the Landfall Base (M3d: the tips teach garrisoning before the first strike). */
export const GARRISON_SOLDIERS = 2;

/**
 * The Aegis answers: once the base has a crew, enlist a couple of idle hands as soldiers and station them there, and
 * answer any warning with Auto (the Defend, Auto and Leave strip). Uses only the public colony API.
 */
function garrison(s: ColonyState, id: string, minute: number, log: PlayerLog): ColonyState {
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
  opts: { mineFirst?: boolean } = {},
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
  const room = housingOf(s.eden, base) - landed - queuedDown;
  const count = Math.min(
    wanted > 0 && landed + queuedDown > 0 ? Math.max(wanted, TOP_UP) : wanted,
    room,
  );
  if (count > 0) {
    const ids = sendable(s, opts.mineFirst === true).slice(0, count);
    if (ids.length > 0) {
      s = act(s, { type: 'sendDown', colonistIds: ids, settlementId: base.id }, minute, log);
    }
  }

  s = garrison(s, base.id, minute, log);

  // Build: one job at a time, and nothing the crew could not staff.
  if (base.job || landed < 1) return s;
  const canCrew = landed >= 2 * (crewables + 1);
  const farms = countOf(s, 'farm');
  const mines = countOf(s, 'mine');
  const all = options(s, minute).sort(byNear(s));
  const pick = (id: ImprovementId, edgeFirst = true) => {
    const of = all.filter((o) => o.id === id);
    return (edgeFirst ? of.find((o) => o.edge) : undefined) ?? of[0];
  };
  let want: { hex: string; id: ImprovementId; edge: boolean } | undefined;
  // The story player (M3e) starts with a Mine: Alloys are what the ship is short of, and its stores already hold food.
  if (canCrew && opts.mineFirst && mines === 0) want = pick('mine');
  else if (canCrew && farms === 0) want = pick('farm');
  else if (canCrew && mines === 0) want = pick('mine');
  else if (canCrew)
    want = (farms <= mines ? pick('farm') : undefined) ?? pick('mine') ?? pick('farm');
  // Not enough hands (or nothing suited): a Road on the edge costs 20 and still claims a hex.
  // The wallet is thin after a lost shuttle (300 Alloys): a Road still claims a hex while the Alloys come back.
  if (want && getImprovementDef(want.id).cost > s.resources.alloys) want = undefined;
  want ??= pick('road') ?? pick('landing_pad');
  if (!want) return s;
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
  opts: { startMinute?: number } = {},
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
      s = landfallEdenSession(s, minute, log, built);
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
