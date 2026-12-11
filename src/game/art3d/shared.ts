/** Tiny pure helpers shared by the lazy 3D chunk and the always-loaded game code (no three.js import). */

/** Deterministic hash for placing and varying props. */
export function tileHash(x: number, y: number, salt = 0): number {
  let h = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const VARIANTS = 3;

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
