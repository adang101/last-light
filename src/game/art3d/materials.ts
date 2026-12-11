/**
 * Materials library. Every texture is generated procedurally on canvases (no asset files): worn
 * painted plate with chipped edges and scratches, rubberised undersuit, cloth, gold iridescent visor
 * glass, Vael pearlescent shell with emissive teal seams, rock and ash, rusty steel, hazard stripes and
 * stencilled decals. Edge wear is drawn along the UV borders, which on bevelled boxes are the real edges.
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
import { FONT_STENCIL } from '../ui/theme';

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
// Worn plate
// ---------------------------------------------------------------------------------------------

export interface PlateOptions {
  /** Paint colour. */
  base: number;
  /** Bare metal showing through chips. */
  bare?: number;
  /** 0..1 amount of edge wear. */
  wear?: number;
  /** 0..1 dirt, heaviest toward the bottom of the face. */
  grime?: number;
  /** Draw inset panel seams. */
  seams?: boolean;
  seed?: number;
  /** Fabric / rubber weave instead of plate. */
  weave?: boolean;
  rough?: number;
  size?: number;
}

interface PlateMaps {
  map: CanvasTexture;
  orm: CanvasTexture;
  bump: CanvasTexture;
}

function makePlate(o: PlateOptions): PlateMaps {
  const S = o.size ?? 128;
  const seed = o.seed ?? 1;
  const wear = o.wear ?? 0.5;
  const grime = o.grime ?? 0.4;
  const base = rgb(o.base);
  const bare = rgb(o.bare ?? 0x8b929a);
  const dirt = rgb(0x1c1812);
  const map = makeCanvas(S);
  const orm = makeCanvas(S);
  const bump = makeCanvas(S);
  const mi = map.getContext('2d')!.createImageData(S, S);
  const oi = orm.getContext('2d')!.createImageData(S, S);
  const bi = bump.getContext('2d')!.createImageData(S, S);
  const rough0 = o.rough ?? 0.58;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const i = (y * S + x) * 4;
      const n1 = fbm(u, v, 4, 4, seed);
      const n2 = fbm(u, v, 24, 2, seed + 7);
      const edge = Math.min(u, v, 1 - u, 1 - v);
      // Chipped edge: noisy threshold.
      const chip = wear * (0.045 + 0.09 * fbm(u, v, 14, 3, seed + 3));
      const worn = smooth(chip, chip * 0.35, edge) * (n2 > 0.3 ? 1 : 0.4);
      const speck = n2 > 0.86 - wear * 0.1 && fbm(u, v, 40, 1, seed + 11) > 0.5 ? 1 : 0;
      const wornAmt = Math.max(worn, speck * 0.9);
      let col = mixRgb(base, [base[0] * 0.78, base[1] * 0.78, base[2] * 0.78], n1 * 0.9);
      let rough = rough0 + (n2 - 0.5) * 0.2;
      let metal = o.weave ? 0 : 0.08;
      let h = 0.5 + (n2 - 0.5) * 0.12;
      if (o.weave) {
        const wv = (Math.sin(x * 1.9) * Math.sin(y * 1.9) + 1) * 0.5;
        col = mixRgb(col, [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7], wv * 0.6);
        h = 0.35 + wv * 0.45;
        rough = rough0 + wv * 0.1;
      } else {
        // Panel seam: a thin groove inset from the border.
        if (o.seams !== false) {
          const g = Math.abs(edge - 0.115);
          if (g < 0.006) {
            col = mixRgb(col, [0, 0, 0], 0.55);
            h = 0.15;
          } else if (g < 0.011 && edge > 0.115) {
            h = 0.62;
          }
        }
        if (wornAmt > 0.5) {
          const bn = 0.75 + 0.5 * fbm(u, v, 30, 2, seed + 19);
          col = [bare[0] * bn, bare[1] * bn, bare[2] * bn];
          metal = 1;
          rough = 0.62 + n2 * 0.2;
          h = 0.3;
        } else if (wornAmt > 0.15) {
          col = mixRgb(col, bare, 0.25);
        }
      }
      // Grime: gathers toward the bottom (v=1) and in crevices.
      const gr =
        grime * (0.25 + 0.75 * smooth(0.35, 1.05, v)) * (0.6 + 0.8 * fbm(u, v, 8, 3, seed + 23));
      col = mixRgb(col, dirt, Math.min(0.75, gr * 0.65));
      rough = Math.min(1, rough + gr * 0.25);
      // Soot blooms and dark oil stains.
      const soot = smooth(0.58, 0.76, fbm(u, v, 5, 3, seed + 41));
      col = mixRgb(col, [24, 21, 18], soot * 0.5 * (0.4 + grime));
      const oil = smooth(0.7, 0.8, fbm(u, v, 9, 2, seed + 53));
      if (oil > 0) {
        col = mixRgb(col, [14, 12, 10], oil * 0.7);
        rough = rough * (1 - oil * 0.3);
      }
      mi.data[i] = col[0];
      mi.data[i + 1] = col[1];
      mi.data[i + 2] = col[2];
      mi.data[i + 3] = 255;
      oi.data[i] = 255; // ao slot (unused)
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
  // Scratches on the colour map only.
  if (!o.weave) {
    const g = map.getContext('2d')!;
    let s = seed * 977;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.lineCap = 'round';
    for (let i = 0; i < 26 * wear + 6; i++) {
      const x = r() * S;
      const y = r() * S;
      const a = r() * Math.PI;
      const l = 8 + r() * 36;
      g.strokeStyle = `rgba(${r() > 0.4 ? '200,200,190' : '20,18,14'},${0.12 + r() * 0.3})`;
      g.lineWidth = 0.6 + r() * 0.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
  }
  return { map: tex(map, true), orm: tex(orm, false), bump: tex(bump, false) };
}

// ---------------------------------------------------------------------------------------------
// Decals and special textures
// ---------------------------------------------------------------------------------------------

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
      g.font = `${h * 0.78}px ${FONT_STENCIL}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.globalAlpha = 0.9;
      g.fillText(text, w / 2, h / 2 + h * 0.04);
      // Wear: knock chips out of the paint.
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 40; i++) {
        g.globalAlpha = 0.35 + Math.random() * 0.4;
        g.fillRect(
          Math.random() * w,
          Math.random() * h,
          1 + Math.random() * 5,
          1 + Math.random() * 2,
        );
      }
    },
    128,
    96,
  );
}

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
  // Wear and dirt over the stripes.
  const id = g.getImageData(0, 0, size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const n = fbm(x / size, y / size, 6, 3, 5);
      const k = 0.7 + n * 0.45;
      const i = (y * size + x) * 4;
      id.data[i] *= k;
      id.data[i + 1] *= k;
      id.data[i + 2] *= k;
    }
  g.putImageData(id, 0, 0);
  return tex(c, true, true);
}

function corrugated(
  base: number,
  seed: number,
): { map: CanvasTexture; bump: CanvasTexture; orm: CanvasTexture } {
  const S = 256;
  const map = makeCanvas(S);
  const bump = makeCanvas(S);
  const orm = makeCanvas(S);
  const mi = map.getContext('2d')!.createImageData(S, S);
  const bi = bump.getContext('2d')!.createImageData(S, S);
  const oi = orm.getContext('2d')!.createImageData(S, S);
  const b = rgb(base);
  const rust = rgb(0x8a4a22);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const rib = (Math.sin(u * Math.PI * 2 * 14) + 1) / 2;
      const n = fbm(u, v, 5, 4, seed);
      const rustAmt = smooth(
        0.52,
        0.8,
        fbm(u, v, 7, 4, seed + 9) + (1 - v) * 0.12 * 0 + (v > 0.82 ? 0.15 : 0),
      );
      let c = mixRgb(b, [b[0] * 0.7, b[1] * 0.7, b[2] * 0.7], n);
      c = mixRgb(c, [c[0] * 1.25, c[1] * 1.25, c[2] * 1.25], rib * 0.5);
      c = mixRgb(c, rust, rustAmt * 0.8);
      const i = (y * S + x) * 4;
      mi.data[i] = c[0];
      mi.data[i + 1] = c[1];
      mi.data[i + 2] = c[2];
      mi.data[i + 3] = 255;
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = 60 + rib * 150 + n * 20;
      bi.data[i + 3] = 255;
      oi.data[i] = 255;
      oi.data[i + 1] = 150 + rustAmt * 90 - rib * 30;
      oi.data[i + 2] = 60 + (1 - rustAmt) * 30;
      oi.data[i + 3] = 255;
    }
  map.getContext('2d')!.putImageData(mi, 0, 0);
  bump.getContext('2d')!.putImageData(bi, 0, 0);
  orm.getContext('2d')!.putImageData(oi, 0, 0);
  return { map: tex(map, true, true), bump: tex(bump, false, true), orm: tex(orm, false, true) };
}

/** Large ground texture: rust rock and ash with cracks. Returns colour + bump. */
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
  const rock1 = rgb(0x8a4a2a);
  const rock2 = rgb(0x5e3322);
  const sand = rgb(0xa8683c);
  const ash = rgb(0x4a3a36);
  const dark = rgb(0x24150f);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const big = fbm(u, v, 3, 4, seed);
      const mid = fbm(u, v, 12, 4, seed + 5);
      const fine = fbm(u, v, 64, 3, seed + 9);
      // Cracks: thin dark lines where a ridged noise crosses zero.
      const cr = Math.abs(fbm(u, v, 9, 3, seed + 13) - 0.5);
      const crack = 1 - smooth(0.0, 0.018, cr);
      const ashAmt = smooth(0.5, 0.75, fbm(u, v, 5, 3, seed + 21));
      let c = mixRgb(rock2, rock1, big);
      c = mixRgb(c, sand, smooth(0.45, 0.8, mid) * 0.55);
      c = mixRgb(c, ash, ashAmt * 0.6);
      // Large-scale variation: broad dark ash patches and a few long, deep fissures.
      const patch = smooth(0.5, 0.68, fbm(u, v, 2, 3, seed + 31));
      c = mixRgb(c, rgb(0x2a211d), patch * 0.62);
      const cr2 = Math.abs(fbm(u, v, 4, 3, seed + 41) - 0.5);
      const fissure = 1 - smooth(0.0, 0.011, cr2);
      // Dust: everything is a little greyer and paler than fresh rock.
      c = mixRgb(c, rgb(0x9a7c68), 0.16);
      const k = 0.78 + fine * 0.4;
      c = [c[0] * k, c[1] * k, c[2] * k];
      c = mixRgb(c, dark, Math.max(crack * 0.85, fissure * 0.95));
      const i = (y * S + x) * 4;
      mi.data[i] = c[0];
      mi.data[i + 1] = c[1];
      mi.data[i + 2] = c[2];
      mi.data[i + 3] = 255;
      const h = 0.35 + mid * 0.35 + fine * 0.22 - crack * 0.3 - fissure * 0.35 + big * 0.1;
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = Math.max(0, Math.min(255, h * 255));
      bi.data[i + 3] = 255;
      ri.data[i] = 255;
      ri.data[i + 1] = 200 + fine * 40 - ashAmt * 20;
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
// Grit: world-height dust gradient (mud and dust climbing from the ground) + soot streaks
// ---------------------------------------------------------------------------------------------

/** Dirt creeps up from y = 0 in world space: heavy near the boots, fading by ~0.6 world units. */
function addGrit(m: MeshStandardMaterial): void {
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
        float gn = fract(sin(dot(floor(vGw.xz * 90.0 + vGw.y * 40.0), vec2(12.9898, 78.233))) * 43758.5453);
        float gd = smoothstep(0.5 + gn * 0.14, 0.0, vGw.y) * smoothstep(-0.2, 0.2, vGw.y + 0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.082, 0.078) * (0.7 + gn * 0.6), gd * 0.5);`,
      );
  };
  m.customProgramCacheKey = () => 'grit2';
}

// ---------------------------------------------------------------------------------------------
// The library
// ---------------------------------------------------------------------------------------------

export const PALETTE = {
  olive: 0x76844a,
  oliveDark: 0x566236,
  gunmetal: 0x7a8794,
  gunDark: 0x23282e,
  tan: 0x8c7b55,
  suit: 0x505a55,
  white: 0xd8d4c2,
  medic: 0x3cbf6a,
  engineer: 0xe0742a,
  teal: 0x2fe0cc,
};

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
        addGrit(mm);
      this.cache.set(name, m);
    }
    return m;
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
        bumpScale: extra.bumpScale ?? 0.6,
        envMapIntensity: extra.env ?? 0.9,
      });
    }) as MeshStandardMaterial;
  }

  oliveArmor(): MeshStandardMaterial {
    return this.plate('olive', {
      base: PALETTE.olive,
      bare: 0xd2d6c0,
      wear: 0.8,
      grime: 0.32,
      seed: 3,
    });
  }
  /** Plate for domes and curved shells: little edge wear (UV poles would turn it into blotches). */
  oliveCurved(dark = false): MeshStandardMaterial {
    return this.plate(
      dark ? 'oliveCurvedD' : 'oliveCurved',
      {
        base: dark ? PALETTE.oliveDark : PALETTE.olive,
        bare: 0xb8bca8,
        wear: 0.12,
        grime: 0.25,
        seams: false,
        seed: dark ? 14 : 6,
      },
      { metalness: 0.6 },
    );
  }
  /** Matte hand-painted armour plate: scuffed, dusty, no sheen. */
  paint(
    kind: 'olive' | 'sand' | 'grey' | 'white' | 'dark' | 'rust' | 'khaki' | 'blue',
  ): MeshStandardMaterial {
    const base = {
      olive: 0x7d8458,
      sand: 0xb4a278,
      grey: 0x80857f,
      white: 0xc4bfae,
      dark: 0x4f5446,
      rust: 0x7e4a32,
      khaki: 0x9a8e68,
      blue: 0x4e6068,
    }[kind];
    return this.plate(
      `paint_${kind}`,
      {
        base,
        bare: 0x9d9a8c,
        wear: 0.85,
        grime: 0.7,
        seams: false,
        seed: 40 + (base % 50),
        rough: 0.93,
      },
      { metalness: 0.25, env: 0.3, bumpScale: 0.9 },
    );
  }

  /** Faded, dirty fatigue cloth (matte). */
  fabric(
    kind: 'olive' | 'khaki' | 'grey' | 'black' | 'tan' | 'green' | 'brown' | 'drab',
  ): MeshStandardMaterial {
    const color = {
      olive: 0x777d56,
      khaki: 0x9a9678,
      grey: 0x82857c,
      black: 0x3a3c36,
      tan: 0xa7a381,
      green: 0x4f7040,
      brown: 0x6e5a3c,
      drab: 0x5c6049,
    }[kind];
    const m = this.cloth(`fab_${kind}`, color, 90 + (color % 40));
    m.roughness = 0.96;
    m.envMapIntensity = 0.3;
    return m;
  }

  /** Skin: matte. */
  skin(): MeshStandardMaterial {
    return this.std(
      'skin',
      () =>
        new MeshStandardMaterial({
          color: 0x4a3f38, // dark, desaturated and sooty: reads as grimy skin, not orange, under the warm key
          roughness: 0.85,
          metalness: 0,
          envMapIntensity: 0.3,
        }),
    ) as MeshStandardMaterial;
  }

  /** Small goggle lenses, visors and scopes: the only glossy human gear. */
  lens(tint: 'amber' | 'red' | 'blue' = 'amber'): MeshPhysicalMaterial {
    return this.std(`lens_${tint}`, () => {
      const col = { amber: 0xc98a2a, red: 0xd04630, blue: 0x4a90d0 }[tint];
      const m = new MeshPhysicalMaterial({
        color: col,
        metalness: 0.2,
        roughness: 0.42,
        clearcoat: 0.2,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.8,
        emissive: new Color(col),
        emissiveIntensity: 0.22,
      });
      m.userData.glow = false;
      return m;
    }) as MeshPhysicalMaterial;
  }

  oliveDark(): MeshStandardMaterial {
    return this.plate('oliveDark', {
      base: PALETTE.oliveDark,
      bare: 0xc4c8b4,
      wear: 0.75,
      grime: 0.4,
      seed: 8,
    });
  }
  gunmetal(): MeshStandardMaterial {
    return this.plate('gun', {
      base: PALETTE.gunmetal,
      bare: 0xa0a8b0,
      wear: 0.6,
      grime: 0.35,
      seed: 5,
      rough: 0.72,
    });
  }
  gunDark(): MeshStandardMaterial {
    return this.plate('gunDark', {
      base: PALETTE.gunDark,
      bare: 0x7a828a,
      wear: 0.5,
      grime: 0.3,
      seed: 12,
      rough: 0.7,
    });
  }
  tanPlate(): MeshStandardMaterial {
    return this.plate('tan', { base: PALETTE.tan, wear: 0.7, grime: 0.5, seed: 17 });
  }
  whitePlate(): MeshStandardMaterial {
    return this.plate('white', { base: 0xb9b6a6, wear: 0.6, grime: 0.55, seed: 21 });
  }
  medicPlate(): MeshStandardMaterial {
    return this.plate('medic', { base: PALETTE.medic, wear: 0.45, grime: 0.35, seed: 27 });
  }
  engineerPlate(): MeshStandardMaterial {
    return this.plate('engineer', { base: PALETTE.engineer, wear: 0.6, grime: 0.45, seed: 29 });
  }

  /** Rubberised undersuit. */
  suit(): MeshStandardMaterial {
    return this.std('suit', () => {
      const t = makePlate({
        base: PALETTE.suit,
        weave: true,
        wear: 0,
        grime: 0.15,
        seed: 31,
        rough: 0.72,
      });
      this.keep(t.map);
      this.keep(t.orm);
      this.keep(t.bump);
      return new MeshStandardMaterial({
        map: t.map,
        roughnessMap: t.orm,
        roughness: 1,
        metalness: 0,
        bumpMap: t.bump,
        bumpScale: 1.2,
        envMapIntensity: 0.6,
      });
    }) as MeshStandardMaterial;
  }

  cloth(name: string, color: number, seed = 41): MeshStandardMaterial {
    return this.std(`cloth_${name}`, () => {
      const t = makePlate({
        base: color,
        weave: true,
        wear: 0,
        grime: 0.5,
        seed,
        rough: 0.9,
        size: 256,
      });
      this.keep(t.map);
      this.keep(t.bump);
      return new MeshStandardMaterial({
        map: t.map,
        roughness: 0.92,
        metalness: 0,
        bumpMap: t.bump,
        bumpScale: 1.5,
        side: DoubleSide,
        envMapIntensity: 0.5,
      });
    }) as MeshStandardMaterial;
  }

  rubber(): MeshStandardMaterial {
    return this.std(
      'rubber',
      () =>
        new MeshStandardMaterial({
          color: 0x1a1b1a,
          roughness: 0.92,
          metalness: 0,
          envMapIntensity: 0.4,
        }),
    ) as MeshStandardMaterial;
  }

  blackMetal(): MeshStandardMaterial {
    return this.std(
      'blackMetal',
      () => new MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.6, metalness: 0.7 }),
    ) as MeshStandardMaterial;
  }

  /** Large single reflective visor: gold/bronze, clearcoated, slightly iridescent. */
  visor(): MeshPhysicalMaterial {
    return this.std('visor', () => {
      const c = makeCanvas(128, 128);
      const g = c.getContext('2d')!;
      // Bronze-gold sky/ground reflection, split at a horizon line, with a bright sun glint.
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, '#f0d9a0');
      grad.addColorStop(0.46, '#b48a3c');
      grad.addColorStop(0.5, '#4a3414');
      grad.addColorStop(1, '#6e4c1c');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(255,246,214,0.85)';
      g.beginPath();
      g.moveTo(20, 0);
      g.lineTo(46, 0);
      g.lineTo(26, 128);
      g.lineTo(6, 128);
      g.fill();
      const t = this.keep(tex(c, true));
      const m = new MeshPhysicalMaterial({
        map: t,
        color: 0xffffff,
        metalness: 0.9,
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        iridescence: 0.45,
        iridescenceIOR: 1.6,
        envMapIntensity: 2.2,
        emissive: new Color(0xffffff),
        emissiveMap: t,
        emissiveIntensity: 0.42,
      });
      m.userData.glow = false;
      m.iridescenceThicknessRange = [180, 480];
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

  /** Vael pearlescent shell: purple-silver with a strong iridescent sheen. */
  vaelShell(tone: 'purple' | 'silver' | 'deep' = 'purple'): MeshPhysicalMaterial {
    return this.std(`vael_${tone}`, () => {
      const c = makeCanvas(256, 256);
      const g = c.getContext('2d')!;
      const id = g.createImageData(256, 256);
      const a = tone === 'purple' ? rgb(0x6a4cb8) : tone === 'deep' ? rgb(0x2c1f5e) : rgb(0xc9cfe6);
      const b = tone === 'purple' ? rgb(0xa58ae0) : tone === 'deep' ? rgb(0x4a3a8c) : rgb(0xe9ecfa);
      for (let y = 0; y < 256; y++)
        for (let x = 0; x < 256; x++) {
          const n = fbm(x / 256, y / 256, 3, 4, 77);
          const c2 = mixRgb(a, b, n);
          const i = (y * 256 + x) * 4;
          id.data[i] = c2[0];
          id.data[i + 1] = c2[1];
          id.data[i + 2] = c2[2];
          id.data[i + 3] = 255;
        }
      g.putImageData(id, 0, 0);
      const t = this.keep(tex(c, true));
      const sm = new MeshPhysicalMaterial({
        map: t,
        metalness: 0.45,
        roughness: 0.36,
        clearcoat: 0.25,
        clearcoatRoughness: 0.4,
        iridescence: 0.4,
        iridescenceIOR: 1.5,
        sheen: 0.6,
        sheenColor: new Color(0xc8a6ff),
        sheenRoughness: 0.5,
        envMapIntensity: 1.3,
      });
      sm.iridescenceThicknessMinimum = 120;
      sm.iridescenceThicknessMaximum = 620;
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
      const t = this.keep(hazardTexture('#e6b422', '#1c1a16'));
      return new MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.3 });
    }) as MeshStandardMaterial;
  }

  corrugated(name: string, color: number, seed: number): MeshStandardMaterial {
    return this.std(`corr_${name}`, () => {
      const t = corrugated(color, seed);
      this.keep(t.map);
      this.keep(t.bump);
      this.keep(t.orm);
      return new MeshStandardMaterial({
        map: t.map,
        bumpMap: t.bump,
        bumpScale: 1.4,
        roughnessMap: t.orm,
        metalnessMap: t.orm,
        roughness: 1,
        metalness: 1,
        envMapIntensity: 0.8,
      });
    }) as MeshStandardMaterial;
  }

  rustySteel(): MeshStandardMaterial {
    return this.plate(
      'rust',
      { base: 0x7a4a2c, bare: 0x6a5a50, wear: 0.9, grime: 0.8, seed: 61, rough: 0.8 },
      { metalness: 0.6 },
    );
  }

  sandbag(): MeshStandardMaterial {
    return this.cloth('sandbag', 0x9a8a62, 91);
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
        envMapIntensity: 0.5,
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
          color: 0x241c3a,
          metalness: 0.6,
          roughness: 0.14,
          clearcoat: 1,
          iridescence: 0.8,
          iridescenceIOR: 1.6,
          envMapIntensity: 1.3,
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
