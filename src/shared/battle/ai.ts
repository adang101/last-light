/**
 * Enemy decision making. Pure: looks at the state and returns the next step; the engine executes it.
 *
 *  - Motes and Skitters swarm the weakest / most exposed soldier and dash at whoever is nearest.
 *  - Wardens prefer shots from cover or from a flanking tile, stay close to their partner, and
 *    advance one cover-to-cover move at a time.
 *  - A fleeing Skitter runs from the squad and only shoots when cornered.
 * No randomness here: ties are broken by tile scan order and unit id.
 */
import { AI } from './constants';
import { computeShot, averageDamage } from './combat';
import {
  chebyshev,
  distSq,
  getCoverEdges,
  getCoverAgainst,
  inBounds,
  isWalkable,
  neighbors8,
} from './grid';
import { getReachableTiles } from './movement';
import { activeSoldiers, livingEnemies } from './units';
import type { BattleState, BattleUnit, Pos } from './types';

export type EnemyDecision =
  { kind: 'shoot'; targetId: string } | { kind: 'move'; to: Pos; dash: boolean } | { kind: 'hold' };

/** BFS step distance from `from` over walkable tiles (units ignored). Unreachable = Infinity. */
export function distanceField(state: BattleState, from: Pos): number[][] {
  const { grid } = state;
  const field = grid.tiles.map((row) => row.map(() => Infinity));
  const queue: Pos[] = [from];
  (field[from.y] as number[])[from.x] = 0;
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i] as Pos;
    const d = (field[cur.y] as number[])[cur.x] as number;
    for (const n of neighbors8(grid, cur)) {
      if (!inBounds(grid, n) || !isWalkable(grid, n)) continue;
      if ((field[n.y] as number[])[n.x] !== Infinity) continue;
      (field[n.y] as number[])[n.x] = d + 1;
      queue.push(n);
    }
  }
  return field;
}

function coverBonus(state: BattleState, pos: Pos, full: number, half: number): number {
  const edges = Object.values(getCoverEdges(state.grid, pos));
  if (edges.includes('full')) return full;
  if (edges.includes('half')) return half;
  return 0;
}

function partnerDistance(state: BattleState, unit: BattleUnit, pos: Pos): number {
  let best = 0;
  let found = false;
  for (const other of livingEnemies(state)) {
    if (other.id === unit.id || other.defId !== 'warden' || other.podId !== unit.podId) continue;
    const d = chebyshev(pos, other.pos);
    if (!found || d < best) best = d;
    found = true;
  }
  return best;
}

function targetPriority(unit: BattleUnit, target: BattleUnit, flanked: boolean): number {
  let p = (target.maxHp - target.hp) * AI.weakPerMissingHp;
  if (target.hp <= averageDamage(unit)) p += AI.killBonus;
  if (flanked) p += AI.flankedBonus;
  return p;
}

interface ShotOption {
  tile: Pos;
  targetId: string;
  score: number;
}

function bestShot(
  state: BattleState,
  unit: BattleUnit,
  tiles: Pos[],
  soldiers: BattleUnit[],
): ShotOption | null {
  let best: ShotOption | null = null;
  for (const tile of tiles) {
    for (const s of soldiers) {
      const p = computeShot(state, unit, s, tile);
      if (!p.visible) continue;
      let score = p.hit + targetPriority(unit, s, p.flanked);
      if (unit.defId === 'warden') {
        const cover = getCoverAgainst(state.grid, tile, s.pos).level;
        score += cover === 'full' ? AI.wardenFullCover : cover === 'half' ? AI.wardenHalfCover : 0;
        if (p.flanked) score += AI.wardenFlank;
        score -= AI.wardenPartnerPerTile * partnerDistance(state, unit, tile);
      }
      if (!best || score > best.score) best = { tile, targetId: s.id, score };
    }
  }
  return best;
}

/** Tile maximising distance from every threat (squared, integer). Null if nothing beats staying. */
export function pickFleeTile(
  state: BattleState,
  unit: BattleUnit,
  threats: BattleUnit[],
  ap: number,
): { to: Pos; dash: boolean } | null {
  if (threats.length === 0) return null;
  const safety = (p: Pos) => Math.min(...threats.map((t) => distSq(p, t.pos)));
  let best: { to: Pos; dash: boolean } | null = null;
  let bestScore = safety(unit.pos);
  for (const t of getReachableTiles(state, unit.id, ap)) {
    const s = safety(t);
    if (s > bestScore) {
      bestScore = s;
      best = { to: { x: t.x, y: t.y }, dash: t.apCost === 2 };
    }
  }
  return best;
}

export function decideEnemy(state: BattleState, unit: BattleUnit): EnemyDecision {
  const soldiers = activeSoldiers(state);
  if (soldiers.length === 0 || unit.ap <= 0) return { kind: 'hold' };

  if (unit.fleeing) {
    const flee = pickFleeTile(state, unit, soldiers, unit.ap);
    if (flee) return { kind: 'move', ...flee };
    const cornered = bestShot(state, unit, [unit.pos], soldiers);
    return cornered ? { kind: 'shoot', targetId: cornered.targetId } : { kind: 'hold' };
  }

  // 1. Best shot, standing still or after one move (needs 2 AP).
  const reach1 = getReachableTiles(state, unit.id, 1);
  const shotTiles: Pos[] = [unit.pos];
  if (unit.ap >= 2) shotTiles.push(...reach1.map((t) => ({ x: t.x, y: t.y })));
  const shot = bestShot(state, unit, shotTiles, soldiers);
  if (shot) {
    if (shot.tile.x === unit.pos.x && shot.tile.y === unit.pos.y)
      return { kind: 'shoot', targetId: shot.targetId };
    return { kind: 'move', to: shot.tile, dash: false };
  }

  // 2. No shot: advance. Swarmers dash; Wardens hop one move at a time between cover.
  const fields = soldiers.map((s) => distanceField(state, s.pos));
  const nearest = (p: Pos) => Math.min(...fields.map((f) => (f[p.y] as number[])[p.x] as number));
  const isWarden = unit.defId === 'warden';
  const score = (p: Pos) => {
    let v = -AI.advancePerTile * nearest(p);
    if (isWarden) {
      v += coverBonus(state, p, AI.advanceFullCover, AI.advanceHalfCover);
      v -= AI.wardenPartnerPerTile * partnerDistance(state, unit, p);
    }
    return v;
  };
  const candidates = getReachableTiles(state, unit.id, isWarden ? 1 : unit.ap);
  let best: { to: Pos; dash: boolean } | null = null;
  let bestScore = score(unit.pos);
  for (const t of candidates) {
    const s = score(t);
    if (s > bestScore) {
      bestScore = s;
      best = { to: { x: t.x, y: t.y }, dash: t.apCost === 2 };
    }
  }
  return best ? { kind: 'move', ...best } : { kind: 'hold' };
}
