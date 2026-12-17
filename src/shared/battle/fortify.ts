/**
 * A defense battle's map (M3d): what a Turret Nest and a Wall do for the squad that holds the hex. Pure and
 * deterministic: the same map and spec always give the same fortified map.
 *
 *  - Each crewed Turret Nest puts a static turret on a free tile two or three tiles in front of the landing zone,
 *    on the side of the nearest pod (`MapDef.turrets`; the battle makes them player-team, always on Overwatch).
 *  - Walls turn an arc of open tiles around the landing zone (radius 4, facing the nearest pod) into cover, low and
 *    high in turn, with one or two gaps so the pods can still come through.
 *  - The pods are awake and closing in on the landing zone from the first turn (`assault`), as a counterattack is.
 */
import { WALL_ARC_RADIUS, WALL_HALF_ARC } from './constants';
import { isWalkable, parseMap } from './grid';
import type { MapDef, Pos } from './types';

export interface FortifySpec {
  /** Crewed Turret Nests on the hex. */
  turrets: number;
  /** Walls on the hex. */
  walls: number;
}

const key = (p: Pos): string => `${p.x},${p.y}`;
const TAU = Math.PI * 2;
/** The signed difference of two angles, in (-PI, PI]. */
const turn = (a: number, b: number): number => {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
};

/** Every tile that must stay as it is: the landing zone, spawns, pod units, points of interest, turrets. */
function reserved(map: MapDef): Set<string> {
  const out = new Set<string>();
  for (const p of map.soldierSpawns) out.add(key(p));
  for (const p of map.landingZone ?? []) out.add(key(p));
  for (const pod of map.pods) for (const u of pod.units) out.add(key(u.pos));
  for (const poi of map.pois ?? []) {
    out.add(key(poi.pos));
    for (const a of poi.area) out.add(key(a));
  }
  for (const p of map.turrets ?? []) out.add(key(p));
  return out;
}

function everyPodReachable(map: MapDef): boolean {
  const grid = parseMap(map);
  const start = map.soldierSpawns[0];
  if (!start) return true;
  const seen = new Set<string>([key(start)]);
  const queue: Pos[] = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i] as Pos;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const n = { x: cur.x + dx, y: cur.y + dy };
        if (!isWalkable(grid, n) || seen.has(key(n))) continue;
        if (dx !== 0 && dy !== 0) {
          // No cutting a corner between two blocked tiles (the same rule movement uses).
          if (
            !isWalkable(grid, { x: cur.x + dx, y: cur.y }) ||
            !isWalkable(grid, { x: cur.x, y: cur.y + dy })
          )
            continue;
        }
        seen.add(key(n));
        queue.push(n);
      }
    }
  }
  return map.pods.every((pod) => pod.units.every((u) => seen.has(key(u.pos))));
}

/** Where the landing zone is and which way the nearest pod lies (an angle from the centre). */
function facing(map: MapDef): { cx: number; cy: number; angle: number; radius: number } {
  const lz = map.landingZone ?? map.soldierSpawns;
  const n = Math.max(1, lz.length);
  const cx = lz.reduce((a, p) => a + p.x, 0) / n;
  const cy = lz.reduce((a, p) => a + p.y, 0) / n;
  let radius = 0;
  for (const p of lz) radius = Math.max(radius, Math.hypot(p.x - cx, p.y - cy));
  let best: Pos | null = null;
  let bestD = Infinity;
  for (const pod of map.pods) {
    for (const u of pod.units) {
      const d = Math.hypot(u.pos.x - cx, u.pos.y - cy);
      if (d < bestD) {
        bestD = d;
        best = u.pos;
      }
    }
  }
  const angle = best ? Math.atan2(best.y - cy, best.x - cx) : -Math.PI / 2;
  return { cx, cy, angle, radius };
}

/** Turrets: free open tiles 2 to 3 tiles outside the landing zone, spread either side of the line to the pods. */
function placeTurrets(map: MapDef, count: number): Pos[] {
  if (count <= 0) return [];
  const grid = parseMap(map);
  const lz = map.landingZone ?? map.soldierSpawns;
  const taken = reserved(map);
  const f = facing(map);
  const out: Pos[] = [];
  for (let i = 0; i < count; i++) {
    const want = f.angle + (i === 0 ? 0 : (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2) * 0.55);
    let best: { p: Pos; score: number } | null = null;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const p = { x, y };
        if (taken.has(key(p)) || !isWalkable(grid, p) || grid.tiles[y]?.[x] !== 'open') continue;
        const gap = Math.min(...lz.map((l) => Math.max(Math.abs(l.x - x), Math.abs(l.y - y))));
        if (gap < 2 || gap > 3) continue;
        const off = Math.abs(turn(Math.atan2(y - f.cy, x - f.cx), want));
        const score = off * 10 + gap + (x + y * grid.width) * 1e-6;
        if (!best || score < best.score) best = { p, score };
      }
    }
    if (!best) break;
    taken.add(key(best.p));
    out.push(best.p);
  }
  return out;
}

/** The rows with an arc of cover on them: `h` (low) and `F` (high) in turn, leaving one or two gaps. */
function placeWalls(map: MapDef, walls: number, turrets: readonly Pos[]): string[] {
  const rows = map.rows.map((r) => [...r]);
  if (walls <= 0) return [...map.rows];
  const grid = parseMap(map);
  const taken = reserved({ ...map, turrets });
  const f = facing(map);
  const half = Math.min(Math.PI / 2, WALL_HALF_ARC * (1 + 0.4 * (walls - 1)));
  const arc: { p: Pos; off: number }[] = [];
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const d = Math.hypot(x - f.cx, y - f.cy);
      if (d < WALL_ARC_RADIUS - 0.5 || d >= WALL_ARC_RADIUS + 0.5) continue;
      const off = turn(Math.atan2(y - f.cy, x - f.cx), f.angle);
      if (Math.abs(off) > half) continue;
      const p = { x, y };
      if (taken.has(key(p)) || grid.tiles[y]?.[x] !== 'open') continue;
      arc.push({ p, off });
    }
  }
  arc.sort((a, b) => a.off - b.off || a.p.y - b.p.y || a.p.x - b.p.x);
  // One gap in the middle of a short arc, two (a third in from either end) in a long one.
  const gaps = new Set<number>(
    arc.length >= 9
      ? [Math.floor(arc.length / 3), Math.floor((2 * arc.length) / 3)]
      : arc.length >= 3
        ? [Math.floor(arc.length / 2)]
        : [],
  );
  arc.forEach((a, i) => {
    if (gaps.has(i)) return;
    (rows[a.p.y] as string[])[a.p.x] = i % 2 === 0 ? 'h' : 'F';
  });
  return rows.map((r) => r.join(''));
}

/**
 * The map of a defense battle with its fortifications: turrets and wall cover for the hex's Turret Nests and Walls,
 * and every pod set to assault. A wall arc that would cut a pod off from the landing zone is left out.
 */
export function defenseFortify(map: MapDef, spec: FortifySpec): MapDef {
  const turrets = placeTurrets(map, Math.max(0, Math.floor(spec.turrets)));
  const pods = map.pods.map((pod) => {
    const { patrol: _patrol, guard: _guard, ...rest } = pod;
    void _patrol;
    void _guard;
    return { ...rest, assault: true };
  });
  const base: MapDef = { ...map, pods, ...(turrets.length > 0 ? { turrets } : {}) };
  if (spec.walls <= 0) return base;
  const walled: MapDef = { ...base, rows: placeWalls(base, Math.floor(spec.walls), turrets) };
  return everyPodReachable(walled) ? walled : base;
}
