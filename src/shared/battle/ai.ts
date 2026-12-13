/**
 * Enemy decision making. Pure: looks at the state and returns the next step; the engine executes it.
 *
 *  - Everyone focus-fires: wounded, exposed (no cover) and already-hit soldiers score highest.
 *  - Shots and advances are weighed against incoming soldier fire at the tile and against walking
 *    through overwatch lanes (Motes are expendable and care less); staying put is always allowed.
 *  - Motes and Skitters swarm and dash toward tiles that flank a soldier (or the nearest soldier).
 *  - Wardens prefer shots from cover or from a flanking tile, stay close to their partner, and
 *    advance one cover-to-cover move at a time.
 *  - A fleeing Skitter runs from the squad and only shoots when cornered.
 * No randomness here: ties are broken by tile scan order and unit id.
 */
import { AI, AI_SEARCH_RADIUS, GRAZE_DAMAGE_MULT } from './constants';
import { canSeeFrom, computeShot, averageDamage } from './combat';
import {
  chebyshev,
  distSq,
  getCoverEdges,
  getCoverAgainst,
  inBounds,
  isWalkable,
  lineTiles,
  tileAt,
  stepNeighbors,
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
    for (const n of stepNeighbors(grid, cur)) {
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

function targetPriority(
  unit: BattleUnit,
  target: BattleUnit,
  flanked: boolean,
  cover: 'none' | 'half' | 'full',
): number {
  let p = (target.maxHp - target.hp) * AI.weakPerMissingHp;
  if (target.hp <= averageDamage(unit)) p += AI.killBonus;
  if (flanked) p += AI.flankedBonus;
  if (cover === 'none') p += AI.exposedBonus;
  if (target.hitThisRound) p += AI.focusBonus;
  return p;
}

/** Expected soldier damage that could be aimed at this unit if it stood on `tile`. */
function incomingFire(state: BattleState, unit: BattleUnit, tile: Pos, soldiers: BattleUnit[]) {
  const proxy: BattleUnit = { ...unit, pos: tile };
  let total = 0;
  for (const s of soldiers) {
    const p = computeShot(state, s, proxy);
    if (!p.visible) continue;
    total +=
      ((p.hit + p.graze * GRAZE_DAMAGE_MULT) / 100) * averageDamage(s) * (1 + (0.5 * p.crit) / 100);
  }
  return total;
}

/** Penalty for walking from the unit's tile to `tile` through soldiers that are on overwatch. */
function overwatchRisk(state: BattleState, unit: BattleUnit, tile: Pos, soldiers: BattleUnit[]) {
  if (tile.x === unit.pos.x && tile.y === unit.pos.y) return 0;
  const path = lineTiles(unit.pos, tile).slice(1);
  const fade = Math.max(0.25, 1 - Math.max(0, state.turn - AI.overwatchFadeTurn) * 0.15);
  const scale = (unit.defId === 'mote' ? AI.moteOverwatchScale : 1) * fade;
  let risk = 0;
  for (const s of soldiers) {
    if (!s.overwatch || s.panicked || (s.ammo !== null && s.ammo <= 0)) continue;
    const seen = path.find((p) => canSeeFrom(state, s.pos, p));
    if (!seen) continue;
    const hit = computeShot(state, s, { ...unit, pos: seen }, s.pos, true).hit / 100;
    risk += AI.overwatchPenalty * hit * scale;
  }
  return risk;
}

function selfCover(state: BattleState, unit: BattleUnit, tile: Pos, target: Pos): number {
  const cover = getCoverAgainst(state.grid, tile, target).level;
  if (unit.defId === 'warden')
    return cover === 'full' ? AI.wardenFullCover : cover === 'half' ? AI.wardenHalfCover : 0;
  return cover === 'full' ? AI.selfFullCover : cover === 'half' ? AI.selfHalfCover : 0;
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
  smart: boolean,
): ShotOption | null {
  let best: ShotOption | null = null;
  for (const tile of tiles) {
    const moved = tile.x !== unit.pos.x || tile.y !== unit.pos.y;
    let positional = 0;
    if (smart) {
      positional -= AI.exposurePerDamage * incomingFire(state, unit, tile, soldiers);
      positional -= overwatchRisk(state, unit, tile, soldiers);
    }
    for (const s of soldiers) {
      const p = computeShot(state, unit, s, tile);
      if (!p.visible) continue;
      let score = p.hit + targetPriority(unit, s, p.flanked, p.cover) + positional;
      if (smart) score += selfCover(state, unit, tile, s.pos);
      if (unit.defId === 'warden') {
        if (p.flanked) score += AI.wardenFlank;
        score -= AI.wardenPartnerPerTile * partnerDistance(state, unit, tile);
      }
      // Prefer not to waste a move when the standing shot is as good.
      if (moved) score -= 2;
      if (!best || score > best.score) best = { tile, targetId: s.id, score };
    }
  }
  return best;
}

/** Multi-source BFS distance to the nearest of `goals` (units ignored). */
function distanceFromGoals(state: BattleState, goals: Pos[]): number[][] {
  const { grid } = state;
  const field = grid.tiles.map((row) => row.map(() => Infinity));
  const queue: Pos[] = [];
  for (const g of goals) {
    if (!isWalkable(grid, g) || (field[g.y] as number[])[g.x] !== Infinity) continue;
    (field[g.y] as number[])[g.x] = 0;
    queue.push(g);
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i] as Pos;
    const d = (field[cur.y] as number[])[cur.x] as number;
    for (const n of stepNeighbors(grid, cur)) {
      if ((field[n.y] as number[])[n.x] !== Infinity) continue;
      (field[n.y] as number[])[n.x] = d + 1;
      queue.push(n);
    }
  }
  return field;
}

/** Tiles that flank a soldier: next to its cover but not behind it from that side (or it has none). */
function flankGoals(state: BattleState, soldiers: BattleUnit[]): Pos[] {
  const goals: Pos[] = [];
  const { grid } = state;
  for (const s of soldiers) {
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const t = { x: s.pos.x + dx, y: s.pos.y + dy };
        if (!inBounds(grid, t) || !isWalkable(grid, t)) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (d < 2 || d > 6) continue;
        const c = getCoverAgainst(grid, s.pos, t);
        if (c.level === 'none') goals.push(t);
      }
    }
  }
  return goals;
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

/**
 * Free move a pod gets the moment it wakes: the reachable tile with the best cover against the squad
 * (and the least incoming fire), giving up as little ground as possible. Null = staying is best.
 * Deterministic: ties go to the first tile in scan order.
 */
export function pickScamperTile(
  state: BattleState,
  unit: BattleUnit,
  soldiers: BattleUnit[],
): Pos | null {
  // A guard of an unfinished objective scampers only to leashed tiles (staying put is always allowed).
  const allowed = leashFilter(state, unit);
  const near = soldiers.filter((s) => chebyshev(s.pos, unit.pos) <= AI_SEARCH_RADIUS);
  if (near.length === 0) return null;
  const nearestDist = (p: Pos) =>
    Math.min(...near.map((s) => Math.hypot(s.pos.x - p.x, s.pos.y - p.y)));
  const startDist = nearestDist(unit.pos);
  const score = (p: Pos) => {
    let cover = 0;
    for (const s of near) {
      if (!canSeeFrom(state, s.pos, p)) {
        cover += AI.scamperHalfCover * 0.75;
        continue;
      }
      const c = getCoverAgainst(state.grid, p, s.pos).level;
      cover += c === 'full' ? AI.scamperFullCover : c === 'half' ? AI.scamperHalfCover : 0;
    }
    let v = cover / near.length;
    if (unit.defId === 'warden') v *= 1.4;
    v -= AI.scamperGroundPenalty * Math.max(0, startDist - nearestDist(p));
    v -= AI.scamperExposure * incomingFire(state, unit, p, near);
    if (tileAt(state.grid, p) === 'hazard') v -= 50;
    return v;
  };
  let best: Pos | null = null;
  let bestScore = score(unit.pos);
  for (const t of getReachableTiles(state, unit.id, 1)) {
    if (!allowed(t)) continue;
    const sc = score(t);
    if (sc > bestScore + 0.01) {
      bestScore = sc;
      best = { x: t.x, y: t.y };
    }
  }
  return best;
}

/** Cheap advance used when no soldier is within the search radius: shortest walk toward the nearest one. */
function approachDecision(
  state: BattleState,
  unit: BattleUnit,
  soldiers: BattleUnit[],
  allowed: (p: Pos) => boolean,
): EnemyDecision {
  let nearest = soldiers[0] as BattleUnit;
  for (const s of soldiers) {
    if (distSq(s.pos, unit.pos) < distSq(nearest.pos, unit.pos)) nearest = s;
  }
  const field = distanceField(state, nearest.pos);
  const at = (p: Pos) => (field[p.y] as number[])[p.x] as number;
  let best: { to: Pos; dash: boolean } | null = null;
  let bestD = at(unit.pos);
  for (const t of getReachableTiles(state, unit.id, unit.ap)) {
    if (!allowed(t)) continue;
    const d = at(t);
    if (d < bestD) {
      bestD = d;
      best = { to: { x: t.x, y: t.y }, dash: t.apCost === 2 };
    }
  }
  return best ? { kind: 'move', ...best } : { kind: 'hold' };
}

/** Guard leash: tiles a guard of an unfinished objective may step to (within radius + 2, or closer than it is now). */
export function leashFilter(state: BattleState, unit: BattleUnit): (p: Pos) => boolean {
  const pod = state.pods.find((q) => q.id === unit.podId);
  const g = pod?.guard;
  if (!g || state.objectiveDone || unit.fleeing) return () => true;
  const limit = (g.radius + 2) * (g.radius + 2);
  const here = distSq(unit.pos, g.pos);
  return (p) => {
    const d = distSq(p, g.pos);
    return d <= limit || d < here;
  };
}

export function decideEnemy(state: BattleState, unit: BattleUnit): EnemyDecision {
  const all = activeSoldiers(state);
  if (all.length === 0 || unit.ap <= 0) return { kind: 'hold' };
  // Only soldiers within the search radius are weighed in detail; a unit with none close just closes in.
  const soldiers = all.filter((s) => chebyshev(s.pos, unit.pos) <= AI_SEARCH_RADIUS);
  const allowed = leashFilter(state, unit);
  if (soldiers.length === 0) {
    return unit.fleeing ? { kind: 'hold' } : approachDecision(state, unit, all, allowed);
  }

  if (unit.fleeing) {
    const flee = pickFleeTile(state, unit, soldiers, unit.ap);
    if (flee) return { kind: 'move', ...flee };
    const cornered = bestShot(state, unit, [unit.pos], soldiers, false);
    return cornered ? { kind: 'shoot', targetId: cornered.targetId } : { kind: 'hold' };
  }

  // 1. Best shot, standing still or after one move (needs 2 AP). Weighs cover, incoming fire,
  //    flanking and overwatch lanes, and focuses wounded or exposed soldiers.
  const reach1 = getReachableTiles(state, unit.id, 1);
  const shotTiles: Pos[] = [unit.pos];
  if (unit.ap >= 2) shotTiles.push(...reach1.filter(allowed).map((t) => ({ x: t.x, y: t.y })));
  const shot = bestShot(state, unit, shotTiles, soldiers, true);
  if (shot) {
    if (shot.tile.x === unit.pos.x && shot.tile.y === unit.pos.y)
      return { kind: 'shoot', targetId: shot.targetId };
    return { kind: 'move', to: shot.tile, dash: false };
  }

  // 2. No shot: advance. Everyone heads for tiles that flank a soldier (or the nearest soldier);
  //    Wardens hop one move at a time between cover; overwatch lanes and incoming fire count against
  //    a tile. Staying put is always an option, so a covered stand-off is possible.
  const goals = flankGoals(state, soldiers);
  const fields = soldiers.map((s) => distanceField(state, s.pos));
  const goalField = goals.length > 0 ? distanceFromGoals(state, goals) : null;
  const nearest = (p: Pos) => Math.min(...fields.map((f) => (f[p.y] as number[])[p.x] as number));
  const isWarden = unit.defId === 'warden';
  const score = (p: Pos) => {
    const toSoldier = nearest(p);
    const toFlank = goalField ? ((goalField[p.y] as number[])[p.x] as number) : toSoldier;
    let v = -AI.advancePerTile * Math.min(toSoldier, toFlank + 2);
    if (toFlank === 0) v += AI.advanceFlank;
    const cover = coverBonus(state, p, AI.advanceFullCover, AI.advanceHalfCover);
    v += isWarden ? cover : cover / 2;
    if (isWarden) v -= AI.wardenPartnerPerTile * partnerDistance(state, unit, p);
    v -= AI.exposurePerDamage * incomingFire(state, unit, p, soldiers);
    v -= overwatchRisk(state, unit, p, soldiers);
    return v;
  };
  const candidates = getReachableTiles(state, unit.id, isWarden ? 1 : unit.ap).filter(allowed);
  let best: { to: Pos; dash: boolean } | null = null;
  let bestScore = score(unit.pos);
  for (const t of candidates) {
    const sc = score(t);
    if (sc > bestScore) {
      bestScore = sc;
      best = { to: { x: t.x, y: t.y }, dash: t.apCost === 2 };
    }
  }
  return best ? { kind: 'move', ...best } : { kind: 'hold' };
}
