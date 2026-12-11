/**
 * Materials library. Human gear is matte and plain: solid-colour fabric, parkerized metal, wood, painted
 * steel and concrete, with wear only where it really happens (edge chips along UV borders, which on
 * bevelled boxes are the real edges; rust streaks under seams; a dust gradient climbing from the
 * ground). Only the Vael have any sheen. Textures are generated procedurally on canvases (no assets).
 */
import {
  CanvasTexture,
  Color,
  DoubleSide,
  LinearMipmapLinearFilter,
  Material,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from 'three';
import { FONT_DISPLAY } from '../ui/theme';

// ---------------------------------------------------------------------------------------------
// Noise
// ---------------------------------------------------------------------------------------------

function hash(x: number, y: number, s: number): number {
  let h =
    (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable value noise, 0..1. `period` is the lattice size across the unit square. */
export function vnoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = (a: number, b: number) =>
    hash(((a % period) + period) % period, ((b % period) + period) % period, seed);
  const a = w(xi, yi);
  const b = w(xi + 1, yi);
  const c = w(xi, yi + 1);
  const d = w(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function fbm(u: number, v: number, base: number, oct: number, seed: number): number {
  let amp = 0.5;
  let sum = 0;
  let norm = 0;
  let p = base;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(u, v, p, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function makeCanvas(w: number, h = w): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c: HTMLCanvasElement, srgb: boolean, repeat = false): CanvasTexture {
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.userData.shared = true;
  return t;
}

function rgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// ---------------------------------------------------------------------------------------------
// Surfaces
// ---------------------------------------------------------------------------------------------

export interface PlateOptions {
  /** Paint colour. */
  base: number;
  /** Bare metal showing through chips. */
  bare?: number;
  /** 0..1 amount of edge wear (thin chips along the borders only). */
  wear?: number;
  /** 0..1 dust gathering toward the bottom of the face. */
  grime?: number;
  /** Draw inset panel seams. */
  seams?: boolean;
  seed?: number;
  /** Fabric weave instead of plate. */
  weave?: boolean;
  /** Corrugation ribs across the face (count). */
  ribs?: number;
  /** Fine grain amplitude (concrete, canvas). */
  grain?: number;
  /** Vertical rust streaks (count) running down from the top edge or seams. */
  streaks?: number;
  streakColor?: number;
  rough?: number;
  metal?: number;
  size?: number;
}

interface PlateMaps {
  map: CanvasTexture;
  orm: CanvasTexture;
  bump: CanvasTexture;
}

function lcg(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function makePlate(o: PlateOptions): PlateMaps {
  const S = o.size ?? 128;
  const seed = o.seed ?? 1;
  const wear = o.wear ?? 0.3;
  const grime = o.grime ?? 0.25;
  const grain = o.grain ?? 0.025;
  const base = rgb(o.base);
  const bare = rgb(o.bare ?? 0x8b929a);
  const dust = rgb(0x6a5c4a);
  const map = makeCanvas(S);
  const orm = makeCanvas(S);
  const bump = makeCanvas(S);
  const mi = map.getContext('2d')!.createImageData(S, S);
  const oi = orm.getContext('2d')!.createImageData(S, S);
  const bi = bump.getContext('2d')!.createImageData(S, S);
  const rough0 = o.rough ?? 0.7;
  const metal0 = o.metal ?? 0.1;
  const ribs = o.ribs ?? 0;
  const rnd = lcg(seed * 31 + 7);
  // Streak columns: where water runs down from seams and rivets.
  const streakX: [number, number, number][] = [];
  for (let i = 0; i < (o.streaks ?? 0); i++)
    streakX.push([rnd(), 0.004 + rnd() * 0.008, 0.35 + rnd() * 0.55]);
  const streak = o.streakColor !== undefined ? rgb(o.streakColor) : rgb(0x6c3a22);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const i = (y * S + x) * 4;
      const edge = Math.min(u, v, 1 - u, 1 - v);
      const g = (hash(x, y, seed) - 0.5) * 2 * grain;
      let col: [number, number, number] = [base[0] * (1 + g), base[1] * (1 + g), base[2] * (1 + g)];
      let rough = rough0;
      let metal = metal0;
      let h = 0.5;
      if (o.weave) {
        const wv = (Math.sin(x * 2.4) * Math.sin(y * 2.4) + 1) * 0.5;
        col = mixRgb(col, [col[0] * 0.86, col[1] * 0.86, col[2] * 0.86], wv * 0.5);
        h = 0.4 + wv * 0.4;
      }
      if (ribs > 0) {
        const r = (Math.sin(u * Math.PI * 2 * ribs) + 1) / 2;
        h = 0.2 + r * 0.7;
        col = mixRgb(col, [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8], (1 - r) * 0.55);
      }
      if (o.seams) {
        const d = Math.abs(edge - 0.1);
        if (d < 0.006) {
          col = mixRgb(col, [0, 0, 0], 0.4);
          h = 0.2;
        }
      }
      // Rust streaks: soft vertical bands, strongest near the top and fading downwards.
      for (const [sx, sw, sa] of streakX) {
        const dx = Math.abs(u - sx);
        if (dx < sw * 2.2) {
          const a =
            (1 - dx / (sw * 2.2)) *
            sa *
            (1 - smooth(0.0, 0.95, v)) *
            (0.55 + 0.45 * hash(y, 3, seed));
          col = mixRgb(col, streak, Math.min(0.85, a));
          rough = Math.min(1, rough + a * 0.2);
        }
      }
      // Edge wear: a thin worn lip right at the border, with a few deterministic breaks.
      const chip = wear * 0.05 * (0.4 + hash(Math.floor(x / 5), Math.floor(y / 5), seed + 3));
      if (!o.weave && edge < chip) {
        col = [bare[0], bare[1], bare[2]];
        metal = Math.max(metal, 0.7);
        rough = 0.5;
        h = 0.35;
      } else if (!o.weave && edge < chip * 1.9) {
        col = mixRgb(col, bare, 0.22);
      }
      // Dust settles toward the bottom of each face.
      const dd = grime * smooth(0.55, 1.0, v) * 0.55;
      col = mixRgb(col, dust, dd);
      rough = Math.min(1, rough + dd * 0.25);
      mi.data[i] = col[0];
      mi.data[i + 1] = col[1];
      mi.data[i + 2] = col[2];
      mi.data[i + 3] = 255;
      oi.data[i] = 255;
      oi.data[i + 1] = Math.max(0, Math.min(255, rough * 255));
      oi.data[i + 2] = Math.max(0, Math.min(255, metal * 255));
      oi.data[i + 3] = 255;
      const hv = Math.max(0, Math.min(255, h * 255));
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = hv;
      bi.data[i + 3] = 255;
    }
  }
  map.getContext('2d')!.putImageData(mi, 0, 0);
  orm.getContext('2d')!.putImageData(oi, 0, 0);
  bump.getContext('2d')!.putImageData(bi, 0, 0);
  return { map: tex(map, true), orm: tex(orm, false), bump: tex(bump, false) };
}

/** Our own Corps emblem: a heavy double chevron over a bar inside a notched shield. */
export function drawChevron(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
): void {
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(-1, -0.7);
  g.lineTo(0, -1);
  g.lineTo(1, -0.7);
  g.lineTo(1, 0.15);
  g.lineTo(0, 1);
  g.lineTo(-1, 0.15);
  g.closePath();
  g.lineWidth = 0.16;
  g.strokeStyle = color;
  g.fillStyle = 'rgba(0,0,0,0)';
  g.stroke();
  g.fillStyle = color;
  for (const dy of [-0.38, 0.02]) {
    g.beginPath();
    g.moveTo(-0.62, dy + 0.34);
    g.lineTo(0, dy - 0.02);
    g.lineTo(0.62, dy + 0.34);
    g.lineTo(0.62, dy + 0.5);
    g.lineTo(0, dy + 0.14);
    g.lineTo(-0.62, dy + 0.5);
    g.closePath();
    g.fill();
  }
  g.fillRect(-0.5, 0.52, 1, 0.12);
  g.restore();
}

export function decalTexture(
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 128,
  h = 128,
): CanvasTexture {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d')!, w, h);
  const t = tex(c, true);
  t.userData.shared = true;
  return t;
}

export function numberDecal(text: string, color = '#d8d4c4'): CanvasTexture {
  return decalTexture(
    (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = color;
      g.font = `${h * 0.78}px ${FONT_DISPLAY}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.globalAlpha = 0.9;
      g.fillText(text, w / 2, h / 2 + h * 0.04);
      // Wear: knock chips out of the paint.
      g.globalCompositeOperation = 'destination-out';
      const r = lcg(text.length * 13 + 5);
      for (let i = 0; i < 14; i++) {
        g.globalAlpha = 0.35 + r() * 0.4;
        g.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 2);
      }
    },
    128,
    96,
  );
}

/** Soft radial blob for contact shadows / AO decals (black with alpha). */
export function blobTexture(): CanvasTexture {
  const S = 128;
  const c = makeCanvas(S);
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.9)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  const t = new CanvasTexture(c);
  t.userData.shared = true;
  return t;
}

/** Hexagon cell pattern for the Vael energy shield (alpha mask used as emissive + opacity). */
export function hexTexture(): CanvasTexture {
  const S = 256;
  const c = makeCanvas(S);
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  const r = 18;
  const h = Math.sqrt(3) * r;
  g.strokeStyle = '#fff';
  g.lineWidth = 2.2;
  for (let row = -1; row < S / h + 1; row++)
    for (let col = -1; col < S / (r * 1.5) + 1; col++) {
      const cx = col * r * 1.5;
      const cy = row * h + (col % 2 ? h / 2 : 0);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI / 3) * k;
        const px = cx + Math.cos(a) * (r - 1.5);
        const py = cy + Math.sin(a) * (r - 1.5);
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
      if (hash(col, row, 3) > 0.82) {
        g.fillStyle = 'rgba(255,255,255,0.28)';
        g.fill();
      }
    }
  return tex(c, false, true);
}

// ---------------------------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------------------------

/** Large ground texture: dusty rust-tan earth, pale ash drifts, gravel grain and a few thin cracks. */
export function groundTextures(
  size: number,
  seed: number,
): { map: CanvasTexture; bump: CanvasTexture; rough: CanvasTexture } {
  const S = size;
  const map = makeCanvas(S);
  const bump = makeCanvas(S);
  const rough = makeCanvas(S);
  const mi = map.getContext('2d')!.createImageData(S, S);
  const bi = bump.getContext('2d')!.createImageData(S, S);
  const ri = rough.getContext('2d')!.createImageData(S, S);
  const earth1 = rgb(0x6f6050);
  const earth2 = rgb(0x5a4d40);
  const sand = rgb(0x8a7b66);
  const ash = rgb(0x5f5d59);
  const dark = rgb(0x2c2622);
  const conc = rgb(0x77766f);
  const asph = rgb(0x34353a);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const big = fbm(u, v, 3, 3, seed);
      const mid = fbm(u, v, 10, 3, seed + 5);
      const fine = fbm(u, v, 64, 2, seed + 9);
      const cr = Math.abs(fbm(u, v, 7, 3, seed + 13) - 0.5);
      const crack = 1 - smooth(0.0, 0.007, cr);
      const ashAmt = smooth(0.58, 0.8, fbm(u, v, 4, 3, seed + 21));
      let c = mixRgb(earth2, earth1, big);
      c = mixRgb(c, sand, smooth(0.45, 0.85, mid) * 0.4);
      c = mixRgb(c, ash, ashAmt * 0.5);
      // Colony paving: broken concrete patches and worn asphalt, with scattered rubble flecks.
      const pave = smooth(0.52, 0.62, fbm(u, v, 2, 3, seed + 31));
      const road = smooth(0.58, 0.66, fbm(u, v, 3, 3, seed + 41));
      c = mixRgb(c, conc, pave * 0.55);
      c = mixRgb(c, asph, road * 0.6);
      const fleck = smooth(0.78, 0.9, fbm(u, v, 90, 1, seed + 51));
      c = mixRgb(c, rgb(0x8d8678), fleck * 0.5);
      const k = 0.9 + fine * 0.2;
      c = [c[0] * k, c[1] * k, c[2] * k];
      c = mixRgb(c, dark, crack * 0.3);
      const i = (y * S + x) * 4;
      mi.data[i] = c[0];
      mi.data[i + 1] = c[1];
      mi.data[i + 2] = c[2];
      mi.data[i + 3] = 255;
      const h = 0.4 + mid * 0.3 + fine * 0.25 - crack * 0.25;
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = Math.max(0, Math.min(255, h * 255));
      bi.data[i + 3] = 255;
      ri.data[i] = 255;
      ri.data[i + 1] = 215 + fine * 30;
      ri.data[i + 2] = 0;
      ri.data[i + 3] = 255;
    }
  map.getContext('2d')!.putImageData(mi, 0, 0);
  bump.getContext('2d')!.putImageData(bi, 0, 0);
  rough.getContext('2d')!.putImageData(ri, 0, 0);
  return {
    map: tex(map, true, true),
    bump: tex(bump, false, true),
    rough: tex(rough, false, true),
  };
}

/** Caution stripes (used sparingly: pump covers, ramp edges). */
function hazardTexture(a: string, b: string, size = 128): CanvasTexture {
  const c = makeCanvas(size);
  const g = c.getContext('2d')!;
  g.fillStyle = b;
  g.fillRect(0, 0, size, size);
  g.fillStyle = a;
  const step = size / 4;
  for (let x = -size; x < size * 2; x += step * 2) {
    g.beginPath();
    g.moveTo(x, size);
    g.lineTo(x + step, size);
    g.lineTo(x + step + size, 0);
    g.lineTo(x + size, 0);
    g.closePath();
    g.fill();
  }
  return tex(c, true, true);
}

/** Plank texture: long grain streaks along u, a plank seam or two, nothing blotchy. */
function woodTexture(base: number, seed: number): { map: CanvasTexture; bump: CanvasTexture } {
  const S = 128;
  const map = makeCanvas(S);
  const bump = makeCanvas(S);
  const mg = map.getContext('2d')!;
  const bg = bump.getContext('2d')!;
  const b = rgb(base);
  mg.fillStyle = `rgb(${b[0]},${b[1]},${b[2]})`;
  mg.fillRect(0, 0, S, S);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, S, S);
  const r = lcg(seed);
  for (let i = 0; i < 46; i++) {
    const y = r() * S;
    const dark = r() > 0.4;
    mg.fillStyle = dark ? 'rgba(30,20,10,0.12)' : 'rgba(255,230,190,0.06)';
    mg.fillRect(0, y, S, 0.6 + r() * 1.4);
  }
  for (const y of [0, S / 2]) {
    mg.fillStyle = 'rgba(20,12,6,0.55)';
    mg.fillRect(0, y, S, 1.6);
    bg.fillStyle = '#202020';
    bg.fillRect(0, y, S, 1.6);
  }
  return { map: tex(map, true, true), bump: tex(bump, false, true) };
}

// ---------------------------------------------------------------------------------------------
// Dust: world-height gradient (dust and mud climbing from the ground), no noise
// ---------------------------------------------------------------------------------------------

/** Dust creeps up from y = 0 in world space: a smooth tan veil on boots, trouser hems and prop bases. */
function addDust(m: MeshStandardMaterial): void {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGw;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGw = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGw;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float gd = smoothstep(0.24, 0.0, vGw.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.235, 0.17), gd * 0.26);`,
      );
  };
  m.customProgramCacheKey = () => 'dust1';
}

// ---------------------------------------------------------------------------------------------
// The library
// ---------------------------------------------------------------------------------------------

export const PALETTE = {
  olive: 0x6b6e4a,
  oliveDark: 0x4f5238,
  khaki: 0x9a8f68,
  grey: 0x7b7f76,
  tan: 0x8c7b55,
  white: 0xd8d4c2,
  medic: 0x3c8f5a,
  engineer: 0xc26a2a,
  teal: 0x2fe0cc,
};

export type Tone = 0 | 1 | 2 | 3 | 4;
const SKIN_TONES = [0xcb9c7c, 0xab7c5a, 0x86593d, 0x62402c, 0x47291d];

/** Lazily creates and caches every material by name. Call dispose() when baking is done. */
export class MaterialLib {
  private cache = new Map<string, Material>();
  private textures: Texture[] = [];

  private keep<T extends Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  private std(name: string, make: () => Material): Material {
    let m = this.cache.get(name);
    if (!m) {
      m = make();
      const mm = m as MeshStandardMaterial;
      if ('flatShading' in mm) mm.flatShading = true;
      if (m.type === 'MeshStandardMaterial' && !m.userData.glow && !name.startsWith('decal_'))
        addDust(mm);
      this.cache.set(name, m);
    }
    return m;
  }

  /** A plain matte colour: fabric, leather, polymer, paint. The workhorse of the soldier models. */
  solid(
    color: number,
    o: { rough?: number; metal?: number; env?: number; dust?: boolean } = {},
  ): MeshStandardMaterial {
    const key = `solid_${color.toString(16)}_${o.rough ?? 0.92}_${o.metal ?? 0}_${o.env ?? 0.35}_${o.dust === false ? 0 : 1}`;
    if (o.dust === false && !this.cache.has(key)) {
      const m = new MeshStandardMaterial({
        color,
        roughness: o.rough ?? 0.92,
        metalness: o.metal ?? 0,
        envMapIntensity: o.env ?? 0.35,
        flatShading: true,
      });
      this.cache.set(key, m);
      return m;
    }
    return this.std(
      key,
      () =>
        new MeshStandardMaterial({
          color,
          roughness: o.rough ?? 0.92,
          metalness: o.metal ?? 0,
          envMapIntensity: o.env ?? 0.35,
        }),
    ) as MeshStandardMaterial;
  }

  plate(
    name: string,
    o: PlateOptions,
    extra: { metalness?: number; env?: number; bumpScale?: number } = {},
  ): MeshStandardMaterial {
    return this.std(name, () => {
      const t = makePlate(o);
      this.keep(t.map);
      this.keep(t.orm);
      this.keep(t.bump);
      return new MeshStandardMaterial({
        map: t.map,
        roughnessMap: t.orm,
        metalnessMap: t.orm,
        roughness: 1,
        metalness: extra.metalness ?? 1,
        bumpMap: t.bump,
        bumpScale: extra.bumpScale ?? 0.5,
        envMapIntensity: extra.env ?? 0.6,
      });
    }) as MeshStandardMaterial;
  }

  /** Canvas / tent / sandbag cloth: a fine weave, matte, faintly dusty at the bottom. */
  cloth(name: string, color: number, seed = 41): MeshStandardMaterial {
    return this.std(`cloth_${name}`, () => {
      const t = makePlate({
        base: color,
        weave: true,
        wear: 0,
        grime: 0.5,
        grain: 0.03,
        seed,
        rough: 0.92,
        metal: 0,
        size: 128,
      });
      this.keep(t.map);
      this.keep(t.bump);
      return new MeshStandardMaterial({
        map: t.map,
        roughness: 0.94,
        metalness: 0,
        bumpMap: t.bump,
        bumpScale: 0.8,
        side: DoubleSide,
        envMapIntensity: 0.35,
      });
    }) as MeshStandardMaterial;
  }

  /** Painted steel (vehicles, huts, containers): satin paint, chipped only along the edges. */
  paint(color: number, o: { seed?: number; ribs?: number; streaks?: number; wear?: number } = {}) {
    return this.plate(
      `paint_${color.toString(16)}_${o.ribs ?? 0}_${o.streaks ?? 0}_${o.seed ?? 1}`,
      {
        base: color,
        bare: 0x7d7468,
        wear: o.wear ?? 0.5,
        grime: 0.35,
        grain: 0.02,
        ribs: o.ribs,
        streaks: o.streaks,
        seed: o.seed ?? 1,
        rough: 0.62,
        metal: 0.25,
        size: 256,
      },
      { metalness: 1, env: 0.55, bumpScale: o.ribs ? 1.6 : 0.4 },
    );
  }

  concrete(): MeshStandardMaterial {
    return this.plate(
      'concrete',
      {
        base: 0x77746d,
        bare: 0x5c5a55,
        wear: 0.9,
        grime: 0.55,
        grain: 0.06,
        streaks: 3,
        streakColor: 0x55524c,
        seed: 12,
        rough: 0.92,
        metal: 0,
        size: 128,
      },
      { metalness: 0, env: 0.35, bumpScale: 0.5 },
    );
  }

  rustySteel(): MeshStandardMaterial {
    return this.plate(
      'rust',
      {
        base: 0x6f4a35,
        bare: 0x5d5148,
        wear: 0.4,
        grime: 0.5,
        streaks: 3,
        streakColor: 0x4e2e1e,
        grain: 0.03,
        seed: 61,
        rough: 0.8,
        metal: 0.4,
      },
      { metalness: 1, env: 0.4 },
    );
  }

  /** Planked wood (crates, pallets, rifle furniture). */
  wood(color = 0x8a6a46, seed = 3): MeshStandardMaterial {
    return this.std(`wood_${color.toString(16)}`, () => {
      const t = woodTexture(color, seed);
      this.keep(t.map);
      this.keep(t.bump);
      return new MeshStandardMaterial({
        map: t.map,
        bumpMap: t.bump,
        bumpScale: 0.6,
        roughness: 0.82,
        metalness: 0,
        envMapIntensity: 0.3,
      });
    }) as MeshStandardMaterial;
  }

  /** Parkerized steel: the dark grey-green phosphate finish of real rifles. */
  parkerized(): MeshStandardMaterial {
    return this.solid(0x3a3f3b, { rough: 0.5, metal: 0.8, env: 0.9 });
  }
  /** Black polymer furniture. */
  polymer(): MeshStandardMaterial {
    return this.solid(0x24262a, { rough: 0.62, metal: 0.05, env: 0.5 });
  }
  /** Bare steel (bolts, canteens, barrels worn bright at the muzzle). */
  steel(): MeshStandardMaterial {
    return this.solid(0x8a8f92, { rough: 0.42, metal: 0.85, env: 1.0 });
  }
  gunDark(): MeshStandardMaterial {
    return this.parkerized();
  }
  gunmetal(): MeshStandardMaterial {
    return this.steel();
  }
  blackMetal(): MeshStandardMaterial {
    return this.solid(0x2a2d31, { rough: 0.55, metal: 0.7, env: 0.7 });
  }
  rubber(): MeshStandardMaterial {
    return this.solid(0x1c1d1c, { rough: 0.92, env: 0.3 });
  }
  /** Leather, boots and webbing straps. */
  leather(color = 0x4a3526): MeshStandardMaterial {
    return this.solid(color, { rough: 0.78, env: 0.4 });
  }
  /** Matte skin in one of five natural tones. */
  skin(tone: number = 1): MeshStandardMaterial {
    return this.solid(SKIN_TONES[Math.max(0, Math.min(4, tone))] as number, {
      rough: 0.72,
      env: 0.35,
      dust: false,
    });
  }
  /** Hair and beards. */
  hair(color = 0x2a2018): MeshStandardMaterial {
    return this.solid(color, { rough: 0.85, env: 0.25, dust: false });
  }

  /** Small goggle lenses, visors and scopes: the only glossy human gear. */
  lens(tint: 'amber' | 'red' | 'blue' | 'smoke' | 'clear' = 'amber'): MeshPhysicalMaterial {
    return this.std(`lens_${tint}`, () => {
      const col = {
        amber: 0xb98a3c,
        red: 0xb04a3a,
        blue: 0x5a86a8,
        smoke: 0x1d2328,
        clear: 0xb4cbd6,
      }[tint];
      const m = new MeshPhysicalMaterial({
        color: col,
        metalness: 0.1,
        roughness: 0.18,
        clearcoat: 0.6,
        clearcoatRoughness: 0.2,
        envMapIntensity: 1.1,
      });
      m.userData.glow = false;
      if (tint === 'clear') {
        m.transparent = true;
        m.opacity = 0.42;
        m.depthWrite = false;
      }
      return m;
    }) as MeshPhysicalMaterial;
  }

  blackGlass(): MeshPhysicalMaterial {
    return this.std(
      'blackGlass',
      () =>
        new MeshPhysicalMaterial({
          color: 0x07080c,
          metalness: 0.2,
          roughness: 0.04,
          clearcoat: 1,
          envMapIntensity: 1.4,
        }),
    ) as MeshPhysicalMaterial;
  }

  /** Vael pearlescent shell: a smooth, clean satin gradient (no texture noise) with a soft sheen. */
  vaelShell(tone: 'purple' | 'silver' | 'deep' = 'purple'): MeshPhysicalMaterial {
    return this.std(`vael_${tone}`, () => {
      const c = makeCanvas(64, 64);
      const g = c.getContext('2d')!;
      const a = tone === 'purple' ? '#7a5cc4' : tone === 'deep' ? '#33256a' : '#d2d7ec';
      const b = tone === 'purple' ? '#b9a2ea' : tone === 'deep' ? '#54449a' : '#f0f2fb';
      const grad = g.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0, b);
      grad.addColorStop(1, a);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      const t = this.keep(tex(c, true));
      const sm = new MeshPhysicalMaterial({
        map: t,
        metalness: 0.4,
        roughness: 0.3,
        clearcoat: 0.3,
        clearcoatRoughness: 0.3,
        iridescence: 0.3,
        iridescenceIOR: 1.5,
        sheen: 0.4,
        sheenColor: new Color(0xd8c8ff),
        sheenRoughness: 0.5,
        envMapIntensity: 1.2,
      });
      sm.iridescenceThicknessRange = [150, 420];
      return sm;
    }) as MeshPhysicalMaterial;
  }

  /** Emissive light (teal seams, eyes, amber lamps). Flagged so the bloom pass picks it up. */
  glow(name: string, color: number, intensity = 2.4): MeshStandardMaterial {
    return this.std(`glow_${name}`, () => {
      const m = new MeshStandardMaterial({
        color: new Color(color).multiplyScalar(0.25),
        emissive: new Color(color),
        emissiveIntensity: intensity,
        roughness: 0.4,
        metalness: 0,
      });
      m.userData.glow = true;
      return m;
    }) as MeshStandardMaterial;
  }

  /** Translucent fresnel hex shield. */
  shield(): MeshBasicMaterial {
    return this.std('shield', () => {
      const m = new MeshBasicMaterial({
        color: 0x66f0e0,
        transparent: true,
        opacity: 0.35,
        side: DoubleSide,
        depthWrite: false,
      });
      m.userData.glow = true;
      return m;
    }) as MeshBasicMaterial;
  }

  hazard(): MeshStandardMaterial {
    return this.std('hazard', () => {
      const t = this.keep(hazardTexture('#d9ad22', '#1f1d19'));
      return new MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.1 });
    }) as MeshStandardMaterial;
  }

  sandbag(): MeshStandardMaterial {
    return this.cloth('sandbag', 0x877956, 91);
  }

  rock(): MeshStandardMaterial {
    return this.std('rock', () => {
      const t = groundTextures(256, 211);
      this.keep(t.map);
      this.keep(t.bump);
      return new MeshStandardMaterial({
        map: t.map,
        bumpMap: t.bump,
        bumpScale: 3,
        roughness: 0.95,
        metalness: 0,
        envMapIntensity: 0.4,
      });
    }) as MeshStandardMaterial;
  }

  glassShard(): MeshPhysicalMaterial {
    return this.std(
      'glassShard',
      () =>
        new MeshPhysicalMaterial({
          color: 0x0a0a10,
          roughness: 0.05,
          metalness: 0.5,
          clearcoat: 1,
          envMapIntensity: 2,
        }),
    ) as MeshPhysicalMaterial;
  }

  /** Vael monolith: dark smooth stone-glass. */
  monolith(): MeshPhysicalMaterial {
    return this.std(
      'monolith',
      () =>
        new MeshPhysicalMaterial({
          color: 0x2a2440,
          metalness: 0.5,
          roughness: 0.2,
          clearcoat: 0.8,
          iridescence: 0.4,
          iridescenceIOR: 1.5,
          envMapIntensity: 1.1,
        }),
    ) as MeshPhysicalMaterial;
  }

  decal(name: string, texture: Texture, opts: { opacity?: number } = {}): MeshStandardMaterial {
    return this.std(`decal_${name}`, () => {
      this.keep(texture);
      return new MeshStandardMaterial({
        map: texture,
        transparent: true,
        opacity: opts.opacity ?? 1,
        roughness: 0.8,
        metalness: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
    }) as MeshStandardMaterial;
  }

  track(m: Material, name: string): void {
    this.cache.set(name, m);
  }

  dispose(): void {
    for (const m of this.cache.values()) m.dispose();
    for (const t of this.textures) t.dispose();
    this.cache.clear();
    this.textures = [];
  }
}
