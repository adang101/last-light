/**
 * ASCII map authoring. One character per tile, rows top to bottom, any width and height.
 *
 *   terrain   `.` open   `h` half cover   `F` full cover   `^` high ground   `~` hazard   `D` destructible
 *   landing   `_` landing-zone floor (open)   `S` soldier spawn (open, also landing zone)
 *   enemies   `M` Mote   `K` Skitter   `W` Warden (open ground under them)
 *
 * Enemy markers within 2 tiles of each other (chained) form one pod. A pod with a Warden and other
 * units is led by that Warden. Patrols are given as waypoint lists keyed by any member's position.
 */
import type {
  BuildingDef,
  MapDef,
  MapPodDef,
  MapPodUnit,
  Pos,
  ReinforcementDef,
} from '../../shared/battle/types';

const ENEMY_MARKS: Record<string, string> = { M: 'mote', K: 'skitter', W: 'warden' };
const TERRAIN = new Set(['.', 'h', 'F', '^', '~', 'D']);
/**
 * Art-only ground surface overlay: `.` auto, `=` road, `p` paved lot, `d` dust, `g` turf, `r` bare rock
 * (canyon floor), `f` field (crop rows), `x` fused glass (Vael site). Never affects gameplay.
 */
const SURFACE = new Set(['.', '=', 'p', 'd', 'g', 'r', 'f', 'x']);

export interface AsciiMapSource {
  id: string;
  nameKey: string;
  mood?: MapDef['mood'];
  rows: readonly string[];
  /** Optional ground-surface overlay (same size as `rows`; see SURFACE). Art only. */
  surfaces?: readonly string[];
  /** Optional walk-in building footprints (art only; the tiles inside keep their ordinary rules). */
  buildings?: readonly BuildingDef[];
  /** A pod patrols when any of its units stands on `at`; `waypoints` loop (the leader walks them). */
  patrols?: readonly { at: Pos; waypoints: readonly Pos[] }[];
  reinforcements?: ReinforcementDef;
}

export function defineMap(src: AsciiMapSource): MapDef {
  const height = src.rows.length;
  const width = src.rows[0]?.length ?? 0;
  const spawns: Pos[] = [];
  const landing: Pos[] = [];
  const marks: { pos: Pos; defId: string }[] = [];
  const terrain = src.rows.map((row, y) => {
    if (row.length !== width)
      throw new Error(`map ${src.id}: row ${y} is ${row.length} wide, not ${width}`);
    return [...row]
      .map((ch, x) => {
        if (TERRAIN.has(ch)) return ch;
        if (ch === '_') {
          landing.push({ x, y });
          return '.';
        }
        if (ch === 'S') {
          spawns.push({ x, y });
          landing.push({ x, y });
          return '.';
        }
        const enemy = ENEMY_MARKS[ch];
        if (enemy) {
          marks.push({ pos: { x, y }, defId: enemy });
          return '.';
        }
        throw new Error(`map ${src.id}: unknown character "${ch}" at ${x},${y}`);
      })
      .join('');
  });

  // Group enemy markers into pods: chained within Chebyshev distance 2, in reading order.
  const groups: { pos: Pos; defId: string }[][] = [];
  const taken = new Set<number>();
  marks.forEach((m, i) => {
    if (taken.has(i)) return;
    const group = [m];
    taken.add(i);
    for (let k = 0; k < group.length; k++) {
      const cur = group[k] as { pos: Pos; defId: string };
      marks.forEach((o, j) => {
        if (taken.has(j)) return;
        if (Math.max(Math.abs(o.pos.x - cur.pos.x), Math.abs(o.pos.y - cur.pos.y)) <= 2) {
          taken.add(j);
          group.push(o);
        }
      });
    }
    groups.push(group);
  });
  const seen = new Map<string, number>();
  const pods: MapPodDef[] = groups.map((group) => {
    const kinds = new Set(group.map((m) => m.defId));
    const name = kinds.size === 1 ? `${group[0]?.defId}s` : [...kinds].sort().join('_');
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    const hasLeader = kinds.has('warden') && kinds.size > 1;
    let leaderGiven = false;
    const units: MapPodUnit[] = group.map((m) => {
      const leader = hasLeader && m.defId === 'warden' && !leaderGiven;
      if (leader) leaderGiven = true;
      return { defId: m.defId, pos: { ...m.pos }, ...(leader ? { leader: true } : {}) };
    });
    const patrol = src.patrols?.find((p) =>
      group.some((m) => m.pos.x === p.at.x && m.pos.y === p.at.y),
    );
    return {
      id: `${name}_${n}`,
      units,
      ...(patrol ? { patrol: patrol.waypoints.map((w) => ({ ...w })) } : {}),
    };
  });

  if (src.surfaces) {
    if (src.surfaces.length !== height)
      throw new Error(`map ${src.id}: surfaces has ${src.surfaces.length} rows, not ${height}`);
    src.surfaces.forEach((row, y) => {
      if (row.length !== width)
        throw new Error(`map ${src.id}: surface row ${y} is ${row.length} wide, not ${width}`);
      for (const ch of row)
        if (!SURFACE.has(ch)) throw new Error(`map ${src.id}: unknown surface "${ch}" in row ${y}`);
    });
  }

  for (const b of src.buildings ?? [])
    if (b.w < 3 || b.h < 3 || b.x < 0 || b.y < 0 || b.x + b.w > width || b.y + b.h > height)
      throw new Error(`map ${src.id}: bad building ${b.x},${b.y} ${b.w}x${b.h}`);

  return {
    id: src.id,
    nameKey: src.nameKey,
    ...(src.mood ? { mood: src.mood } : {}),
    width,
    height,
    rows: terrain,
    soldierSpawns: spawns,
    landingZone: landing,
    pods,
    ...(src.surfaces ? { surfaces: src.surfaces } : {}),
    ...(src.buildings ? { buildings: src.buildings } : {}),
    ...(src.reinforcements ? { reinforcements: src.reinforcements } : {}),
  };
}
