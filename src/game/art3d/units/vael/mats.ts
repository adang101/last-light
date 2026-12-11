/**
 * Vael materials: pearl/ivory shell, deep violet shell, dark under-skin and teal emissives. The shell
 * textures are tiny (256) and shared by every Vael unit; glow materials are per unit so the downed pose
 * can dim them.
 */
import * as THREE from 'three';

export interface VaelMats {
  pearl: THREE.MeshPhysicalMaterial;
  violet: THREE.MeshPhysicalMaterial;
  /** Lighter plum for outer armour plates over violet cores. */
  plum: THREE.MeshPhysicalMaterial;
  deep: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
}

function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vn(x: number, y: number, p: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const g = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p, s);
  return (
    g(xi, yi) * (1 - u) * (1 - v) +
    g(xi + 1, yi) * u * (1 - v) +
    g(xi, yi + 1) * (1 - u) * v +
    g(xi + 1, yi + 1) * u * v
  );
}
function fbm(u: number, v: number, base: number, oct: number, s: number): number {
  let a = 0;
  let amp = 0.5;
  let f = base;
  for (let i = 0; i < oct; i++) {
    a += amp * vn(u * f, v * f, f, s + i);
    amp *= 0.5;
    f *= 2;
  }
  return a;
}

let shared: { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } | null = null;

/** One 256 tileable "grown shell" texture: soft mottling in albedo, fine pitting + veins in the normal. */
function shellTextures(): { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  if (shared) return shared;
  const N = 256;
  const H = new Float32Array(N * N);
  const A = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const v = y / N;
      const mott = fbm(u, v, 3, 4, 3);
      const vein = Math.abs(fbm(u, v, 5, 3, 9) - 0.5);
      const ridge = 1 - Math.min(1, vein * 9);
      const pit = fbm(u, v, 24, 2, 5);
      H[y * N + x] = ridge * 0.7 + pit * 0.35;
      A[y * N + x] = 0.82 + mott * 0.28 - ridge * 0.05;
    }
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    return c;
  };
  const ca = mk();
  const cn = mk();
  const ia = ca.getContext('2d')!.createImageData(N, N);
  const inn = cn.getContext('2d')!.createImageData(N, N);
  const b8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = (H[y * N + ((x + 1) % N)]! - H[y * N + ((x - 1 + N) % N)]!) * 1.6;
      const dy = (H[((y + 1) % N) * N + x]! - H[((y - 1 + N) % N) * N + x]!) * 1.6;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      inn.data.set(
        [b8(-dx * il * 0.5 + 0.5), b8(dy * il * 0.5 + 0.5), b8(il * 0.5 + 0.5), 255],
        i * 4,
      );
      const a = A[i]!;
      ia.data.set([b8(a), b8(a), b8(a), 255], i * 4);
    }
  ca.getContext('2d')!.putImageData(ia, 0, 0);
  cn.getContext('2d')!.putImageData(inn, 0, 0);
  const t = (c: HTMLCanvasElement, srgb: boolean) => {
    const tx = new THREE.CanvasTexture(c);
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tx.anisotropy = 4;
    return tx;
  };
  shared = { map: t(ca, true), normal: t(cn, false) };
  return shared;
}

let mats: VaelMats | null = null;

export function vaelMats(): VaelMats {
  if (mats) return mats;
  const tx = shellTextures();
  const shell = (color: number, rough: number, metal: number, coat: number) =>
    new THREE.MeshPhysicalMaterial({
      color,
      map: tx.map,
      normalMap: tx.normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: rough,
      metalness: metal,
      clearcoat: coat,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.1,
    });
  mats = {
    pearl: shell(0x948b7a, 0.5, 0.0, 0.3),
    violet: shell(0x33284f, 0.4, 0.25, 0.6),
    plum: shell(0x54427a, 0.36, 0.2, 0.65),
    deep: new THREE.MeshStandardMaterial({
      color: 0x1f1c27,
      roughness: 0.5,
      metalness: 0.35,
      envMapIntensity: 1.0,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: 0x8a7d68,
      roughness: 0.35,
      metalness: 0.7,
      envMapIntensity: 1.2,
    }),
  };
  return mats;
}

export interface Glows {
  /** Main teal emissive (seams, eyes). */
  teal: THREE.MeshStandardMaterial;
  /** Hot white-teal core (pupils, emitter tips). */
  core: THREE.MeshStandardMaterial;
  all: THREE.MeshStandardMaterial[];
  /** Brightness 0..1 (downed = dim). */
  level(k: number): void;
}

export function makeGlows(): Glows {
  const mk = (c: number, base: number) => {
    const m = new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: c,
      emissiveIntensity: base,
      roughness: 1,
    });
    m.userData.glow = true;
    m.userData.base = base;
    return m;
  };
  const teal = mk(0x2ff0d0, 3.2);
  const core = mk(0xd8fff6, 4.5);
  const all = [teal, core];
  return {
    teal,
    core,
    all,
    level(k: number) {
      for (const m of all) m.emissiveIntensity = (m.userData.base as number) * k;
    },
  };
}
