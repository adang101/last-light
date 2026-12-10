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
