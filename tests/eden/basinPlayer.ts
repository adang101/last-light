/**
 * The M4f scripted basin player: an Act II colony (`actTwoStart`) that takes the basin. Three short sessions a day:
 * it runs the ship as the M2f new player does, keeps its Landfall Base as the M3b3 Landfall player does, and in between
 * works toward one thing: a settlement in Silverrun joined to the base by road, with people and a Farm and Mine of its
 * own. It uses only the public colony API and tries every move on `applyAction`, so it can do nothing the rules refuse.
 */
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyAction, ColonyState, EdenHex, Settlement } from '../../src/shared/colony/types';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../../src/shared/eden/hex';
import { hasRoad, linkedGroups } from '../../src/shared/eden/roads';
import {
  aegisZoneKeys,
  edenIndex,
  heldKeys,
  housingOf,
  settlementPops,
} from '../../src/shared/eden/rules';
import { Rng } from '../../src/shared/rng';
import { actTwoStart } from '../campaign/actTwoStart';
import { newLog } from '../colony/idlePlayer';
import type { PlayerLog } from '../colony/idlePlayer';
import { NEW_PLAYER_OFFSETS, SAMPLE_STEP, newPlayerSession } from '../colony/newPlayer';
import { landfallEdenSession } from './landfallPlayer';

/** Colonists sent to the new settlement. */
const SETTLERS = 8;
/** Soldiers posted there: the Aegis hits the weakest land first, and a new settlement is all edge. */
const GARRISON = 4;

export interface BasinRun {
  start: ColonyState;
  state: ColonyState;
  log: PlayerLog;
  /** Minutes (sampled every 5) any settlement, or the ship, was Hungry. */
  minutesHungry: number;
  minutesShipHungry: number;
  /** The minute the Silverrun settlement was founded, and the first minute a road joined it to the base. */
  foundedAt: number | null;
  linkedAt: number | null;
  startHeld: number;
  endHeld: number;
}

const basinOf = (s: ColonyState): Settlement | undefined => {
  const index = edenIndex(s.eden);
  return s.eden.settlements.find((x) => index.get(hexKey(x.q, x.r))?.region === 'silverrun_basin');
};

export const isLinked = (s: ColonyState): boolean => {
  const basin = basinOf(s);
  const base = s.eden.settlements[0];
  if (!basin || !base) return false;
  return linkedGroups(s.eden).some((g) => g.includes(basin) && g.includes(base));
};

function act(s: ColonyState, action: ColonyAction, minute: number, log: PlayerLog): ColonyState {
  const r = applyAction(s, action, minute);
  log.events.push(...r.events);
  if (!r.ok) log.failures.push({ minute, action: action.type, error: r.error as string });
  return r.state;
}

const allowed = (s: ColonyState, action: ColonyAction, minute: number): boolean =>
  applyAction(s, action, minute).ok;

/**
 * The shortest line of hexes from `from` to `to` (both left out), over ground a road can be laid on, counting hexes
 * that already have a Road as free.
 */
function line(s: ColonyState, from: string, to: string): string[] {
  const index = edenIndex(s.eden);
  const zone = aegisZoneKeys(s.eden.hexes);
  // A settlement's centre counts as road already; a Road can run beside whatever else stands on a hex.
  const centres = new Set(s.eden.settlements.map((x) => hexKey(x.q, x.r)));
  const open = (h: EdenHex): boolean =>
    h.feature === undefined &&
    h.terrain !== 'ash' &&
    !zone.has(hexKey(h.q, h.r)) &&
    !centres.has(hexKey(h.q, h.r));
  const best = new Map<string, { cost: number; path: string[] }>([[from, { cost: 0, path: [] }]]);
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

/** The next Road along the line from the base: whichever settlement can lay it (each builds on its land and edge). */
function road(s: ColonyState, to: string, minute: number, log: PlayerLog): ColonyState {
  const base = s.eden.settlements[0]!;
  const index = edenIndex(s.eden);
  for (const hex of line(s, hexKey(base.q, base.r), to)) {
    if (hasRoad(index.get(hex)!)) continue;
    for (const x of s.eden.settlements) {
      const a = { type: 'improve', settlementId: x.id, hex, improvement: 'road' } as const;
      if (!x.job && allowed(s, a, minute)) return act(s, a, minute, log);
    }
  }
  return s;
}

/** Soldiers posted at the new settlement: idle hands of the roster first, then new recruits. */
function garrison(s: ColonyState, id: string, minute: number, log: PlayerLog): ColonyState {
  const posted = () => s.colonists.filter((c) => c.soldier?.stationedAt === id).length;
  const free = s.colonists.filter(
    (c) =>
      c.settlementId === null &&
      !s.eden.shuttle.down.includes(c.id) &&
      !c.building &&
      (c.soldier === undefined
        ? c.roomId === null
        : c.soldier.active && c.soldier.missionId === null && !c.soldier.stationedAt),
  );
  for (const c of free) {
    if (posted() >= GARRISON) break;
    if (!c.soldier) {
      const enlist = { type: 'enlist', colonistId: c.id, classId: 'rifleman' } as const;
      if (!allowed(s, enlist, minute)) continue;
      s = act(s, enlist, minute, log);
    }
    const station: ColonyAction = { type: 'station', settlementId: id, soldierIds: [c.id] };
    if (allowed(s, station, minute)) s = act(s, station, minute, log);
  }
  return s;
}

/** Where to settle: a seen river flat of the basin if the rules take one, else any seen basin hex. */
function foundingHex(s: ColonyState, minute: number): EdenHex | undefined {
  return s.eden.hexes
    .filter((h) => h.region === 'silverrun_basin' && h.revealed)
    .sort(
      (a, b) =>
        // Somewhere that feeds itself first: a river flat or forest, then the nearest.
        Number(b.terrain !== 'canyon') - Number(a.terrain !== 'canyon') ||
        hexDistance(a, { q: 0, r: 0 }) - hexDistance(b, { q: 0, r: 0 }) ||
        a.q - b.q ||
        a.r - b.r,
    )
    .find((h) => allowed(s, { type: 'found', q: h.q, r: h.r }, minute));
}

function basinSession(s: ColonyState, minute: number, log: PlayerLog): ColonyState {
  for (const a of s.aegis.attacks) {
    if (a.status === 'warning') {
      s = act(s, { type: 'respond', attackId: a.id, response: 'auto' }, minute, log);
    }
  }
  let basin = basinOf(s);
  if (!basin) {
    const at = foundingHex(s, minute);
    if (at) {
      s = act(s, { type: 'found', q: at.q, r: at.r }, minute, log);
      basin = basinOf(s);
    } else {
      // Road toward the basin's nearest open ground: the fog lifts ahead of it.
      const near = s.eden.hexes
        .filter((h) => h.region === 'silverrun_basin' && h.feature === undefined)
        .sort(
          (a, b) =>
            hexDistance(a, { q: 0, r: 0 }) - hexDistance(b, { q: 0, r: 0 }) ||
            a.q - b.q ||
            a.r - b.r,
        )[0]!;
      return road(s, hexKey(near.q, near.r), minute, log);
    }
  }
  if (!basin) return s;

  s = garrison(s, basin.id, minute, log);
  basin = basinOf(s)!;
  // Settlers: eight, then more for each new crew.
  const pops = settlementPops(s.colonists);
  const landed = pops.get(basin.id) ?? 0;
  const queued = s.eden.shuttle.down.filter((id) => s.eden.shuttle.bound[id] === basin.id).length;
  const want = Math.min(SETTLERS, housingOf(s.eden, basin)) - landed - queued;
  if (want > 0) {
    const ids = s.colonists
      .filter(
        (c) =>
          c.settlementId === null &&
          !s.eden.shuttle.down.includes(c.id) &&
          !c.building &&
          !c.soldier?.active &&
          s.eden.shuttle.pilot !== c.id,
      )
      .sort((a, b) => Number(b.roomId === null) - Number(a.roomId === null))
      .slice(0, want)
      .map((c) => c.id);
    if (ids.length > 0) {
      s = act(s, { type: 'sendDown', colonistIds: ids, settlementId: basin.id }, minute, log);
    }
  }

  if (!isLinked(s)) {
    const centre = basinOf(s)!;
    s = road(s, hexKey(centre.q, centre.r), minute, log);
  }

  // Its own fields.
  const home = basinOf(s)!;
  if (!home.job && (settlementPops(s.colonists).get(home.id) ?? 0) >= 2) {
    const index = edenIndex(s.eden);
    const have = (id: string): number =>
      home.held.filter((k) => index.get(k)?.improvement === id).length;
    for (const improvement of ['farm', 'mine'] as const) {
      if (have(improvement) > 0) continue;
      const hex = [...heldKeys({ settlements: [home] })].find((h) =>
        allowed(s, { type: 'improve', settlementId: home.id, hex: h, improvement }, minute),
      );
      if (hex !== undefined) {
        s = act(s, { type: 'improve', settlementId: home.id, hex, improvement }, minute, log);
        break;
      }
    }
  }
  return s;
}

/** Play `days` days from the Act II start, then on to the next morning. */
export function runBasin(seed: number, days: number): BasinRun {
  const start = actTwoStart(seed);
  let s = start;
  const log = newLog();
  const rng = new Rng(seed * 7919 + 29);
  let minutesHungry = 0;
  let minutesShipHungry = 0;
  let foundedAt: number | null = null;
  let linkedAt: number | null = null;

  const advance = (to: number): void => {
    while (s.minute < to) {
      const step = simulate(s, Math.min(to, s.minute + SAMPLE_STEP));
      s = step.state;
      log.events.push(...step.events);
      if (s.eden.settlements.some((x) => x.hungry)) minutesHungry += SAMPLE_STEP;
      if (s.hungry) minutesShipHungry += SAMPLE_STEP;
      if (linkedAt === null && isLinked(s)) linkedAt = s.minute;
    }
  };

  // A visit where Act I left off, then three a day for `days` days.
  const end = start.minute + days * 1440;
  const sessions = [start.minute];
  for (let d = Math.floor(start.minute / 1440); d * 1440 < end; d++) {
    for (const offset of NEW_PLAYER_OFFSETS) {
      const minute = d * 1440 + offset;
      if (minute > start.minute + 60 && minute < end) sessions.push(minute);
    }
  }
  for (const minute of sessions) {
    advance(minute);
    s = act(s, { type: 'collectAll' }, minute, log);
    s = basinSession(s, minute, log);
    if (foundedAt === null && basinOf(s)) foundedAt = minute;
    s = landfallEdenSession(s, minute, log, []);
    s = newPlayerSession(s, minute, log, rng);
    advance(s.minute);
  }
  advance(end);
  return {
    start,
    state: s,
    log,
    minutesHungry,
    minutesShipHungry,
    foundedAt,
    linkedAt,
    startHeld: heldKeys(start.eden).size,
    endHeld: heldKeys(s.eden).size,
  };
}
