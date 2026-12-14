/** Axial hex coordinates (q, r). A hex's key is `"q,r"`. Pure helpers; no state. */

export interface Axial {
  q: number;
  r: number;
}

/** The six neighbours, in a fixed order. */
export const HEX_DIRECTIONS: readonly Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

/** `+ 0` turns -0 into 0 so coordinates compare and serialize the same everywhere. */
export const hex = (q: number, r: number): Axial => ({ q: q + 0, r: r + 0 });

export const hexKey = (q: number, r: number): string => `${q + 0},${r + 0}`;

/** Parse `"q,r"`; null for anything else (the key must round-trip exactly). */
export function parseHexKey(key: unknown): Axial | null {
  if (typeof key !== 'string') return null;
  const m = /^(-?\d+),(-?\d+)$/.exec(key);
  if (!m) return null;
  const a = hex(Number(m[1]), Number(m[2]));
  return hexKey(a.q, a.r) === key ? a : null;
}

export function hexDistance(a: Axial, b: Axial): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr));
}

export function neighbours(a: Axial): Axial[] {
  return HEX_DIRECTIONS.map((d) => hex(a.q + d.q, a.r + d.r));
}

/** The hexes exactly `radius` away, walking round from the direction-4 corner (radius 0: the hex itself). */
export function ring(centre: Axial, radius: number): Axial[] {
  if (radius <= 0) return [hex(centre.q, centre.r)];
  const out: Axial[] = [];
  let cur = hex(centre.q + HEX_DIRECTIONS[4]!.q * radius, centre.r + HEX_DIRECTIONS[4]!.r * radius);
  for (let side = 0; side < 6; side++) {
    for (let i = 0; i < radius; i++) {
      out.push(cur);
      const d = HEX_DIRECTIONS[side]!;
      cur = hex(cur.q + d.q, cur.r + d.r);
    }
  }
  return out;
}

/** Every hex within `radius` of `centre`, centre first, then ring by ring. */
export function range(centre: Axial, radius: number): Axial[] {
  const out: Axial[] = [];
  for (let k = 0; k <= radius; k++) out.push(...ring(centre, k));
  return out;
}
