// Procedural canvas textures (albedo / ORM / normal) and the material factory for the showcase.
// Heights are painted into a canvas, converted to a tangent-space normal map with a Sobel filter,
// and a shared edge-wear shader patch exposes bare metal along plate edges (driven by a baked
// per-vertex `wear` attribute) so painted armour reads as used, hard-surface gear.
import * as THREE from 'three';
import { rng, clamp, lod } from './geo';

/** Texture resolution: full for the showcase, half for in-game bakes (sprites are tiny). */
const texSize = (): number => (lod.d < 1 ? 512 : 1024);

export type TileKind =
  'armor' | 'fabric' | 'mesh' | 'rubber' | 'metal' | 'alien' | 'hair' | 'plain';

interface Tile {
  albedo: THREE.CanvasTexture;
  orm: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
}

const cache = new Map<string, Tile>();

function makeCanvas(n: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

/** Tileable value-noise fbm in [0,1]. */
function fbm(n: number, seed: number, base = 4, oct = 5, gain = 0.5): Float32Array {
  const out = new Float32Array(n * n);
  const rand = rng(seed);
  let amp = 1;
  let tot = 0;
  for (let o = 0; o < oct; o++) {
    const cells = base << o;
    const grid = new Float32Array(cells * cells);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * cells;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const a = grid[y0 * cells + x0];
        const b = grid[y0 * cells + x1];
        const c = grid[y1 * cells + x0];
        const d = grid[y1 * cells + x1];
        out[y * n + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    tot += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

function toTex(c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Height (0..1 float field) -> RGBA normal map. */
function heightToNormal(h: Float32Array, n: number, strength: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(n);
  const img = ctx.createImageData(n, n);
  const at = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx =
        (at(x + 1, y - 1) +
          2 * at(x + 1, y) +
          at(x + 1, y + 1) -
          at(x - 1, y - 1) -
          2 * at(x - 1, y) -
          at(x - 1, y + 1)) *
        0.25;
      const dy =
        (at(x - 1, y + 1) +
          2 * at(x, y + 1) +
          at(x + 1, y + 1) -
          at(x - 1, y - 1) -
          2 * at(x, y - 1) -
          at(x + 1, y - 1)) *
        0.25;
      let nx = -dx * strength;
      let ny = dy * strength; // canvas y is down, UV v is up
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = (y * n + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function readGray(c: HTMLCanvasElement): Float32Array {
  const n = c.width;
  const d = c.getContext('2d')!.getImageData(0, 0, n, n).data;
  const out = new Float32Array(n * n);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  return out;
}

/** Draw `fn` at wrapped offsets (only where the bbox crosses a tile edge) so features tile seamlessly. */
function wrapDraw(
  ctx: CanvasRenderingContext2D,
  n: number,
  fn: () => void,
  bb?: [number, number, number, number],
) {
  const [x0, y0, x1, y1] = bb ?? [0, 0, n, n];
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      if (bb) {
        if (x1 + ox * n < 0 || x0 + ox * n > n || y1 + oy * n < 0 || y0 + oy * n > n) continue;
      }
      ctx.save();
      ctx.translate(ox * n, oy * n);
      fn();
      ctx.restore();
    }
  }
}

function blurCanvas(c: HTMLCanvasElement, px: number) {
  const [t, tx] = makeCanvas(c.width);
  tx.drawImage(c, 0, 0);
  const x = c.getContext('2d')!;
  x.filter = `blur(${px}px)`;
  x.drawImage(t, 0, 0);
  x.filter = 'none';
}

function paintArmorHeight(ctx: CanvasRenderingContext2D, n: number, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, n, n);
  // panel layout: recursive guillotine split
  const panels: [number, number, number, number][] = [];
  const split = (x: number, y: number, w: number, h: number, d: number) => {
    if (d > 3 || (w < n * 0.2 && h < n * 0.2) || r() < 0.12 * d) {
      panels.push([x, y, w, h]);
      return;
    }
    if ((w > h && r() < 0.8) || h < n * 0.2) {
      const s = w * (0.35 + r() * 0.3);
      split(x, y, s, h, d + 1);
      split(x + s, y, w - s, h, d + 1);
    } else {
      const s = h * (0.35 + r() * 0.3);
      split(x, y, w, s, d + 1);
      split(x, y + s, w, h - s, d + 1);
    }
  };
  split(0, 0, n, n, 0);
  // raised/lowered panel faces
  for (const [x, y, w, h] of panels) {
    const v = 118 + Math.floor(r() * 22);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
  }
  // grooves
  ctx.strokeStyle = 'rgb(38,38,38)';
  ctx.lineWidth = n / 340;
  wrapDraw(ctx, n, () => {
    for (const [x, y, w, h] of panels) ctx.strokeRect(x, y, w, h);
  });
  ctx.strokeStyle = 'rgb(188,188,188)';
  ctx.lineWidth = n / 700;
  wrapDraw(ctx, n, () => {
    for (const [x, y, w, h] of panels) ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  });
  // screws / rivets at panel corners
  wrapDraw(ctx, n, () => {
    for (const [x, y, w, h] of panels) {
      for (const [cx, cy] of [
        [x + 16, y + 16],
        [x + w - 16, y + 16],
        [x + 16, y + h - 16],
        [x + w - 16, y + h - 16],
      ]) {
        if (r() < 0.25) continue;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, n / 150);
        g.addColorStop(0, 'rgb(235,235,235)');
        g.addColorStop(0.7, 'rgb(190,190,190)');
        g.addColorStop(1, 'rgba(128,128,128,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, n / 150, 0, 7);
        ctx.fill();
      }
    }
  });
  // vent slots on a few panels
  for (const [x, y, w, h] of panels) {
    if (w > n * 0.15 && h > n * 0.1 && r() < 0.22) {
      ctx.fillStyle = 'rgb(40,40,40)';
      const cnt = 4 + Math.floor(r() * 4);
      for (let i = 0; i < cnt; i++)
        ctx.fillRect(x + w * 0.2, y + h * (0.25 + (0.5 * i) / cnt), w * 0.6, 3);
    }
  }
  // scratches
  for (let i = 0; i < 70; i++) {
    const x = r() * n;
    const y = r() * n;
    const a = (r() < 0.5 ? 0.3 : -0.4) + r() * 0.5;
    const l = 8 + r() * 40;
    ctx.strokeStyle = 'rgba(205,205,205,0.35)';
    ctx.lineWidth = 0.6 + r() * 0.6;
    wrapDraw(
      ctx,
      n,
      () => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        ctx.stroke();
      },
      [
        Math.min(x, x + Math.cos(a) * l),
        Math.min(y, y + Math.sin(a) * l),
        Math.max(x, x + Math.cos(a) * l),
        Math.max(y, y + Math.sin(a) * l),
      ],
    );
  }
}

function paintFabricHeight(ctx: CanvasRenderingContext2D, n: number, p: number, twill = false) {
  const img = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x / n) * p;
      const v = (y / n) * p;
      const cu = Math.sin(u * Math.PI * 2);
      const cv = Math.sin(v * Math.PI * 2);
      const over = (Math.floor(u) + Math.floor(v) + (twill ? Math.floor(v) : 0)) % 2 === 0;
      const t = over
        ? 0.5 + 0.5 * cu * (0.4 + 0.6 * Math.abs(Math.sin(v * Math.PI)))
        : 0.5 + 0.5 * cv * (0.4 + 0.6 * Math.abs(Math.sin(u * Math.PI)));
      const val = 90 + t * 110;
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = val;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function paintMeshHeight(ctx: CanvasRenderingContext2D, n: number) {
  const img = ctx.createImageData(n, n);
  const ribs = 22;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = (y / n) * ribs;
      const f = v - Math.floor(v);
      const rib = Math.pow(Math.sin(f * Math.PI), 0.7);
      const u = ((x / n) * ribs * 1.5 + (Math.floor(v) % 2) * 0.5) % 1;
      const knit = 0.65 + 0.35 * Math.abs(Math.sin(u * Math.PI));
      const val = 40 + rib * knit * 190;
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = val;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function paintMetalHeight(ctx: CanvasRenderingContext2D, n: number, seed: number) {
  const r = rng(seed);
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, n, n);
  for (let i = 0; i < 1600; i++) {
    const v = 90 + r() * 90;
    ctx.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.lineWidth = 0.6 + r() * 0.8;
    const y = r() * n;
    const x = r() * n;
    const l = 30 + r() * 300;
    wrapDraw(
      ctx,
      n,
      () => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + l, y + 0.4);
        ctx.stroke();
      },
      [x, y - 1, x + l, y + 1],
    );
  }
}

function paintGrainHeight(ctx: CanvasRenderingContext2D, n: number, seed: number, streak = false) {
  const r = rng(seed);
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = 110 + r() * 40;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  if (streak) {
    for (let i = 0; i < 3000; i++) {
      const v = 80 + r() * 100;
      ctx.strokeStyle = `rgba(${v},${v},${v},0.5)`;
      ctx.lineWidth = 0.7;
      const x = r() * n;
      const y = r() * n;
      const l = 12 + r() * 60;
      const a = Math.PI / 2 + (r() - 0.5) * 0.35;
      wrapDraw(
        ctx,
        n,
        () => {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 2, y + l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l);
          ctx.stroke();
        },
        [x - 6, y - 6, x + 70, y + 70],
      );
    }
  }
}

export function getTile(kind: TileKind, size = texSize()): Tile {
  const key = `${kind}${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const seed = kind.length * 977 + size;
  const [hc, hx] = makeCanvas(size);
  let strength = 2.5;
  switch (kind) {
    case 'armor':
      paintArmorHeight(hx, size, 11);
      blurCanvas(hc, 0.8);
      strength = 3.2;
      break;
    case 'fabric':
      paintFabricHeight(hx, size, 96, true);
      strength = 2.0;
      break;
    case 'mesh':
      paintMeshHeight(hx, size);
      strength = 3.4;
      break;
    case 'metal':
      paintMetalHeight(hx, size, 7);
      blurCanvas(hc, 0.5);
      strength = 1.6;
      break;
    case 'rubber':
      paintGrainHeight(hx, size, 5);
      strength = 1.4;
      break;
    case 'alien':
      paintGrainHeight(hx, size, 3);
      strength = 0.7;
      break;
    case 'hair':
      paintGrainHeight(hx, size, 9, true);
      strength = 2.2;
      break;
    default:
      hx.fillStyle = 'rgb(128,128,128)';
      hx.fillRect(0, 0, size, size);
  }
  const h = readGray(hc);
  const lo = fbm(size, seed + 1, 3, 5, 0.55);
  const mid = fbm(size, seed + 2, 16, 4, 0.6);
  const [ac, actx] = makeCanvas(size);
  const [oc, octx] = makeCanvas(size);
  const ai = actx.createImageData(size, size);
  const oi = octx.createImageData(size, size);
  const rand = rng(seed + 3);
  for (let i = 0; i < size * size; i++) {
    const hv = h[i];
    const cav = clamp(0.55 + hv * 0.9, 0.35, 1.15);
    let a = (0.8 + 0.2 * lo[i]) * (kind === 'armor' ? cav : 0.7 + 0.3 * cav);
    // dirt streaking
    a *= 0.88 + 0.12 * mid[i];
    const v = clamp(a) * 255;
    ai.data[i * 4] = v;
    ai.data[i * 4 + 1] = v;
    ai.data[i * 4 + 2] = v;
    ai.data[i * 4 + 3] = 255;
    // ORM: R = wear noise (contrasty), G = roughness, B = metalness
    const wearN = clamp((lo[i] * 0.55 + mid[i] * 0.45 - 0.5) * 2.2 + 0.5 + (rand() - 0.5) * 0.25);
    const rough = clamp(
      0.5 +
        (lo[i] - 0.5) * 0.45 +
        (0.5 - hv) * 0.5 +
        (kind === 'fabric' ? 0.3 : 0) +
        (kind === 'rubber' ? 0.25 : 0),
    );
    const scratchExposed = kind === 'armor' && hv > 0.82 ? 1 : 0;
    const metal = kind === 'metal' ? 1 : kind === 'alien' ? 0.2 : clamp(0.04 + scratchExposed);
    oi.data[i * 4] = wearN * 255;
    oi.data[i * 4 + 1] = rough * 255;
    oi.data[i * 4 + 2] = metal * 255;
    oi.data[i * 4 + 3] = 255;
  }
  actx.putImageData(ai, 0, 0);
  octx.putImageData(oi, 0, 0);
  const tile: Tile = {
    albedo: toTex(ac, true),
    orm: toTex(oc, false),
    normal: toTex(heightToNormal(h, size, strength), false),
  };
  cache.set(key, tile);
  return tile;
}

// ---------------------------------------------------------------- materials

export interface SurfaceOpts {
  color: number | string;
  kind?: TileKind;
  tileMeters?: number;
  roughness?: number;
  metalness?: number;
  normalScale?: number;
  wearColor?: number;
  wearAmount?: number;
  clearcoat?: number;
  size?: number;
  name?: string;
  offset?: boolean;
  sheen?: number;
  sheenColor?: number;
  emissive?: number;
  emissiveIntensity?: number;
}

/** Shared edge-wear patch: bare metal appears along high-`wear` vertices modulated by noise. */
function patchWear(m: THREE.MeshPhysicalMaterial, wearColor: number, amount: number) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWearColor = { value: new THREE.Color(wearColor) };
    sh.uniforms.uWearAmt = { value: amount };
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float wear;\nvarying float vWear;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vWear;\nuniform vec3 uWearColor;\nuniform float uWearAmt;',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        {
          float wn = texture2D( roughnessMap, vRoughnessMapUv ).r;
          float wv = pow( vWear, 2.4 ) * uWearAmt;
          float wm = smoothstep( 0.5, 0.58, wv + ( wn - 0.5 ) * 0.7 * min( 1.0, vWear * 1.6 ) );
          float chipped = smoothstep( 0.05, 0.4, wm );
          diffuseColor.rgb = mix( diffuseColor.rgb, uWearColor * ( 0.6 + 0.5 * wn ), chipped );
          // dark rim around chips = exposed primer
          diffuseColor.rgb *= 1.0 - 0.35 * smoothstep( 0.0, 0.2, wm ) * ( 1.0 - chipped );
          roughnessFactor = mix( roughnessFactor, 0.38, chipped );
          metalnessFactor = mix( metalnessFactor, 1.0, chipped );
        }`,
      );
  };
  m.customProgramCacheKey = () => `wear${wearColor}_${amount}`;
}

export function surface(o: SurfaceOpts): THREE.MeshPhysicalMaterial {
  const kind = o.kind ?? 'armor';
  const tile = getTile(kind, o.size ?? texSize());
  const rep = 1 / (o.tileMeters ?? 0.6);
  const cl = (t: THREE.CanvasTexture) => {
    const c = t.clone();
    c.repeat.set(rep, rep);
    c.needsUpdate = true;
    return c;
  };
  const orm = cl(tile.orm);
  const m = new THREE.MeshPhysicalMaterial({
    name: o.name ?? kind,
    color: o.color,
    map: cl(tile.albedo),
    normalMap: cl(tile.normal),
    normalScale: new THREE.Vector2(o.normalScale ?? 1, o.normalScale ?? 1),
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: o.roughness ?? 1,
    metalness: o.metalness ?? 1,
    clearcoat: o.clearcoat ?? 0,
    clearcoatRoughness: 0.28,
    polygonOffset: o.offset ?? false,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  if (o.sheen) {
    m.sheen = o.sheen;
    m.sheenRoughness = 0.55;
    m.sheenColor = new THREE.Color(o.sheenColor ?? 0xffffff);
  }
  if (o.emissive !== undefined) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity ?? 1;
  }
  if (o.wearAmount !== undefined && o.wearAmount > 0)
    patchWear(m, o.wearColor ?? 0xa8a8a8, o.wearAmount);
  return m;
}

export function emissive(
  color: number,
  intensity = 2.5,
  name = 'glow',
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    name,
    color: 0x111111,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.4,
    metalness: 0,
  });
}

/** Emblem used on pauldrons / chests: an original "lantern & rays" mark. */
export function emblemTexture(
  fg = '#f2eee0',
  bg = 'rgba(0,0,0,0)',
  text = '',
): THREE.CanvasTexture {
  const [c, x] = makeCanvas(512);
  x.clearRect(0, 0, 512, 512);
  if (bg !== 'rgba(0,0,0,0)') {
    x.fillStyle = bg;
    x.fillRect(0, 0, 512, 512);
  }
  x.translate(256, 256);
  x.strokeStyle = fg;
  x.fillStyle = fg;
  x.lineWidth = 16;
  x.beginPath();
  x.arc(0, 0, 210, 0, Math.PI * 2);
  x.stroke();
  // rays
  for (let i = 0; i < 12; i++) {
    x.save();
    x.rotate((i / 12) * Math.PI * 2);
    x.beginPath();
    x.moveTo(-9, -176);
    x.lineTo(9, -176);
    x.lineTo(0, -128);
    x.closePath();
    x.fill();
    x.restore();
  }
  // lantern: diamond with cut
  x.beginPath();
  x.moveTo(0, -92);
  x.lineTo(62, 0);
  x.lineTo(0, 92);
  x.lineTo(-62, 0);
  x.closePath();
  x.fill();
  x.globalCompositeOperation = 'destination-out';
  x.beginPath();
  x.moveTo(0, -48);
  x.lineTo(30, 0);
  x.lineTo(0, 48);
  x.lineTo(-30, 0);
  x.closePath();
  x.fill();
  x.globalCompositeOperation = 'source-over';
  if (text) {
    x.font = 'bold 56px "Arial Narrow", Arial, sans-serif';
    x.textAlign = 'center';
    x.fillText(text, 0, 168);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function stencilTexture(
  text: string,
  fg = '#e8e4d2',
  w = 512,
  h = 128,
  bar = false,
): THREE.CanvasTexture {
  const [c, x] = makeCanvas(w);
  c.height = h;
  x.clearRect(0, 0, w, h);
  x.fillStyle = fg;
  x.font = `bold ${Math.floor(h * 0.62)}px "Arial Narrow", Arial, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, w / 2, h / 2 + 3);
  if (bar) {
    x.fillRect(8, 6, w - 16, 8);
    x.fillRect(8, h - 14, w - 16, 8);
  }
  // distressed stencil breaks
  const r = rng(text.length * 31);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 70; i++) {
    x.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.7})`;
    x.fillRect(r() * w, r() * h, 2 + r() * 14, 1 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function decalMat(tex: THREE.Texture, opacity = 0.92): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity,
    roughness: 0.6,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    depthWrite: false,
    name: 'decal',
  });
}

/** Glowing digital readout texture for weapon ammo counters. */
export function counterTexture(text: string, color = '#ffb03a'): THREE.CanvasTexture {
  const [c, x] = makeCanvas(256);
  c.height = 128;
  x.fillStyle = '#050403';
  x.fillRect(0, 0, 256, 128);
  x.fillStyle = color;
  x.shadowColor = color;
  x.shadowBlur = 14;
  x.font = 'bold 92px "Courier New", monospace';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 128, 70);
  x.shadowBlur = 0;
  x.globalAlpha = 0.28;
  x.fillStyle = '#000';
  for (let y = 0; y < 128; y += 4) x.fillRect(0, y, 256, 1.4);
  x.globalAlpha = 1;
  x.fillStyle = color;
  x.fillRect(14, 10, 228, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Skin albedo painted per-pixel from the sphere direction so lips, brows, flush and stubble sit on the sculpt. */
export function skinTexture(
  tone: number[],
  stubble: number,
  browColor: string,
  seed: number,
): THREE.CanvasTexture {
  const W = texSize();
  const H = W / 2;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const img = x.createImageData(W, H);
  const r = rng(seed);
  const noise = fbm(512, seed + 4, 8, 4, 0.55);
  const g = (
    px: number,
    py: number,
    pz: number,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
  ) => Math.exp(-(((px - cx) / sx) ** 2 + ((py - cy) / sy) ** 2 + ((pz - cz) / sz) ** 2) * 0.5);
  const brow = new THREE.Color(browColor);
  for (let py = 0; py < H; py++) {
    const th = (py / H) * Math.PI;
    for (let pxl = 0; pxl < W; pxl++) {
      const ph = (pxl / W) * Math.PI * 2;
      const dx = -Math.cos(ph) * Math.sin(th);
      const dy = Math.cos(th);
      const dz = Math.sin(ph) * Math.sin(th);
      const qx = dx * 0.078;
      const qy = dy * 0.108;
      const qz = dz * 0.094;
      let R = tone[0];
      let G = tone[1];
      let B = tone[2];
      const n = noise[(py % 512) * 512 + (pxl % 512)];
      const mott = 0.94 + 0.12 * n;
      R *= mott;
      G *= mott;
      B *= mott * 0.98;
      // flush on cheeks / nose
      const flush = Math.max(
        g(Math.abs(qx), qy, qz, 0.045, -0.02, 0.06, 0.03, 0.03, 0.04),
        g(qx, qy, qz, 0, -0.03, 0.1, 0.014, 0.02, 0.02) * 0.8,
      );
      R += 18 * flush;
      G -= 6 * flush;
      B -= 6 * flush;
      // eye socket shadow
      const sock = g(Math.abs(qx), qy, qz, 0.034, 0.012, 0.085, 0.02, 0.014, 0.03);
      R *= 1 - 0.28 * sock;
      G *= 1 - 0.34 * sock;
      B *= 1 - 0.3 * sock;
      // lips
      const up = g(qx, qy, qz, 0, -0.052, 0.09, 0.019, 0.0058, 0.03);
      const lo = g(qx, qy, qz, 0, -0.066, 0.088, 0.017, 0.0075, 0.03);
      const lip = Math.max(up, lo);
      R = R * (1 - lip * 0.35) + 150 * lip * 0.35;
      G = G * (1 - lip * 0.55) + 70 * lip * 0.55;
      B = B * (1 - lip * 0.5) + 78 * lip * 0.5;
      const line = g(qx, qy, qz, 0, -0.0585, 0.094, 0.02, 0.0016, 0.03);
      R *= 1 - 0.5 * line;
      G *= 1 - 0.55 * line;
      B *= 1 - 0.5 * line;
      // brows
      const arch =
        Math.abs(qx) > 0.004
          ? 0.036 +
            0.007 * Math.sin(Math.min(1, (Math.abs(qx) - 0.006) / 0.045) * 2.2) -
            0.006 * Math.max(0, (Math.abs(qx) - 0.04) * 60) * 0.1
          : 0.0345;
      const bm =
        Math.exp(-(((qy - arch) / 0.0052) ** 2)) *
        (Math.abs(qx) < 0.056 && Math.abs(qx) > 0.007 && qz > 0.06 ? 1 : 0) *
        (0.75 + 0.5 * r());
      R = R * (1 - bm * 0.85) + brow.r * 255 * bm * 0.85;
      G = G * (1 - bm * 0.85) + brow.g * 255 * bm * 0.85;
      B = B * (1 - bm * 0.85) + brow.b * 255 * bm * 0.85;
      // stubble: jaw / upper lip
      const jaw = qy < -0.04 && qz > -0.02 ? Math.min(1, (-qy - 0.04) / 0.02) : 0;
      const stub =
        stubble *
        Math.max(jaw, g(qx, qy, qz, 0, -0.046, 0.09, 0.025, 0.007, 0.03)) *
        (0.5 + 0.5 * r()) *
        (1 - lip);
      R *= 1 - 0.5 * stub;
      G *= 1 - 0.46 * stub;
      B *= 1 - 0.42 * stub;
      const i = (py * W + pxl) * 4;
      img.data[i] = R;
      img.data[i + 1] = G;
      img.data[i + 2] = B;
      img.data[i + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function irisTexture(iris: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e8e4dd';
  x.fillRect(0, 0, 256, 128);
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 26);
  g.addColorStop(0, '#060606');
  g.addColorStop(0.32, '#060606');
  g.addColorStop(0.36, iris);
  g.addColorStop(0.85, iris);
  g.addColorStop(1, '#1b1b1b');
  x.fillStyle = g;
  x.beginPath();
  x.arc(64, 64, 26, 0, 7);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function fineNormal(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const t = getTile('alien').normal.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}
