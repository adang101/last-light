/** Movement: Dijkstra over the 8-connected grid with diagonals costing 1.5 tiles. */
import { COST_DIAGONAL, COST_ORTHOGONAL, DASH_MULTIPLIER } from './constants';
import { inBounds, isWalkable, samePos } from './grid';
import type { BattleState, BattleUnit, Pos, ReachableTile } from './types';

interface Node {
  cost: number;
  prev: number;
}

const key = (state: BattleState, p: Pos) => p.y * state.grid.width + p.x;

/**
 * Cost-limited search from the unit's tile. Cover objects and every living unit (allies included)
 * block movement, and diagonal steps may not cut the corner of a cover object. Costs are doubled
 * integers internally. Ties are broken by scan order, so results are deterministic.
 */
function search(state: BattleState, unit: BattleUnit, budget: number): Map<number, Node> {
  const { grid } = state;
  const blocked = new Set<number>();
  for (const u of state.units) {
    if (u.status !== 'dead' && u.id !== unit.id) blocked.add(key(state, u.pos));
  }
  const best = new Map<number, Node>();
  best.set(key(state, unit.pos), { cost: 0, prev: -1 });
  const open: number[] = [key(state, unit.pos)];
  while (open.length > 0) {
    // Pick lowest cost, then lowest index (tiny graph, a linear scan is fine).
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      const a = best.get(open[i] as number) as Node;
      const b = best.get(open[bi] as number) as Node;
      if (a.cost < b.cost || (a.cost === b.cost && (open[i] as number) < (open[bi] as number)))
        bi = i;
    }
    const cur = open.splice(bi, 1)[0] as number;
    const curNode = best.get(cur) as Node;
    const cx = cur % grid.width;
    const cy = Math.floor(cur / grid.width);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const np = { x: cx + dx, y: cy + dy };
        if (!inBounds(grid, np) || !isWalkable(grid, np)) continue;
        const nk = key(state, np);
        if (blocked.has(nk)) continue;
        const diagonal = dx !== 0 && dy !== 0;
        if (
          diagonal &&
          (!isWalkable(grid, { x: cx + dx, y: cy }) || !isWalkable(grid, { x: cx, y: cy + dy }))
        ) {
          continue;
        }
        const cost = curNode.cost + (diagonal ? COST_DIAGONAL : COST_ORTHOGONAL);
        if (cost > budget) continue;
        const known = best.get(nk);
        if (!known || cost < known.cost) {
          best.set(nk, { cost, prev: cur });
          if (!open.includes(nk)) open.push(nk);
        }
      }
    }
  }
  return best;
}

/** Movement budget in tiles for a given AP: 1 AP = mobility, 2+ AP (dash) = double. */
export function moveBudget(unit: BattleUnit, ap: number): number {
  if (ap < 1) return 0;
  return ap >= 2 ? unit.mobility * DASH_MULTIPLIER : unit.mobility;
}

/**
 * Tiles the unit can reach spending `ap` (1 = normal move, 2 = dash). The unit's own tile is not
 * included. Each tile is tagged with the AP it costs (1 inside normal range, else 2).
 */
export function getReachableTiles(state: BattleState, unitId: string, ap: number): ReachableTile[] {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || unit.status === 'dead') return [];
  const budget = moveBudget(unit, ap) * COST_ORTHOGONAL;
  const found = search(state, unit, budget);
  const normal = unit.mobility * COST_ORTHOGONAL;
  const out: ReachableTile[] = [];
  for (const [k, node] of found) {
    if (node.prev === -1) continue;
    out.push({
      x: k % state.grid.width,
      y: Math.floor(k / state.grid.width),
      cost: node.cost / COST_ORTHOGONAL,
      apCost: node.cost <= normal ? 1 : 2,
    });
  }
  return out.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Shortest path (excluding the start tile, including `to`) within `ap`'s range, or null. */
export function findPath(state: BattleState, unitId: string, to: Pos, ap: number): Pos[] | null {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || unit.status === 'dead') return null;
  const found = search(state, unit, moveBudget(unit, ap) * COST_ORTHOGONAL);
  const goal = key(state, to);
  if (!inBounds(state.grid, to) || !found.has(goal) || samePos(unit.pos, to)) return null;
  const path: Pos[] = [];
  for (let k = goal; k !== -1; k = (found.get(k) as Node).prev) {
    path.push({ x: k % state.grid.width, y: Math.floor(k / state.grid.width) });
  }
  path.pop(); // start tile
  return path.reverse();
}

/** AP cost of moving to `to` (1 or 2), or null if unreachable even with a dash. */
export function moveApCost(state: BattleState, unitId: string, to: Pos): 1 | 2 | null {
  const tile = getReachableTiles(state, unitId, 2).find((t) => t.x === to.x && t.y === to.y);
  return tile ? tile.apCost : null;
}
