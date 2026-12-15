/**
 * Where a mission's squad is on the war table (pure). The shared rules know only minutes (`departAt`, `arriveAt`,
 * `returnAt`); this turns them into positions: the dropship leg down, the walk along the route, the stay at the target,
 * the walk home and the dropship leg up. `groundPath` repeats the rules' own stepping (`groundMinutes`) but keeps the
 * hexes, and a test checks the two agree. Positions are table pixels (`hexToScreen`).
 */
import { DESCENT_MINUTES, DESCENT_PAD_FACTOR } from '../../data/missions/balance';
import type { ColonyState, Mission } from '../../shared/colony';
import { hexTravelMinutes } from '../../shared/colony';
import {
  HEX_DIRECTIONS,
  hexDistance,
  hexKey,
  neighbours,
  parseHexKey,
} from '../../shared/eden/hex';
import type { Axial } from '../../shared/eden/hex';
import { edenIndex } from '../../shared/eden/rules';
import type { HexIndex } from '../../shared/eden/rules';
import { hexToScreen } from '../eden/art';

/** The hexes a squad walks from `from` to `to`, both included: the rules' cheapest straight way (ties keep direction order). */
export function groundPath(index: HexIndex, from: Axial, to: Axial): Axial[] {
  const path: Axial[] = [{ q: from.q, r: from.r }];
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
    cur = best ? best.at : (fallback as Axial);
    path.push({ q: cur.q, r: cur.r });
  }
  return path;
}

/** The direction (0..5, `HEX_DIRECTIONS`) from a hex to an adjacent one, or -1. */
export function dirBetween(a: Axial, b: Axial): number {
  return HEX_DIRECTIONS.findIndex((d) => a.q + d.q === b.q && a.r + d.r === b.r);
}

export interface MissionRoute {
  /** The hex the dropship sets the squad down on (the base, or the landing hex). */
  origin: Axial;
  target: Axial;
  path: Axial[];
  /** Minutes to enter each hex of the path after the first (what the rules charge). */
  costs: number[];
  /** The dropship leg each way, in minutes. */
  descent: number;
  /** Ground minutes each way as the mission's own times say. */
  ground: number;
}

/** The hex a mission departs from: its settlement's centre, or the landing hex when it flew from the ship. */
export function originHex(state: ColonyState, m: Pick<Mission, 'originId'>): Axial {
  const home = m.originId ? state.eden.settlements.find((s) => s.id === m.originId) : undefined;
  if (home) return { q: home.q, r: home.r };
  return parseHexKey(state.eden.landing) ?? { q: 0, r: 0 };
}

export function routeOf(state: ColonyState, m: Mission): MissionRoute {
  const index = edenIndex(state.eden);
  const origin = originHex(state, m);
  const target = parseHexKey(m.hex) ?? origin;
  const path = groundPath(index, origin, target);
  const costs = path.slice(1).map((p) => {
    const h = index.get(hexKey(p.q, p.r));
    return h ? hexTravelMinutes(h) : 1;
  });
  const pathGround = costs.reduce((n, c) => n + c, 0);
  const total = m.arriveAt - m.departAt;
  const minDescent = Math.ceil(DESCENT_MINUTES * DESCENT_PAD_FACTOR);
  const descent = Math.min(DESCENT_MINUTES, Math.max(minDescent, total - pathGround));
  return { origin, target, path, costs, descent, ground: Math.max(0, total - descent) };
}

/** The direction arms of a route over each hex of its path (towards the previous and the next hex). */
export function routeArms(route: MissionRoute): Map<string, number[]> {
  const out = new Map<string, number[]>();
  route.path.forEach((p, i) => {
    const arms: number[] = [];
    const prev = route.path[i - 1];
    const next = route.path[i + 1];
    if (prev) arms.push(dirBetween(p, prev));
    if (next) arms.push(dirBetween(p, next));
    out.set(
      hexKey(p.q, p.r),
      arms.filter((d) => d >= 0),
    );
  });
  return out;
}

export type PosePhase = 'staging' | 'drop' | 'march' | 'target' | 'march_back' | 'lift';

export interface Pose {
  phase: PosePhase;
  /** Progress through the phase, 0 to 1. */
  progress: number;
  /** The squad on the ground (table px), or null while it rides the dropship. */
  squad: { x: number; y: number } | null;
  /** The dropship (table px, already lifted off the ground by its height), with its alpha; null off the board. */
  ship: { x: number; y: number; alpha: number } | null;
}

/** Where a squad that stands still sits on its hex: beside the model (art.ts: MARKER). */
export const SQUAD_OFFSET = { x: 22, y: 10 } as const;
/** The dropship's ground point relative to the hex it lands on (beside the base, like the shuttle). */
export const SHIP_OFFSET = { x: -34, y: 16 } as const;
/** How high above its ground point the dropship starts or ends its leg (table px). */
export const SHIP_ALTITUDE = 190;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** A point along the path for a progress `f` of its total cost (table px). */
export function alongPath(route: MissionRoute, f: number): { x: number; y: number } {
  const total = route.costs.reduce((n, c) => n + c, 0);
  const pts = route.path.map((p) => hexToScreen(p.q, p.r));
  if (pts.length === 1 || total <= 0) return pts[0] ?? { x: 0, y: 0 };
  let at = clamp01(f) * total;
  for (let i = 0; i < route.costs.length; i++) {
    const c = route.costs[i]!;
    if (at <= c || i === route.costs.length - 1) {
      const k = c > 0 ? clamp01(at / c) : 1;
      const a = pts[i]!;
      const b = pts[i + 1]!;
      return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
    }
    at -= c;
  }
  return pts[pts.length - 1]!;
}

/**
 * Where the mission's squad and dropship are at a (fractional) server minute. The squad walks at the pace the rules
 * set (each hex takes what its terrain costs); the dropship leg is drawn as a descent onto the origin hex.
 */
export function poseOf(route: MissionRoute, m: Mission, minute: number): Pose {
  const origin = hexToScreen(route.origin.q, route.origin.r);
  const targetPos = hexToScreen(route.target.q, route.target.r);
  const standing = (p: { x: number; y: number }) => ({
    x: p.x + SQUAD_OFFSET.x,
    y: p.y + SQUAD_OFFSET.y,
  });
  const shipAt = (k: number, up: boolean) => {
    const h = up ? k : 1 - k;
    const alpha = up ? clamp01((1 - k) * 4) : clamp01(k * 4);
    return {
      x: origin.x + SHIP_OFFSET.x,
      y: origin.y + SHIP_OFFSET.y - h * SHIP_ALTITUDE,
      alpha,
    };
  };
  const dropEnd = m.departAt + route.descent;
  if (m.status === 'outbound') {
    if (minute < m.departAt) {
      return { phase: 'staging', progress: 0, squad: null, ship: null };
    }
    if (minute < dropEnd) {
      const k = clamp01((minute - m.departAt) / Math.max(1, route.descent));
      return { phase: 'drop', progress: k, squad: null, ship: shipAt(k, false) };
    }
    const k = clamp01((minute - dropEnd) / Math.max(1, m.arriveAt - dropEnd));
    return { phase: 'march', progress: k, squad: alongPath(route, k), ship: shipAt(1, false) };
  }
  if (m.status === 'returning' && m.returnAt !== null) {
    const startBack = m.returnAt - m.travelBack;
    const marchEnd = startBack + Math.max(0, m.travelBack - route.descent);
    if (minute < startBack) {
      return { phase: 'target', progress: 0, squad: standing(targetPos), ship: null };
    }
    if (minute < marchEnd) {
      const k = clamp01((minute - startBack) / Math.max(1, marchEnd - startBack));
      return { phase: 'march_back', progress: k, squad: alongPath(route, 1 - k), ship: null };
    }
    const k = clamp01((minute - marchEnd) / Math.max(1, route.descent));
    return { phase: 'lift', progress: k, squad: null, ship: shipAt(k, true) };
  }
  return { phase: 'target', progress: 1, squad: standing(targetPos), ship: null };
}
