/**
 * What a bot is allowed to know (the same as a player): explored terrain, enemies of pods the squad
 * has revealed, and nothing about sleeping pods it has not found. Also the exploration target logic.
 */
import { isExplored, isWalkable, neighbors8 } from '../../src/shared/battle';
import type { BattleState, BattleUnit, Pos } from '../../src/shared/battle';

/** Living enemies the squad knows about (their pod was revealed). */
export function knownEnemies(state: BattleState): BattleUnit[] {
  const revealed = new Set(state.pods.filter((p) => p.revealed).map((p) => p.id));
  return state.units.filter(
    (u) => u.team === 'enemy' && u.status !== 'dead' && !!u.podId && revealed.has(u.podId),
  );
}

export function awakeEnemies(state: BattleState): BattleUnit[] {
  return knownEnemies(state).filter((e) => state.pods.find((p) => p.id === e.podId)?.active);
}

/** Tile the squad treats as passable: explored walkable ground, or unexplored (unknown) ground. */
function passable(state: BattleState, p: Pos): boolean {
  if (p.x < 0 || p.y < 0 || p.x >= state.grid.width || p.y >= state.grid.height) return false;
  return !isExplored(state, p.x, p.y) || isWalkable(state.grid, p);
}

/**
 * BFS distance field from a set of goal tiles over known-or-unknown passable tiles, stepping as `stepNeighbors` does
 * (no corner cutting, same order). Written out over a passability table: the bots spend most of a battle here.
 */
const fields = new WeakMap<BattleState, Map<string, number[][]>>();

export function fieldFrom(state: BattleState, goals: Pos[]): number[][] {
  let kept = fields.get(state);
  if (!kept) fields.set(state, (kept = new Map()));
  const key = goals.map((g) => g.y * state.grid.width + g.x).join();
  let field = kept.get(key);
  if (!field) kept.set(key, (field = spread(state, goals)));
  return field;
}

function spread(state: BattleState, goals: Pos[]): number[][] {
  const { width, height } = state.grid;
  const field: number[][] = Array.from({ length: height }, () =>
    new Array<number>(width).fill(Infinity),
  );
  const open = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (passable(state, { x, y })) open[y * width + x] = 1;
  }
  const passes = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && open[y * width + x] === 1;
  const queue: Pos[] = [];
  for (const g of goals) {
    (field[g.y] as number[])[g.x] = 0;
    queue.push(g);
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i] as Pos;
    const d = (field[cur.y] as number[])[cur.x] as number;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const x = cur.x + dx;
        const y = cur.y + dy;
        if (!passes(x, y)) continue;
        if (dx !== 0 && dy !== 0 && (!passes(x, cur.y) || !passes(cur.x, y))) continue;
        if ((field[y] as number[])[x] !== Infinity) continue;
        (field[y] as number[])[x] = d + 1;
        queue.push({ x, y });
      }
    }
  }
  return field;
}

/**
 * Distance-to-frontier field: 0 on every explored walkable tile that borders unexplored ground,
 * growing outward over explored ground. Walking down it leads to the nearest unexplored area.
 */
export function frontierField(state: BattleState): number[][] {
  const goals: Pos[] = [];
  for (let y = 0; y < state.grid.height; y++) {
    for (let x = 0; x < state.grid.width; x++) {
      if (!isExplored(state, x, y) || !isWalkable(state.grid, { x, y })) continue;
      if (neighbors8(state.grid, { x, y }).some((n) => !isExplored(state, n.x, n.y)))
        goals.push({ x, y });
    }
  }
  return fieldFrom(state, goals);
}

/**
 * Distance field toward ONE frontier tile for the whole squad: the frontier tile nearest the squad's
 * middle soldier. Keeps the squad heading the same way instead of fanning out.
 */
export function squadFrontierField(state: BattleState): number[][] {
  const soldiers = state.units.filter((u) => u.team === 'player' && u.status === 'active');
  const field = frontierField(state);
  if (soldiers.length === 0) return field;
  const cx = soldiers.reduce((n, s) => n + s.pos.x, 0) / soldiers.length;
  const cy = soldiers.reduce((n, s) => n + s.pos.y, 0) / soldiers.length;
  const middle = soldiers.reduce((a, b) =>
    Math.hypot(a.pos.x - cx, a.pos.y - cy) <= Math.hypot(b.pos.x - cx, b.pos.y - cy) ? a : b,
  );
  // Frontier tile with the smallest distance-to-frontier from the middle soldier = the nearest one.
  const fromMiddle = fieldFrom(state, [middle.pos]);
  let best: Pos | null = null;
  let bestD = Infinity;
  for (let y = 0; y < state.grid.height; y++) {
    for (let x = 0; x < state.grid.width; x++) {
      if ((field[y] as number[])[x] !== 0) continue;
      const d = (fromMiddle[y] as number[])[x] as number;
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  return best ? fieldFrom(state, [best]) : field;
}
