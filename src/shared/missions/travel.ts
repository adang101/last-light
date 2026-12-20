import {
  DESCENT_MINUTES,
  DESCENT_PAD_FACTOR,
  ROAD_SPEEDUP,
  TERRAIN_TRAVEL_MINUTES,
} from '../../data/missions/balance';
import { shuttlePeriod } from '../kindlings/pilots';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../eden/hex';
import type { Axial } from '../eden/hex';
import { nearestSettlement, ownerOf } from '../eden/rules';
import type { HexIndex } from '../eden/rules';
import type { ColonyState, EdenHex } from '../colony/types';

/** Minutes to cross one hex: its terrain, divided by `ROAD_SPEEDUP` (rounded up) where a Road lies. */
export function hexTravelMinutes(h: Pick<EdenHex, 'terrain' | 'improvement'>): number {
  const base = TERRAIN_TRAVEL_MINUTES[h.terrain];
  return h.improvement === 'road' ? Math.ceil(base / ROAD_SPEEDUP) : base;
}

export interface GroundRoute {
  /** The hexes walked, `from` and `to` both included. */
  path: Axial[];
  /** Minutes to enter each hex of the path after the first (the hex left is free, the hex entered is paid). */
  costs: number[];
  /** The sum of `costs`. */
  minutes: number;
}

/**
 * The cheapest straight way from one hex to another: each step moves one hex closer to the target and takes the
 * neighbour that costs least (ties keep the fixed direction order). Integer arithmetic only, so every platform
 * agrees. The one implementation of the walk: the minutes the rules charge and the hexes the war table draws both
 * come from it.
 */
export function groundRoute(index: HexIndex, from: Axial, to: Axial): GroundRoute {
  const path: Axial[] = [{ q: from.q, r: from.r }];
  const costs: number[] = [];
  let cur = from;
  while (hexDistance(cur, to) > 0) {
    const d = hexDistance(cur, to);
    let best: { at: Axial; cost: number } | undefined;
    let fallback: Axial | undefined;
    for (const n of neighbours(cur)) {
      if (hexDistance(n, to) !== d - 1) continue;
      fallback ??= n;
      const h = index.get(hexKey(n.q, n.r));
      if (!h) continue;
      const cost = hexTravelMinutes(h);
      if (!best || cost < best.cost) best = { at: n, cost };
    }
    if (best) {
      costs.push(best.cost);
      cur = best.at;
    } else {
      // Off the map (cannot happen on a generated region): cross it at flats speed.
      costs.push(TERRAIN_TRAVEL_MINUTES.flats);
      cur = fallback as Axial;
    }
    path.push({ q: cur.q, r: cur.r });
  }
  return { path, costs, minutes: costs.reduce((n, c) => n + c, 0) };
}

/** Ground minutes from one hex to another along `groundRoute`. */
export function groundMinutes(index: HexIndex, from: Axial, to: Axial): number {
  return groundRoute(index, from, to).minutes;
}

export interface Departure {
  /** The settlement the squad leaves from and returns to; null: the landing hex (by the shuttle). */
  originId: string | null;
  /** The hex the dropship sets the squad down on. */
  origin: Axial;
  /** The server minute the squad leaves the ship (the next shuttle run when there is no settlement). */
  departAt: number;
  /** Dropship leg each way, in minutes. */
  descent: number;
  /** Ground minutes from `origin` to the target. */
  ground: number;
}

/**
 * Where a squad departs from (bible: "from the Landing Pad or settlement nearest the target; with none, they fly
 * down on the shuttle"). The candidates are every Landing Pad (the dropship leg halved) and every settlement centre;
 * the one with the least time to the target wins, ties to the earlier in that order (settlements, then pads).
 * With no settlement the squad takes the next shuttle run and lands on the landing hex.
 */
export function departureFor(
  s: Pick<ColonyState, 'eden' | 'colonists' | 'minute'>,
  target: Axial,
  minute: number,
): Departure {
  const eden = s.eden;
  const index: HexIndex = new Map(eden.hexes.map((h) => [hexKey(h.q, h.r), h]));
  const descent = DESCENT_MINUTES;
  const padDescent = Math.ceil(DESCENT_MINUTES * DESCENT_PAD_FACTOR);
  const candidates: { at: Axial; originId: string | null; descent: number }[] = [];
  for (const st of eden.settlements) candidates.push({ at: st, originId: st.id, descent });
  for (const h of eden.hexes) {
    if (h.improvement !== 'landing_pad') continue;
    const owner = ownerOf(eden, h.q, h.r) ?? nearestSettlement(eden, h.q, h.r);
    if (owner) candidates.push({ at: h, originId: owner.id, descent: padDescent });
  }
  if (candidates.length === 0) {
    const landing = parseHexKey(eden.landing) ?? { q: 0, r: 0 };
    const period = shuttlePeriod(s);
    const next = Math.ceil(minute / period) * period;
    return {
      originId: null,
      origin: landing,
      departAt: next,
      descent,
      ground: groundMinutes(index, landing, target),
    };
  }
  let best: Departure | undefined;
  for (const c of candidates) {
    const ground = groundMinutes(index, c.at, target);
    if (!best || c.descent + ground < best.descent + best.ground) {
      best = {
        originId: c.originId,
        origin: { q: c.at.q, r: c.at.r },
        departAt: minute,
        descent: c.descent,
        ground,
      };
    }
  }
  return best as Departure;
}
