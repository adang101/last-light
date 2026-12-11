// Sculpted human head: a high-segment sphere deformed by analytic vertex-displacement functions
// (cranium, jaw, brow, orbits, nose, cheekbones, lips, chin) and smooth-shaded; plus ears, eyes, hair/beard shells.
import * as THREE from 'three';
import {
  smoothNormals,
  region,
  finish,
  deform,
  V3,
  smooth,
  clamp,
  rrSdf,
  tube,
  transformGeo,
  loft,
  lodN,
} from './geo';

export interface FaceOpts {
  jaw?: number; // 0.9..1.2 jaw width multiplier
  brow?: number;
  nose?: number;
  chin?: number;
  cheek?: number;
}

export const HEAD_CY = 0.112; // head centre above the neck pivot

interface Feat {
  c: [number, number, number];
  s: [number, number, number];
  a: number;
  mirror?: boolean;
}

function features(o: Required<FaceOpts>): Feat[] {
  return [
    // brow ridge & forehead
    { c: [0.032, 0.036, 0.086], s: [0.026, 0.011, 0.02], a: 0.0075 * o.brow, mirror: true },
    { c: [0.0, 0.034, 0.09], s: [0.016, 0.012, 0.02], a: 0.005 * o.brow },
    // eye sockets
    { c: [0.034, 0.014, 0.084], s: [0.016, 0.012, 0.02], a: -0.0095, mirror: true },
    // upper & lower lids
    { c: [0.034, 0.026, 0.083], s: [0.014, 0.005, 0.014], a: 0.0042, mirror: true },
    { c: [0.034, 0.0, 0.085], s: [0.013, 0.004, 0.014], a: 0.0028, mirror: true },
    // nose
    { c: [0.0, 0.002, 0.092], s: [0.0085, 0.022, 0.014], a: 0.0075 * o.nose },
    { c: [0.0, -0.02, 0.1], s: [0.0125, 0.012, 0.014], a: 0.0165 * o.nose },
    { c: [0.0, -0.028, 0.1], s: [0.006, 0.004, 0.012], a: -0.004 },
    { c: [0.0125, -0.025, 0.094], s: [0.0075, 0.007, 0.012], a: 0.0062 * o.nose, mirror: true },
    // philtrum / under-nose hollow
    { c: [0.0, -0.038, 0.095], s: [0.009, 0.007, 0.012], a: -0.0035 },
    // cheekbones & hollows
    { c: [0.05, -0.012, 0.06], s: [0.02, 0.016, 0.03], a: 0.0085 * o.cheek, mirror: true },
    { c: [0.046, -0.048, 0.06], s: [0.02, 0.02, 0.03], a: -0.0045, mirror: true },
    { c: [0.032, -0.03, 0.088], s: [0.012, 0.012, 0.015], a: 0.0045, mirror: true },
    // mouth: lips bulge, corners hollow, line groove
    { c: [0.0, -0.052, 0.093], s: [0.017, 0.0055, 0.014], a: 0.0058 },
    { c: [0.0, -0.067, 0.091], s: [0.016, 0.0075, 0.014], a: 0.0062 },
    { c: [0.0, -0.0595, 0.094], s: [0.019, 0.0014, 0.014], a: -0.0034 },
    { c: [0.026, -0.06, 0.086], s: [0.006, 0.007, 0.012], a: -0.003, mirror: true },
    // chin, mentolabial dip, jaw angle
    { c: [0.0, -0.1, 0.082], s: [0.02, 0.016, 0.02], a: 0.0105 * o.chin },
    { c: [0.0, -0.0795, 0.091], s: [0.018, 0.004, 0.014], a: -0.0035 },
    { c: [0.064, -0.075, 0.004], s: [0.022, 0.025, 0.03], a: 0.005 * o.jaw, mirror: true },
    // temples
    { c: [0.065, 0.03, 0.05], s: [0.02, 0.025, 0.03], a: -0.0045, mirror: true },
  ];
}

export function sculptHead(opts: FaceOpts = {}): THREE.BufferGeometry {
  const o: Required<FaceOpts> = { jaw: 1, brow: 1, nose: 1, chin: 1, cheek: 1, ...opts };
  const g = new THREE.SphereGeometry(1, lodN(144, 56), lodN(108, 42));
  const feats = features(o);
  const rx = 0.0765;
  const ry = 0.108;
  const rz = 0.094;
  const p = new V3();
  const nrm = new V3();
  deform(
    g,
    (v) => {
      const dx = v.x;
      const dy = v.y;
      const dz = v.z;
      let x = dx * rx;
      let y = dy * ry;
      let z = dz * rz;
      // cranium: fuller at the back, slightly flat at the sides of the face
      if (z < 0) z *= 1.12;
      // face flattening (front plane) and jaw taper
      const front = smooth(0.35, 0.95, dz);
      z -= 0.006 * front * (1 - Math.abs(dx));
      const low = smooth(-0.05, -0.95, dy);
      x *= 1 - (0.13 * low) / o.jaw;
      z *= 1 - 0.06 * low;
      y -= 0.004 * low;
      // heavier chin projection and under-jaw line
      if (dy < -0.5) z += 0.004 * smooth(-0.5, -0.9, dy) * Math.max(0, dz);
      p.set(x, y, z);
      // displacement along ellipsoid normal
      nrm.set(x / (rx * rx), y / (ry * ry), z / (rz * rz)).normalize();
      let disp = 0;
      for (const f of feats) {
        const test = (sx: number) => {
          const ddx = (p.x - sx * f.c[0]) / f.s[0];
          const ddy = (p.y - f.c[1]) / f.s[1];
          const ddz = (p.z - f.c[2]) / f.s[2];
          return 1.12 * f.a * Math.exp(-(ddx * ddx + ddy * ddy + ddz * ddz) * 0.5);
        };
        disp += test(1);
        if (f.mirror) disp += test(-1);
      }
      v.set(p.x + nrm.x * disp, p.y + nrm.y * disp + HEAD_CY, p.z + nrm.z * disp);
    },
    false,
  );
  smoothNormals(g);
  const out = g.toNonIndexed();
  smoothNormals(out);
  return finish(out);
}

export function earGeo(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, lodN(28, 12), lodN(22, 9));
  deform(g, (v) => {
    const cup = Math.exp(-((v.y * 1.2) ** 2 + (v.z * 1.5) ** 2)) * Math.max(0, v.x) * 0.5;
    v.x = v.x * 0.011 - cup * 0.007;
    v.y *= 0.03;
    v.z = v.z * 0.0185 + v.y * 0.1;
    v.z -= Math.abs(v.y) * 0.0;
  });
  return finish(g);
}

export function eyeGeo(): THREE.BufferGeometry {
  return finish(new THREE.SphereGeometry(0.0108, lodN(28, 10), lodN(22, 8)));
}

/** Hair cap carved from the head surface. */
export function hairShell(
  head: THREE.BufferGeometry,
  style: 'crop' | 'short' | 'long' | 'none',
  h = 0.011,
): THREE.BufferGeometry | null {
  if (style === 'none') return null;
  const cy = HEAD_CY;
  const sdf = (p: THREE.Vector3) => {
    // hairline: above a tilted plane in front, wraps lower behind and at the sides
    const ang = Math.atan2(p.x, p.z);
    const front = Math.cos(ang);
    const hl =
      cy +
      0.056 -
      0.05 * clamp(-front + 0.2) -
      0.012 * Math.abs(Math.sin(ang)) +
      (style === 'long' ? -0.03 * clamp(-front) : 0);
    let d = p.y - hl;
    // keep the ears free
    const ear = Math.hypot(p.z + 0.004, p.y - (cy - 0.005));
    if (Math.abs(p.x) > 0.06 && style !== 'long') d = Math.min(d, (ear - 0.03) * 1.0);
    return d;
  };
  const geo = region(head, sdf, h * (style === 'crop' ? 0.8 : 1.4), 0.012, 0.0, (p) => [
    Math.atan2(p.x, p.z) * 0.1,
    p.y * 1.0 + (1 - Math.abs(p.y - cy)) * 0.0,
  ]);
  return geo;
}

export function beardShell(head: THREE.BufferGeometry, h = 0.014): THREE.BufferGeometry {
  const cy = HEAD_CY;
  return region(
    head,
    (p) => {
      const base = rrSdf(p.x, p.y, 0, cy - 0.062, 0.078, 0.056, 0.04);
      const mouth = (Math.hypot(p.x / 0.03, (p.y - (cy - 0.0595)) / 0.0125) - 1) * 0.01;
      const cheekLine = (p.y - (cy - 0.108)) * 1.0;
      return Math.min(base, mouth, (p.z + 0.02) * 0.5, cheekLine + 0.02);
    },
    h,
    0.012,
    0.0,
    (p) => [p.x * 1.0, p.y * 1.0],
  );
}

export function ponytail(): THREE.BufferGeometry {
  return tube(
    [
      new V3(0, HEAD_CY + 0.06, -0.09),
      new V3(0, HEAD_CY + 0.02, -0.15),
      new V3(0, HEAD_CY - 0.1, -0.17),
      new V3(0, HEAD_CY - 0.24, -0.15),
    ],
    (t) => 0.03 * (1 - 0.55 * t) * (0.7 + 0.5 * Math.sin(t * 3)),
    { radial: 14, tubular: 30, round: 0.03 },
  );
}

export function neckGeo(): THREE.BufferGeometry {
  return loft(
    [
      { y: -0.1, rx: 0.088, rf: 0.082, rb: 0.088, p: 2.2 },
      { y: 0.0, rx: 0.056, rf: 0.056, rb: 0.062, p: 2.1 },
      { y: 0.05, rx: 0.054, rf: 0.057, rb: 0.06, p: 2.1 },
      { y: 0.09, rx: 0.058, rf: 0.062, rb: 0.062, cz: -0.004, p: 2.1 },
    ],
    { seg: 36, rings: 16 },
  );
}

void transformGeo;
