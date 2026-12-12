/** Ground decals for the baked board: soft blots, cracks and worn paint, each generated once and shared. */
import * as THREE from 'three';
import { fbm } from './noise';

const cache = new Map<string, THREE.CanvasTexture>();

function canvasTex(
  key: string,
  size: number,
  draw: (g: CanvasRenderingContext2D, s: number) => void,
): THREE.CanvasTexture {
  let t = cache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d') as CanvasRenderingContext2D, size);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  cache.set(key, t);
  return t;
}

/** Soft irregular alpha blot (oil, dirt, scorch, puddle). */
export function blotTexture(seed: number): THREE.CanvasTexture {
  return canvasTex(`blot${seed}`, 128, (g, S) => {
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const u = x / S - 0.5;
        const v = y / S - 0.5;
        const r = Math.hypot(u, v) * 2;
        const n = fbm(u * 3 + seed * 7, v * 3 + seed * 3, 4, 4096, seed);
        const a = Math.max(0, Math.min(1, (1 - r + (n - 0.5) * 1.1) * 1.8));
        const k = (y * S + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
        img.data[k + 3] = Math.round(255 * a * a);
      }
    g.putImageData(img, 0, 0);
  });
}

/** Branching hairline cracks as alpha. */
export function crackTexture(seed: number): THREE.CanvasTexture {
  return canvasTex(`crack${seed}`, 128, (g, S) => {
    g.clearRect(0, 0, S, S);
    let a = seed * 9301 + 49297;
    const rnd = () => (a = (a * 9301 + 49297) % 233280) / 233280;
    g.lineCap = 'round';
    g.strokeStyle = '#fff';
    const branch = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      let cx = x;
      let cy = y;
      for (let i = 0; i < len; i++) {
        ang += (rnd() - 0.5) * 0.7;
        cx += Math.cos(ang) * 4;
        cy += Math.sin(ang) * 4;
        g.lineTo(cx, cy);
        if (depth < 2 && rnd() < 0.12)
          branch(cx, cy, ang + (rnd() < 0.5 ? 1 : -1) * 0.9, len * 0.5, w * 0.7, depth + 1);
      }
      g.stroke();
    };
    branch(S * 0.1, S * (0.3 + rnd() * 0.4), (rnd() - 0.5) * 0.8, 26, 1.6, 0);
    if (rnd() < 0.6) branch(S * 0.9, S * (0.2 + rnd() * 0.5), Math.PI + (rnd() - 0.5), 14, 1.2, 1);
  });
}

/** Worn paint mask: mostly solid with chips and fading patches. */
export function wornTexture(): THREE.CanvasTexture {
  return canvasTex('worn', 128, (g, S) => {
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const n = fbm(x / 20, y / 20, 3, 4096, 4);
        const m = fbm(x / 4, y / 4, 2, 4096, 9);
        const a = Math.max(0, Math.min(1, 1.25 - n * 0.9 - m * 0.45));
        const k = (y * S + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
        img.data[k + 3] = Math.round(255 * a);
      }
    g.putImageData(img, 0, 0);
  });
}

export function decalMaterial(
  alpha: THREE.Texture,
  color: number,
  opacity: number,
  rough: number,
  metal = 0,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    alphaMap: alpha,
    transparent: true,
    opacity,
    roughness: rough,
    metalness: metal,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    envMapIntensity: 1.2,
  });
}
