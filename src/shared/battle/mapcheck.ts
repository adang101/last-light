/** Map validation used by the tests (and handy when authoring): returns a list of human-readable problems. */
import { canSeeFrom } from './combat';
import { VISION_RANGE } from './constants';
import { inBounds, isWalkable, neighbors8, parseMap, samePos } from './grid';
import type { BattleState, MapDef, Pos } from './types';

export function validateMap(def: MapDef): string[] {
  const errors: string[] = [];
  let grid;
  try {
    grid = parseMap(def);
  } catch (e) {
    return [(e as Error).message];
  }
  const walkable = (p: Pos) => inBounds(grid, p) && isWalkable(grid, p);
  const spawns = def.soldierSpawns;
  if (spawns.length < 4) errors.push('needs at least 4 soldier spawns');
  for (const s of spawns) if (!walkable(s)) errors.push(`spawn ${s.x},${s.y} is not walkable`);
  const lz = def.landingZone ?? [];
  for (const s of spawns)
    if (!lz.some((p) => samePos(p, s)))
      errors.push(`spawn ${s.x},${s.y} is outside the landing zone`);
  for (const p of lz) if (!walkable(p)) errors.push(`landing tile ${p.x},${p.y} is not walkable`);

  // Everything walkable must be reachable from the first spawn (no sealed-off pockets with pods in them).
  const start = spawns[0];
  const reach = new Set<number>();
  if (start && walkable(start)) {
    const queue: Pos[] = [start];
    reach.add(start.y * grid.width + start.x);
    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i] as Pos;
      for (const n of neighbors8(grid, cur)) {
        const diag = n.x !== cur.x && n.y !== cur.y;
        if (!walkable(n) || reach.has(n.y * grid.width + n.x)) continue;
        if (
          diag &&
          (!walkable({ x: cur.x + (n.x - cur.x), y: cur.y }) || !walkable({ x: cur.x, y: n.y }))
        )
          continue;
        reach.add(n.y * grid.width + n.x);
        queue.push(n);
      }
    }
  }
  const reachable = (p: Pos) => reach.has(p.y * grid.width + p.x);

  const seenPos = new Set<string>();
  for (const pod of def.pods) {
    if (pod.units.length === 0) errors.push(`pod ${pod.id} is empty`);
    for (const u of pod.units) {
      const k = `${u.pos.x},${u.pos.y}`;
      if (!walkable(u.pos)) errors.push(`pod ${pod.id}: unit at ${k} is not on walkable ground`);
      else if (!reachable(u.pos))
        errors.push(`pod ${pod.id}: unit at ${k} cannot be reached from the landing zone`);
      if (seenPos.has(k)) errors.push(`two units share ${k}`);
      seenPos.add(k);
    }
    for (const w of pod.patrol ?? []) {
      if (!walkable(w) || !reachable(w))
        errors.push(`pod ${pod.id}: waypoint ${w.x},${w.y} is not reachable`);
    }
  }

  // Fog design: no pod unit may be visible from any landing-zone tile.
  const probe = { grid, units: [] } as unknown as BattleState;
  for (const pod of def.pods) {
    for (const u of pod.units) {
      for (const p of lz) {
        if (canSeeFrom(probe, p, u.pos, VISION_RANGE))
          errors.push(
            `pod ${pod.id}: unit at ${u.pos.x},${u.pos.y} is visible from landing tile ${p.x},${p.y}`,
          );
      }
    }
  }
  return errors;
}
