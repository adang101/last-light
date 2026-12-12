/**
 * Biome art for the battlefield: the same terrain letters, built from different things.
 *
 *  - canyon: full cover is rock outcrops and cliff faces, half cover low rocks and scrub, high ground a rock
 *    shelf with a cliff edge;
 *  - farmland: hedgerows, dry-stone walls, silos, tractors and hay stacks (full); timber fences, bales and
 *    low stone walls (half); an earth bank with a stone face (high);
 *  - Vael site: smooth pearl monoliths, pylons and dark glass shards (full); low glass shards (half);
 *    stepped daises (high). Teal seams appear only on Vael structures and stay thin.
 *
 * Every builder returns a Group on the ground (y = 0) centred on a 1x1 tile and authored in metres (a tile
 * is 2 m), scaled by KS like the rest of the kit. Cover tags (`F<mask><style><variant>`, see
 * art3d/shared.ts biomeCoverTag) tell runs of the same cover type to join up.
 */
import * as THREE from 'three';
import { Builder, cyl, glow, pbr, plain } from './builder';
import { KIT_Q, KS, gameMats } from './gameKit';
import { bush } from './props';
import { canyonRockSet, corrugatedSet, dustSet, stoneSet, woodSet } from './textures';
import { xform as M } from './xcomProps';
import type { ArtBiome } from '../shared';

const TILE = 2;
/** The canyon floor's tint: the shelf top uses it too, so a shelf reads as the same rock as the ground. */
export const ROCK_FLOOR = 0xa09e9c;
/** Farmland turf tint, shared with the earth bank's top. */
export const TURF_FARM = 0x78804f;

// ---------------------------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------------------------

interface BiomeMats {
  rockRust: THREE.Material;
  rockGrey: THREE.Material;
  rockTop: THREE.Material;
  scrub: THREE.Material;
  scrubDry: THREE.Material;
  hedgeA: THREE.Material;
  hedgeB: THREE.Material;
  trunk: THREE.Material;
  stone: THREE.Material;
  stoneDark: THREE.Material;
  straw: THREE.Material;
  strawDark: THREE.Material;
  timber: THREE.Material;
  timberDark: THREE.Material;
  silo: THREE.Material;
  tractor: THREE.Material;
  pearl: THREE.Material;
  pearlDeep: THREE.Material;
  darkGlass: THREE.Material;
  seam: THREE.Material;
  seamSoft: THREE.Material;
  shardPale: THREE.Material;
  turfTop: THREE.Material;
}
let mats: BiomeMats | null = null;

function biomeMats(): BiomeMats {
  if (mats) return mats;
  const sz = (n: number) => Math.max(128, Math.round(n * KIT_Q));
  const rock = canyonRockSet(sz(2048));
  const stone = stoneSet(sz(2048));
  const wood = woodSet(sz(1024));
  const corr = corrugatedSet(sz(1024));
  const vael = (color: number, rough: number, metal: number, iri = 0) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: rough,
      metalness: metal,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
      iridescence: iri,
      iridescenceIOR: 1.4,
      envMapIntensity: 1.1,
    });
  mats = {
    rockRust: pbr(rock, { color: 0xbab5b0, rough: 1, metal: 1, normal: 1.3 }),
    rockGrey: pbr(stone, { color: 0xbab6b0, rough: 1, metal: 1, normal: 1.3 }),
    rockTop: pbr(rock, { color: ROCK_FLOOR, rough: 1, metal: 1, normal: 1.4 }),
    scrub: plain(0x4c4f36, 0.95),
    scrubDry: plain(0x756a4a, 0.95),
    hedgeA: plain(0x333c2b, 0.95),
    hedgeB: plain(0x3e4631, 0.95),
    trunk: plain(0x4a3c2e, 0.95),
    stone: pbr(stone, { color: 0xc4c0b8, rough: 1, metal: 1, normal: 1.2 }),
    stoneDark: pbr(stone, { color: 0x9c9890, rough: 1, metal: 1, normal: 1.2 }),
    straw: plain(0x8a7f5e, 0.95),
    strawDark: plain(0x6f6549, 0.95),
    timber: pbr(wood, { color: 0xb3a38a, rough: 1, metal: 1 }),
    timberDark: pbr(wood, { color: 0x8a7258, rough: 1, metal: 1 }),
    silo: pbr(corr, { color: 0xb4b2a8, rough: 1, metal: 1, normal: 0.5 }),
    tractor: plain(0x6f4a3a, 0.65, 0.15),
    pearl: vael(0x56575d, 0.4, 0.2, 0),
    pearlDeep: vael(0x35363a, 0.4, 0.2, 0),
    darkGlass: new THREE.MeshPhysicalMaterial({
      color: 0x121214,
      roughness: 0.5,
      metalness: 0.05,
      clearcoat: 0.15,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.55,
    }),
    seam: glow(0x2fb8a8, 0.8),
    seamSoft: glow(0x2fb8a8, 0.5),
    shardPale: vael(0x7e7f86, 0.3, 0.2, 0),
    turfTop: pbr(dustSet(sz(1024)), { color: TURF_FARM, rough: 1, metal: 1 }),
  };
  return mats;
}

// ---------------------------------------------------------------------------------------------
// Faceted geometry
// ---------------------------------------------------------------------------------------------

const fract = (v: number): number => v - Math.floor(v);
const jit = (i: number, seed: number): number =>
  fract(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453);

/** A chunky faceted block: a subdivided box with jittered vertices, tapered toward the top, flat faces. */
function rockGeo(
  w: number,
  h: number,
  d: number,
  seed: number,
  taper = 0.3,
  jitter = 0.14,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
  const p = g.getAttribute('position');
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let o = seen.get(key);
    if (!o) {
      const k = seen.size;
      o = [jit(k, seed) - 0.5, jit(k, seed + 11) - 0.5, jit(k, seed + 23) - 0.5];
      seen.set(key, o);
    }
    const y01 = y / h + 0.5;
    const s = 1 - taper * y01;
    const base = y01 < 0.02;
    p.setXYZ(
      i,
      x * s + o[0] * w * jitter * 2 * (base ? 0.3 : 1),
      y + (base ? 0 : o[1] * h * jitter * 1.4),
      z * s + o[2] * d * jitter * 2 * (base ? 0.3 : 1),
    );
  }
  const out = g.toNonIndexed();
  out.computeVertexNormals();
  return out;
}

/** A faceted blob (jittered icosahedron) with a flat bottom, for hedges, hay and boulders. */
function blobGeo(
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  jitter = 0.22,
): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position');
  const seen = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) {
      k = 1 - jitter / 2 + jit(seen.size, seed) * jitter;
      seen.set(key, k);
    }
    p.setXYZ(i, p.getX(i) * k * rx, Math.max(p.getY(i) * k * ry, -ry * 0.1), p.getZ(i) * k * rz);
  }
  const out = g.index ? g.toNonIndexed() : g;
  out.computeVertexNormals();
  return out;
}

/**
 * A box whose uvs follow world metres (origin at the tile's corner `(gx, gz)` tiles in), for a material without
 * `userData.tile`: neighbouring tops line up and continue the ground texture across tile borders.
 */
function worldBox(
  w: number,
  h: number,
  d: number,
  gx: number,
  gz: number,
  tile: number,
  cx = 0,
  cz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const wx = gx * TILE + 1 + cx + pos.getX(i);
    const wz = gz * TILE + 1 + cz + pos.getZ(i);
    const y = pos.getY(i);
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const top = ny >= nx && ny >= nz;
    uv[i * 2] = (top ? wx : nx >= nz ? wz : wx) / tile;
    uv[i * 2 + 1] = (top ? wz : y) / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

const tops = new Map<string, THREE.Material>();
const topMat = (key: string, m: THREE.Material): THREE.Material => {
  let t = tops.get(key);
  if (!t) tops.set(key, (t = keepUV(m)));
  return t;
};

/** A copy of a textured material that keeps whatever uvs the geometry has. */
function keepUV(m: THREE.Material): THREE.Material {
  const c = m.clone();
  c.userData = {};
  return c;
}

function finish(b: Builder): THREE.Group {
  const g = new THREE.Group();
  const inner = b.build();
  inner.scale.setScalar(KS);
  g.add(inner);
  return g;
}

function scaled(grp: THREE.Object3D, s = KS): THREE.Group {
  const g = new THREE.Group();
  grp.scale.multiplyScalar(s);
  g.add(grp);
  return g;
}

const DIRS: { bit: number; x: number; z: number }[] = [
  { bit: 1, x: 0, z: -1 },
  { bit: 2, x: 1, z: 0 },
  { bit: 4, x: 0, z: 1 },
  { bit: 8, x: -1, z: 0 },
];

/** Parse a biome cover tag `<F|H><mask hex><style a|b|c><variant>`. */
export function parseBiomeTag(tag: string): { mask: number; style: number; v: number } {
  return {
    mask: Number.parseInt(tag.charAt(1), 16) || 0,
    style: Math.max(0, 'abc'.indexOf(tag.charAt(2))),
    v: Number.parseInt(tag.charAt(3), 10) || 0,
  };
}

// ---------------------------------------------------------------------------------------------
// Canyon
// ---------------------------------------------------------------------------------------------

/** Full cover: an outcrop that joins its neighbours into one cliff wall (a solid mass when surrounded). */
export function canyonFull(mask: number, style: number, v: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const seed = mask * 31 + style * 7 + v * 3 + 1;
  const main = style === 1 ? m.rockGrey : m.rockRust;
  const alt = style === 2 ? m.rockRust : m.rockGrey;
  if (mask === 15) {
    // Inside a solid mass: a near-flat plateau, so a big block reads as one rock body, not a field of towers.
    const PH = 2.9 + v * 0.12;
    b.add(main, rockGeo(2.04, PH, 2.04, seed, 0.05, 0.05), M(0, PH / 2, 0));
    b.add(
      alt,
      rockGeo(0.9, 0.3, 0.8, seed + 2, 0.3, 0.1),
      M((v - 0.5) * 0.9, PH + 0.1, (0.5 - v) * 0.4, v),
    );
    return finish(b);
  }
  const H = 2.5 + v * 0.45;
  const rot = (v - 1) * 0.25;
  // The core: a big tapered block, plus a shorter step and a cap so the top is never flat.
  b.add(main, rockGeo(1.9, H, 1.9, seed, 0.32), M(0, H / 2, 0, rot));
  b.add(
    alt,
    rockGeo(1.2, H * 0.62, 1.1, seed + 5, 0.3),
    M((v === 0 ? -1 : 1) * 0.55, (H * 0.62) / 2, (v === 2 ? -1 : 1) * 0.5, rot + 0.4),
  );
  b.add(main, rockGeo(1.0, 0.7, 0.9, seed + 9, 0.4), M(-0.15, H - 0.1, 0.1, rot + 0.9));
  // Bridges toward same-type neighbours: one continuous ridge across tile borders.
  for (const d of DIRS) {
    if (!(mask & d.bit)) continue;
    const along = d.x !== 0;
    const bh = H * (0.8 + 0.1 * jit(d.bit, seed));
    b.add(
      jit(d.bit, seed + 2) < 0.5 ? main : alt,
      rockGeo(along ? 1.5 : 1.7, bh, along ? 1.7 : 1.5, seed + d.bit * 3, 0.3),
      M(d.x * 0.85, bh / 2, d.z * 0.85, rot * 0.5),
    );
    b.add(
      main,
      rockGeo(along ? 1.0 : 1.2, bh * 0.55, along ? 1.2 : 1.0, seed + d.bit * 5, 0.35),
      M(d.x * 0.95, (bh * 0.55) / 2 + 0.05, d.z * 0.95 + (along ? 0.3 : 0), rot),
    );
  }
  // Talus at the foot, on the sides that face open ground.
  for (const d of DIRS) {
    if (mask & d.bit) continue;
    const n = 1 + Math.floor(jit(d.bit, seed + 4) * 2);
    for (let i = 0; i < n; i++) {
      const r = 0.28 + jit(d.bit * 7 + i, seed) * 0.2;
      const off = (jit(d.bit * 3 + i, seed + 8) - 0.5) * 1.2;
      b.add(
        i % 2 ? alt : main,
        blobGeo(r, r * 0.75, r, seed + i + d.bit, 0.35),
        M(d.x * 0.98 + (d.z !== 0 ? off : 0), 0, d.z * 0.98 + (d.x !== 0 ? off : 0), i),
      );
    }
  }
  return finish(b);
}

/** Half cover: low rocks and dry scrub, longer when neighbours are also low cover. */
export function canyonLow(mask: number, style: number, v: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const seed = mask * 17 + style * 5 + v * 3 + 2;
  const main = style === 1 ? m.rockGrey : m.rockRust;
  b.add(main, rockGeo(1.3, 0.95, 1.0, seed, 0.35, 0.16), M(-0.1, 0.475, 0.1, v * 0.5));
  b.add(
    style === 2 ? m.rockRust : m.rockGrey,
    rockGeo(0.9, 0.7, 0.8, seed + 3, 0.35, 0.16),
    M(0.55, 0.35, -0.35, 0.8 + v),
  );
  b.add(main, rockGeo(0.6, 0.45, 0.6, seed + 6, 0.3), M(-0.6, 0.22, -0.5, v));
  for (const d of DIRS) {
    if (!(mask & d.bit)) continue;
    const along = d.x !== 0;
    b.add(
      main,
      rockGeo(along ? 1.1 : 0.9, 0.8, along ? 0.9 : 1.1, seed + d.bit * 3, 0.35, 0.16),
      M(d.x * 0.85, 0.4, d.z * 0.85, jit(d.bit, seed)),
    );
  }
  const g = finish(b);
  if (style !== 1 || v === 2) {
    const s = bush(seed, 0.8, v % 2 ? 0x474a30 : 0x524c33);
    s.position.set(0.1, 0, v === 0 ? 0.6 : -0.7);
    g.add(scaled(s));
  }
  return g;
}

/** High ground: a rock shelf (mesa top) with a cliff edge on the sides that face lower ground. */
export function canyonMesa(
  mask: number,
  seed: number,
  topY: number,
  gx: number,
  gz: number,
): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const H = topY;
  b.add(
    topMat('rock', m.rockTop),
    worldBox(TILE + 0.03, H, TILE + 0.03, gx, gz, 6),
    M(0, H / 2, 0),
  );
  for (const d of DIRS) {
    if (mask & d.bit) continue;
    const along = d.x !== 0;
    for (let i = 0; i < 2; i++) {
      const o = (i - 0.5) * 1.0 + (jit(i + d.bit, seed) - 0.5) * 0.2;
      b.add(
        i ? m.rockGrey : m.rockRust,
        rockGeo(along ? 0.38 : 1.0, H * 0.98, along ? 1.0 : 0.38, seed + d.bit * 5 + i, 0.12, 0.1),
        M(
          d.x * 0.97 + (along ? 0 : o),
          H * 0.49,
          d.z * 0.97 + (along ? o : 0),
          (jit(i, seed) - 0.5) * 0.3,
        ),
      );
    }
    if (jit(d.bit, seed + 6) < 0.6) {
      const r = 0.2 + jit(d.bit, seed + 9) * 0.15;
      b.add(
        m.rockRust,
        blobGeo(r, r * 0.7, r, seed + d.bit, 0.3),
        M(
          d.x * 1.1 + (along ? 0 : (jit(d.bit, seed + 1) - 0.5) * 1.2),
          0,
          d.z * 1.1 + (along ? (jit(d.bit, seed + 1) - 0.5) * 1.2 : 0),
        ),
      );
    }
  }
  // A few loose stones on the shelf.
  if (jit(1, seed) < 0.5)
    b.add(
      m.rockGrey,
      blobGeo(0.2, 0.12, 0.17, seed, 0.3),
      M((jit(2, seed) - 0.5) * 1.1, H, (jit(3, seed) - 0.5) * 1.1),
    );
  return finish(b);
}

// ---------------------------------------------------------------------------------------------
// Farmland
// ---------------------------------------------------------------------------------------------

function hedge(b: Builder, m: BiomeMats, mask: number, seed: number, H: number): void {
  const blob = (x: number, z: number, i: number): void => {
    const rr = 0.78 + jit(i, seed) * 0.2;
    b.add(
      i % 2 ? m.hedgeA : m.hedgeB,
      blobGeo(rr, H * 0.5 + jit(i, seed + 3) * 0.2, rr, seed + i, 0.28),
      M(x, 0, z, i),
    );
  };
  b.add(m.trunk, new THREE.BoxGeometry(1.4, 0.4, 1.4), M(0, 0.2, 0));
  blob(0, 0, 0);
  for (const d of DIRS) {
    if (!(mask & d.bit)) continue;
    blob(d.x * 0.7, d.z * 0.7, 1 + d.bit);
    blob(d.x * 1.15, d.z * 1.15, 2 + d.bit);
  }
  if (mask === 0) {
    blob(0.5, 0.3, 5);
    blob(-0.5, -0.3, 6);
  }
}

function stoneWall(
  b: Builder,
  m: BiomeMats,
  mask: number,
  seed: number,
  H: number,
  T: number,
): void {
  const courses = Math.max(2, Math.round(H / 0.5));
  const ch = H / courses;
  const block = (x: number, z: number, w: number, d: number, i: number): void => {
    for (let c = 0; c < courses; c++) {
      const mat = jit(i * 5 + c, seed) < 0.5 ? m.stone : m.stoneDark;
      b.add(
        mat,
        rockGeo(w, ch * 1.02, d, seed + i * 7 + c, 0.04, 0.07),
        M(x, ch * (c + 0.5), z, (jit(c + i, seed) - 0.5) * 0.08),
      );
    }
  };
  block(0, 0, T + 0.1, T + 0.1, 0);
  for (const d of DIRS) {
    if (!(mask & d.bit)) continue;
    const along = d.x !== 0;
    // Two blocks per arm, staggered per course by their own seeds, reaching just past the tile edge.
    block(d.x * 0.5, d.z * 0.5, along ? 1.0 : T, along ? T : 1.0, d.bit);
    block(d.x * 1.05, d.z * 1.05, along ? 0.6 : T, along ? T : 0.6, d.bit + 4);
  }
  if (mask === 0) {
    block(0.55, 0, 0.8, T, 9);
    block(-0.55, 0, 0.8, T, 10);
  }
  // Cap stones.
  b.add(m.stoneDark, new THREE.BoxGeometry(T + 0.2, 0.1, T + 0.2), M(0, H + 0.05, 0));
  for (const d of DIRS)
    if (mask & d.bit) {
      const along = d.x !== 0;
      b.add(
        m.stoneDark,
        new THREE.BoxGeometry(along ? 1.3 : T + 0.2, 0.1, along ? T + 0.2 : 1.3),
        M(d.x * 0.8, H + 0.05, d.z * 0.8),
      );
    }
}

function hayStack(b: Builder, m: BiomeMats, seed: number): void {
  b.add(m.strawDark, new THREE.BoxGeometry(1.9, 0.25, 1.9), M(0, 0.12, 0));
  b.add(m.straw, blobGeo(0.95, 1.6, 0.95, seed, 0.14), M(0, 0.15, 0));
  b.add(m.strawDark, blobGeo(0.7, 0.75, 0.7, seed + 2, 0.15), M(0.1, 1.6, -0.05, 0.4));
  // A tarpaulin edge and a fork leaning on it.
  b.add(m.timberDark, new THREE.BoxGeometry(0.06, 1.5, 0.06), M(0.95, 0.75, 0.4, 0, 0, -0.3));
}

function silo(b: Builder, m: BiomeMats): void {
  b.add(m.stoneDark, cyl(1.02, 1.05, 0.5, 20), M(0, 0.25, 0));
  b.add(m.silo, cyl(0.92, 0.92, 3.0, 20), M(0, 2.0, 0));
  for (const y of [1.1, 2.1, 3.1]) b.add(m.stoneDark, cyl(0.95, 0.95, 0.07, 20), M(0, y, 0));
  b.add(
    m.silo,
    new THREE.SphereGeometry(0.92, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    M(0, 4.5, 0),
  );
  b.add(m.stoneDark, cyl(0.12, 0.12, 0.4, 8), M(0, 5.55, 0));
  // A ladder up the side.
  b.add(m.timberDark, new THREE.BoxGeometry(0.1, 3.4, 0.05), M(0.95, 2.1, 0, Math.PI / 2));
}

function tractor(b: Builder, m: BiomeMats, ry: number): void {
  const k = gameMats();
  const place = (x: number, y: number, z: number, rx = 0, rz = 0): THREE.Matrix4 =>
    M(0, 0, 0, ry).multiply(M(x, y, z, 0, rx, rz));
  b.add(m.tractor, new THREE.BoxGeometry(1.8, 0.8, 0.95), place(0.35, 1.0, 0));
  b.add(m.tractor, new THREE.BoxGeometry(0.8, 1.0, 0.95), place(-0.55, 1.85, 0));
  b.add(k.glass, new THREE.BoxGeometry(0.78, 0.7, 0.97), place(-0.55, 1.85, 0));
  b.add(k.frame, new THREE.BoxGeometry(1.0, 0.08, 1.1), place(-0.55, 2.4, 0));
  b.add(k.frame, cyl(0.07, 0.07, 0.8, 8), place(1.0, 1.7, 0.2));
  // Big rear and small front wheels.
  for (const s of [-1, 1]) {
    b.add(k.rubber, cyl(0.78, 0.78, 0.32, 14), place(-0.5, 0.78, s * 0.62, Math.PI / 2));
    b.add(k.frame, cyl(0.36, 0.36, 0.34, 10), place(-0.5, 0.78, s * 0.62, Math.PI / 2));
    b.add(k.rubber, cyl(0.42, 0.42, 0.26, 12), place(1.0, 0.42, s * 0.5, Math.PI / 2));
  }
}

/** Full cover: hedgerow / dry-stone wall runs; hay stacks, silos and machinery when alone. */
export function farmFull(mask: number, style: number, v: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const seed = mask * 13 + style * 5 + v * 3 + 3;
  if (mask !== 0) {
    if (style === 1) stoneWall(b, m, mask, seed, 2.1, 0.8);
    else hedge(b, m, mask, seed, 2.3);
    return finish(b);
  }
  const obj = (style * 3 + v) % 5;
  switch (obj) {
    case 0:
      hayStack(b, m, seed);
      break;
    case 1:
      silo(b, m);
      break;
    case 2:
      tractor(b, m, v * 0.8 + style * 0.3);
      break;
    case 3:
      hedge(b, m, 0, seed, 2.3);
      break;
    default:
      stoneWall(b, m, 0, seed, 2.1, 0.8);
      break;
  }
  return finish(b);
}

function fence(b: Builder, m: BiomeMats, mask: number, seed: number): void {
  const post = (x: number, z: number, i: number): void => {
    b.add(
      m.timberDark,
      new THREE.BoxGeometry(0.22, 1.15 + jit(i, seed) * 0.1, 0.22),
      M(x, 0.6, z, jit(i, seed + 2) * 0.3),
    );
  };
  const rails = (x0: number, z0: number, x1: number, z1: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(x1 - x0, z1 - z0);
    for (const y of [0.3, 0.62, 0.95])
      b.add(
        m.timber,
        new THREE.BoxGeometry(0.1, 0.16, len),
        M((x0 + x1) / 2, y, (z0 + z1) / 2, ang),
      );
  };
  post(0, 0, 0);
  let any = false;
  for (const d of DIRS) {
    if (!(mask & d.bit)) continue;
    any = true;
    post(d.x * 0.67, d.z * 0.67, d.bit);
    post(d.x * 1.0, d.z * 1.0, d.bit + 4);
    rails(0, 0, d.x * 1.0, d.z * 1.0);
  }
  if (!any) {
    post(0.67, 0, 1);
    post(-0.67, 0, 2);
    rails(-0.67, 0, 0.67, 0);
  }
}

function bales(b: Builder, m: BiomeMats, mask: number, seed: number): void {
  const round = (x: number, z: number, ry: number, y = 0): void => {
    b.add(m.straw, cyl(0.62, 0.62, 1.1, 14), M(x, y + 0.62, z, ry, 0, Math.PI / 2));
    b.add(m.strawDark, cyl(0.5, 0.5, 1.13, 10), M(x, y + 0.62, z, ry, 0, Math.PI / 2));
  };
  if (mask === 0) {
    round(-0.5, -0.1, 0.4);
    round(0.5, 0.2, -0.3);
    round(0.0, 0.0, 0.1, 1.15);
    return;
  }
  round(0, 0, 0);
  for (const d of DIRS)
    if (mask & d.bit) {
      round(d.x * 1.0, d.z * 1.0, 0.1 + jit(d.bit, seed) * 0.4);
      if (jit(d.bit, seed + 1) < 0.5) round(d.x * 0.5, d.z * 0.5, 0.2, 1.15);
    }
}

/** Half cover: timber fences, hay bales and low stone walls. */
export function farmLow(mask: number, style: number, v: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const seed = mask * 11 + style * 5 + v * 3 + 4;
  if (style === 0) fence(b, m, mask, seed);
  else if (style === 1) stoneWall(b, m, mask, seed, 1.0, 0.7);
  else bales(b, m, mask, seed);
  return finish(b);
}

/** High ground: an earth bank with a dry-stone face on the sides that face lower ground. */
export function farmBank(
  mask: number,
  seed: number,
  topY: number,
  gx: number,
  gz: number,
): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const H = topY;
  b.add(
    topMat('turf', m.turfTop),
    worldBox(TILE + 0.03, H, TILE + 0.03, gx, gz, 8),
    M(0, H / 2, 0),
  );
  for (const d of DIRS) {
    if (mask & d.bit) continue;
    const along = d.x !== 0;
    for (let i = 0; i < 2; i++) {
      const o = (i - 0.5) * 1.0;
      b.add(
        i ? m.stone : m.stoneDark,
        rockGeo(along ? 0.3 : 1.0, H * 1.02, along ? 1.0 : 0.3, seed + d.bit * 3 + i, 0.03, 0.06),
        M(d.x * 0.98 + (along ? 0 : o), H * 0.5, d.z * 0.98 + (along ? o : 0)),
      );
    }
    b.add(
      m.stoneDark,
      new THREE.BoxGeometry(along ? 0.38 : 2.04, 0.08, along ? 2.04 : 0.38),
      M(d.x * 0.98, H + 0.02, d.z * 0.98),
    );
  }
  return finish(b);
}

// ---------------------------------------------------------------------------------------------
// Vael site
// ---------------------------------------------------------------------------------------------

/** Smooth cross-section of a Vael wall / pillar: wide foot, leaning, rounded crest. Half-width `w`, height `h`. */
function vaelProfile(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w, 0);
  s.lineTo(w, 0);
  s.quadraticCurveTo(w * 0.95, h * 0.55, w * 0.42, h * 0.93);
  s.quadraticCurveTo(0, h * 1.02, -w * 0.42, h * 0.93);
  s.quadraticCurveTo(-w * 0.95, h * 0.55, -w, 0);
  return s;
}

function vaelWallGeo(len: number, w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(vaelProfile(w, h), {
    depth: len,
    bevelEnabled: false,
    curveSegments: 8,
  });
  g.translate(0, 0, -len / 2);
  return g;
}

function vaelPillarGeo(w: number, h: number): THREE.BufferGeometry {
  const pts = vaelProfile(w, h)
    .getPoints(10)
    .filter((p) => p.x >= -1e-6);
  pts.sort((a, c) => a.y - c.y);
  return new THREE.LatheGeometry(
    pts.map((p) => new THREE.Vector2(Math.max(p.x, 0.001), p.y)),
    20,
  );
}

function shardSpike(
  b: Builder,
  mat: THREE.Material,
  x: number,
  z: number,
  h: number,
  r: number,
  lean: [number, number],
  ry: number,
): void {
  const g = new THREE.ConeGeometry(r, h, 4, 1);
  g.translate(0, h / 2, 0);
  b.add(mat, g, M(x, 0, z, ry, lean[0], lean[1]));
}

/** Full cover: monoliths, pylons and glass shard clusters when alone; a smooth Vael wall when linked. */
export function vaelFull(mask: number, style: number, v: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const seed = mask * 19 + style * 5 + v * 3 + 5;
  const H = 2.7 + v * 0.35;
  if (mask !== 0) {
    b.add(style === 1 ? m.pearl : m.pearlDeep, vaelPillarGeo(0.6, H), M(0, 0.1, 0));
    if (style === 1)
      b.add(
        m.seamSoft,
        new THREE.TorusGeometry(0.43, 0.018, 6, 24),
        M(0, H * 0.7 + 0.1, 0, 0, Math.PI / 2),
      );
    for (const d of DIRS) {
      if (!(mask & d.bit)) continue;
      const along = d.x !== 0;
      b.add(
        style === 1 ? m.pearl : m.pearlDeep,
        vaelWallGeo(1.1, 0.6, H),
        M(d.x * 0.55, 0.1, d.z * 0.55, along ? Math.PI / 2 : 0),
      );
    }
    return finish(b);
  }
  const obj = (style + v) % 3;
  if (obj === 0) {
    // Monolith: a tall smooth slab, leaning a touch, with a thin seam down both broad faces.
    b.add(m.pearlDeep, new THREE.CylinderGeometry(1.0, 1.1, 0.16, 6), M(0, 0.08, 0, 0.3));
    const mh = H + 0.7;
    b.add(m.pearl, vaelWallGeo(1.3, 0.3, mh), M(0, 0.12, 0, (v - 1) * 0.3, 0.03, 0));
    // A thin seam down each broad face, following the slab's slight inward lean.
    for (const sx of [-1, 1])
      b.add(
        m.seam,
        new THREE.BoxGeometry(0.02, mh * 0.4, 0.02),
        M(sx * 0.255, mh * 0.5 + 0.12, 0.15, 0, 0, -sx * 0.06).premultiply(
          M(0, 0, 0, (v - 1) * 0.3),
        ),
      );
  } else if (obj === 1) {
    // Dark glass shards: a leaning cluster.
    b.add(m.pearlDeep, new THREE.CylinderGeometry(0.95, 1.05, 0.12, 7), M(0, 0.06, 0, 0.2));
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + jit(i, seed);
      const rr = i === 0 ? 0 : 0.5 + jit(i, seed + 2) * 0.25;
      const h = i === 0 ? H + 0.4 : 1.4 + jit(i, seed + 4) * 1.3;
      shardSpike(
        b,
        i % 3 === 2 ? m.shardPale : m.darkGlass,
        Math.cos(a) * rr,
        Math.sin(a) * rr,
        h,
        0.3 + jit(i, seed + 6) * 0.15,
        [Math.sin(a) * 0.22, -Math.cos(a) * 0.22],
        jit(i, seed + 8) * 3,
      );
    }
  } else {
    // Pylon: a column on a plinth with two rings and a pearl cap; the seam ring is its only light.
    b.add(m.pearlDeep, new THREE.CylinderGeometry(0.9, 1.05, 0.3, 10), M(0, 0.15, 0));
    b.add(m.pearl, cyl(0.38, 0.5, H, 14), M(0, H / 2 + 0.3, 0));
    b.add(m.pearlDeep, cyl(0.55, 0.55, 0.12, 14), M(0, H * 0.3 + 0.3, 0));
    b.add(
      m.seam,
      new THREE.TorusGeometry(0.46, 0.02, 6, 24),
      M(0, H * 0.62 + 0.3, 0, 0, Math.PI / 2),
    );
    b.add(
      m.pearl,
      new THREE.SphereGeometry(0.5, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      M(0, H + 0.3, 0),
    );
  }
  return finish(b);
}

/** Half cover: a low spray of glass shards and pale crystal. */
export function vaelLow(mask: number, style: number, v: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const seed = mask * 23 + style * 5 + v * 3 + 6;
  const spots: [number, number][] = [[0, 0]];
  for (const d of DIRS) if (mask & d.bit) spots.push([d.x * 0.9, d.z * 0.9]);
  if (mask === 0) spots.push([0.6, 0.35], [-0.55, -0.4]);
  spots.forEach(([sx, sz], k) => {
    for (let i = 0; i < 4; i++) {
      const a = jit(i + k * 4, seed) * Math.PI * 2;
      const rr = i === 0 ? 0 : 0.35 + jit(i, seed + k) * 0.25;
      shardSpike(
        b,
        (i + v) % 3 === 0 ? m.shardPale : m.darkGlass,
        sx + Math.cos(a) * rr,
        sz + Math.sin(a) * rr,
        0.75 + jit(i + k, seed + 5) * 0.55,
        0.2 + jit(i + k, seed + 7) * 0.12,
        [Math.sin(a) * 0.3, -Math.cos(a) * 0.3],
        jit(i, seed + 9) * 3,
      );
    }
  });
  b.add(m.pearlDeep, blobGeo(0.7, 0.18, 0.7, seed, 0.2), M(0, 0, 0));
  return finish(b);
}

/** High ground: a stepped dais in dark glass with a pearl rim, a step on each open side and a thin seam inlay. */
export function vaelDais(mask: number, seed: number, topY: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  const H = topY;
  b.add(m.darkGlass, new THREE.BoxGeometry(TILE + 0.03, H, TILE + 0.03), M(0, H / 2, 0));
  for (const d of DIRS) {
    if (mask & d.bit) continue;
    const along = d.x !== 0;
    // Lower step below the rim, then the rim itself.
    b.add(
      m.pearlDeep,
      new THREE.BoxGeometry(along ? 0.45 : 2.5, H * 0.45, along ? 2.5 : 0.45),
      M(d.x * 1.12, H * 0.225, d.z * 1.12),
    );
    b.add(
      m.pearl,
      new THREE.BoxGeometry(along ? 0.2 : 2.06, 0.07, along ? 2.06 : 0.2),
      M(d.x * 0.93, H + 0.015, d.z * 0.93),
    );
  }
  void seed;
  return finish(b);
}

// ---------------------------------------------------------------------------------------------
// Ground decor
// ---------------------------------------------------------------------------------------------

export type BiomeDecor = 'scrub' | 'stones' | 'shards' | 'tree' | 'tuft' | 'bones';

/** Small ground dressing for the biomes. Everything is low enough to bake into the ground layer. */
export function biomeDecor(kind: BiomeDecor, seed: number): THREE.Group {
  const m = biomeMats();
  const b = new Builder();
  switch (kind) {
    case 'scrub': {
      const g = new THREE.Group();
      g.add(scaled(bush(seed, 0.6, seed % 2 ? 0x474a30 : 0x524c33)));
      return g;
    }
    case 'stones':
      for (let i = 0; i < 3; i++) {
        const r = 0.12 + jit(i, seed) * 0.16;
        b.add(
          i % 2 ? m.rockGrey : m.rockRust,
          blobGeo(r, r * 0.7, r, seed + i, 0.35),
          M((jit(i, seed + 1) - 0.5) * 0.9, 0, (jit(i, seed + 2) - 0.5) * 0.9, i),
        );
      }
      return finish(b);
    case 'shards':
      for (let i = 0; i < 4; i++) {
        const a = jit(i, seed) * 6.28;
        shardSpike(
          b,
          i === 3 ? m.shardPale : m.darkGlass,
          Math.cos(a) * 0.3,
          Math.sin(a) * 0.3,
          0.3 + jit(i, seed + 3) * 0.4,
          0.09,
          [Math.sin(a) * 0.5, -Math.cos(a) * 0.5],
          i,
        );
      }
      return finish(b);
    case 'tree': {
      // A small orchard tree: short trunk, faceted canopy.
      b.add(m.trunk, cyl(0.12, 0.18, 1.6, 6), M(0, 0.8, 0));
      b.add(m.hedgeB, blobGeo(1.0, 0.85, 1.0, seed, 0.3), M(0, 1.5, 0));
      b.add(m.hedgeA, blobGeo(0.7, 0.6, 0.7, seed + 3, 0.3), M(0.45, 1.9, 0.2));
      return finish(b);
    }
    case 'tuft':
      for (let i = 0; i < 5; i++) {
        const a = jit(i, seed) * 6.28;
        b.add(
          i % 2 ? m.scrub : m.scrubDry,
          new THREE.ConeGeometry(0.05, 0.35 + jit(i, seed + 2) * 0.25, 3),
          M(Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2, 0, Math.sin(a) * 0.3, Math.cos(a) * 0.3),
        );
      }
      return finish(b);
    case 'bones':
      b.add(
        m.strawDark,
        new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5),
        M(0, 0.04, 0, jit(1, seed) * 3, 0, Math.PI / 2),
      );
      b.add(m.strawDark, blobGeo(0.1, 0.07, 0.12, seed, 0.2), M(0.28, 0, 0.1));
      return finish(b);
  }
}

// ---------------------------------------------------------------------------------------------
// Dispatch
// ---------------------------------------------------------------------------------------------

/** Cover sprite for a biome cover tag (see biomeCoverTag), or null when the tag is not a biome one. */
export function biomeCover(biome: ArtBiome, tag: string): THREE.Group | null {
  const kind = tag.charAt(0);
  if (kind !== 'F' && kind !== 'H') return null;
  const { mask, style, v } = parseBiomeTag(tag);
  if (biome === 'canyon')
    return kind === 'F' ? canyonFull(mask, style, v) : canyonLow(mask, style, v);
  if (biome === 'farmland')
    return kind === 'F' ? farmFull(mask, style, v) : farmLow(mask, style, v);
  if (biome === 'vael_site')
    return kind === 'F' ? vaelFull(mask, style, v) : vaelLow(mask, style, v);
  return null;
}

/** High ground for a biome (null for the outskirts: they keep the concrete plinth). */
export function biomeHighGround(
  biome: ArtBiome,
  mask: number,
  x: number,
  y: number,
  topY: number,
): THREE.Group | null {
  const seed = x * 7 + y * 13;
  if (biome === 'canyon') return canyonMesa(mask, seed, topY, x, y);
  if (biome === 'farmland') return farmBank(mask, seed, topY, x, y);
  if (biome === 'vael_site') return vaelDais(mask, seed, topY);
  return null;
}
