/**
 * Materials for the war table: the colony's library (tinted panels, steel, concrete, hazard tape, glows)
 * plus vertex-coloured ground with a detail map per terrain, shadow catchers and a soft contact blob for
 * models. One library is shared by the whole bake and disposed afterwards.
 */
import {
  CanvasTexture,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  ShadowMaterial,
  type ColorSpace,
  type Material,
  type Texture,
} from 'three';
import { fbm, mulberry32 } from '../kit/noise';
import { Mats } from '../colony/mats';

export type Detail = 'grass' | 'soil' | 'rock' | 'crack' | 'glass' | 'plain';

const DS = 256;

/** A grey-scale detail tile around 0.85..1 (multiplies the vertex colours). */
function drawDetail(kind: Detail): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = DS;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const img = g.createImageData(DS, DS);
  const rnd = mulberry32(kind.length * 131 + 7);
  for (let y = 0; y < DS; y++) {
    for (let x = 0; x < DS; x++) {
      const u = x / DS;
      const v = y / DS;
      let l: number;
      if (kind === 'grass') {
        const n = fbm(u * 16, v * 16, 3, 16, 3);
        l = 0.84 + n * 0.2 + (rnd() - 0.5) * 0.16;
      } else if (kind === 'soil') {
        const n = fbm(u * 10, v * 10, 4, 10, 5);
        l = 0.84 + n * 0.18 + (rnd() < 0.03 ? -0.18 : (rnd() - 0.5) * 0.08);
      } else if (kind === 'rock') {
        const n = fbm(u * 8, v * 8, 4, 8, 9);
        const fine = fbm(u * 32, v * 32, 2, 32, 2);
        l = 0.8 + n * 0.16 + fine * 0.1 + (rnd() - 0.5) * 0.05;
      } else if (kind === 'glass' || kind === 'crack') {
        const n = fbm(u * 6, v * 6, 3, 6, 13);
        l = 0.9 + n * 0.1 + (rnd() - 0.5) * (kind === 'crack' ? 0.08 : 0.03);
      } else {
        l = 0.96 + (rnd() - 0.5) * 0.04;
      }
      const i = (y * DS + x) * 4;
      const v8 = Math.max(0, Math.min(255, l * 255));
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v8;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  if (kind === 'crack' || kind === 'glass') {
    // Voronoi-ish cracks: random walks between seed cells, wrapped so the tile repeats.
    const r = mulberry32(kind === 'crack' ? 71 : 29);
    const seeds: [number, number][] = [];
    for (let i = 0; i < (kind === 'crack' ? 20 : 16); i++) seeds.push([r() * DS, r() * DS]);
    g.lineCap = 'round';
    for (const [sx, sy] of seeds) {
      const arms = 3;
      for (let a = 0; a < arms; a++) {
        let x = sx;
        let y = sy;
        let ang = (a / arms) * Math.PI * 2 + r() * 0.8;
        const steps = 8 + Math.floor(r() * 10);
        g.beginPath();
        g.moveTo(x, y);
        for (let s = 0; s < steps; s++) {
          ang += (r() - 0.5) * 0.9;
          x += Math.cos(ang) * 5;
          y += Math.sin(ang) * 5;
          g.lineTo(x, y);
        }
        if (kind === 'crack') {
          g.strokeStyle = 'rgba(0,0,0,0.2)';
          g.lineWidth = 1.1;
        } else {
          g.strokeStyle = 'rgba(255,255,255,0.7)';
          g.lineWidth = 0.9;
        }
        g.stroke();
      }
    }
  }
  return c;
}

export class EdenMats extends Mats {
  private own = new Map<string, Material>();
  private ownTex: Texture[] = [];
  private detailTex = new Map<Detail, CanvasTexture>();

  detail(kind: Detail): CanvasTexture {
    let t = this.detailTex.get(kind);
    if (!t) {
      t = new CanvasTexture(drawDetail(kind));
      t.wrapS = t.wrapT = RepeatWrapping;
      t.colorSpace = SRGBColorSpace as ColorSpace;
      t.anisotropy = 4;
      this.detailTex.set(kind, t);
      this.ownTex.push(t);
    }
    return t;
  }

  /** Vertex-coloured ground with a detail map (uv = plan position, one repeat per 2 units). */
  ground(
    kind: Detail,
    o: { rough?: number; metal?: number; env?: number; facets?: boolean } = {},
  ): Material {
    const key = `ground_${kind}_${o.rough ?? 0.9}_${o.metal ?? 0}_${o.env ?? 0.4}_${o.facets ? 1 : 0}`;
    let m = this.own.get(key);
    if (!m) {
      m = new MeshStandardMaterial({
        vertexColors: true,
        map: this.detail(kind),
        roughness: o.rough ?? 0.9,
        metalness: o.metal ?? 0,
        envMapIntensity: o.env ?? 0.4,
        flatShading: o.facets ?? false,
      });
      this.own.set(key, m);
    }
    return m;
  }

  /** Receives shadows only (transparent elsewhere), for models that stand on someone else's terrain. */
  shadowCatcher(opacity = 0.42): Material {
    const key = `shadow_${opacity}`;
    let m = this.own.get(key);
    if (!m) {
      m = new ShadowMaterial({ opacity, color: 0x05080c });
      m.userData.noAO = true;
      this.own.set(key, m);
    }
    return m;
  }

  /** A soft dark disc (contact shadow), unlit. */
  blob(opacity = 0.5): Material {
    const key = `blob_${opacity}`;
    let m = this.own.get(key);
    if (!m) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.6)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      const t = new CanvasTexture(c);
      this.ownTex.push(t);
      m = new MeshBasicMaterial({
        map: t,
        color: 0x05080c,
        transparent: true,
        opacity,
        depthWrite: false,
      });
      m.userData.noAO = true;
      this.own.set(key, m);
    }
    return m;
  }

  /** Glossy dark stone or glass (fused glass, Aegis shells). */
  gloss(color: number, rough = 0.18, metal = 0.25, env = 1.2): Material {
    return this.solid(color, { rough, metal, env });
  }

  override dispose(): void {
    for (const m of this.own.values()) m.dispose();
    for (const t of this.ownTex) t.dispose();
    this.own.clear();
    this.ownTex = [];
    this.detailTex.clear();
    super.dispose();
  }
}
