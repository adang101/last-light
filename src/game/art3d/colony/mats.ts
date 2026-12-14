/**
 * Materials for the colony art aboard the *Ember*: cold blue-grey metal panels, dark plating, floor
 * grating, scorched scrap and a few emissive accents. Small procedural, tileable textures (value noise,
 * seams, rivets) tinted per material, plus unlit pictures (Eden through a viewport). One library is shared
 * by the whole bake and disposed afterwards.
 */
import {
  AdditiveBlending,
  CanvasTexture,
  MeshBasicMaterial,
  ColorSpace,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Material,
  type Texture,
} from 'three';
import { glass, glow } from '../kit/builder';
import { fbm, mulberry32 } from '../kit/noise';

export type TexKind =
  'panel' | 'plate' | 'grate' | 'scrap' | 'hazard' | 'weave' | 'steel' | 'concrete';

const SIZE = 128;

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}

/** A grey-scale tile (so a tint colour recolours it) drawn per kind. */
function drawTexture(kind: TexKind): HTMLCanvasElement {
  const [c, g] = canvas();
  const img = g.createImageData(SIZE, SIZE);
  const rnd = mulberry32(kind.length * 977 + 13);
  const px = img.data;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      let l: number;
      if (kind === 'steel') {
        // Brushed, scratched gunmetal with rust-dark blotches.
        const streak = fbm(u * 3, v * 48, 2, 3, 8) - 0.5;
        const blot = fbm(u * 5, v * 5, 4, 5, 21);
        l = 0.82 + streak * 0.22 + (rnd() - 0.5) * 0.05 - Math.max(0, blot - 0.62) * 0.9;
      } else if (kind === 'concrete') {
        const n = fbm(u * 8, v * 8, 4, 8, 4);
        const pit = rnd() < 0.012 ? 0.2 : 0;
        const stain = Math.max(0, fbm(u * 3, v * 6, 3, 3, 15) - 0.58) * 0.8;
        l = 0.78 + (n - 0.5) * 0.3 + (rnd() - 0.5) * 0.06 - pit - stain;
      } else if (kind === 'scrap') {
        // Torn, scorched hull metal: mottled, with burnt patches.
        const n = fbm(u * 6, v * 6, 4, 6, 5);
        const burn = Math.max(0, fbm(u * 4, v * 4, 3, 4, 9) - 0.6) * 1.2;
        l = 0.74 + (n - 0.5) * 0.3 - burn + (rnd() - 0.5) * 0.08;
      } else if (kind === 'grate') {
        // Bar grating: bright bars over a dark void, with cross bars every 32 px.
        const bar = x % 8 < 3 || y % 32 < 3;
        const n = fbm(u * 6, v * 6, 3, 6, 12);
        l = bar ? 0.82 + (n - 0.5) * 0.25 + (rnd() - 0.5) * 0.05 : 0.12 + n * 0.08;
      } else if (kind === 'weave') {
        l = 0.82 + (((x >> 2) + (y >> 2)) & 1) * 0.1 + (rnd() - 0.5) * 0.04;
      } else {
        const n = fbm(u * 10, v * 10, 3, 10, 7);
        l = 0.86 + (n - 0.5) * 0.18 + (rnd() - 0.5) * 0.03;
      }
      const i = (y * SIZE + x) * 4;
      const v8 = Math.max(0, Math.min(255, l * 255));
      px[i] = px[i + 1] = px[i + 2] = v8;
      px[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const dark = (a: number) => `rgba(0,0,0,${a})`;
  const light = (a: number) => `rgba(255,255,255,${a})`;
  if (kind === 'panel') {
    // 2 x 2 panels with a seam, a bevel highlight and corner rivets.
    for (let k = 0; k < 2; k++) {
      const o = k * 64;
      g.fillStyle = dark(0.5);
      g.fillRect(o, 0, 2, SIZE);
      g.fillRect(0, o, SIZE, 2);
      g.fillStyle = light(0.28);
      g.fillRect(o + 2, 0, 1, SIZE);
      g.fillRect(0, o + 2, SIZE, 1);
    }
    g.fillStyle = dark(0.45);
    for (const [x, y] of [
      [8, 8],
      [56, 8],
      [8, 56],
      [56, 56],
      [72, 8],
      [120, 8],
      [72, 56],
      [120, 56],
      [8, 72],
      [56, 72],
      [8, 120],
      [56, 120],
      [72, 72],
      [120, 72],
      [72, 120],
      [120, 120],
    ] as const) {
      g.beginPath();
      g.arc(x, y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'plate') {
    // Floor plating: long plates with a diamond-grip hint.
    g.fillStyle = dark(0.5);
    g.fillRect(0, 0, SIZE, 2);
    g.fillRect(0, 64, SIZE, 2);
    g.fillRect(0, 0, 2, 64);
    g.fillRect(64, 64, 2, 64);
    g.fillStyle = light(0.15);
    g.fillRect(0, 2, SIZE, 1);
    g.fillRect(0, 66, SIZE, 1);
    g.strokeStyle = dark(0.12);
    g.lineWidth = 1;
    for (let i = -SIZE; i < SIZE * 2; i += 8) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + SIZE, SIZE);
      g.stroke();
    }
  } else if (kind === 'steel') {
    g.fillStyle = dark(0.5);
    g.fillRect(0, 0, SIZE, 2);
    g.fillRect(0, 64, SIZE, 2);
    g.fillRect(0, 0, 2, 64);
    g.fillRect(64, 64, 2, 64);
    g.fillStyle = light(0.2);
    g.fillRect(0, 2, SIZE, 1);
    g.fillRect(0, 66, SIZE, 1);
    const rs = mulberry32(99);
    g.strokeStyle = light(0.12);
    for (let i = 0; i < 26; i++) {
      const x = rs() * SIZE;
      const y = rs() * SIZE;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 4 + rs() * 14, y + (rs() - 0.5) * 6);
      g.stroke();
    }
    g.fillStyle = dark(0.5);
    for (const [x, y] of [
      [8, 8],
      [56, 8],
      [72, 72],
      [120, 72],
    ] as const) {
      g.beginPath();
      g.arc(x, y, 2, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'concrete') {
    g.fillStyle = dark(0.3);
    g.fillRect(0, 0, SIZE, 1);
    g.fillRect(0, 0, 1, SIZE);
    g.fillRect(0, 64, SIZE, 1);
  } else if (kind === 'hazard') {
    g.fillStyle = dark(0.55);
    for (let i = -SIZE; i < SIZE * 2; i += 32) {
      g.beginPath();
      g.moveTo(i, SIZE);
      g.lineTo(i + 16, SIZE);
      g.lineTo(i + 16 + SIZE, 0);
      g.lineTo(i + SIZE, 0);
      g.fill();
    }
  }
  return c;
}

export class Mats {
  private cache = new Map<string, Material>();
  private texCache = new Map<TexKind, CanvasTexture>();
  private textures: Texture[] = [];

  tex(kind: TexKind): CanvasTexture {
    let t = this.texCache.get(kind);
    if (!t) {
      t = new CanvasTexture(drawTexture(kind));
      t.wrapS = t.wrapT = RepeatWrapping;
      t.colorSpace = SRGBColorSpace as ColorSpace;
      t.anisotropy = 4;
      this.texCache.set(kind, t);
      this.textures.push(t);
    }
    return t;
  }

  /** A plain tinted material. */
  solid(color: number, o: { rough?: number; metal?: number; env?: number } = {}): Material {
    const key = `s${color.toString(16)}_${o.rough ?? 0.7}_${o.metal ?? 0}_${o.env ?? 0.5}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new MeshStandardMaterial({
        color,
        roughness: o.rough ?? 0.7,
        metalness: o.metal ?? 0,
        envMapIntensity: o.env ?? 0.5,
        flatShading: true,
      });
      this.cache.set(key, m);
    }
    return m;
  }

  /** A textured, tinted material; `tile` is the world size (units) of one texture repeat. */
  textured(
    kind: TexKind,
    color: number,
    tile: number,
    o: { rough?: number; metal?: number; env?: number; double?: boolean } = {},
  ): Material {
    const key = `t${kind}_${color.toString(16)}_${tile}_${o.rough ?? 0.7}_${o.metal ?? 0}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new MeshStandardMaterial({
        map: this.tex(kind),
        color,
        roughness: o.rough ?? 0.7,
        metalness: o.metal ?? 0,
        envMapIntensity: o.env ?? 0.5,
        flatShading: true,
        ...(o.double ? { side: DoubleSide } : {}),
      });
      m.userData.tile = tile;
      this.cache.set(key, m);
    }
    return m;
  }

  /** A faint additive light cone / haze. */
  beam(color: number, opacity = 0.08): Material {
    const key = `b${color.toString(16)}_${opacity}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: AdditiveBlending,
      });
      m.userData.glow = true;
      this.cache.set(key, m);
    }
    return m;
  }

  glow(color: number, intensity = 2.5): Material {
    const key = `g${color.toString(16)}_${intensity}`;
    let m = this.cache.get(key);
    if (!m) {
      m = glow(color, intensity);
      this.cache.set(key, m);
    }
    return m;
  }

  /** An unlit picture (e.g. Eden through a viewport), keyed by name; the canvas is painted once. */
  picture(name: string, paint: () => HTMLCanvasElement, brightness = 1): Material {
    const key = `p${name}_${brightness}`;
    let m = this.cache.get(key);
    if (!m) {
      const t = new CanvasTexture(paint());
      t.colorSpace = SRGBColorSpace as ColorSpace;
      this.textures.push(t);
      const c = Math.round(Math.min(1, brightness) * 255);
      m = new MeshBasicMaterial({ map: t, color: (c << 16) | (c << 8) | c, toneMapped: false });
      this.cache.set(key, m);
    }
    return m;
  }

  glass(tint = 0x6a8aa0, opacity = 0.35): Material {
    const key = `gl${tint.toString(16)}_${opacity}`;
    let m = this.cache.get(key);
    if (!m) {
      m = glass(tint, opacity);
      this.cache.set(key, m);
    }
    return m;
  }

  dispose(): void {
    for (const m of this.cache.values()) m.dispose();
    for (const t of this.textures) t.dispose();
    this.cache.clear();
    this.texCache.clear();
    this.textures = [];
  }
}
