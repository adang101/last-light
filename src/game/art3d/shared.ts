/** Tiny pure helpers shared by the lazy 3D chunk and the always-loaded game code (no three.js import). */

/** Deterministic hash for placing and varying props. */
export function tileHash(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const VARIANTS = 3;

/** Art themes (`MapDef.biome`); the same terrain letters look different in each. Absent = 'outskirts'. */
export type ArtBiome = 'outskirts' | 'canyon' | 'farmland' | 'vael_site';
export const ART_BIOMES: readonly ArtBiome[] = ['outskirts', 'canyon', 'farmland', 'vael_site'];

export function isArtBiome(v: unknown): v is ArtBiome {
  return typeof v === 'string' && (ART_BIOMES as readonly string[]).includes(v);
}

/** The art theme of a map's `biome` field: unknown or absent ids fall back to the outskirts. */
export function toArtBiome(v: string | null | undefined): ArtBiome {
  return isArtBiome(v) ? v : 'outskirts';
}

export function variantFor(x: number, y: number): number {
  return Math.floor(tileHash(x, y, 7) * VARIANTS);
}

/** Which way a cover object's long axis runs in a tile. */
export function alongOf(x: number, y: number): boolean {
  return tileHash(x, y, 2) > 0.5;
}

/** Largest chunk edge, in tiles: an 8x8 chunk bakes to about 1500 px at 3x, under any phone's limit. */
export const CHUNK_TILES = 8;

export interface ChunkRect {
  /** Chunk column / row. */
  cx: number;
  cy: number;
  /** Tile range [x0, x1) x [y0, y1). */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Split a w x h grid into near-equal chunks of at most `max` tiles per edge (a 10-wide map becomes
 * two 5-wide columns, not 8 + 2), so every baked ground texture is small and similar in size.
 */
export function planChunks(w: number, h: number, max = CHUNK_TILES): ChunkRect[] {
  const cols = Math.max(1, Math.ceil(w / max));
  const rows = Math.max(1, Math.ceil(h / max));
  const out: ChunkRect[] = [];
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++)
      out.push({
        cx,
        cy,
        x0: Math.floor((cx * w) / cols),
        x1: Math.floor(((cx + 1) * w) / cols),
        y0: Math.floor((cy * h) / rows),
        y1: Math.floor(((cy + 1) * h) / rows),
      });
  return out;
}

/** Tiles around a chunk that influence its image (cover shadows, ambient-occlusion blobs, clutter). */
export const CHUNK_MARGIN = 3;

/** Signature of everything that shapes one chunk's image: its tiles plus the margin ring. */
export function chunkSignature(
  tiles: readonly (readonly string[])[],
  c: ChunkRect,
  margin = CHUNK_MARGIN,
): string {
  let s = '';
  for (let y = Math.max(0, c.y0 - margin); y < Math.min(tiles.length, c.y1 + margin); y++) {
    const row = tiles[y] as readonly string[];
    for (let x = Math.max(0, c.x0 - margin); x < Math.min(row.length, c.x1 + margin); x++)
      s += (row[x] as string).charAt(0);
    s += '/';
  }
  // 32-bit FNV-1a keeps cache keys short; the rect keeps equal-looking chunks apart.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${c.x0}_${c.y0}_${c.x1}_${c.y1}_${(h >>> 0).toString(36)}`;
}

// ---------------------------------------------------------------------------------------------
// Ground surfaces (art only)
// ---------------------------------------------------------------------------------------------

/** `floor`, `wall` and `window` are the ground of a walk-in building (see shared/battle/buildings.ts). */
export type Surface =
  | 'road'
  | 'walk'
  | 'lot'
  | 'dust'
  | 'turf'
  | 'rock'
  | 'field'
  | 'glass'
  | 'floor'
  | 'wall'
  | 'inner'
  | 'window';

/**
 * Resolve what each tile's ground is made of. `overlay` is the map's optional art layer (`=` road,
 * `p` paved lot, `d` dust, `g` turf, `.` auto). Auto tiles become sidewalk beside a road or a building
 * and otherwise paved lot with blocky dust patches, so maps without an overlay still look lived in. `r` is bare
 * rock, `f` crop rows, `x` fused glass. Biomes other than the outskirts have no pavements: `.` becomes packed
 * earth (canyon, farmyard beside a building), turf (farmland) or fused glass (Vael site).
 */
export function resolveSurfaces(
  tiles: readonly (readonly string[])[],
  overlay?: readonly string[] | null,
  /** Walk-in building tiles (from `buildingRoles`): their ground is plain interior floor. */
  roles?: readonly (readonly (string | null)[])[] | null,
  biome: ArtBiome = 'outskirts',
): Surface[][] {
  const h = tiles.length;
  const w = tiles[0]?.length ?? 0;
  const ov = (x: number, y: number): string => overlay?.[y]?.charAt(x) || '.';
  const isRoad = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && ov(x, y) === '=';
  const isBuilding = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && tiles[y]?.[x] === 'full';
  const out: Surface[][] = [];
  for (let y = 0; y < h; y++) {
    const row: Surface[] = [];
    for (let x = 0; x < w; x++) {
      const c = ov(x, y);
      let s: Surface;
      const role = roles?.[y]?.[x];
      if (role)
        s =
          role === 'wall'
            ? 'wall'
            : role === 'inner'
              ? 'inner'
              : role === 'window'
                ? 'window'
                : 'floor';
      else if (c === '=') s = 'road';
      else if (c === 'p') s = 'lot';
      else if (c === 'd') s = 'dust';
      else if (c === 'g') s = 'turf';
      else if (c === 'r') s = 'rock';
      else if (c === 'f') s = 'field';
      else if (c === 'x') s = 'glass';
      else if (biome === 'canyon') s = 'dust';
      else if (biome === 'vael_site') s = 'glass';
      else if (biome === 'farmland') {
        let yard = false;
        for (let dy = -1; dy <= 1 && !yard; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if ((dx || dy) && (isRoad(x + dx, y + dy) || isBuilding(x + dx, y + dy))) {
              yard = true;
              break;
            }
        s = yard ? 'dust' : 'turf';
      } else {
        let near = false;
        for (let dy = -1; dy <= 1 && !near; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if ((dx || dy) && (isRoad(x + dx, y + dy) || isBuilding(x + dx, y + dy))) {
              near = true;
              break;
            }
        s = near ? 'walk' : 'lot';
      }
      row.push(s);
    }
    out.push(row);
  }
  return out;
}

/** Road direction at a tile: 'h' runs along x, 'v' along z, 'x' crossing / blob. */
export function roadAxis(
  surf: readonly (readonly Surface[])[],
  x: number,
  y: number,
): 'h' | 'v' | 'x' {
  const r = (xx: number, yy: number) => surf[yy]?.[xx] === 'road';
  const hz = r(x - 1, y) || r(x + 1, y);
  const vt = r(x, y - 1) || r(x, y + 1);
  if (hz && vt) {
    // A wide street is several parallel rows, not a crossing: compare the road run through the tile
    // along each axis (a crossing is long both ways; a street is at most 5 wide).
    const run = (dx: number, dy: number): number => {
      let n = 1;
      for (let k = 1; k <= 16 && r(x + dx * k, y + dy * k); k++) n++;
      for (let k = 1; k <= 16 && r(x - dx * k, y - dy * k); k++) n++;
      return n;
    };
    const rh = run(1, 0);
    const rv = run(0, 1);
    if (Math.min(rh, rv) <= 5) return rh >= rv ? 'h' : 'v';
    return 'x';
  }
  return vt && !hz ? 'v' : 'h';
}

/** Compact signature of a surface grid window, for cache keys. */
export function surfaceSignature(
  surf: readonly (readonly Surface[])[],
  c: ChunkRect,
  margin = CHUNK_MARGIN,
): string {
  let h = 0x811c9dc5;
  for (let y = Math.max(0, c.y0 - margin); y < Math.min(surf.length, c.y1 + margin); y++) {
    const row = surf[y] as readonly Surface[];
    for (let x = Math.max(0, c.x0 - margin); x < Math.min(row.length, c.x1 + margin); x++)
      h = Math.imul(h ^ (row[x] as string).charCodeAt(0), 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// ---------------------------------------------------------------------------------------------
// Walk-in buildings (art only)
// ---------------------------------------------------------------------------------------------

export const isBuildingSurface = (s: Surface | undefined): boolean =>
  s === 'floor' || s === 'wall' || s === 'inner' || s === 'window';

/** Bits of the four neighbours (1 = -y, 2 = +x, 4 = +y, 8 = -x) that belong to the same building. */
export function buildingMask(surf: readonly (readonly Surface[])[], x: number, y: number): number {
  const b = (xx: number, yy: number) => (isBuildingSurface(surf[yy]?.[xx]) ? 1 : 0);
  return b(x, y - 1) | (b(x + 1, y) << 1) | (b(x, y + 1) << 2) | (b(x - 1, y) << 3);
}

/** Number of object kinds a lone full-cover tile can take (see kit/gameKit.ts kitCoverObject). */
export const COVER_OBJECTS = 8;

/**
 * Is this full-cover tile part of a solid block (a 2x2 square of full tiles outside walk-in buildings)? Those
 * render as kit buildings; every other full tile (lone tiles, short runs, thin lines) is a cover object.
 */
export function isSolidBlock(
  tiles: readonly (readonly string[])[],
  surf: readonly (readonly Surface[])[],
  x: number,
  y: number,
): boolean {
  const f = (xx: number, yy: number): boolean =>
    tiles[yy]?.[xx] === 'full' && !isBuildingSurface(surf[yy]?.[xx]);
  for (const ox of [-1, 0])
    for (const oy of [-1, 0])
      if (
        f(x + ox, y + oy) &&
        f(x + ox + 1, y + oy) &&
        f(x + ox, y + oy + 1) &&
        f(x + ox + 1, y + oy + 1)
      )
        return true;
  return false;
}

/**
 * Tag `o<kind><a|b>` of a free-standing cover object for a full-cover tile that is not a solid block: kind is
 * varied by position, wall-like (blocks, container, crate pile) when the tile has full neighbours, and the
 * object runs along its neighbours. Road tiles take vehicles. '' for solid blocks.
 */
export function coverObjectTag(
  tiles: readonly (readonly string[])[],
  surf: readonly (readonly Surface[])[],
  x: number,
  y: number,
): string {
  if (isSolidBlock(tiles, surf, x, y)) return '';
  const f = (xx: number, yy: number): boolean => tiles[yy]?.[xx] === 'full';
  const horiz = f(x - 1, y) || f(x + 1, y);
  const vert = f(x, y - 1) || f(x, y + 1);
  const linked = horiz || vert;
  const r = tileHash(x, y, 11);
  let kind: number;
  if (surf[y]?.[x] === 'road') kind = 5 + Math.floor(r * 3);
  else if (linked) kind = r < 0.5 ? 0 : r < 0.75 ? 1 : 2;
  else kind = Math.floor(r * 6);
  const along = linked ? vert && !horiz : alongOf(x, y);
  return `o${kind}${along ? 'a' : 'b'}`;
}

/**
 * Biome cover tag for a full (`F`) or half (`h`) tile outside walk-in buildings in the canyon, farmland and
 * Vael themes: `<F|H><mask hex><style><variant>`. `mask` is which of the four neighbours (1 = -y, 2 = +x,
 * 4 = +y, 8 = -x) are the same cover type, so runs read as one continuous cliff, hedge, wall or fence;
 * `style` is picked once per run (from its first tile) so a hedge does not turn into a wall tile by tile;
 * `variant` (0..2) varies each tile by position. '' when the outskirts look applies: outskirts maps, and low
 * cover beside a paved camp (sandbags and crates stay as they are).
 */
export function biomeCoverTag(
  tiles: readonly (readonly string[])[],
  surf: readonly (readonly Surface[])[],
  x: number,
  y: number,
  biome: ArtBiome,
): string {
  if (biome === 'outskirts') return '';
  const type = tiles[y]?.[x];
  if (type !== 'full' && type !== 'half') return '';
  if (isBuildingSurface(surf[y]?.[x])) return '';
  const same = (xx: number, yy: number): boolean =>
    tiles[yy]?.[xx] === type && !isBuildingSurface(surf[yy]?.[xx]);
  const mask =
    (same(x, y - 1) ? 1 : 0) |
    (same(x + 1, y) ? 2 : 0) |
    (same(x, y + 1) ? 4 : 0) |
    (same(x - 1, y) ? 8 : 0);
  if (type === 'half' && nearCamp(surf, x, y)) return '';
  // Run start: walk back along the run's axis (x first) to its first tile.
  let sx = x;
  let sy = y;
  if (mask & 10) while (same(sx - 1, sy)) sx--;
  else if (mask & 5) while (same(sx, sy - 1)) sy--;
  // Few distinct sprites keep the boot bake and camera turns cheap: two looks per run (three for farm fences,
  // walls and bales), three variants for a lone tile and two inside a run.
  const styles =
    biome === 'farmland' && type === 'half' ? 3 : biome === 'vael_site' && type === 'half' ? 1 : 2;
  const style = Math.floor(tileHash(sx, sy, 41) * styles);
  const v = Math.floor(tileHash(x, y, 43) * (mask === 0 ? 3 : 2));
  return `${type === 'full' ? 'F' : 'H'}${mask.toString(16)}${'abc'.charAt(style)}${v}`;
}

/** True when a paved lot (a human camp) lies within two tiles: low cover there stays sandbags and crates. */
function nearCamp(surf: readonly (readonly Surface[])[], x: number, y: number): boolean {
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const s = surf[y + dy]?.[x + dx];
      if (s === 'lot' || s === 'walk' || s === 'floor') return true;
    }
  return false;
}

/** Heights of the neighbouring high-ground tiles as a mask (1 = -y, 2 = +x, 4 = +y, 8 = -x). */
export function highMask(tiles: readonly (readonly string[])[], x: number, y: number): number {
  const h = (xx: number, yy: number): number => (tiles[yy]?.[xx] === 'high' ? 1 : 0);
  return h(x, y - 1) | (h(x + 1, y) << 1) | (h(x, y + 1) << 2) | (h(x - 1, y) << 3);
}

/**
 * Art tag of a building tile's cover sprite: `w<mask>` low outside wall, `n<mask>` wall with a window opening,
 * `i<mask>` centred inner wall (mask = which of the four sides run on to more wall), `c` interior crate or
 * table, `o<kind><a|b>` free-standing cover object (needs `tiles`); '' otherwise. `mask` for `w`/`n` is
 * buildingMask.
 */
export function buildingTag(
  surf: readonly (readonly Surface[])[],
  type: string,
  x: number,
  y: number,
  tiles?: readonly (readonly string[])[],
  biome: ArtBiome = 'outskirts',
): string {
  const s = surf[y]?.[x];
  if (s === 'wall') return `w${buildingMask(surf, x, y)}`;
  if (s === 'inner') {
    const solid = (xx: number, yy: number): number => {
      const n = surf[yy]?.[xx];
      return n === 'wall' || n === 'inner' || n === 'window' ? 1 : 0;
    };
    return `i${solid(x, y - 1) | (solid(x + 1, y) << 1) | (solid(x, y + 1) << 2) | (solid(x - 1, y) << 3)}`;
  }
  if (s === 'window') return `n${buildingMask(surf, x, y)}`;
  if (s === 'floor' && (type === 'half' || type === 'full' || type === 'destructible')) return 'c';
  if (tiles && !isBuildingSurface(s)) {
    if (biome !== 'outskirts' && (type === 'full' || type === 'half'))
      return biomeCoverTag(tiles, surf, x, y, biome);
    if (type === 'full') return coverObjectTag(tiles, surf, x, y);
  }
  return '';
}

/** Rooftop clutter kind (0 = none, 1..6) for a roof tile: a stable hash of its position, about one tile in four. */
export function roofDetailKind(x: number, y: number): number {
  const h = Math.imul((x * 73856093) ^ (y * 19349663), 0x9e3779b1) >>> 0;
  return (h >>> 7) % 4 === 0 ? 1 + ((h >>> 21) % 6) : 0;
}

/** Tag of a building tile's roof piece (`r<mask>`, plus `d` over a doorway), or '' outside buildings. */
export function roofTag(surf: readonly (readonly Surface[])[], x: number, y: number): string {
  const s = surf[y]?.[x];
  if (!isBuildingSurface(s)) return '';
  const mask = buildingMask(surf, x, y);
  const doorway = s === 'floor' && mask !== 15;
  const k = doorway ? 0 : roofDetailKind(x, y);
  return `r${mask}${doorway ? 'd' : ''}${k ? `k${k}` : ''}`;
}
