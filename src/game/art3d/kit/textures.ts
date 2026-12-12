import * as THREE from 'three';
import { fbm, ridged, vnoise, smoothstep, clamp01, mix, mulberry32 } from './noise';

export interface PBRSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  /** R=ambient occlusion, G=roughness, B=metalness (glTF packing) */
  orm: THREE.CanvasTexture;
  /** tile size in meters */
  tile: number;
}

/** out = [height, r, g, b, roughness, metal, ao] ; u,v in [0,1) */
type Shade = (u: number, v: number, out: Float32Array) => void;

function bake(size: number, tile: number, normalStrength: number, shade: Shade): PBRSet {
  const n = size * size;
  const H = new Float32Array(n);
  const data = new Float32Array(n * 6);
  const out = new Float32Array(7);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      shade(x / size, y / size, out);
      const i = y * size + x;
      H[i] = out[0];
      data.set(out.subarray(1, 7), i * 6);
    }
  }
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  const cA = mk();
  const cN = mk();
  const cO = mk();
  const iA = cA.getContext('2d')!.createImageData(size, size);
  const iN = cN.getContext('2d')!.createImageData(size, size);
  const iO = cO.getContext('2d')!.createImageData(size, size);
  const b8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1 + size) % size) * size;
    const yp = ((y + 1) % size) * size;
    const y0 = y * size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (H[y0 + xp] - H[y0 + xm]) * normalStrength;
      const dy = (H[yp + x] - H[ym + x]) * normalStrength;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = y0 + x;
      const p = i * 4;
      iN.data[p] = b8(-dx * il * 0.5 + 0.5);
      iN.data[p + 1] = b8(dy * il * 0.5 + 0.5); // flipY texture: +Y up in tangent space
      iN.data[p + 2] = b8(il * 0.5 + 0.5);
      iN.data[p + 3] = 255;
      const d = i * 6;
      iA.data[p] = b8(data[d]);
      iA.data[p + 1] = b8(data[d + 1]);
      iA.data[p + 2] = b8(data[d + 2]);
      iA.data[p + 3] = 255;
      iO.data[p] = b8(data[d + 5]);
      iO.data[p + 1] = b8(data[d + 3]);
      iO.data[p + 2] = b8(data[d + 4]);
      iO.data[p + 3] = 255;
    }
  }
  cA.getContext('2d')!.putImageData(iA, 0, 0);
  cN.getContext('2d')!.putImageData(iN, 0, 0);
  cO.getContext('2d')!.putImageData(iO, 0, 0);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  return { map: tex(cA, true), normalMap: tex(cN, false), orm: tex(cO, false), tile };
}

// distance (0 on the line) to nearest grid line, in "cells"
const gridD = (t: number, n: number) => {
  const f = (t * n) % 1;
  return Math.min(f, 1 - f);
};
const line = (t: number, n: number, w: number) => 1 - smoothstep(w * 0.5, w, gridD(t, n));
const hex = (h: number): [number, number, number] => [
  ((h >> 16) & 255) / 255,
  ((h >> 8) & 255) / 255,
  (h & 255) / 255,
];
const srgbHex = hex;

function setC(out: Float32Array, c: [number, number, number], k = 1) {
  out[1] = c[0] * k;
  out[2] = c[1] * k;
  out[3] = c[2] * k;
}

const cache = new Map<string, PBRSet>();
function memo(key: string, f: () => PBRSet) {
  let s = cache.get(key);
  if (!s) {
    s = f();
    cache.set(key, s);
  }
  return s;
}

export function concreteSet(size = 2048): PBRSet {
  return memo('concrete', () =>
    bake(size, 4, 3.2, (u, v, o) => {
      const big = fbm(u * 6, v * 6, 4, 6, 3);
      const mid = fbm(u * 24, v * 24, 4, 24, 5);
      const fine = vnoise(u * 256, v * 256, 256, 256, 9);
      const pores = smoothstep(0.76, 0.9, vnoise(u * 180, v * 180, 180, 180, 21));
      // vertical rain streaks
      const streak = fbm(u * 40, v * 3, 3, 40, 11);
      const stain = smoothstep(0.5, 0.8, streak) * 0.5 * (0.5 + big);
      const joint = Math.max(line(u, 2, 0.012), line(v, 2, 0.012));
      const tie =
        smoothstep(0.012, 0.006, Math.hypot(gridD(u, 4) / 4 - 0.0, gridD(v, 4) / 4)) *
        (gridD(u, 2) < 0.1 || gridD(v, 2) < 0.1 ? 0 : 1);
      let g = 0.5 + (big - 0.5) * 0.28 + (mid - 0.5) * 0.14 + (fine - 0.5) * 0.06;
      g *= 1 - stain * 0.35;
      g *= 1 - pores * 0.35;
      g *= 1 - joint * 0.55;
      g *= 1 - tie * 0.5;
      setC(o, [g * 1.02, g * 0.995, g * 0.96]);
      o[0] = (mid - 0.5) * 0.25 + (fine - 0.5) * 0.06 - pores * 0.25 - joint * 0.9 - tie * 0.5;
      o[4] = 0.78 + (mid - 0.5) * 0.25 + stain * 0.1 - joint * 0.1;
      o[5] = 0;
      o[6] = 1 - pores * 0.5 - joint * 0.6 - tie * 0.4;
    }),
  );
}

export function rockSet(size = 2048): PBRSet {
  return rockWith('rock', size, [0x585049, 0x75695e, 0x3f3d3d]);
}

/** Canyon rock: greyer rust and earth browns than the outskirts rock, with more value variation. */
export function canyonRockSet(size = 2048): PBRSet {
  return rockWith('rock_canyon', size, [0x514e4b, 0x726e69, 0x363534]);
}

/** Cool grey stone (dry-stone walls, grey cliff faces): the same strata and cracks without the rust. */
export function stoneSet(size = 2048): PBRSet {
  return rockWith('stone', size, [0x66645f, 0x8a8782, 0x44434a]);
}

function rockWith(key: string, size: number, palette: [number, number, number]): PBRSet {
  return memo(key, () =>
    bake(size, 6, 5.5, (u, v, o) => {
      const r1 = ridged(u * 5, v * 5, 5, 5, 4);
      const base = fbm(u * 8, v * 8, 5, 8, 7);
      const strata = vnoise(u * 3 + base * 0.4, v * 38 + base * 1.6, 3, 38, 13);
      const crack = smoothstep(0.8, 0.95, ridged(u * 6, v * 6, 4, 6, 21));
      const fine = fbm(u * 64, v * 64, 3, 64, 33);
      const h = r1 * 0.55 + strata * 0.25 + fine * 0.2 - crack * 0.5;
      const warm = fbm(u * 4, v * 4, 3, 4, 41);
      const a = srgbHex(palette[0]);
      const b = srgbHex(palette[1]);
      const c = srgbHex(palette[2]);
      const m1 = smoothstep(0.35, 0.7, warm);
      const m2 = smoothstep(0.45, 0.75, strata);
      const col: [number, number, number] = [
        mix(mix(a[0], b[0], m1), c[0], m2 * 0.6),
        mix(mix(a[1], b[1], m1), c[1], m2 * 0.6),
        mix(mix(a[2], b[2], m1), c[2], m2 * 0.6),
      ];
      const k = 0.55 + h * 0.75 - crack * 0.5;
      setC(o, col, k * 1.25);
      o[0] = h * 1.1;
      o[4] = 0.88 - fine * 0.15;
      o[5] = 0;
      o[6] = 1 - crack * 0.7 - (1 - h) * 0.25;
    }),
  );
}

export function dustSet(size = 1024): PBRSet {
  return memo('dust', () =>
    bake(size, 8, 2.2, (u, v, o) => {
      const big = fbm(u * 5, v * 5, 5, 5, 61);
      const rip = fbm(u * 22 + big * 2, v * 6, 3, 22, 62);
      const fine = vnoise(u * 300, v * 300, 300, 300, 63);
      const peb = smoothstep(0.9, 0.97, vnoise(u * 90, v * 90, 90, 90, 64)) * 0.6;
      const a = srgbHex(0x6b5a45);
      const b = srgbHex(0x9a8062);
      const k = 0.85 + (big - 0.5) * 0.5 - peb * 0.2 + (fine - 0.5) * 0.12;
      setC(o, [mix(a[0], b[0], rip), mix(a[1], b[1], rip), mix(a[2], b[2], rip)], k);
      o[0] = rip * 0.3 + peb * 0.35 + (fine - 0.5) * 0.1;
      o[4] = 0.95;
      o[5] = 0;
      o[6] = 1 - peb * 0.2;
    }),
  );
}

export function ashSet(size = 1024): PBRSet {
  return memo('ash', () =>
    bake(size, 8, 2, (u, v, o) => {
      const big = fbm(u * 6, v * 6, 5, 6, 71);
      const fine = vnoise(u * 280, v * 280, 280, 280, 72);
      const ember = smoothstep(0.88, 0.96, fbm(u * 30, v * 30, 3, 30, 73));
      const g = 0.075 + big * 0.1 + (fine - 0.5) * 0.04;
      setC(o, [g * 1.05, g, g * 0.95]);
      o[0] = big * 0.3 + fine * 0.1;
      o[4] = 0.97;
      o[5] = 0;
      o[6] = 1;
      void ember;
    }),
  );
}

export function asphaltSet(size = 2048): PBRSet {
  return memo('asphalt', () =>
    bake(size, 4, 2.6, (u, v, o) => {
      const big = fbm(u * 5, v * 5, 4, 5, 81);
      const agg = vnoise(u * 400, v * 400, 400, 400, 82);
      const agg2 = vnoise(u * 160, v * 160, 160, 160, 83);
      const crack = smoothstep(0.9, 0.97, ridged(u * 4, v * 4, 5, 4, 84));
      const oil = smoothstep(0.55, 0.8, fbm(u * 9, v * 9, 3, 9, 85));
      let g = 0.15 + (big - 0.5) * 0.06 + (agg - 0.5) * 0.07 + (agg2 - 0.5) * 0.05;
      g *= 1 - oil * 0.25;
      g *= 1 - crack * 0.7;
      setC(o, [g, g * 1.01, g * 1.04]);
      o[0] = (agg - 0.5) * 0.2 + (agg2 - 0.5) * 0.15 - crack * 0.8;
      o[4] = 0.88 - oil * 0.35 + (agg - 0.5) * 0.1;
      o[5] = 0;
      o[6] = 1 - crack * 0.5;
    }),
  );
}

/** painted hard-surface panels with rivets, grooves and edge wear (albedo is near-neutral: tint with material.color) */
export function panelSet(size = 2048): PBRSet {
  return memo('panel', () =>
    bake(size, 2, 4.5, (u, v, o) => {
      const n = 4; // panels per tile
      const groove = Math.max(line(u, n, 0.016), line(v, n, 0.016));
      const gd = Math.min(gridD(u, n), gridD(v, n)) / n;
      // rivet rows near groove
      const ru = (u * n * 6) % 1;
      const rv = (v * n * 6) % 1;
      const nearU = gridD(u, n) / n < 0.02 && gridD(u, n) / n > 0.011;
      const nearV = gridD(v, n) / n < 0.02 && gridD(v, n) / n > 0.011;
      const dotU = nearU ? 1 - smoothstep(0.1, 0.22, Math.hypot(ru - 0.5, 0)) : 0;
      const dotV = nearV ? 1 - smoothstep(0.1, 0.22, Math.hypot(rv - 0.5, 0)) : 0;
      const riv = Math.max(dotU * (nearU ? 1 : 0), dotV * (nearV ? 1 : 0)) * 0.9;
      const wear =
        smoothstep(0.55, 0.85, fbm(u * 14, v * 14, 4, 14, 91)) * smoothstep(0.03, 0.0, gd - 0.004);
      const scratch = smoothstep(
        0.93,
        0.98,
        vnoise(u * 8 + fbm(u * 30, v * 30, 2, 30, 94), v * 300, 8, 300, 92),
      );
      const dirt = fbm(u * 10, v * 10, 5, 10, 93);
      const panelTone = vnoise(Math.floor(u * n), Math.floor(v * n), 64, 64, 97) * 0.06;
      let g = 0.82 - (dirt - 0.5) * 0.22 - groove * 0.35 - panelTone;
      g *= 1 - scratch * 0.1;
      const metal = Math.min(1, wear * 0.9 + scratch * 0.5);
      g = mix(g, 0.62, metal * 0.7);
      setC(o, [g, g, g]);
      o[0] = -groove * 0.55 + riv * 0.12 + (dirt - 0.5) * 0.02 - scratch * 0.05;
      o[4] = mix(0.5 + (dirt - 0.5) * 0.25, 0.38, metal);
      o[5] = metal;
      o[6] = 1 - groove * 0.7;
    }),
  );
}

export function rustSet(size = 2048): PBRSet {
  return memo('rust', () =>
    bake(size, 2, 4, (u, v, o) => {
      const groove = Math.max(line(u, 2, 0.014), line(v, 4, 0.014));
      const rustN = fbm(u * 7, v * 7, 5, 7, 101);
      const rustM = smoothstep(0.45, 0.68, rustN + (1 - groove) * 0);
      const fine = fbm(u * 120, v * 120, 3, 120, 103);
      const streak = fbm(u * 50, v * 4, 3, 50, 104);
      const steel = 0.32 + (fine - 0.5) * 0.12 - streak * 0.06;
      const r = srgbHex(0x7a3a1a);
      const r2 = srgbHex(0x3d2012);
      const mixr = fbm(u * 25, v * 25, 3, 25, 105);
      const rc: [number, number, number] = [
        mix(r[0], r2[0], mixr),
        mix(r[1], r2[1], mixr),
        mix(r[2], r2[2], mixr),
      ];
      o[1] = mix(steel, rc[0], rustM) * (1 - groove * 0.5);
      o[2] = mix(steel * 1.01, rc[1], rustM) * (1 - groove * 0.5);
      o[3] = mix(steel * 1.04, rc[2], rustM) * (1 - groove * 0.5);
      o[0] = rustM * (fine * 0.3 + 0.15) - groove * 0.5;
      o[4] = mix(0.5, 0.92, rustM);
      o[5] = mix(0.85, 0.05, rustM);
      o[6] = 1 - groove * 0.5 - rustM * 0.2;
    }),
  );
}

export function corrugatedSet(size = 1024): PBRSet {
  return memo('corrugated', () =>
    bake(size, 2, 6, (u, v, o) => {
      const ridge = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 16);
      const dirt = fbm(u * 6, v * 6, 5, 6, 111);
      const wear = smoothstep(0.55, 0.75, fbm(u * 18, v * 18, 4, 18, 112));
      const sh = 0.62 + (dirt - 0.5) * 0.3 - (1 - ridge) * 0.08;
      const g = mix(sh, 0.4, wear * 0.4);
      setC(o, [g, g, g]);
      o[0] = ridge * 0.9;
      o[4] = mix(0.55, 0.8, wear);
      o[5] = wear * 0.5;
      o[6] = 0.6 + ridge * 0.4;
    }),
  );
}

export function woodSet(size = 1024): PBRSet {
  return memo('wood', () =>
    bake(size, 2, 3, (u, v, o) => {
      const plank = Math.floor(v * 8);
      const pv = (v * 8) % 1;
      const grain = fbm(u * 6 + plank * 3.7, pv * 40 + plank * 7, 4, 6, 121 + plank);
      const tone = vnoise(plank, 0, 64, 64, 123) * 0.4;
      const gap = smoothstep(0.03, 0.0, Math.min(pv, 1 - pv));
      const c1 = srgbHex(0x6b4a2e);
      const c2 = srgbHex(0x3c2616);
      const m = clamp01(grain * 1.2 + tone - 0.1);
      const k = 1 - gap * 0.8;
      setC(o, [mix(c2[0], c1[0], m) * k, mix(c2[1], c1[1], m) * k, mix(c2[2], c1[2], m) * k]);
      o[0] = grain * 0.1 - gap * 0.6;
      o[4] = 0.55 + grain * 0.2;
      o[5] = 0;
      o[6] = 1 - gap * 0.7;
    }),
  );
}

export function plasterSet(size = 1024): PBRSet {
  return memo('plaster', () =>
    bake(size, 3, 1.6, (u, v, o) => {
      const big = fbm(u * 4, v * 4, 5, 4, 131);
      const fine = vnoise(u * 400, v * 400, 400, 400, 132);
      const g = 0.82 + (big - 0.5) * 0.18 + (fine - 0.5) * 0.04;
      setC(o, [g, g * 0.985, g * 0.95]);
      o[0] = (big - 0.5) * 0.15 + fine * 0.05;
      o[4] = 0.88;
      o[5] = 0;
      o[6] = 1;
    }),
  );
}

/* ---------- single-purpose canvases ---------- */

export function chainLinkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(190,200,205,1)';
  g.lineWidth = 3;
  const s = 32;
  for (let i = -8; i < 16; i++) {
    g.beginPath();
    g.moveTo(i * s, 0);
    g.lineTo(i * s + 256, 256);
    g.stroke();
    g.beginPath();
    g.moveTo(i * s + 256, 0);
    g.lineTo(i * s, 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function softDotTexture(size = 64): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 4x4 sheet of soft billboard smoke puffs: lit from upper-left (rgb) with alpha. */
export function smokeSheet(): THREE.CanvasTexture {
  const cells = 4;
  const cs = 256;
  const c = document.createElement('canvas');
  c.width = c.height = cs * cells;
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const seed = cy * cells + cx + 1;
      const R = mulberry32(seed * 977);
      const ox = R() * 50;
      const oy = R() * 50;
      for (let y = 0; y < cs; y++) {
        for (let x = 0; x < cs; x++) {
          const u = x / cs - 0.5;
          const v = y / cs - 0.5;
          const r = Math.hypot(u, v) * 2;
          const w = fbm(ox + u * 3.2 + 8, oy + v * 3.2 + 8, 5, 4096, seed);
          const w2 = fbm(ox + u * 9 + 3, oy + v * 9 + 3, 3, 4096, seed + 40);
          let a = (1 - smoothstep(0.25, 1.0, r + (w - 0.5) * 0.9)) * (0.6 + w2 * 0.6);
          a = clamp01(a * 1.25);
          // faux lighting: gradient from upper-left plus self shadow from density
          const lit = clamp01(0.55 - u * 0.7 - v * 0.7 + (w - 0.5) * 0.9);
          const p = ((cy * cs + y) * c.width + cx * cs + x) * 4;
          const l = 0.25 + lit * 0.75;
          img.data[p] = img.data[p + 1] = img.data[p + 2] = Math.round(255 * l);
          img.data[p + 3] = Math.round(255 * a);
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 4x2 sheet of flame tongues (alpha = shape, rgb = temperature gradient white->orange->red) */
export function flameSheet(): THREE.CanvasTexture {
  const cols = 4;
  const rows = 2;
  const cw = 128;
  const ch = 256;
  const c = document.createElement('canvas');
  c.width = cw * cols;
  c.height = ch * rows;
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  for (let ry = 0; ry < rows; ry++) {
    for (let rx = 0; rx < cols; rx++) {
      const seed = ry * cols + rx + 7;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const u = x / cw - 0.5;
          const t = 1 - y / ch; // 0 bottom .. 1 top
          const wob = (fbm(seed * 3 + t * 2.5, 0.5, 3, 4096, seed) - 0.5) * 0.5 * t;
          const width = (1 - t) * 0.5 + 0.06;
          const d = Math.abs(u - wob) / width;
          const noise = fbm(u * 5 + seed, t * 6 - seed, 4, 4096, seed + 3);
          let a =
            (1 - smoothstep(0.35, 1, d + (noise - 0.5) * 0.7)) *
            (1 - smoothstep(0.55, 1, t + (noise - 0.5) * 0.5));
          a = clamp01(a * 1.3);
          const heat = clamp01(1 - t * 1.1 - d * 0.35 + (noise - 0.5) * 0.4);
          const p = ((ry * ch + y) * c.width + rx * cw + x) * 4;
          img.data[p] = 255;
          img.data[p + 1] = Math.round(255 * clamp01(0.25 + heat * 0.9));
          img.data[p + 2] = Math.round(255 * clamp01(heat * heat * 0.8 - 0.1));
          img.data[p + 3] = Math.round(255 * a);
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function brickSet(size = 2048): PBRSet {
  return memo('brick', () =>
    bake(size, 3, 4.2, (u, v, o) => {
      const rows = 24;
      const row = Math.floor(v * rows);
      const off = row % 2 ? 0.5 : 0;
      const cols = 12;
      const bu = u * cols + off;
      const col = Math.floor(bu);
      const fu = bu - col;
      const fv = v * rows - row;
      const mortar = Math.min(
        smoothstep(0.0, 0.08, fu) * smoothstep(0.0, 0.08, 1 - fu),
        smoothstep(0.0, 0.14, fv) * smoothstep(0.0, 0.14, 1 - fv),
      );
      const tone = vnoise(col + off * 3, row, 64, 64, 141);
      const tone2 = vnoise(col * 3 + 7, row * 3 + 1, 64, 64, 142);
      const grain = fbm(u * 80, v * 80, 4, 80, 143);
      const stain = fbm(u * 5, v * 2, 4, 5, 144);
      const c1 = srgbHex(0x645850);
      const c2 = srgbHex(0x7a6e64);
      const c3 = srgbHex(0x40393a);
      const m = tone * 0.6 + tone2 * 0.4;
      const brick: [number, number, number] = [
        mix(mix(c3[0], c1[0], m), c2[0], tone2 * 0.4),
        mix(mix(c3[1], c1[1], m), c2[1], tone2 * 0.4),
        mix(mix(c3[2], c1[2], m), c2[2], tone2 * 0.4),
      ];
      const k = 0.85 + (grain - 0.5) * 0.4 - stain * 0.12;
      const mort = 0.55 + (grain - 0.5) * 0.15;
      o[1] = mix(mort * 0.95, brick[0] * k, mortar);
      o[2] = mix(mort * 0.92, brick[1] * k, mortar);
      o[3] = mix(mort * 0.88, brick[2] * k, mortar);
      o[0] = mortar * (0.55 + (grain - 0.5) * 0.4) - 0.2;
      o[4] = mix(0.95, 0.82, mortar);
      o[5] = 0;
      o[6] = 0.45 + mortar * 0.55;
    }),
  );
}

/** Crop rows running along u: muted olive-straw ridges and dark furrows, with a patchy crop density. */
export function fieldSet(size = 1024): PBRSet {
  return memo('field', () =>
    bake(size, 4, 2.4, (u, v, o) => {
      const rows = 4;
      const prof = 0.5 + 0.5 * Math.cos(v * rows * Math.PI * 2);
      const patch = fbm(u * 5, v * 5, 4, 5, 91);
      const crop = fbm(u * 60, v * 6, 3, 60, 92);
      const fine = vnoise(u * 300, v * 300, 300, 300, 93);
      const dens =
        smoothstep(0.2, 0.55, patch * 0.6 + crop * 0.5) * smoothstep(0.2, 0.7, prof) * 0.85;
      const soil = srgbHex(0x3b3229);
      const olive = srgbHex(0x6c6e48);
      const straw = srgbHex(0x80794f);
      const t = smoothstep(0.5, 0.85, patch);
      const leaf: [number, number, number] = [
        mix(olive[0], straw[0], t),
        mix(olive[1], straw[1], t),
        mix(olive[2], straw[2], t),
      ];
      const k = 0.62 + (fine - 0.5) * 0.16 + (prof - 0.5) * 0.18;
      setC(
        o,
        [mix(soil[0], leaf[0], dens), mix(soil[1], leaf[1], dens), mix(soil[2], leaf[2], dens)],
        k,
      );
      o[0] = prof * 0.45 + dens * 0.25 + (fine - 0.5) * 0.08;
      o[4] = 0.95;
      o[5] = 0;
      o[6] = 0.55 + prof * 0.45;
    }),
  );
}

/** Black fused glass: near-black violet with faint flow and pale hairline cracks, glossy but not a mirror. */
export function glassSet(size = 1024): PBRSet {
  return memo('glass', () =>
    bake(size, 6, 3, (u, v, o) => {
      const flow = fbm(u * 5 + fbm(u * 3, v * 3, 3, 3, 101) * 1.2, v * 5, 4, 5, 102);
      const fine = vnoise(u * 200, v * 200, 200, 200, 103);
      const crack = smoothstep(0.88, 0.95, ridged(u * 5, v * 5, 4, 5, 104));
      const hair = smoothstep(0.92, 0.97, ridged(u * 14, v * 14, 3, 14, 105)) * 0.6;
      const c = Math.max(crack, hair);
      const g = 0.06 + flow * 0.07 + (fine - 0.5) * 0.012;
      setC(o, [g * 1.0 + c * 0.3, g * 1.0 + c * 0.3, g * 1.02 + c * 0.32]);
      o[0] = flow * 0.08 - c * 0.5;
      o[4] = 0.55 + c * 0.35 + (fine - 0.5) * 0.08;
      o[5] = 0.05;
      o[6] = 1 - c * 0.5;
    }),
  );
}
