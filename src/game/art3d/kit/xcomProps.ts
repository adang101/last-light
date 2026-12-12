import * as THREE from 'three';
import { Builder, pbr, plain, glow, glass, cyl, extrude, rbox } from './builder';
import {
  concreteSet,
  panelSet,
  rustSet,
  asphaltSet,
  corrugatedSet,
  woodSet,
  plasterSet,
  brickSet,
  dustSet,
  chainLinkTexture,
} from './textures';
import { mulberry32 } from './noise';

export interface Mats {
  plasterCream: THREE.Material;
  plasterSage: THREE.Material;
  plasterTeal: THREE.Material;
  brick: THREE.Material;
  concrete: THREE.Material;
  sidewalk: THREE.Material;
  asphalt: THREE.Material;
  panelDark: THREE.Material;
  panelWhite: THREE.Material;
  panelOrange: THREE.Material;
  steel: THREE.Material;
  corrugated: THREE.Material;
  corrugatedBlue: THREE.Material;
  rust: THREE.Material;
  wood: THREE.Material;
  woodDark: THREE.Material;
  roof: THREE.Material;
  /** Walk-in buildings: mid-value plaster, darker base band, matte trim and a dark roof membrane. */
  bldgWall: THREE.Material;
  bldgBase: THREE.Material;
  bldgTrim: THREE.Material;
  bldgRoof: THREE.Material;
  tar: THREE.Material;
  grass: THREE.Material;
  glass: THREE.Material;
  frame: THREE.Material;
  trim: THREE.Material;
  warm: THREE.Material;
  warmSoft: THREE.Material;
  screen: THREE.Material;
  neon: THREE.Material;
  rubber: THREE.Material;
  yellowPaint: THREE.Material;
  whitePaint: THREE.Material;
  fabricA: THREE.Material;
  fabricB: THREE.Material;
  fabricC: THREE.Material;
  red: THREE.Material;
  barrelOlive: THREE.Material;
  barrelGrey: THREE.Material;
}

/**
 * The kit's material set. `q` scales every procedural texture's resolution (1 = showcase quality,
 * 0.25 = the game's bake budget); sets are memoised per name, so the first call decides the size.
 */
export function makeMats(q = 1): Mats {
  const sz = (n: number) => Math.max(128, Math.round(n * q));
  const white = (c: number, n = 1) =>
    pbr(plasterSet(sz(1024)), { color: c, rough: 1, metal: 1, normal: n });
  return {
    plasterCream: white(0xd0c7b8),
    plasterSage: white(0xa3a894),
    plasterTeal: pbr(panelSet(sz(1024)), { color: 0x7a736c, rough: 1, metal: 1 }),
    brick: pbr(brickSet(sz(1024)), { color: 0xffffff, rough: 1, metal: 1, normal: 1.1 }),
    concrete: pbr(concreteSet(sz(2048)), { color: 0xc4beb2, rough: 1, metal: 1, normal: 1.2 }),
    sidewalk: pbr(concreteSet(sz(2048)), { color: 0xd2cdc2, rough: 1, metal: 1, normal: 1.0 }),
    asphalt: pbr(asphaltSet(sz(2048)), { color: 0xb0b0ac, rough: 1, metal: 1, normal: 1.0 }),
    panelDark: pbr(panelSet(sz(1024)), { color: 0x4c4c4a, rough: 1, metal: 1 }),
    panelWhite: pbr(panelSet(sz(1024)), { color: 0xcfcdc6, rough: 1, metal: 1 }),
    panelOrange: pbr(panelSet(sz(1024)), { color: 0x7e6658, rough: 1, metal: 1 }),
    steel: pbr(panelSet(sz(1024)), { color: 0x9a9a96, rough: 1, metal: 1 }),
    corrugated: pbr(corrugatedSet(sz(1024)), { color: 0x959a86, rough: 1, metal: 1, normal: 1.2 }),
    corrugatedBlue: pbr(corrugatedSet(sz(1024)), {
      color: 0x77706a,
      rough: 1,
      metal: 1,
      normal: 1.2,
    }),
    rust: pbr(rustSet(sz(1024)), { color: 0xc8b2a2, rough: 1, metal: 1 }),
    wood: pbr(woodSet(sz(1024)), { color: 0xb8a68c, rough: 1, metal: 1 }),
    woodDark: pbr(woodSet(sz(1024)), { color: 0x846650, rough: 1, metal: 1 }),
    roof: pbr(panelSet(sz(1024)), { color: 0x6c6862, rough: 1, metal: 1, normal: 1.4 }),
    bldgWall: white(0x726e63),
    bldgBase: pbr(concreteSet(sz(2048)), { color: 0x57534c, rough: 1, metal: 1, normal: 1.2 }),
    bldgTrim: plain(0x5e5b53, 0.85),
    bldgRoof: pbr(panelSet(sz(1024)), { color: 0x4d4b47, rough: 1, metal: 1, normal: 1.0 }),
    tar: plain(0x2a2a29, 0.95),
    grass: pbr(dustSet(sz(1024)), { color: 0x70745a, rough: 1, metal: 1 }),
    glass: glass(0x1e2528, 0.35),
    frame: plain(0x262625, 0.4, 0.6),
    trim: plain(0xd4d0c6, 0.7),
    warm: glow(0xe8b878, 2.4),
    warmSoft: glow(0xe0c298, 1.2),
    screen: glow(0xc8c6b0, 1.4),
    neon: glow(0xe0c890, 3),
    rubber: plain(0x15171a, 0.85),
    yellowPaint: plain(0xb59a58, 0.6),
    whitePaint: plain(0xcfcdc4, 0.65),
    fabricA: plain(0x6a6a64, 0.9),
    fabricB: plain(0x76665a, 0.9),
    fabricC: plain(0x78785f, 0.9),
    red: plain(0x70503f, 0.6, 0.2),
    barrelOlive: plain(0x66684a, 0.6, 0.2),
    barrelGrey: plain(0x6e6f6c, 0.6, 0.2),
  };
}

const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );

export interface Opening {
  a: number;
  b: number;
  v0: number;
  v1: number;
  glass?: boolean;
  frame?: boolean;
}

/** wall along an axis from p0 ('x': +x direction, 'z': +z direction) with openings. y from y0. */
export function wall(
  b: Builder,
  mat: THREE.Material,
  m: Mats,
  p0: [number, number],
  axis: 'x' | 'z',
  len: number,
  y0: number,
  h: number,
  t: number,
  ops: Opening[] = [],
) {
  const seg = (s0: number, s1: number, v0: number, v1: number) => {
    if (s1 - s0 < 0.02 || v1 - v0 < 0.02) return;
    const sx = axis === 'x' ? s1 - s0 : t;
    const sz = axis === 'x' ? t : s1 - s0;
    const cx = p0[0] + (axis === 'x' ? (s0 + s1) / 2 : 0);
    const cz = p0[1] + (axis === 'z' ? (s0 + s1) / 2 : 0);
    b.box(mat, sx, v1 - v0, sz, M(cx, y0 + (v0 + v1) / 2, cz), 0.01);
  };
  const sorted = [...ops].sort((p, q) => p.a - q.a);
  let s = 0;
  for (const o of sorted) {
    seg(s, o.a, 0, h);
    seg(o.a, o.b, 0, o.v0);
    seg(o.a, o.b, o.v1, h);
    s = o.b;
    if (o.frame !== false && (o.glass || o.v0 > 0.1)) {
      const w = o.b - o.a;
      const hh = o.v1 - o.v0;
      const cs = (axis === 'x' ? 1 : 0) as 0 | 1;
      const fw = 0.06;
      const place = (ca: number, cv: number, sa: number, sv: number) => {
        const cx = p0[0] + (cs ? ca : 0);
        const cz = p0[1] + (cs ? 0 : ca);
        b.box(m.frame, cs ? sa : t * 0.5, sv, cs ? t * 0.5 : sa, M(cx, y0 + cv, cz), 0.005);
      };
      const mid = (o.a + o.b) / 2;
      place(mid, o.v0 + fw / 2, w, fw);
      place(mid, o.v1 - fw / 2, w, fw);
      place(o.a + fw / 2, (o.v0 + o.v1) / 2, fw, hh);
      place(o.b - fw / 2, (o.v0 + o.v1) / 2, fw, hh);
      if (w > 1.8) place(mid, (o.v0 + o.v1) / 2, fw * 0.8, hh);
      // sill
      const sx = cs ? w + 0.2 : 0.16;
      const sz = cs ? 0.16 : w + 0.2;
      b.box(
        m.trim,
        sx,
        0.06,
        sz,
        M(p0[0] + (cs ? mid : 0), y0 + o.v0 - 0.03, p0[1] + (cs ? 0 : mid)),
        0.01,
      );
      if (o.glass) {
        const gx = cs ? w - 0.1 : 0.02;
        const gz = cs ? 0.02 : w - 0.1;
        b.add(
          m.glass,
          new THREE.BoxGeometry(gx, hh - 0.1, gz),
          M(p0[0] + (cs ? mid : 0), y0 + (o.v0 + o.v1) / 2, p0[1] + (cs ? 0 : mid)),
        );
      }
    }
  }
  seg(s, len, 0, h);
}

/* ---------------- furniture ---------------- */
export function sofa(
  b: Builder,
  m: Mats,
  x: number,
  y: number,
  z: number,
  ry: number,
  fab: THREE.Material,
) {
  const T = (px: number, py: number, pz: number) => M(x, y, z, ry).multiply(M(px, py, pz));
  b.box(fab, 2.0, 0.4, 0.9, T(0, 0.3, 0), 0.08);
  b.box(fab, 2.0, 0.5, 0.22, T(0, 0.65, -0.34), 0.08);
  b.box(fab, 0.2, 0.55, 0.9, T(-0.9, 0.5, 0), 0.07);
  b.box(fab, 0.2, 0.55, 0.9, T(0.9, 0.5, 0), 0.07);
  b.box(m.frame, 1.9, 0.12, 0.8, T(0, 0.06, 0), 0.01);
}
export function table(
  b: Builder,
  m: Mats,
  x: number,
  y: number,
  z: number,
  w = 1.2,
  d = 0.7,
  hgt = 0.45,
  top: THREE.Material = m.woodDark,
) {
  b.box(top, w, 0.05, d, M(x, y + hgt, z), 0.015);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(
        m.frame,
        0.05,
        hgt,
        0.05,
        M(x + sx * (w / 2 - 0.06), y + hgt / 2, z + sz * (d / 2 - 0.06)),
        0.005,
      );
}
export function shelf(
  b: Builder,
  m: Mats,
  x: number,
  y: number,
  z: number,
  ry: number,
  w = 1.6,
  h = 2.0,
  seed = 1,
  items = true,
) {
  const R = mulberry32(seed * 17 + 3);
  const T = (px: number, py: number, pz: number) => M(x, y, z, ry).multiply(M(px, py, pz));
  b.box(m.woodDark, 0.04, h, 0.35, T(-w / 2, h / 2, 0), 0.005);
  b.box(m.woodDark, 0.04, h, 0.35, T(w / 2, h / 2, 0), 0.005);
  b.box(m.woodDark, w, h, 0.02, T(0, h / 2, -0.17), 0.005);
  const rows = Math.floor(h / 0.4);
  const cols = [
    plain(0x8a6a58),
    plain(0x6c6e70),
    plain(0xa89468),
    plain(0x6e7058),
    plain(0xb8b2a2),
    plain(0x5a5652),
  ];
  for (let r = 0; r <= rows; r++) {
    b.box(m.woodDark, w, 0.035, 0.34, T(0, r * (h / rows), 0), 0.005);
    if (items && r < rows) {
      let px = -w / 2 + 0.08;
      while (px < w / 2 - 0.1) {
        const bw = 0.04 + R() * 0.12;
        const bh = 0.18 + R() * 0.16;
        if (R() < 0.8)
          b.box(
            cols[Math.floor(R() * cols.length)],
            bw,
            bh,
            0.22,
            T(px + bw / 2, r * (h / rows) + 0.02 + bh / 2, 0),
            0.004,
          );
        px += bw + 0.01;
      }
    }
  }
}
export function lamp(b: Builder, m: Mats, x: number, y: number, z: number, h = 1.5) {
  b.add(m.frame, cyl(0.02, 0.02, h, 8), M(x, y + h / 2, z));
  b.add(m.frame, cyl(0.15, 0.15, 0.03, 16), M(x, y + 0.015, z));
  b.add(m.warm, new THREE.CylinderGeometry(0.15, 0.2, 0.28, 16), M(x, y + h, z));
}
export function bed(b: Builder, m: Mats, x: number, y: number, z: number, ry: number) {
  const T = (px: number, py: number, pz: number) => M(x, y, z, ry).multiply(M(px, py, pz));
  b.box(m.woodDark, 1.6, 0.3, 2.1, T(0, 0.25, 0), 0.03);
  b.box(m.fabricB, 1.5, 0.22, 2.0, T(0, 0.5, 0.02), 0.08);
  b.box(m.trim, 0.55, 0.12, 0.35, T(-0.38, 0.68, -0.75), 0.05);
  b.box(m.trim, 0.55, 0.12, 0.35, T(0.38, 0.68, -0.75), 0.05);
  b.box(m.woodDark, 1.7, 0.9, 0.08, T(0, 0.65, -1.07), 0.02);
}

export function crate(
  b: Builder,
  m: Mats,
  x: number,
  y: number,
  z: number,
  s: number,
  ry: number,
  kind = 0,
) {
  const mat =
    kind === 0 ? m.wood : kind === 1 ? m.panelDark : kind === 2 ? m.panelOrange : m.corrugated;
  b.box(mat, s, s, s, M(x, y + s / 2, z, ry), 0.02);
  if (kind === 0) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.box(
          m.frame,
          0.06,
          s + 0.02,
          0.06,
          M(x, y + s / 2, z, ry).multiply(M(sx * (s / 2), 0, sz * (s / 2))),
          0.005,
        );
  } else {
    b.box(m.frame, s * 0.6, 0.04, s + 0.02, M(x, y + s * 0.5, z, ry), 0.005);
  }
}
export function barrel(b: Builder, m: Mats, x: number, y: number, z: number, c: THREE.Material) {
  b.add(c, cyl(0.28, 0.28, 0.85, 20), M(x, y + 0.425, z));
  for (const k of [0.2, 0.425, 0.65]) b.add(m.steel, cyl(0.29, 0.29, 0.04, 20), M(x, y + k, z));
  b.add(m.frame, cyl(0.26, 0.26, 0.02, 20), M(x, y + 0.86, z));
}
export function jerseyBarrier(b: Builder, m: Mats, x: number, z: number, ry: number, len = 2.4) {
  b.add(
    m.concrete,
    extrude(
      [
        [-0.3, 0],
        [0.3, 0],
        [0.24, 0.3],
        [0.13, 0.82],
        [-0.13, 0.82],
        [-0.24, 0.3],
      ],
      len,
      0.03,
    ),
    M(x, 0, z, ry + Math.PI / 2, 0, 0),
  );
}
export function sandbags(b: Builder, x: number, z: number, ry: number, rows = 3, cols = 5) {
  const mat = plain(0x9a8e72, 0.95);
  const mat2 = plain(0x857f66, 0.95);
  const R = mulberry32(Math.floor(x * 31 + z * 17));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols - (r % 2); c++) {
      const off = (r % 2) * 0.28;
      b.add(
        R() < 0.5 ? mat : mat2,
        rbox(0.55, 0.2, 0.32, 0.08),
        M(x, 0, z, ry).multiply(
          M(
            (c - (cols - 1) / 2) * 0.56 + off,
            0.1 + r * 0.19,
            (R() - 0.5) * 0.03,
            (R() - 0.5) * 0.1,
          ),
        ),
      );
    }
}

export function streetLamp(
  b: Builder,
  m: Mats,
  x: number,
  z: number,
  ry: number,
  h = 6.2,
  on = true,
) {
  const T = (px: number, py: number, pz: number) => M(x, 0, z, ry).multiply(M(px, py, pz));
  b.add(m.frame, cyl(0.07, 0.1, h, 10), T(0, h / 2, 0));
  b.add(m.frame, cyl(0.16, 0.2, 0.3, 10), T(0, 0.15, 0));
  b.box(m.frame, 1.5, 0.07, 0.07, T(0.7, h - 0.1, 0), 0.01);
  b.box(m.frame, 0.7, 0.12, 0.28, T(1.45, h - 0.2, 0), 0.04);
  b.box(on ? m.warmSoft : m.trim, 0.55, 0.03, 0.2, T(1.45, h - 0.28, 0), 0.01);
}
export function hydrant(b: Builder, m: Mats, x: number, z: number) {
  b.add(m.red, cyl(0.11, 0.13, 0.7, 12), M(x, 0.35, z));
  b.add(m.red, new THREE.SphereGeometry(0.12, 12, 8), M(x, 0.72, z));
  b.add(m.red, cyl(0.06, 0.06, 0.36, 8), M(x, 0.45, z, 0, 0, Math.PI / 2));
}
export function trashCan(b: Builder, m: Mats, x: number, z: number) {
  b.add(m.panelDark, cyl(0.26, 0.22, 0.8, 14), M(x, 0.4, z));
  b.add(m.frame, cyl(0.28, 0.28, 0.05, 14), M(x, 0.82, z));
}
export function dumpster(
  b: Builder,
  m: Mats,
  x: number,
  z: number,
  ry: number,
  mat: THREE.Material,
) {
  b.box(mat, 2.0, 1.2, 1.0, M(x, 0.8, z, ry), 0.04);
  b.box(m.frame, 2.1, 0.08, 1.1, M(x, 1.42, z, ry), 0.02);
  for (const s of [-1, 1])
    b.add(
      m.rubber,
      cyl(0.08, 0.08, 0.06, 10),
      M(x, 0.1, z, ry).multiply(M(s * 0.8, 0, 0.45, 0, Math.PI / 2, 0)),
    );
  b.box(m.frame, 2.05, 0.2, 1.05, M(x, 0.25, z, ry), 0.02);
}
export function bench(b: Builder, m: Mats, x: number, z: number, ry: number) {
  const T = (px: number, py: number, pz: number, rx = 0) =>
    M(x, 0, z, ry).multiply(M(px, py, pz, 0, rx));
  b.box(m.wood, 1.6, 0.05, 0.4, T(0, 0.45, 0), 0.01);
  b.box(m.wood, 1.6, 0.35, 0.04, T(0, 0.75, -0.2, -0.15), 0.01);
  for (const s of [-0.7, 0.7]) b.box(m.frame, 0.05, 0.45, 0.42, T(s, 0.22, 0), 0.005);
}
export function acUnit(b: Builder, m: Mats, x: number, y: number, z: number, ry: number) {
  b.box(m.steel, 1.1, 0.7, 0.8, M(x, y + 0.35, z, ry), 0.03);
  b.add(m.frame, cyl(0.26, 0.26, 0.04, 16), M(x, y + 0.72, z, ry));
}
export function awning(
  b: Builder,
  m: Mats,
  x: number,
  y: number,
  z: number,
  w: number,
  depth: number,
  stripes = true,
) {
  const n = Math.max(2, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? plain(0xa8a296, 0.9) : plain(0x7a7268, 0.9);
    b.box(
      stripes ? c : m.red,
      w / n,
      0.05,
      depth,
      M(x - w / 2 + (i + 0.5) * (w / n), y, z + depth * 0.1, 0, 0.35),
      0.005,
    );
  }
  b.box(m.frame, w, 0.04, 0.04, M(x, y + 0.31, z - depth * 0.4), 0.005);
}

/* ---------------- vehicles ---------------- */
export type CarKind = 'sedan' | 'pickup' | 'van' | 'wreck';
let carGlass: THREE.Material | undefined;
export function car(
  b: Builder,
  m: Mats,
  kind: CarKind,
  color: number,
  x: number,
  z: number,
  ry: number,
): void {
  carGlass ??= glass(0x14181a, 0.82);
  const wreck = kind === 'wreck';
  const paint = new THREE.MeshPhysicalMaterial({
    color: wreck ? 0x3a302b : color,
    metalness: 0.5,
    roughness: wreck ? 0.75 : 0.3,
    clearcoat: wreck ? 0.1 : 1,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.1,
  });
  const W = kind === 'van' ? 1.95 : 1.8;
  const L = kind === 'sedan' || wreck ? 4.6 : kind === 'pickup' ? 5.4 : 5.2;
  const T = (px: number, py: number, pz: number, rx = 0, ryy = 0, rz = 0) =>
    M(x, 0, z, ry).multiply(M(px, py, pz, ryy, rx, rz));
  let body: [number, number][];
  let cabin: [number, number][];
  if (kind === 'sedan' || wreck) {
    body = [
      [-L / 2, 0.36],
      [-L / 2, 0.8],
      [-L * 0.32, 0.9],
      [-L * 0.12, 0.92],
      [L * 0.22, 0.88],
      [L / 2 - 0.1, 0.78],
      [L / 2, 0.55],
      [L / 2, 0.36],
    ];
    cabin = [
      [-L * 0.3, 0.9],
      [-L * 0.2, 1.42],
      [L * 0.04, 1.44],
      [L * 0.2, 0.9],
    ];
  } else if (kind === 'pickup') {
    body = [
      [-L / 2, 0.42],
      [-L / 2, 1.0],
      [-L * 0.06, 1.0],
      [L * 0.2, 0.98],
      [L / 2 - 0.1, 0.9],
      [L / 2, 0.6],
      [L / 2, 0.42],
    ];
    cabin = [
      [-L * 0.06, 1.0],
      [-L * 0.01, 1.72],
      [L * 0.17, 1.74],
      [L * 0.28, 1.0],
    ];
  } else {
    body = [
      [-L / 2, 0.42],
      [-L / 2, 2.0],
      [L * 0.2, 2.05],
      [L * 0.45, 1.25],
      [L / 2, 0.9],
      [L / 2, 0.42],
    ];
    cabin = [
      [L * 0.22, 1.35],
      [L * 0.27, 1.95],
      [L * 0.38, 1.7],
      [L * 0.44, 1.3],
    ];
  }
  b.add(paint, extrude(body, W, 0.08), T(0, 0, 0));
  if (kind !== 'van') {
    b.add(carGlass, extrude(cabin, W - 0.16, 0.02), T(0, 0.0, 0));
    // seats seen through the glass
    b.box(
      m.rubber,
      0.5,
      0.5,
      W - 0.4,
      T(cabin[0][0] + (cabin[3][0] - cabin[0][0]) * 0.35, 1.0, 0),
      0.05,
    );
    b.box(
      m.rubber,
      0.5,
      0.55,
      W - 0.4,
      T(cabin[0][0] + (cabin[3][0] - cabin[0][0]) * 0.75, 1.0, 0),
      0.05,
    );
    // roof + pillars
    const top = [cabin[1], cabin[2]];
    const rl = top[1][0] - top[0][0];
    b.box(
      paint,
      rl + 0.12,
      0.07,
      W - 0.1,
      T((top[0][0] + top[1][0]) / 2, top[0][1] + 0.03, 0),
      0.03,
    );
    for (const sg of [-1, 1]) {
      for (const [i0, i1] of [
        [0, 1],
        [2, 3],
      ] as const) {
        const p0 = cabin[i0];
        const p1 = cabin[i1];
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
        b.box(
          paint,
          len,
          0.08,
          0.07,
          T((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, sg * (W / 2 - 0.07), 0, 0, ang),
          0.02,
        );
      }
      const bx = (cabin[1][0] + cabin[2][0]) / 2 + (kind === 'pickup' ? 0.1 : 0);
      b.box(
        paint,
        0.08,
        cabin[1][1] - 0.9,
        0.07,
        T(bx, (0.9 + cabin[1][1]) / 2, sg * (W / 2 - 0.07)),
        0.02,
      );
      // mirrors, door lines, handles
      b.box(
        paint,
        0.18,
        0.12,
        0.14,
        T(cabin[0][0] + (cabin[1][0] - cabin[0][0]) * 0.8 + 0.1, 1.08, sg * (W / 2 + 0.1)),
        0.03,
      );
      for (const dx of [-0.1, 0.9, 1.7].map((v) => v * (L / 4.6)))
        b.box(m.rubber, 0.012, 0.5, 0.014, T(dx - L * 0.04, 0.62, sg * (W / 2 + 0.005)), 0.002);
      b.box(m.steel, 0.14, 0.03, 0.03, T(-0.3, 0.88, sg * (W / 2 + 0.03)), 0.005);
      b.box(m.rubber, L * 0.7, 0.1, 0.06, T(0, 0.34, sg * (W / 2 - 0.02)), 0.01);
    }
  } else {
    b.add(carGlass, extrude(cabin, W - 0.1, 0.02), T(0, 0, 0));
    for (const sg of [-1, 1]) {
      b.box(carGlass, 2.4, 0.55, 0.03, T(-0.7, 1.55, sg * (W / 2 + 0.01)), 0.01);
      b.box(carGlass, 0.9, 0.5, 0.03, T(L * 0.15, 1.55, sg * (W / 2 + 0.01)), 0.01);
      b.box(m.rubber, 0.012, 1.3, 0.014, T(-0.2, 1.2, sg * (W / 2 + 0.005)), 0.002);
      b.box(m.rubber, 0.012, 1.3, 0.014, T(L * 0.2, 1.2, sg * (W / 2 + 0.005)), 0.002);
      b.box(m.panelOrange, L * 0.6, 0.12, 0.014, T(-0.4, 0.9, sg * (W / 2 + 0.005)), 0.002);
    }
  }
  if (kind === 'pickup') {
    // open bed: floor + walls
    b.box(m.frame, L * 0.4, 0.05, W - 0.2, T(-L * 0.28, 0.98, 0), 0.005);
    for (const sg of [-1, 1])
      b.box(paint, L * 0.42, 0.34, 0.07, T(-L * 0.29, 1.15, sg * (W / 2 - 0.05)), 0.02);
    b.box(paint, 0.07, 0.34, W - 0.1, T(-L / 2 + 0.05, 1.15, 0), 0.02);
    b.box(paint, 0.07, 0.34, W - 0.1, T(-L * 0.08, 1.15, 0), 0.02);
    crate(b, m, 0, 0, 0, 0, 0, 0); // no-op placeholder to keep import used
  }
  // front/rear fascia
  b.box(m.rubber, 0.14, 0.2, W + 0.02, T(L / 2 - 0.04, 0.42, 0), 0.04);
  b.box(m.rubber, 0.14, 0.2, W + 0.02, T(-L / 2 + 0.04, 0.42, 0), 0.04);
  b.box(m.frame, 0.04, 0.22, W * 0.5, T(L / 2 - 0.01, 0.66, 0), 0.01);
  b.box(m.whitePaint, 0.02, 0.12, 0.36, T(-L / 2 - 0.0, 0.52, 0), 0.003);
  for (const sg of [-1, 1]) {
    b.box(
      wreck ? m.frame : glow(0xe8dcc0, 2.4),
      0.06,
      0.12,
      0.32,
      T(L / 2 - 0.01, 0.74, sg * (W / 2 - 0.3)),
      0.02,
    );
    b.box(
      wreck ? m.frame : glow(0xa8503c, 1.4),
      0.06,
      0.12,
      0.3,
      T(-L / 2 + 0.01, 0.8, sg * (W / 2 - 0.25)),
      0.02,
    );
    for (const wx of [-L * 0.31, L * 0.31]) {
      b.add(m.rubber, cyl(0.34, 0.34, 0.24, 24), T(wx, 0.34, sg * (W / 2 - 0.1), Math.PI / 2));
      b.add(m.steel, cyl(0.21, 0.21, 0.26, 16), T(wx, 0.34, sg * (W / 2 - 0.1), Math.PI / 2));
      b.add(m.frame, cyl(0.07, 0.07, 0.28, 8), T(wx, 0.34, sg * (W / 2 - 0.1), Math.PI / 2));
      // wheel arch
      b.add(m.frame, cyl(0.42, 0.42, 0.02, 24), T(wx, 0.38, sg * (W / 2 + 0.005), Math.PI / 2));
    }
  }
  if (wreck) b.box(m.frame, L * 0.45, 0.12, W * 0.7, T(-0.1, 1.0, 0), 0.05);
}

/* ---------------- fence ---------------- */
export function chainFence(len: number, h: number, posts = true): THREE.Group {
  const g = new THREE.Group();
  const tex = chainLinkTexture();
  tex.repeat.set(len / 0.5, h / 0.5);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.5,
    transparent: false,
    side: THREE.DoubleSide,
    metalness: 0.6,
    roughness: 0.5,
    color: 0xa8aaa6,
  });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(len, h), mat);
  p.position.set(len / 2, h / 2, 0);
  p.castShadow = true;
  g.add(p);
  if (posts) {
    const pm = plain(0x5a5c5c, 0.5, 0.7);
    for (let i = 0; i <= Math.round(len / 2.5); i++) {
      const c = new THREE.Mesh(cyl(0.035, 0.035, h + 0.1, 8), pm);
      c.position.set(Math.min(i * 2.5, len), (h + 0.1) / 2, 0);
      c.castShadow = true;
      g.add(c);
    }
    const top = new THREE.Mesh(cyl(0.025, 0.025, len, 6), pm);
    top.rotation.z = Math.PI / 2;
    top.position.set(len / 2, h, 0);
    g.add(top);
  }
  return g;
}

export { M as xform };
