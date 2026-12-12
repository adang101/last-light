/**
 * Blueprint helpers: creating the working grid, rotating/mirroring parcel stamps and stamping them in.
 *
 * Parcel orientation: a parcel is first mirrored (left-right), then rotated clockwise `rotation` quarter
 * turns. Rotating a w x h parcel by 1 or 3 turns gives an h x w footprint. Everything that has a position
 * (rows, surfaces, buildings, sockets, entrance sides) goes through the same transform so they stay in sync.
 */
import type { BuildingDef, LightMood, Pos } from '../battle/types';
import type {
  Blueprint,
  MapGenParams,
  ParcelDef,
  ParcelKind,
  PlacedParcel,
  PlacedSocket,
  Side,
  SocketDef,
  Zone,
} from './types';

export type Rotation = 0 | 1 | 2 | 3;

/** Default art surface under a parcel that does not bring its own overlay. */
export const DEFAULT_SURFACE: Record<ParcelKind, string> = {
  building: 'p',
  yard: 'd',
  plaza: 'p',
  carpark: 'p',
  ruin: 'd',
  graveyard: 'g',
  park: 'g',
  vael: 'd',
  wilds: 'd',
  lz: 'p',
};

export function createBlueprint(
  params: MapGenParams,
  width: number,
  height: number,
  mood: LightMood,
): Blueprint {
  return {
    params,
    width,
    height,
    terrain: Array.from({ length: height }, () => Array<string>(width).fill('.')),
    surfaces: Array.from({ length: height }, () => Array<string>(width).fill('.')),
    buildings: [],
    zones: [],
    parcels: [],
    sockets: [],
    landingZone: [],
    soldierSpawns: [],
    pois: [],
    pods: [],
    mood,
    log: [],
  };
}

export function inBp(bp: Pick<Blueprint, 'width' | 'height'>, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < bp.width && y < bp.height;
}

/** Tiles a unit cannot stand on (cover objects and walls). */
export function isSolidChar(ch: string | undefined): boolean {
  return ch === 'h' || ch === 'F' || ch === 'D' || ch === undefined;
}

// ---------- Orientation transforms ----------

const SIDE_CW: Record<Side, Side> = { n: 'e', e: 's', s: 'w', w: 'n' };
const SIDE_MIRROR: Record<Side, Side> = { n: 'n', s: 's', e: 'w', w: 'e' };

export function rotateSide(side: Side, rotation: number): Side {
  let s = side;
  for (let i = 0; i < ((rotation % 4) + 4) % 4; i++) s = SIDE_CW[s];
  return s;
}

export function mirrorSide(side: Side): Side {
  return SIDE_MIRROR[side];
}

/** A parcel after orientation: same data shape as the definition, in the new frame. */
export interface ParcelVariant {
  w: number;
  h: number;
  rows: string[];
  surfaces?: string[];
  buildings: BuildingDef[];
  entrances: Side[];
  sockets: SocketDef[];
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function mirrorRect(r: Rect, w: number): Rect {
  return { ...r, x: w - r.x - r.w };
}

/** Clockwise quarter turn of a rect inside a w x h frame (the result lives in an h x w frame). */
function rotateRect(r: Rect, h: number): Rect {
  return { x: h - r.y - r.h, y: r.x, w: r.h, h: r.w };
}

function rotateGrid(rows: readonly string[]): string[] {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const out: string[] = [];
  for (let y = 0; y < w; y++) {
    let line = '';
    for (let x = 0; x < h; x++) line += rows[h - 1 - x]?.[y] ?? '.';
    out.push(line);
  }
  return out;
}

function mirrorGrid(rows: readonly string[]): string[] {
  return rows.map((r) => [...r].reverse().join(''));
}

export function transformParcel(
  def: ParcelDef,
  rotation: Rotation,
  mirrored: boolean,
): ParcelVariant {
  let rows = [...def.rows];
  let surfaces = def.surfaces ? [...def.surfaces] : undefined;
  let w = rows[0]?.length ?? 0;
  let h = rows.length;
  let buildings: Rect[] = (def.buildings ?? []).map((b) => ({ ...b }));
  let sockets = def.sockets.map((s) => ({ ...s, tags: [...s.tags] }));
  let entrances: Side[] = [...def.entrances];

  if (mirrored) {
    rows = mirrorGrid(rows);
    if (surfaces) surfaces = mirrorGrid(surfaces);
    buildings = buildings.map((b) => mirrorRect(b, w));
    sockets = sockets.map((s) => ({ ...s, ...mirrorRect(s, w) }));
    entrances = entrances.map(mirrorSide);
  }
  for (let i = 0; i < rotation; i++) {
    rows = rotateGrid(rows);
    if (surfaces) surfaces = rotateGrid(surfaces);
    buildings = buildings.map((b) => rotateRect(b, h));
    sockets = sockets.map((s) => ({ ...s, ...rotateRect(s, h) }));
    entrances = entrances.map((s) => SIDE_CW[s]);
    [w, h] = [h, w];
  }
  return {
    w,
    h,
    rows,
    ...(surfaces ? { surfaces } : {}),
    buildings,
    entrances,
    sockets,
  };
}

/** The distinct orientations of a parcel as [rotation, mirrored] pairs (one only when fixed). */
export function orientations(def: ParcelDef): [Rotation, boolean][] {
  if (def.fixedOrientation) return [[0, false]];
  const out: [Rotation, boolean][] = [];
  for (const m of [false, true]) for (const r of [0, 1, 2, 3] as const) out.push([r, m]);
  return out;
}

// ---------- Stamping ----------

export function setTile(bp: Blueprint, x: number, y: number, ch: string): void {
  const row = bp.terrain[y];
  if (row && x >= 0 && x < bp.width) row[x] = ch;
}

export function setSurface(bp: Blueprint, x: number, y: number, ch: string): void {
  const row = bp.surfaces[y];
  if (row && x >= 0 && x < bp.width) row[x] = ch;
}

export function fillSurface(bp: Blueprint, r: Rect, ch: string): void {
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) setSurface(bp, x, y, ch);
}

/** Stamp a parcel into the blueprint at (x, y); the placement must fit the map. */
export function stampParcel(
  bp: Blueprint,
  def: ParcelDef,
  zone: Pick<Zone, 'id'>,
  x: number,
  y: number,
  rotation: Rotation,
  mirrored: boolean,
): PlacedParcel {
  const v = transformParcel(def, rotation, mirrored);
  if (x < 0 || y < 0 || x + v.w > bp.width || y + v.h > bp.height)
    throw new Error(`parcel ${def.id} does not fit at ${x},${y}`);
  const fallback = DEFAULT_SURFACE[def.kind];
  for (let j = 0; j < v.h; j++) {
    for (let i = 0; i < v.w; i++) {
      setTile(bp, x + i, y + j, v.rows[j]?.[i] ?? '.');
      setSurface(bp, x + i, y + j, v.surfaces?.[j]?.[i] ?? fallback);
    }
  }
  for (const b of v.buildings) bp.buildings.push({ x: x + b.x, y: y + b.y, w: b.w, h: b.h });
  const sockets: PlacedSocket[] = v.sockets.map((s, i) => ({
    ...s,
    id: `${zone.id}:${s.kind}${i}`,
    x: x + s.x,
    y: y + s.y,
    parcelId: def.id,
  }));
  bp.sockets.push(...sockets);
  const placed: PlacedParcel = {
    parcelId: def.id,
    zoneId: zone.id,
    x,
    y,
    w: v.w,
    h: v.h,
    rotation,
    mirrored,
    sockets,
  };
  bp.parcels.push(placed);
  return placed;
}

// ---------- Queries ----------

export function socketTiles(s: Pick<PlacedSocket, 'x' | 'y' | 'w' | 'h'>): Pos[] {
  const out: Pos[] = [];
  for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) out.push({ x, y });
  return out;
}

export function socketCentre(s: Pick<PlacedSocket, 'x' | 'y' | 'w' | 'h'>): Pos {
  return { x: s.x + Math.floor((s.w - 1) / 2), y: s.y + Math.floor((s.h - 1) / 2) };
}

/** Compact ASCII of the blueprint terrain, for logs and tests. */
export function terrainRows(bp: Blueprint): string[] {
  return bp.terrain.map((r) => r.join(''));
}

/**
 * Flood fill over walkable tiles with the same 8-way rule as the battle engine (diagonal steps need both
 * orthogonal neighbours open). Returns BFS walking distance (in steps) or -1 where unreachable.
 */
export function walkDistances(bp: Blueprint, starts: readonly Pos[]): Int16Array {
  const { width, height, terrain } = bp;
  const dist = new Int16Array(width * height).fill(-1);
  const open = (x: number, y: number) => inBp(bp, x, y) && !isSolidChar(terrain[y]?.[x]);
  const queue: number[] = [];
  for (const s of starts) {
    if (!open(s.x, s.y)) continue;
    const i = s.y * width + s.x;
    if (dist[i] === -1) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let q = 0; q < queue.length; q++) {
    const cur = queue[q] as number;
    const cx = cur % width;
    const cy = (cur - cx) / width;
    const d = dist[cur] as number;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!open(nx, ny)) continue;
        if (dx !== 0 && dy !== 0 && (!open(cx + dx, cy) || !open(cx, cy + dy))) continue;
        const ni = ny * width + nx;
        if (dist[ni] !== -1) continue;
        dist[ni] = d + 1;
        queue.push(ni);
      }
    }
  }
  return dist;
}
