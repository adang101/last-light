/**
 * K3: what stands between the ships. The Ember's Flak is a wall of small bursts hung in space, one arc for each layer; the
 * Aegis screen is a field, a curved sheet of six-sided cells of light; the Pale hang slabs of bone and ash between, which
 * give none. A field lights where it is struck (`screenFlare`). Each
 * layer is one tall crescent (concave toward its owner) in five looks: whole, two idle beats, then breaking in four frames.
 * Drawn for a ship that faces right; the scene flips the enemy's. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { BONE, EMBER, FLASH, HULL, IVORY, TEAL } from '../palette';
import { hash } from '../tiles';
import { tn, vnoise } from './sculpt';

export const SCREEN_KINDS = ['flak', 'lattice', 'skin'] as const;
export type ScreenKind = (typeof SCREEN_KINDS)[number];

/** 0..3 idle (loop, 160 ms), 4..8 breaking (70 ms, once). Reduced motion: 0 stands, then gone. */
export const SCREEN_IDLE = 4;
export const SCREEN_BREAK = 5;
export const SCREEN_FRAMES = SCREEN_IDLE + SCREEN_BREAK;
export const SCREEN_IDLE_MS = 160;
export const SCREEN_BREAK_MS = 70;
/** Width of a layer's picture, and how far apart layers are hung. */
export const SCREEN_W = 72;
export const SCREEN_GAP = 16;

/** A layer `h` px tall. The crescent's middle is at x = 48. */
export function screenLayer(kind: ScreenKind, h: number, frame: number, layer = 0): PixelBuffer {
  const b = new PixelBuffer(SCREEN_W, h);
  const brk = frame >= SCREEN_IDLE ? frame - SCREEN_IDLE + 1 : 0;
  const k = brk / SCREEN_BREAK;
  const seed = 500 + layer * 31;
  const at = lip;
  const gone = (key: number): boolean => brk > 0 && hash(key, layer, seed + 9) < k * k * 1.15;
  if (kind === 'flak') {
    const n = Math.round(h / 11);
    for (let i = 0; i < n; i++) {
      if (gone(i)) continue;
      const t = (i + 0.5) / n;
      const x = Math.round(at(t) + (hash(i, 1, seed) - 0.5) * 9 - brk * 2);
      const y = Math.round(t * h + (hash(i, 2, seed) - 0.5) * 4 + brk * brk * 0.8);
      // each burst has its own clock: flash, puff, puff thinning
      const c = brk ? 3 : (frame + Math.floor(hash(i, 3, seed) * 4)) % 4;
      if (c === 0) {
        for (let d = -4; d <= 4; d++) {
          b.set(x + d, y, tn(Math.abs(d) < 2 ? IVORY : FLASH, Math.abs(d) < 2 ? 5 : 2));
          b.set(x, y + d, tn(Math.abs(d) < 2 ? IVORY : FLASH, Math.abs(d) < 2 ? 5 : 2));
        }
        b.rect(x - 1, y - 1, 3, 3, tn(FLASH, 3));
        for (const [dx, dy] of [
          [-3, -3],
          [3, 3],
          [3, -3],
          [-3, 3],
        ] as const)
          b.set(x + dx, y + dy, tn(EMBER, 3));
      } else {
        const r = c === 1 ? 4 : c === 2 ? 5 : 4;
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            if (Math.hypot(dx, dy) > r + 0.3 || (c === 3 && hash(x + dx, y + dy, seed) < 0.45))
              continue;
            b.set(x + dx, y + dy, tn(HULL, dx + dy < -r * 0.5 ? 6 : dx + dy < r * 0.5 ? 5 : 4));
          }
        if (c === 1) b.rect(x - 1, y - 1, 2, 2, tn(EMBER, 3));
      }
    }
  } else if (kind === 'lattice') field(b, h, frame, layer, brk, k);
  else ash(b, h, frame, layer, brk, k);
  return b;
}

/** The edge of a layer: where its outer lip stands `t` of the way down. */
const lip = (t: number): number => 48 - 40 * (2 * t - 1) ** 2;

/** How far a point is from the edges of the hexagon it lies in (0 on an edge), and which hexagon that is. */
function hexAt(u: number, v: number, r: number): { edge: number; q: number; s: number } {
  const w = r * Math.sqrt(3);
  const near = (row: number): [number, number, number] => {
    const off = row & 1 ? w / 2 : 0;
    const q = Math.round((u - off) / w);
    return [q, u - off - q * w, v - row * r * 1.5];
  };
  const r0 = Math.floor(v / (r * 1.5));
  const [a, b] = [near(r0), near(r0 + 1)];
  const [c, s] = a[1] ** 2 + a[2] ** 2 < b[1] ** 2 + b[2] ** 2 ? [a, r0] : [b, r0 + 1];
  const x = Math.abs(c[1]);
  const y = Math.abs(c[2]);
  return { edge: w / 2 - Math.max(x, x / 2 + (y * Math.sqrt(3)) / 2), q: c[0], s };
}

/** How deep a layer of the Aegis field is on the page: a curved sheet seen nearly edge on. */
const FIELD_D = 30;

/** The Aegis field: a curved sheet of six-sided cells, brightest where it is seen edge on, with one slow breath of light. */
function field(
  b: PixelBuffer,
  h: number,
  frame: number,
  layer: number,
  brk: number,
  k: number,
): void {
  for (let y = 0; y < h; y++) {
    const t = y / h;
    const mid = lip(t);
    // the sheet closes toward its ends
    const deep = FIELD_D * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) + 3;
    for (let d = 0; d <= deep; d++) {
      const x = Math.round(mid) - d;
      const c = d / deep;
      // cells lie on the sheet: they crowd together at the lip
      const u = Math.acos(1 - Math.min(1, c)) * FIELD_D * 0.92;
      const { edge, q, s } = hexAt(u, y + layer * 5, 9);
      const key = q * 31 + s;
      if (brk && hash(key, layer, 509) < k * 1.1) continue;
      const drop = brk ? Math.round(hash(key, layer, 510) * brk * brk * 0.9) : 0;
      const breath = (s + frame * 2 + layer * 3) % 8 < 1;
      if (d === 0) b.set(x, y + drop, tn(TEAL, 4));
      else if (d === 1) b.set(x, y + drop, tn(TEAL, 3));
      else if (edge < 0.75)
        b.set(x, y + drop, tn(TEAL, (c < 0.3 ? 3 : 2) + (breath || brk ? 1 : 0)));
      else if (c > 0.94) b.set(x, y + drop, tn(TEAL, 2));
      else {
        // the cell's own faint light: thin near the lip, almost nothing at the back
        const gate = (x + y) % 2 === 0 && (c < 0.3 || (y % 4 < 2 && x % 2 === 0 && c < 0.75));
        if (gate || (breath && (x + y) % 2 === 0)) b.set(x, y + drop, tn(TEAL, breath ? 2 : 1));
      }
    }
  }
}

/** What the Pale hang between themselves and a gun: a drift of slabs, bone and ash, dead weight that gives no light. */
function ash(
  b: PixelBuffer,
  h: number,
  frame: number,
  layer: number,
  brk: number,
  k: number,
): void {
  const n = Math.round(h / 17);
  const seed = 540 + layer * 17;
  const slab = (cx: number, cy: number, rx: number, ry: number, lean: number, i: number): void => {
    const wide = Math.ceil(rx + ry * Math.abs(lean) + 2);
    for (let y = -Math.ceil(ry + 2); y <= ry + 2; y++)
      for (let x = -wide; x <= wide; x++) {
        // a broken plate: flat facets, a bite out of it, never round
        const u = x + y * lean;
        const rough = (vnoise(x + i * 40, y + layer * 60, 6, seed) - 0.5) * 0.5;
        const e = Math.max(
          Math.abs(u) / rx,
          Math.abs(y) / ry,
          (Math.abs(u) / rx + Math.abs(y) / ry) * 0.72,
        );
        if (e + rough > 1) continue;
        const face = -u / rx - y / ry + (vnoise(x + i * 9, y, 7, seed + 1) - 0.5) * 1.1;
        const rim = e + rough > 0.8;
        const t = rim ? (face > 0.5 ? 4 : 0) : face > 0.45 ? 3 : face > -0.5 ? 2 : 1;
        const crack = Math.abs(vnoise(x + i * 13, y + 7, 6, seed + 2) - 0.5) < 0.05;
        b.set(Math.round(cx + x), Math.round(cy + y), tn(BONE, crack ? 0 : t));
      }
  };
  for (const back of [true, false])
    for (let i = 0; i < n; i++) {
      if (brk && hash(i, layer, seed + 9) < k * k * 1.1) continue;
      const t = (i + 0.5) / n;
      const bob = Math.round(Math.sin((frame / SCREEN_IDLE) * Math.PI * 2 + i * 1.9));
      const x =
        lip(t) - (back ? 17 : 7) + (hash(i, 1, seed) - 0.5) * 6 - brk * (1 + hash(i, 5, seed) * 3);
      const y = t * h + (back ? 8 : 0) + bob + brk * brk * (0.4 + hash(i, 6, seed));
      const big = 0.75 + hash(i, back ? 2 : 3, seed) * 0.5;
      // each lies along the curve, like scales
      const lean = (160 * (2 * t - 1)) / h + (hash(i, 4, seed) - 0.5) * 0.35;
      slab(x, y, (back ? 5 : 6.5) * big, (back ? 12 : 16) * big, lean, i + (back ? 50 : 0));
    }
  // the ash they shed, hanging where it fell
  for (let i = 0; i < h * 0.7; i++) {
    const t = hash(i, 7, seed);
    const x = Math.round(lip(t) - 26 * hash(i, 8, seed) + 5);
    const y = Math.round(t * h + brk * 2);
    if (!b.get(x, y)) b.set(x, y, tn(BONE, 1 + (i % 3 === 0 ? 1 : 0)));
  }
}

/** Where a layer is struck: the field's cells light round the place and cool (the Pale's slabs only throw ash). */
export const FLARE_FRAMES = 4;
export const FLARE_MS = 90;
export const FLARE = { w: 56, h: 72, x: 40 } as const;
export function screenFlare(kind: ScreenKind, frame: number): PixelBuffer {
  const b = new PixelBuffer(FLARE.w, FLARE.h);
  const cy = FLARE.h / 2;
  const reach = [15, 25, 32, 34][frame] as number;
  for (let y = 0; y < FLARE.h; y++)
    for (let x = 0; x < FLARE.w; x++) {
      const dx = (FLARE.x - x) * 1.5;
      const r = Math.hypot(dx, y - cy);
      if (r > reach || x > FLARE.x) continue;
      if (kind !== 'lattice') {
        const g = vnoise(x + frame * 5, y, 5, 571);
        if (g > 0.42 + frame * 0.1 && hash(x, y, 572 + frame) < 0.75 - frame * 0.16)
          b.set(x, y, tn(BONE, g > 0.72 ? 3 : 2));
        continue;
      }
      const u = Math.acos(1 - Math.min(1, (FLARE.x - x) / FIELD_D)) * FIELD_D * 0.92;
      const { edge, q, s } = hexAt(u, y + 4, 9);
      const heat = 1 - r / reach - hash(q, s, 573) * 0.35 - frame * 0.14;
      if (edge < 1.1) b.set(x, y, heat > 0.05 ? tn(IVORY, 5) : tn(TEAL, 4 - (frame > 2 ? 1 : 0)));
      else if (heat > 0.3) b.set(x, y, tn(TEAL, heat > 0.55 ? 4 : 3));
      else if (heat > 0 && (x + y) % 2 === 0) b.set(x, y, tn(TEAL, 3));
    }
  return b;
}
