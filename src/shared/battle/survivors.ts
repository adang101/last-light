/**
 * Survivors of a Kindling's wreck (bible: "Kindling recovery missions"). Each is a `survivor` POI of the generated map.
 * One waits at the wreck until a soldier comes within `SURVIVOR_NOTICE` tiles, then follows the nearest soldier at
 * `SURVIVOR_SPEED` tiles an environment phase, stopping beside them; once a soldier stands in the evac zone the survivor
 * heads for the zone instead, and is out of the battle (saved) the moment it stands in it. Nothing in the battle
 * harms them. Pure and deterministic: no dice, ties go to reading order.
 */
import { chebyshev, isWalkable, samePos, stepNeighbors } from './grid';
import { evacZone, inArea } from './objective';
import { activeSoldiers, isOnBoard } from './units';
import type { BattleEvent, BattlePoi, BattleState, Pos, Survivor } from './types';

export const SURVIVOR_NOTICE = 4;
export const SURVIVOR_SPEED = 3;

/** The survivors a map's POIs name (tag `survivor`), waiting where they were placed. */
export function survivorsFrom(pois: readonly BattlePoi[]): Survivor[] {
  return pois
    .filter((p) => p.tag === 'survivor')
    .map((p) => ({ id: p.id, pos: { ...p.pos }, status: 'waiting' as const }));
}

/** How many survivors the squad has brought out so far. */
export function survivorsSaved(state: BattleState): number {
  return (state.survivors ?? []).filter((s) => s.status === 'out').length;
}

/** Shortest walk from `from` to the nearest tile satisfying `goal`, avoiding `blocked`; the path's first steps. */
function pathTo(
  state: BattleState,
  from: Pos,
  goal: (p: Pos) => boolean,
  blocked: ReadonlySet<number>,
): Pos[] {
  const { grid } = state;
  const W = grid.width;
  const idx = (p: Pos) => p.y * W + p.x;
  const prev = new Map<number, number>([[idx(from), -1]]);
  let frontier: Pos[] = [from];
  while (frontier.length > 0) {
    const next: Pos[] = [];
    for (const p of frontier) {
      if (goal(p) && !samePos(p, from)) {
        const out: Pos[] = [];
        for (let k = idx(p); k !== idx(from); k = prev.get(k) as number)
          out.unshift({ x: k % W, y: Math.floor(k / W) });
        return out;
      }
      for (const q of stepNeighbors(grid, p, (r) => isWalkable(grid, r))) {
        const k = idx(q);
        if (prev.has(k) || (blocked.has(k) && !goal(q))) continue;
        prev.set(k, idx(p));
        next.push(q);
      }
    }
    frontier = next;
  }
  return [];
}

/** The environment phase's turn for every survivor still on the board. */
export function stepSurvivors(state: BattleState): BattleEvent[] {
  const events: BattleEvent[] = [];
  const list = state.survivors;
  if (!list || list.length === 0) return events;
  const zone = evacZone(state);
  const soldiers = activeSoldiers(state);
  const W = state.grid.width;
  const taken = new Set<number>();
  for (const u of state.units) if (isOnBoard(u)) taken.add(u.pos.y * W + u.pos.x);
  for (const s of list) if (s.status !== 'out') taken.add(s.pos.y * W + s.pos.x);

  for (const s of list) {
    if (s.status === 'out') continue;
    if (s.status === 'waiting') {
      if (!soldiers.some((u) => chebyshev(u.pos, s.pos) <= SURVIVOR_NOTICE)) continue;
      s.status = 'following';
      events.push({ type: 'survivor_following', survivorId: s.id });
    }
    if (zone && inArea(zone, s.pos)) {
      s.status = 'out';
      events.push({ type: 'survivor_out', survivorId: s.id });
      continue;
    }
    if (soldiers.length === 0) continue;
    taken.delete(s.pos.y * W + s.pos.x);
    const covered = zone ? soldiers.some((u) => inArea(zone, u.pos)) : false;
    let path: Pos[];
    if (covered && zone) {
      path = pathTo(state, s.pos, (p) => inArea(zone, p), taken);
    } else {
      // Follow the nearest soldier (by walk): stop beside them.
      const beside = (p: Pos) => soldiers.some((u) => chebyshev(u.pos, p) <= 1);
      path = beside(s.pos) ? [] : pathTo(state, s.pos, beside, taken);
    }
    const from = { ...s.pos };
    let at = from;
    for (const step of path.slice(0, SURVIVOR_SPEED)) {
      at = step;
      if (zone && inArea(zone, step)) break;
    }
    if (!samePos(at, from)) {
      s.pos = { ...at };
      events.push({ type: 'survivor_moved', survivorId: s.id, from, to: { ...at } });
    }
    taken.add(s.pos.y * W + s.pos.x);
    if (zone && inArea(zone, s.pos)) {
      s.status = 'out';
      events.push({ type: 'survivor_out', survivorId: s.id });
    }
  }
  return events;
}

/**
 * The last soldier has left through the evac zone: every survivor in the zone or beside it goes out with the squad
 * (the walk of an environment phase is not needed to step the last tile).
 */
export function extractSurvivors(state: BattleState): BattleEvent[] {
  const events: BattleEvent[] = [];
  const zone = evacZone(state);
  if (!zone) return events;
  for (const s of state.survivors ?? []) {
    if (s.status === 'out') continue;
    const near =
      inArea(zone, s.pos) || [zone.pos, ...zone.area].some((a) => chebyshev(a, s.pos) <= 1);
    if (!near) continue;
    s.status = 'out';
    events.push({ type: 'survivor_out', survivorId: s.id });
  }
  return events;
}
