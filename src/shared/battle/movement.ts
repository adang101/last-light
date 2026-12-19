/** Movement: Dijkstra over the 8-connected grid with diagonals costing 1.5 tiles. */
import { COST_DIAGONAL, COST_ORTHOGONAL, DASH_MULTIPLIER } from './constants';
import { inBounds, isBlockingTile, samePos } from './grid';
import { isOnBoard } from './units';
import { mobilityOf } from './modifiers';
import type { BattleState, BattleUnit, Pos, ReachableTile } from './types';

interface Node {
  cost: number;
  prev: number;
}

const key = (state: BattleState, p: Pos) => p.y * state.grid.width + p.x;

/**
 * Cost-limited search from the unit's tile. Cover objects and every living unit (allies included)
 * block movement, and diagonal steps may not cut the corner of a cover object. Costs are doubled
 * integers internally. Nodes are settled in (cost, tile index) order, so ties are broken by scan
 * order and results are deterministic. A binary heap keeps this fast on large maps.
 */
function search(state: BattleState, unit: BattleUnit, budget: number): Map<number, Node> {
  const { grid } = state;
  const W = grid.width;
  const size = W * grid.height;
  const blocked = new Uint8Array(size);
  for (const u of state.units) {
    if (isOnBoard(u) && u.id !== unit.id) blocked[u.pos.y * W + u.pos.x] = 1;
  }
  const walk = (x: number, y: number) => {
    const row = grid.tiles[y];
    const tile = row ? row[x] : undefined;
    return tile !== undefined && !isBlockingTile(tile);
  };
  const costs = new Int32Array(size).fill(-1);
  const prevs = new Int32Array(size).fill(-1);
  const startKey = unit.pos.y * W + unit.pos.x;
  costs[startKey] = 0;
  // Heap entries: cost * SHIFT + index (index < SHIFT), so numeric order is (cost, index) order.
  const SHIFT = 1 << 14;
  const heap: number[] = [startKey];
  const push = (v: number) => {
    let i = heap.length;
    heap.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((heap[p] as number) <= v) break;
      heap[i] = heap[p] as number;
      i = p;
    }
    heap[i] = v;
  };
  const pop = (): number => {
    const top = heap[0] as number;
    const last = heap.pop() as number;
    if (heap.length > 0) {
      let i = 0;
      const n = heap.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && (heap[c + 1] as number) < (heap[c] as number)) c++;
        if ((heap[c] as number) >= last) break;
        heap[i] = heap[c] as number;
        i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const settled = new Uint8Array(size);
  const out = new Map<number, Node>();
  while (heap.length > 0) {
    const top = pop();
    const cur = top % SHIFT;
    const curCost = (top - cur) / SHIFT;
    if (settled[cur] || costs[cur] !== curCost) continue;
    settled[cur] = 1;
    out.set(cur, { cost: curCost, prev: prevs[cur] as number });
    const cx = cur % W;
    const cy = (cur - cx) / W;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= grid.height || !walk(nx, ny)) continue;
        const nk = ny * W + nx;
        if (blocked[nk] || settled[nk]) continue;
        const diagonal = dx !== 0 && dy !== 0;
        if (diagonal && (!walk(cx + dx, cy) || !walk(cx, cy + dy))) continue;
        const cost = curCost + (diagonal ? COST_DIAGONAL : COST_ORTHOGONAL);
        if (cost > budget) continue;
        const known = costs[nk] as number;
        if (known === -1 || cost < known) {
          costs[nk] = cost;
          prevs[nk] = cur;
          push(cost * SHIFT + nk);
        }
      }
    }
  }
  return out;
}

/** Movement budget in tiles for a given AP: 1 AP = mobility, 2+ AP (dash) = double. */
export function moveBudget(unit: BattleUnit, ap: number): number {
  if (ap < 1) return 0;
  return ap >= 2 ? mobilityOf(unit) * DASH_MULTIPLIER : mobilityOf(unit);
}

/**
 * Tiles the unit can reach spending `ap` (1 = normal move, 2 = dash). The unit's own tile is not
 * included. Each tile is tagged with the AP it costs (1 inside normal range, else 2).
 */
export function getReachableTiles(state: BattleState, unitId: string, ap: number): ReachableTile[] {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit || !isOnBoard(unit)) return [];
  const budget = moveBudget(unit, ap) * COST_ORTHOGONAL;
  const found = search(state, unit, budget);
  const normal = mobilityOf(unit) * COST_ORTHOGONAL;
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
  if (!unit || !isOnBoard(unit)) return null;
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
