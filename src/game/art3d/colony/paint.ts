/**
 * 2D painters for the colony art: layered rock strata that tile left-right (and top-bottom between variants,
 * because every variant shares one edge profile), used for the rock cells, the deck, cavity walls and the
 * canyon. Everything here draws at the pixel size it is asked for.
 */
import { fbm, mulberry32 } from '../kit/noise';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D];
}

/** Muted earth strata: umber, grey-brown, sand, dark basalt. */
const PAL: readonly (readonly [number, number, number])[] = [
  [98, 84, 72],
  [78, 72, 68],
  [112, 94, 78],
  [66, 60, 58],
  [102, 90, 76],
  [86, 80, 76],
  [90, 74, 62],
];

export interface RockPaint {
  /** Output size in pixels. */
  w: number;
  h: number;
  variant: number;
  /** Strata per tile height (integer so the tile repeats vertically). */
  bands?: number;
  /** Brightness multiplier (the surrounding art darkens or hazes it). */
  tone?: number;
  /** Per-channel multiplier, e.g. a dusk haze. */
  tint?: readonly [number, number, number];
  /** 0..1 relief strength. */
  relief?: number;
}

/** A rock tile: periodic in x; variants differ inside but share their top and bottom edge exactly. */
export function paintRock(o: RockPaint): HTMLCanvasElement {
  const { w, h, variant } = o;
  const B = o.bands ?? 6;
  const tone = o.tone ?? 1;
  const tint = o.tint ?? [1, 1, 1];
  const relief = o.relief ?? 1;
  const [c, g] = makeCanvas(w, h);
  const W = c.width;
  const Hh = c.height;
  const bandCol: number[][] = [];
  const rb = mulberry32(77);
  for (let i = 0; i < B; i++) {
    const p = PAL[Math.floor(rb() * PAL.length)] as readonly number[];
    const k = 0.9 + rb() * 0.2;
    bandCol.push([p[0]! * k, p[1]! * k, p[2]! * k]);
  }
  const height = new Float32Array(W * Hh);
  const base = new Float32Array(W * Hh * 3);
  const sv = variant * 7;
  for (let y = 0; y < Hh; y++) {
    const v = y / Hh;
    const e = Math.sin(Math.PI * v) ** 2;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const warp =
        fbm(u * 3, v * 3, 3, 3, 1) * (1 - e) + fbm(u * 3, v * 3, 3, 3, 10 + sv) * e - 0.5;
      const vv = v + 0.035 * Math.sin(2 * Math.PI * (v * 2 + 0.3));
      const tilt = 0.22 * Math.sin(2 * Math.PI * u + 1.1) + 0.12 * Math.sin(4 * Math.PI * u + 0.4);
      const s = vv * B + warp * 1.7 + tilt;
      const fl = Math.floor(s);
      const t = s - fl;
      const idx = (((fl % B) + B) % B) as number;
      const col = bandCol[idx] as number[];
      const grain = fbm(u * 36, v * 36, 2, 36, 5) - 0.5;
      const mix = fbm(u * 7, v * 7, 3, 7, 3) * (1 - e) + fbm(u * 7, v * 7, 3, 7, 30 + sv) * e;
      const crackF = fbm(u * 6, v * 6, 3, 6, 40) * (1 - e) + fbm(u * 6, v * 6, 3, 6, 50 + sv) * e;
      const crack = Math.abs(crackF - 0.5) < 0.004 ? 0.72 : 1;
      // Each stratum is darker at its foot (a shadowed ledge) and lighter on top.
      const ledge = 0.8 + 0.3 * Math.pow(t, 1.5);
      const m = ledge * (0.85 + mix * 0.3) * (1 + grain * 0.28) * crack * tone;
      const i = y * W + x;
      height[i] = t * t * 0.3 + grain * 0.55 + (crack < 1 ? -0.1 : 0);
      base[i * 3] = col[0]! * m * tint[0];
      base[i * 3 + 1] = col[1]! * m * tint[1];
      base[i * 3 + 2] = col[2]! * m * tint[2];
    }
  }
  const img = g.createImageData(W, Hh);
  for (let y = 0; y < Hh; y++) {
    const ym = (y + Hh - 1) % Hh;
    const yp = (y + 1) % Hh;
    for (let x = 0; x < W; x++) {
      const xm = (x + W - 1) % W;
      const xp = (x + 1) % W;
      const gx = height[y * W + xp]! - height[y * W + xm]!;
      const gy = height[yp * W + x]! - height[ym * W + x]!;
      const lit = 1 + (-gx * 0.8 - gy * 1.6) * relief;
      const i = y * W + x;
      const o4 = i * 4;
      img.data[o4] = Math.max(0, Math.min(255, base[i * 3]! * lit));
      img.data[o4 + 1] = Math.max(0, Math.min(255, base[i * 3 + 1]! * lit));
      img.data[o4 + 2] = Math.max(0, Math.min(255, base[i * 3 + 2]! * lit));
      img.data[o4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Draw `src` (any size) into `dst` scaled by `k`, e.g. a 3D layer over a painted background. */
export function layer(dst: HTMLCanvasElement, src: HTMLCanvasElement, x = 0, y = 0): void {
  const g = dst.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(src, x, y);
}
