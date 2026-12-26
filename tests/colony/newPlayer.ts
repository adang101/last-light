/**
 * The M2f scripted players and the metrics they are judged by.
 *
 * `playNewPlayer` is a first-time player following the short tips: three short sessions a day (5 to 10
 * minutes each), collect all, auto-assign, build the obvious next room, and now and then a wrong or late
 * choice. It is deliberately worse than the idle player in idlePlayer.ts. `runPlayer` drives either
 * player for whole days and samples the colony every few minutes, so the gate and the balance report can
 * count hungry, blacked-out and striking minutes exactly. It uses only the public colony API.
 */
import { TRAY_HOURS } from '../../src/data/colony/balance';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { getRoomDef } from '../../src/data/colony/rooms';
import { applyAction, upgradeCost } from '../../src/shared/colony/actions';
import {
  bedCount,
  buildRuntime,
  fullRatePerHour,
  isStriking,
  storageCap,
} from '../../src/shared/colony/core';
import { pickBuilder } from '../../src/game/colony/buildPlan';
import { powerStatus } from '../../src/shared/colony/power';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState, Room, RoomTypeId } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { newLog, playSession as idleSession } from './idlePlayer';
import type { PlayerLog } from './idlePlayer';

export type PlayerKind = 'new' | 'idle';

/** Session offsets (minutes after the first session of a day): say 08:00, 13:00 and 19:30. */
export const NEW_PLAYER_OFFSETS = [0, 5 * 60, 11 * 60 + 30];
/** The idle player's sessions: 08:00, 13:00, 20:00 when the first one is at 08:00. */
export const IDLE_PLAYER_OFFSETS = [0, 5 * 60, 12 * 60];

/**
 * How one session of the new player reads the ship. Left out, it is what the older gates have always measured (with
 * `builderRules` below). The Act I and Act II players pass `AS_THE_APP_DOES`, so what they do never depends on which
 * test ran first.
 */
export interface SessionRules {
  /** Who builds: the colonist the Build button would pick (`pickBuilder`), who may be at a post. */
  appBuilder?: boolean;
  /** Beds are short only for the people who live aboard, as the game's own tip counts them: settlers have homes. */
  shipBeds?: boolean;
}

export const AS_THE_APP_DOES: SessionRules = { appBuilder: true, shipBeds: true };

/** Never a builder who lives on Eden or has enlisted. The older gates leave it off; `AS_THE_APP_DOES` replaces it. */
export const builderRules = { strict: false };

function freeBuilder(s: ColonyState, rules: SessionRules) {
  if (rules.appBuilder) {
    const id = pickBuilder(s);
    return s.colonists.find((c) => c.id === id);
  }
  return s.colonists.find(
    (c) =>
      c.roomId === null &&
      !c.building &&
      !c.locked &&
      !isStriking(c) &&
      (!builderRules.strict || (c.settlementId === null && !c.soldier?.active)),
  );
}

function freeSpot(s: ColonyState, cells: number): { layer: number; x: number } | null {
  for (let layer = 1; layer <= s.layersOpen; layer++) {
    for (let x = 0; x + cells <= AFT_COLUMNS; x++) {
      const clash = s.rooms.some((r) => r.layer === layer && x < r.x + r.cells && r.x < x + cells);
      if (!clash) return { layer, x };
    }
  }
  return null;
}

function act(
  s: ColonyState,
  action: ColonyAction,
  minute: number,
  log: PlayerLog,
): { state: ColonyState; ok: boolean } {
  const r = applyAction(s, action, minute);
  log.events.push(...r.events);
  if (!r.ok && r.error !== 'colony.error.nothing_to_collect') {
    log.failures.push({ minute, action: action.type, error: r.error as string });
  }
  return { state: r.state, ok: r.ok };
}

function tryBuild(
  s: ColonyState,
  type: RoomTypeId,
  cells: number,
  minute: number,
  log: PlayerLog,
  rules: SessionRules,
): ColonyState {
  const def = getRoomDef(type);
  cells = Math.max(def.minCells, Math.min(def.maxCells, cells));
  const spot = freeSpot(s, cells);
  const builder = freeBuilder(s, rules);
  if (!spot || !builder || s.resources.alloys < def.cost * cells) return s;
  const r = act(
    s,
    { type: 'build', roomType: type, layer: spot.layer, x: spot.x, cells, builderId: builder.id },
    minute,
    log,
  );
  if (r.ok) log.built.push({ minute, type, cost: def.cost * cells } as PlayerLog['built'][number]);
  return r.state;
}

/** Sessions in which the new player put the Quarters off (per run). */
const lateQuarters = new WeakMap<PlayerLog, number>();

const pending = (s: ColonyState, t: RoomTypeId): boolean =>
  s.rooms.some((r) => r.type === t && r.construction);
const count = (s: ColonyState, t: RoomTypeId): number => s.rooms.filter((r) => r.type === t).length;

/**
 * One session of the new player (the state is at `minute`). Returns the state after the session, which
 * lasts `minutes` (5 to 10) of game time. The rng makes the mistakes: about one session in five it
 * builds something it does not need yet, and one in six it forgets to build at all.
 */
export function newPlayerSession(
  state: ColonyState,
  minute: number,
  log: PlayerLog,
  rng: Rng,
  rules: SessionRules = {},
): ColonyState {
  const minutes = rng.int(5, 10);
  let s = act(state, { type: 'collectAll' }, minute, log).state;
  s = act(s, { type: 'autoAssign' }, minute, log).state;
  const power = powerStatus(s);
  const n = s.colonists.length;
  const sleepers = rules.shipBeds ? s.colonists.filter((c) => c.settlementId === null).length : n;

  // What the tips and the top bar point at, in the order a newcomer notices it.
  let want: RoomTypeId | null = null;
  let cells = 1;
  if (bedCount(s.rooms) < sleepers && !pending(s, 'quarters')) {
    want = 'quarters';
    cells = rng.chance(25) ? 2 : 1; // sometimes a bigger room than needed
  } else if (power.shutdown.length > 0 || power.demand >= power.supply) {
    if (!pending(s, 'reactor')) want = 'reactor';
  } else if ((s.hungry || s.resources.rations < n * 6) && !pending(s, 'hydroponics')) {
    want = 'hydroponics';
  } else if (count(s, 'mine_shaft') === 0) want = 'mine_shaft';
  else if (count(s, 'lab') === 0) want = 'lab';
  else if (count(s, 'mess_hall') === 0) {
    want = 'mess_hall';
    cells = 2;
  }

  // Nothing urgent and Alloys to spare: upgrade the first tier 1 production room it can afford, or dig.
  if (!want && s.resources.alloys >= 450) {
    for (const type of ['hydroponics', 'mine_shaft', 'lab'] as const) {
      const room = s.rooms.find((r) => r.type === type && r.tier === 1 && !r.construction);
      const builder = freeBuilder(s, rules);
      if (!room || !builder) continue;
      if (s.resources.alloys < upgradeCost(getRoomDef(type), room.cells) + 100) continue;
      s = act(s, { type: 'upgrade', roomId: room.id, builderId: builder.id }, minute, log).state;
      break;
    }
  }

  // Mistakes. The first tip points at the Quarters, so a newcomer may put that off for one session
  // but not two.
  const bedsShort = want === 'quarters';
  const lateBefore = lateQuarters.get(log) ?? 0;
  if (rng.chance(20)) {
    // A wrong choice: a Lab, Mine Shaft, Hydroponics or Storage Depot before it is needed.
    if (!bedsShort || lateBefore === 0) {
      if (bedsShort) lateQuarters.set(log, lateBefore + 1);
      want = rng.pick<RoomTypeId>(['lab', 'mine_shaft', 'hydroponics', 'storage_depot']);
      cells = 1;
    }
  } else if (rng.chance(17)) {
    // Forgot to build this time.
    if (!bedsShort || lateBefore === 0) {
      if (bedsShort) lateQuarters.set(log, lateBefore + 1);
      want = null;
    }
  }
  if (want) s = tryBuild(s, want, cells, minute, log, rules);

  // Stay for the session, then staff what finished and leave.
  s = act(s, { type: 'autoAssign' }, minute + minutes, log).state;
  return s;
}

export interface Sample {
  minute: number;
  rations: number;
  alloys: number;
  data: number;
  trayFill: number; // 0..1: tray contents over capacity (3 h of output) across producing rooms
  supply: number;
  demand: number;
  shut: number;
  beds: number;
  colonists: number;
  rooms: number;
  meanMorale: number;
  striking: number;
  hungry: boolean;
}

export function sample(s: ColonyState): Sample {
  const p = powerStatus(s);
  let tray = 0;
  let cap = 0;
  for (const rt of buildRuntime(s)) {
    if (!rt.def.produces || rt.def.produces.resource === 'power' || rt.room.construction) continue;
    const rate = fullRatePerHour(rt);
    if (rate <= 0) continue;
    tray += rt.room.tray;
    cap += rate * TRAY_HOURS;
  }
  return {
    minute: s.minute,
    rations: s.resources.rations,
    alloys: s.resources.alloys,
    data: s.resources.data,
    trayFill: cap > 0 ? tray / cap : 0,
    supply: Math.round(p.supply),
    demand: p.demand,
    shut: p.shutdown.length,
    beds: bedCount(s.rooms),
    colonists: s.colonists.length,
    rooms: s.rooms.filter((r: Room) => !r.construction).length,
    meanMorale: s.colonists.reduce((a, c) => a + c.morale, 0) / s.colonists.length,
    striking: s.colonists.filter(isStriking).length,
    hungry: s.hungry,
  };
}

export interface RunResult {
  kind: PlayerKind;
  seed: number;
  start: ColonyState;
  state: ColonyState;
  log: PlayerLog;
  /** Per session: the state after the player left, plus the Alloys spent in it. */
  sessions: (Sample & {
    index: number;
    day: number;
    /** Alloys in hand when the player arrived (after collecting) and Alloys spent in the session. */
    available: number;
    spent: number;
    /** Rooms built and upgrades started so far. */
    built: number;
    upgrades: number;
    storageFull: boolean;
  })[];
  /** Sampled every `SAMPLE_STEP` minutes over the whole run. */
  minutesHungry: number;
  minutesShut: number;
  minutesStriking: number;
  /** The longest unbroken hungry spell, and the longest stretch with any room shut down. */
  longestHungry: number;
  longestShut: number;
  longestStrike: number;
  minRations: number;
  firstQuartersMinute: number | null;
  /** Minutes after the first session until the first Quarters was built (null if never). */
  untilQuarters: number | null;
  endMinute: number;
}

export const SAMPLE_STEP = 5;
/** A stock within this many units of its cap counts as full (the colony eats 20 Rations an hour). */
const FULL_MARGIN = 20;

/**
 * Plays `days` days from `startMinute` and then on until the next morning's first session time
 * (so one day of play includes the night that follows its last session). The first session is the
 * first of the day's session times at or after `startMinute`'s time of day.
 */
export function runPlayer(
  kind: PlayerKind,
  seed: number,
  days: number,
  opts: {
    startMinute?: number;
    from?: ColonyState;
    /** Whether the player turns up for session `index` (0 to 2) of day `day`; default always. */
    attend?: (day: number, index: number) => boolean;
  } = {},
): RunResult {
  const startMinute = opts.startMinute ?? 0;
  const start = opts.from ?? createColony(seed, startMinute);
  let s = start;
  const log = newLog();
  const rng = new Rng(seed * 7919 + 13);
  const offsets = kind === 'new' ? NEW_PLAYER_OFFSETS : IDLE_PLAYER_OFFSETS;
  const sessions: RunResult['sessions'] = [];
  const track = { hungry: 0, shut: 0, strike: 0, lh: 0, ls: 0, lk: 0, ch: 0, cs: 0, ck: 0 };
  let minRations = s.resources.rations;
  const advance = (to: number): void => {
    while (s.minute < to) {
      s = simulate(s, Math.min(to, s.minute + SAMPLE_STEP)).state;
      const p = sample(s);
      minRations = Math.min(minRations, p.rations);
      const step = SAMPLE_STEP;
      for (const [flag, k, c, l] of [
        [p.hungry, 'hungry', 'ch', 'lh'],
        [p.shut > 0, 'shut', 'cs', 'ls'],
        [p.striking > 0, 'strike', 'ck', 'lk'],
      ] as const) {
        if (flag) {
          track[k] += step;
          track[c] += step;
          track[l] = Math.max(track[l], track[c]);
        } else track[c] = 0;
      }
    }
  };

  // The first session is at `startMinute` (the player opens the game for the first time); the others are
  // at the same offsets every day. After the last day the run goes on to the next morning's first session.
  let index = 0;
  let end = startMinute;
  for (let d = 0; d <= days; d++) {
    for (let oi = 0; oi < offsets.length; oi++) {
      const offset = offsets[oi] as number;
      const minute = startMinute + d * 1440 + offset;
      if (d === days) {
        advance(minute);
        end = minute;
        break;
      }
      advance(minute);
      if (opts.attend && !opts.attend(d, oi)) continue;
      const eventsBefore = log.events.length;
      const alloysBefore = s.resources.alloys;
      s = kind === 'new' ? newPlayerSession(s, minute, log, rng) : idleSession(s, minute, log);
      let collected = 0;
      for (const e of log.events.slice(eventsBefore)) {
        if (e.type === 'collected' && e.resource === 'alloys') collected += e.amount;
      }
      const spent = alloysBefore + collected - s.resources.alloys;
      advance(s.minute);
      sessions.push({
        ...sample(s),
        index: index++,
        day: d,
        available: spent + s.resources.alloys,
        spent,
        built: log.built.length,
        upgrades: log.upgrades.length,
        storageFull:
          s.resources.rations >= storageCap(s.rooms, 'rations') - FULL_MARGIN ||
          s.resources.alloys >= storageCap(s.rooms, 'alloys') - FULL_MARGIN,
      });
    }
  }
  const q = log.built.find((b) => b.type === 'quarters');
  return {
    kind,
    seed,
    start,
    state: s,
    log,
    sessions,
    minutesHungry: track.hungry,
    minutesShut: track.shut,
    minutesStriking: track.strike,
    longestHungry: track.lh,
    longestShut: track.ls,
    longestStrike: track.lk,
    minRations,
    firstQuartersMinute: q ? q.minute : null,
    untilQuarters: q ? q.minute - startMinute : null,
    endMinute: end,
  };
}
