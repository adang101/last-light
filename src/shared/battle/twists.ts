/**
 * What a call's twist does to the battle fought by hand (M4k), beyond the garrison it brings (its pods are the call's):
 * a second wave on its turn, the squad landing in two groups, no dropship to walk back to, hard light and the pylon that
 * feeds it, and a clock. Pure, applied to a fresh battle by the mission builder: the same call gives the same battle.
 */
import { refreshKnowledge } from './engine';
import { markExploredFrom } from './explore';
import { chebyshev, isWalkable, stepNeighbors } from './grid';
import { getReachableTiles } from './movement';
import { activeSoldiers, unitAt } from './units';
import type { BattleState, BattleUnit, Pos } from './types';

const key = (p: Pos): string => `${p.x},${p.y}`;

/** Walkable tiles from `from`, nearest by steps first, with each tile's steps. */
function walk(state: BattleState, from: Pos): { at: Pos; d: number }[] {
  const seen = new Set<string>([key(from)]);
  const out = [{ at: from, d: 0 }];
  for (let i = 0; i < out.length; i++) {
    const { at, d } = out[i]!;
    for (const p of stepNeighbors(state.grid, at, (q) => isWalkable(state.grid, q))) {
      if (seen.has(key(p))) continue;
      seen.add(key(p));
      out.push({ at: p, d: d + 1 });
    }
  }
  return out;
}

const soldiersOf = (state: BattleState): BattleUnit[] =>
  state.units.filter((u) => u.team === 'player' && u.classId !== null);

const enemyGap = (state: BattleState, p: Pos): number =>
  Math.min(
    Infinity,
    ...state.units.filter((u) => u.team === 'enemy').map((e) => chebyshev(e.pos, p)),
  );

/** Tiles the second group may land within, by the walk from the first. */
export const SCATTER_WALK: readonly [number, number] = [12, 22];
/** No closer than this to an enemy. */
const SCATTER_CLEAR = 9;

/** The squad lands in two groups: every other soldier comes down some way off, out of the guards' sight. */
export function applyScattered(state: BattleState): void {
  const soldiers = soldiersOf(state);
  const start = soldiers[0]?.pos;
  if (!start || soldiers.length < 2) return;
  const open = walk(state, start).filter((t) => !unitAt(state, t.at));
  const roomy = (p: Pos): boolean => stepNeighbors(state.grid, p).length === 8;
  const far = open.filter(
    (t) =>
      t.d >= SCATTER_WALK[0] && t.d <= SCATTER_WALK[1] && enemyGap(state, t.at) >= SCATTER_CLEAR,
  );
  const first = far.find((t) => roomy(t.at)) ?? far[0];
  if (!first) return;
  const free = new Set(
    open.filter((t) => enemyGap(state, t.at) >= SCATTER_CLEAR).map((t) => key(t.at)),
  );
  const near = walk(state, first.at).filter((t) => free.has(key(t.at)));
  const second = soldiers.filter((_, i) => i % 2 === 1);
  second.forEach((u, i) => {
    const spot = near[i * 2]?.at ?? near[i]?.at;
    if (spot && !unitAt(state, spot)) u.pos = { ...spot };
  });
  for (const u of second) markExploredFrom(state, u.pos, 0);
  refreshKnowledge(state);
}

/** The extraction tiles move to the edge of the map farthest from the landing: the squad walks out. */
export function applyWalkOut(state: BattleState): void {
  const zone = state.pois?.find((p) => p.tag === 'extraction');
  const start = soldiersOf(state)[0]?.pos;
  if (!zone || !start) return;
  const { width, height } = state.grid;
  const reach = walk(state, start);
  const edge = reach.filter(
    (t) => Math.min(t.at.x, t.at.y, width - 1 - t.at.x, height - 1 - t.at.y) <= 2,
  );
  const goal = edge[edge.length - 1]; // the longest walk of them
  if (!goal) return;
  const area = walk(state, goal.at)
    .slice(0, 9)
    .map((t) => ({ ...t.at }));
  zone.pos = { ...goal.at };
  zone.area = area;
}

/**
 * Hard light: every guard carries a shield until the pylon is broken. The pylon stands a fair walk in, on the side of
 * the guards, and breaking it takes one AP beside it.
 */
export function applyHardLight(state: BattleState, shield: number): void {
  const start = soldiersOf(state)[0]?.pos;
  if (!start) return;
  const reach = walk(state, start).filter((t) => !unitAt(state, t.at) && t.d >= 12);
  const enemies = state.units.filter((u) => u.team === 'enemy');
  if (enemies.length === 0) return;
  // Among the guards but not under them: the walkable tile nearest their middle that none stands within 3 of.
  const mid = {
    x: enemies.reduce((n, e) => n + e.pos.x, 0) / enemies.length,
    y: enemies.reduce((n, e) => n + e.pos.y, 0) / enemies.length,
  };
  const gap = (p: Pos): number => (p.x - mid.x) ** 2 + (p.y - mid.y) ** 2;
  const clear = reach.filter((t) => enemyGap(state, t.at) >= 3);
  const best = (clear.length > 0 ? clear : reach).sort(
    (a, b) => gap(a.at) - gap(b.at) || a.at.y - b.at.y || a.at.x - b.at.x,
  )[0];
  if (!best) return;
  const poi = {
    id: 'hardlight1',
    tag: 'pylon' as const,
    pos: { ...best.at },
    area: [{ ...best.at }],
    labelKey: 'call.poi.hard_light',
  };
  state.pois = [...(state.pois ?? []), poi];
  for (const u of enemies) {
    u.shield += shield;
    u.maxShield += shield;
  }
  state.hardLight = { poiId: poi.id, shield };
}

/** A second wave: enemies drop at the far edge on `turn`. */
export function applyWave(state: BattleState, turn: number, units: readonly string[]): void {
  const start = soldiersOf(state)[0]?.pos;
  if (!start || units.length === 0) return;
  const { width, height } = state.grid;
  const reach = walk(state, start);
  const spawns: Pos[] = [];
  // Far edge first, spread out, never where somebody already stands.
  for (let i = reach.length - 1; i >= 0 && spawns.length < units.length + 3; i--) {
    const p = reach[i]!.at;
    if (Math.min(p.x, p.y, width - 1 - p.x, height - 1 - p.y) > 2 || unitAt(state, p)) continue;
    if (spawns.every((q) => chebyshev(p, q) >= 2)) spawns.push({ ...p });
  }
  if (spawns.length === 0) return;
  state.wave = { turn, units: [...units], spawns, done: false };
}

/** A clock: the battle is lost when turn `turns` ends. */
export function applyClock(state: BattleState, turns: number): void {
  if (state.mission) state.mission.turnLimit = turns;
}

/** Every soldier can still move after the landing was rearranged (used by the builder's own check). */
export const squadCanMove = (state: BattleState): boolean =>
  activeSoldiers(state).every((u) => getReachableTiles(state, u.id, 1).length > 0);
