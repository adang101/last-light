/**
 * Eden's terrain hexes as small dioramas on the war table's plinths, in the restrained map palette (bible:
 * "Colour hierarchy"): olive and sage flats, an alien forest, rust canyon mesas, grey peaks with pale dust
 * caps, black fused glass, dead grey ash and a drowned coast. Each terrain has TERRAIN_VARIANTS natural looks
 * and a `site` look (centre cleared and low, relief pushed to the back rim) for hexes that carry a model.
 *
 * Relief falls to the plinth top at the hex rim, so neighbouring tiles always meet the table cleanly.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Scene,
  TorusGeometry,
  type Material,
} from 'three';
import type { TerrainId } from '../../../shared/colony/types';
import { TILE } from '../../eden/art';
import type { Foundry } from '../foundry';
import { fbm, mulberry32, ridged, smoothstep } from '../kit/noise';
import { Parts } from '../colony/parts';
import type { Detail, EdenMats } from './mats';
import { PA, PLINTH_DEPTH, PR, disposeGeometry, lightScene, renderFrame } from './stage';

const SQ3 = Math.sqrt(3);

/** Hex "radius" of a plan point: 0 at the centre, 1 on the plinth's edges. */
export function hexNorm(x: number, z: number): number {
  return (
    Math.max(Math.abs(x), Math.abs(0.5 * x + (SQ3 / 2) * z), Math.abs(0.5 * x - (SQ3 / 2) * z)) / PA
  );
}

type RGB = Color;
const col = (hex: number): RGB => new Color(hex);

interface Look {
  height(x: number, z: number): number;
  color(x: number, z: number, h: number, slope: number): RGB;
  detail: Detail;
  rough?: number;
  metal?: number;
  env?: number;
  /** Props on the ground; `y(x, z)` is the ground height. */
  clutter?(P: Parts, M: EdenMats, y: (x: number, z: number) => number): void;
  /** Water plane at this height, clipped to the hex. */
  water?: number;
  /** Flat-shaded facets at this subdivision (fused glass), instead of smooth ground. */
  facets?: number;
}

// --- geometry -------------------------------------------------------------------------------------------
/** The hex top as a subdivided triangle fan, indexed (smooth normals), with vertex colours and plan uv. */
function groundGeometry(look: Look, N: number): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const ids = new Map<string, number>();
  const vid = (x: number, z: number): number => {
    const k = `${Math.round(x * 1e4)},${Math.round(z * 1e4)}`;
    let i = ids.get(k);
    if (i === undefined) {
      i = pos.length / 3;
      ids.set(k, i);
      pos.push(x, look.height(x, z), z);
    }
    return i;
  };
  const corner = (k: number): [number, number] => {
    const a = ((-60 * k + 30) * Math.PI) / 180;
    return [Math.cos(a) * PR, Math.sin(a) * PR];
  };
  for (let k = 0; k < 6; k++) {
    const [ax, az] = corner(k);
    const [bx, bz] = corner(k + 1);
    const p = (i: number, j: number) =>
      vid((ax * i) / N + (bx * j) / N, (az * i) / N + (bz * j) / N);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N - i; j++) {
        index.push(p(i, j), p(i + 1, j), p(i, j + 1));
        if (i + j < N - 1) index.push(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1));
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Our winding may face down: make the normals point up.
  const nrm = g.getAttribute('normal');
  let up = 0;
  for (let i = 0; i < nrm.count; i++) up += nrm.getY(i);
  if (up < 0) {
    for (let i = 0; i < index.length; i += 3) {
      const t = index[i + 1]!;
      index[i + 1] = index[i + 2]!;
      index[i + 2] = t;
    }
    g.setIndex(index);
    g.computeVertexNormals();
  }
  const n = g.getAttribute('normal');
  const colors = new Float32Array(n.count * 3);
  const uv = new Float32Array(n.count * 2);
  for (let i = 0; i < n.count; i++) {
    const x = pos[i * 3]!;
    const y = pos[i * 3 + 1]!;
    const z = pos[i * 3 + 2]!;
    const slope = 1 - n.getY(i);
    const c = look.color(x, z, y, slope);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    uv[i * 2] = x * 0.5 + 0.5;
    uv[i * 2 + 1] = z * 0.5 + 0.5;
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  return g;
}

/** The table plinth under the terrain: a dark slate prism with a faint holo line at its top edge. */
function addPlinth(scene: Scene, M: EdenMats): void {
  const side = new Mesh(
    new CylinderGeometry(PR, PR, PLINTH_DEPTH, 6, 1, true),
    M.solid(0x161d25, { rough: 0.5, metal: 0.4, env: 0.6 }),
  );
  (side.material as MeshStandardMaterial).side = DoubleSide;
  side.position.y = -PLINTH_DEPTH / 2;
  side.receiveShadow = true;
  scene.add(side);
  const rim = new Mesh(
    new CylinderGeometry(PR + 0.004, PR + 0.004, 0.014, 6, 1, true),
    M.glow(0x3f8fc0, 0.9),
  );
  rim.position.y = -0.012;
  scene.add(rim);
  const foot = new Mesh(
    new CylinderGeometry(PR + 0.004, PR + 0.004, 0.01, 6, 1, true),
    M.glow(0x2e6a8a, 0.6),
  );
  foot.position.y = -PLINTH_DEPTH + 0.006;
  scene.add(foot);
}

// --- props ------------------------------------------------------------------------------------------------
/** Scatter n points in the hex between hex radii [r0, r1], at least `gap` apart, accepted by `ok`. */
function scatter(
  rnd: () => number,
  n: number,
  r0: number,
  r1: number,
  gap: number,
  ok: (x: number, z: number) => boolean = () => true,
): [number, number][] {
  const out: [number, number][] = [];
  for (let t = 0; t < n * 30 && out.length < n; t++) {
    const x = (rnd() * 2 - 1) * PA;
    const z = (rnd() * 2 - 1) * PR;
    const h = hexNorm(x, z);
    if (h < r0 || h > r1 || !ok(x, z)) continue;
    if (out.some(([a, b]) => Math.hypot(a - x, b - z) < gap)) continue;
    out.push([x, z]);
  }
  return out;
}

function tuft(
  P: Parts,
  m: Material,
  x: number,
  y: number,
  z: number,
  s: number,
  rnd: () => number,
) {
  for (let i = 0; i < 4; i++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * 0.03 * s;
    P.b.add(m, new ConeGeometry(0.012 * s, 0.07 * s * (0.7 + rnd() * 0.6), 4), {
      p: [x + Math.cos(a) * d, y + 0.03 * s, z + Math.sin(a) * d],
      r: [(rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5],
    });
  }
}

function rock(
  P: Parts,
  m: Material,
  x: number,
  y: number,
  z: number,
  r: number,
  rnd: () => number,
) {
  P.blob(m, x, y + r * 0.25, z, r, 0.6 + rnd() * 0.3, 0, rnd() * 6);
}

/** Eden's parasol tree: a slim leaning trunk and two flat, layered canopies. */
function parasol(
  P: Parts,
  trunk: Material,
  leaf: Material,
  under: Material,
  x: number,
  y: number,
  z: number,
  h: number,
  rnd: () => number,
) {
  const lean = (rnd() - 0.5) * 0.3;
  P.b.add(trunk, new CylinderGeometry(0.012, 0.022, h, 5), {
    p: [x + lean * h * 0.5, y + h / 2, z],
    r: [0, 0, -lean],
  });
  const tx = x + lean * h;
  const r = 0.09 + h * 0.18;
  P.b.add(under, new CylinderGeometry(r, r * 0.5, 0.035, 7), {
    p: [tx, y + h - 0.01, z],
    r: [0, rnd(), 0],
  });
  P.b.add(leaf, new CylinderGeometry(r * 0.72, r * 1.02, 0.04, 7), {
    p: [tx, y + h + 0.025, z],
    r: [0, rnd(), 0],
  });
  P.b.add(leaf, new CylinderGeometry(r * 0.35, r * 0.62, 0.035, 7), {
    p: [tx + 0.01, y + h + 0.06, z - 0.01],
    r: [0, rnd(), 0],
  });
}

/** Eden's spire tree: tiers of drooping cones on a hidden trunk. */
function spire(
  P: Parts,
  trunk: Material,
  leaf: Material,
  x: number,
  y: number,
  z: number,
  h: number,
  rnd: () => number,
) {
  P.b.add(trunk, new CylinderGeometry(0.01, 0.018, h * 0.4, 5), { p: [x, y + h * 0.2, z] });
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const r = (0.095 - t * 0.05) * (0.8 + h * 0.4);
    P.b.add(leaf, new ConeGeometry(r, h * 0.38, 6), {
      p: [x, y + h * (0.32 + t * 0.26), z],
      r: [0, rnd() * 3, 0],
    });
  }
}

/** A dead, bleached snag with a few broken limbs. */
function snag(
  P: Parts,
  m: Material,
  x: number,
  y: number,
  z: number,
  h: number,
  rnd: () => number,
) {
  const lean = (rnd() - 0.5) * 0.4;
  P.b.add(m, new CylinderGeometry(0.008, 0.02, h, 5), { p: [x, y + h / 2, z], r: [0, 0, lean] });
  for (let i = 0; i < 3; i++) {
    const t = 0.45 + i * 0.17;
    const a = rnd() * Math.PI * 2;
    const len = h * (0.35 - i * 0.07);
    P.b.add(m, new CylinderGeometry(0.004, 0.008, len, 4), {
      p: [
        x - Math.sin(lean) * h * t + Math.cos(a) * len * 0.35,
        y + h * t + len * 0.3,
        z + Math.sin(a) * len * 0.35,
      ],
      r: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9],
    });
  }
}

// --- looks ------------------------------------------------------------------------------------------------
const mixc = (a: RGB, b: RGB, t: number): RGB => a.clone().lerp(b, Math.max(0, Math.min(1, t)));
const rim = (x: number, z: number, a = 0.74, b = 0.98) => 1 - smoothstep(a, b, hexNorm(x, z));

const PAL = {
  grass: col(0x5e693c),
  grassLight: col(0x717b4a),
  sage: col(0x67735a),
  dry: col(0x7d7350),
  soil: col(0x5a4c3a),
  forestFloor: col(0x45502f),
  canopy: 0x52603c,
  canopyDark: 0x3f4b2f,
  canopyUnder: 0x6f7c70,
  trunk: 0x4a3f33,
  rust: col(0x76503a),
  earth: col(0x87694e),
  strataDark: col(0x584032),
  sand: col(0x978268),
  canyonFloor: col(0x6b5242),
  stone: col(0x6a655e),
  stoneDark: col(0x4f4b46),
  scree: col(0x7f7466),
  cap: col(0xb8b5ad),
  glass: col(0x24272d),
  glassLift: col(0x353a43),
  dust: col(0x5a554d),
  ash: col(0x9c9a95),
  ashDark: col(0x75736f),
  ashFurrow: col(0x4f4d4a),
  beach: col(0x9d8f70),
  seabed: col(0x4a5048),
};

function flatsLook(v: number, site: boolean): Look {
  const s = 11 + v * 17;
  const height = (x: number, z: number) => {
    const n = fbm(x * 1.6 + s, z * 1.6, 3, 4096, s) - 0.5;
    return (0.035 + n * 0.07) * rim(x, z) * (site ? 0.5 : 1);
  };
  return {
    height,
    detail: 'grass',
    color: (x, z, h) => {
      const n = fbm(x * 2.2, z * 2.2 + s, 3, 4096, s + 3);
      const m = fbm(x * 5, z * 5, 2, 4096, s + 9);
      let c = mixc(PAL.grass, PAL.sage, smoothstep(0.42, 0.62, n));
      c = mixc(c, PAL.dry, smoothstep(0.6, 0.72, m) * 0.8);
      return mixc(c, PAL.grassLight, h * 6);
    },
    clutter(P, M, y) {
      const rnd = mulberry32(s * 7 + 1);
      const tm = M.solid(0x55603a, { rough: 0.9 });
      const rm = M.solid(0x7d7870, { rough: 0.85 });
      const r0 = site ? 0.62 : 0.05;
      for (const [x, z] of scatter(rnd, site ? 6 : 10, r0, 0.86, 0.12))
        tuft(P, tm, x, y(x, z), z, 1, rnd);
      const rocks = v === 1 && !site ? 7 : 3;
      for (const [x, z] of scatter(
        rnd,
        rocks,
        site ? 0.66 : 0.2,
        0.84,
        0.09,
        (x) => v !== 1 || site || x < 0,
      ))
        rock(P, rm, x, y(x, z), z, 0.03 + rnd() * 0.04, rnd);
      if (!site && v !== 1) {
        const trunk = M.solid(PAL.trunk, { rough: 0.9 });
        const leaf = M.solid(PAL.canopy, { rough: 0.85 });
        const under = M.solid(PAL.canopyUnder, { rough: 0.85 });
        for (const [x, z] of scatter(rnd, v === 2 ? 3 : 1, 0.3, 0.7, 0.25, (_, z) => z < 0.2))
          parasol(P, trunk, leaf, under, x, y(x, z), z, 0.22 + rnd() * 0.1, rnd);
      }
      if (v === 2 && !site) {
        // Pale reed beds.
        const reed = M.solid(0xa39a72, { rough: 0.9 });
        for (const [x, z] of scatter(rnd, 4, 0.1, 0.7, 0.14))
          tuft(P, reed, x, y(x, z), z, 1.3, rnd);
      }
    },
  };
}

function forestLook(v: number, site: boolean): Look {
  const s = 41 + v * 23;
  return {
    height: (x, z) => (0.04 + (fbm(x * 1.8, z * 1.8 + s, 3, 4096, s) - 0.5) * 0.08) * rim(x, z),
    detail: 'soil',
    color: (x, z) => {
      const n = fbm(x * 3, z * 3, 3, 4096, s + 5);
      return mixc(PAL.forestFloor, PAL.soil, smoothstep(0.5, 0.7, n) * 0.7);
    },
    clutter(P, M, y) {
      const rnd = mulberry32(s * 13 + 5);
      const trunk = M.solid(PAL.trunk, { rough: 0.9 });
      const leafA = M.solid(PAL.canopy, { rough: 0.85 });
      const leafB = M.solid(PAL.canopyDark, { rough: 0.85 });
      const under = M.solid(PAL.canopyUnder, { rough: 0.85 });
      const pts = site
        ? scatter(rnd, 12, 0.58, 0.86, 0.15, (_, z) => z < 0.35)
        : scatter(rnd, 20, 0, 0.84, 0.16);
      // Back to front, tallest at the back, so the canopy reads as a mass.
      pts.sort((a, b) => a[1] - b[1]);
      pts.forEach(([x, z], i) => {
        const h = 0.26 + rnd() * 0.16 - z * 0.05;
        if ((i + v) % 3 === 0) spire(P, trunk, leafB, x, y(x, z), z, h + 0.08, rnd);
        else parasol(P, trunk, i % 2 ? leafA : leafB, under, x, y(x, z), z, h, rnd);
      });
      const bush = M.solid(0x4c5a36, { rough: 0.9 });
      for (const [x, z] of scatter(rnd, site ? 3 : 8, site ? 0.6 : 0.1, 0.88, 0.1))
        P.blob(bush, x, y(x, z) + 0.02, z, 0.04 + rnd() * 0.03, 0.6, 0, rnd() * 6);
    },
  };
}

function canyonLook(v: number, site: boolean): Look {
  const s = 71 + v * 31;
  const ang = v * 2.1 + 0.6;
  const height = (x: number, z: number) => {
    const n = fbm(x * 1.25 + s * 0.1, z * 1.25, 4, 4096, s);
    // Mesa mask, terraced into two strata steps.
    let mesa = smoothstep(0.47, 0.53, n) * 0.22 + smoothstep(0.58, 0.63, n) * 0.16;
    // A dry wash cutting across.
    const d = Math.abs(
      x * Math.cos(ang) + z * Math.sin(ang) + (fbm(x * 2, z * 2, 2, 4096, s + 1) - 0.5) * 0.4,
    );
    mesa *= smoothstep(0.08, 0.22, d);
    const floor = 0.02 + (fbm(x * 4, z * 4, 2, 4096, s + 2) - 0.5) * 0.03;
    let h = floor + mesa;
    if (site) h = floor + mesa * smoothstep(0.45, 0.7, hexNorm(x, z)) * (z < 0.1 ? 1 : 0.3);
    return h * rim(x, z, 0.8, 0.99);
  };
  return {
    height,
    detail: 'rock',
    color: (x, z, h, slope) => {
      if (slope > 0.25) {
        const band = Math.sin(h * 70 + fbm(x * 3, z * 3, 2, 4096, s) * 3);
        const c = band > 0.3 ? PAL.rust : band > -0.4 ? PAL.earth : PAL.strataDark;
        return mixc(c, PAL.strataDark, smoothstep(0.5, 0.9, slope) * 0.3);
      }
      if (h > 0.12) return mixc(PAL.sand, PAL.earth, fbm(x * 6, z * 6, 2, 4096, s + 4) * 0.6);
      return mixc(PAL.canyonFloor, PAL.rust, fbm(x * 5, z * 5, 3, 4096, s + 6) * 0.7);
    },
    clutter(P, M, y) {
      const rnd = mulberry32(s * 3 + 9);
      const r1 = M.solid(0x75543f, { rough: 0.9 });
      const r2 = M.solid(0x86684f, { rough: 0.9 });
      // Hoodoos: stacked eroded pillars on the canyon floor.
      const n = site ? 2 : 3;
      for (const [x, z] of scatter(
        rnd,
        n,
        site ? 0.62 : 0.2,
        0.8,
        0.2,
        (x, z) => y(x, z) < 0.07 && (!site || z < 0.1),
      )) {
        const h = 0.12 + rnd() * 0.12;
        const g = y(x, z);
        P.tube(r1, x, g, z, 0.035, h * 0.6, 6, 0.028);
        P.tube(r2, x, g + h * 0.6, z, 0.026, h * 0.3, 6, 0.02);
        P.blob(r1, x, g + h * 0.95, z, 0.04, 0.45, 0, rnd() * 6);
      }
      const rm = M.solid(0x6a503e, { rough: 0.9 });
      for (const [x, z] of scatter(rnd, 6, site ? 0.6 : 0.1, 0.88, 0.08, (x, z) => y(x, z) < 0.08))
        rock(P, rm, x, y(x, z), z, 0.025 + rnd() * 0.03, rnd);
    },
  };
}

function mountainsLook(v: number, site: boolean): Look {
  const s = 101 + v * 37;
  const rnd = mulberry32(s);
  const peaks: { x: number; z: number; a: number; r: number }[] = site
    ? [
        { x: -0.42, z: -0.32, a: 0.75, r: 0.48 },
        { x: 0.38, z: -0.42, a: 0.6, r: 0.42 },
        { x: -0.62, z: 0.18, a: 0.32, r: 0.3 },
      ]
    : [
        { x: -0.12 + (rnd() - 0.5) * 0.2, z: -0.22, a: 0.95 + rnd() * 0.2, r: 0.6 },
        { x: 0.42, z: 0.05 + (rnd() - 0.5) * 0.2, a: 0.6 + rnd() * 0.2, r: 0.45 },
        { x: -0.45, z: 0.28, a: 0.4 + rnd() * 0.15, r: 0.38 },
      ];
  if (v === 2 && !site) peaks.push({ x: 0.15, z: 0.4, a: 0.3, r: 0.3 });
  const height = (x: number, z: number) => {
    let h = 0;
    for (const p of peaks) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      if (d < 1) h = Math.max(h, p.a * Math.pow(1 - d, 1.35));
    }
    const rdg = ridged(x * 3 + s, z * 3, 4, 4096, s);
    h += h * (rdg - 0.5) * 0.45 + 0.03;
    if (site) h *= smoothstep(0.3, 0.6, hexNorm(x, z) + Math.max(0, -z) * 0.4);
    return Math.max(0, h) * rim(x, z, 0.82, 0.99);
  };
  return {
    height,
    detail: 'rock',
    color: (x, z, h, slope) => {
      const n = fbm(x * 6, z * 6, 2, 4096, s + 1);
      let c = mixc(PAL.scree, PAL.stone, smoothstep(0.08, 0.3, h));
      c = mixc(c, PAL.stoneDark, smoothstep(0.35, 0.7, slope) * 0.8 + (n - 0.5) * 0.3);
      if (h < 0.06) c = mixc(col(0x67644f), c, h / 0.06);
      const capT =
        smoothstep(0.5, 0.62, h + (n - 0.5) * 0.12) * (1 - smoothstep(0.55, 0.85, slope));
      return mixc(c, PAL.cap, capT);
    },
    clutter(P, M, y) {
      const r = mulberry32(s + 7);
      const rm = M.solid(0x6e6961, { rough: 0.85 });
      for (const [x, z] of scatter(r, 6, site ? 0.5 : 0.3, 0.88, 0.1, (x, z) => y(x, z) < 0.15))
        rock(P, rm, x, y(x, z), z, 0.025 + r() * 0.03, r);
    },
  };
}

function glassLook(v: number, site: boolean): Look {
  const s = 131 + v * 19;
  return {
    facets: 9,
    height: (x, z) => {
      let h = 0.03 + (fbm(x * 2.6, z * 2.6, 3, 4096, s) - 0.5) * 0.12;
      if (v === 2 && !site) {
        // A fused crater: a raised lip and a glassy bowl.
        const d = Math.hypot(x + 0.1, z + 0.05);
        h += Math.exp(-Math.pow((d - 0.42) / 0.08, 2)) * 0.08 - smoothstep(0.42, 0, d) * 0.05;
      }
      if (site) h *= 0.5;
      return h * rim(x, z);
    },
    detail: 'glass',
    rough: 0.07,
    metal: 0.45,
    env: 2.4,
    color: (x, z) => {
      const n = fbm(x * 2.5, z * 2.5, 3, 4096, s + 3);
      const c = mixc(PAL.glass, PAL.glassLift, smoothstep(0.4, 0.7, n));
      return mixc(c, PAL.dust, smoothstep(0.62, 0.75, fbm(x * 4, z * 4, 2, 4096, s + 8)) * 0.8);
    },
    clutter(P, M, y) {
      const rnd = mulberry32(s * 5 + 3);
      const shard = M.gloss(0x2a2e35, 0.06, 0.5, 2.4);
      const shard2 = M.gloss(0x3c424c, 0.06, 0.55, 2.4);
      const pts = scatter(
        rnd,
        site ? 4 : 7,
        site ? 0.6 : 0.1,
        0.84,
        0.13,
        (_, z) => !site || z < 0.3,
      );
      pts.forEach(([x, z], i) => {
        const h = 0.08 + rnd() * 0.14;
        P.b.add(i % 2 ? shard : shard2, new OctahedronGeometry(1, 0), {
          p: [x, y(x, z) + h * 0.35, z],
          s: [0.035 + rnd() * 0.02, h, 0.03],
          r: [(rnd() - 0.5) * 0.6, rnd() * 3, (rnd() - 0.5) * 0.6],
        });
      });
      // Tilted plates of fused crust.
      for (const [x, z] of scatter(rnd, site ? 2 : 4, site ? 0.62 : 0.15, 0.8, 0.18)) {
        P.box(shard2, x, y(x, z) - 0.01, z, 0.14 + rnd() * 0.08, 0.025, 0.1, {
          rx: (rnd() - 0.5) * 0.5,
          ry: rnd() * 3,
          rz: (rnd() - 0.5) * 0.4,
        });
      }
    },
  };
}

function ashLook(v: number, site: boolean): Look {
  const s = 161 + v * 29;
  const ang = 0.35 + v * 1.1;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  // Harvest furrows: long parallel gouges where the ground was drawn out.
  const furrow = (x: number, z: number) => {
    const u = x * ca + z * sa;
    const w = Math.abs(Math.sin(u * 17 + fbm(x, z, 2, 4096, s) * 1.5));
    return 1 - smoothstep(0.0, 0.3, w);
  };
  return {
    height: (x, z) => {
      const n = fbm(x * 1.5, z * 1.5, 3, 4096, s) - 0.5;
      return (0.035 + n * 0.05 - furrow(x, z) * 0.035) * rim(x, z);
    },
    detail: 'crack',
    rough: 0.97,
    env: 0.25,
    color: (x, z) => {
      const n = fbm(x * 2.5, z * 2.5, 3, 4096, s + 4);
      const c = mixc(PAL.ash, PAL.ashDark, smoothstep(0.45, 0.7, n));
      return mixc(c, PAL.ashFurrow, furrow(x, z));
    },
    clutter(P, M, y) {
      const rnd = mulberry32(s * 11 + 2);
      const dead = M.solid(0x2c2a28, { rough: 0.95 });
      const bleached = M.solid(0xb8b4aa, { rough: 0.9 });
      const n = site ? 2 : 4 + v;
      for (const [x, z] of scatter(
        rnd,
        n,
        site ? 0.62 : 0.15,
        0.82,
        0.16,
        (_, z) => !site || z < 0.3,
      ))
        snag(P, rnd() < 0.6 ? dead : bleached, x, y(x, z), z, 0.18 + rnd() * 0.12, rnd);
      // Stumps and the bleached ribs of a husked tree.
      for (const [x, z] of scatter(rnd, 4, site ? 0.6 : 0.2, 0.85, 0.12))
        P.tube(dead, x, y(x, z), z, 0.022, 0.035 + rnd() * 0.03, 6, 0.018);
      if (!site) {
        const [hx, hz] = scatter(rnd, 1, 0.2, 0.6, 0.1)[0] ?? [0.2, 0.1];
        for (let i = 0; i < 4; i++) {
          P.b.add(bleached, new TorusGeometry(0.07 - i * 0.008, 0.006, 4, 10, Math.PI * 0.9), {
            p: [hx + i * 0.035, y(hx, hz), hz],
            r: [0, Math.PI / 2 + 0.3, 0],
          });
        }
      }
    },
  };
}

function coastLook(v: number, site: boolean): Look {
  const s = 191 + v * 13;
  const ang = [-0.6, 2.2, 0.9][v % 3]! + (site ? 0 : 0);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const WATER = -0.025;
  const shore = (x: number, z: number) =>
    x * ca + z * sa + (fbm(x * 2, z * 2, 3, 4096, s) - 0.5) * 0.5 - (site ? 0.35 : 0.05);
  return {
    height: (x, z) => {
      const d = shore(x, z);
      if (d > 0.05) return -0.08 + (fbm(x * 3, z * 3, 2, 4096, s + 1) - 0.5) * 0.03;
      const land = 0.045 + (fbm(x * 2, z * 2, 3, 4096, s + 2) - 0.5) * 0.05;
      return (WATER + (land - WATER) * smoothstep(0.05, -0.15, d)) * (d < -0.15 ? rim(x, z) : 1);
    },
    water: WATER,
    detail: 'soil',
    color: (x, z, h) => {
      if (h < WATER) return PAL.seabed.clone();
      const d = shore(x, z);
      const c = mixc(PAL.grass, PAL.sage, fbm(x * 3, z * 3, 2, 4096, s + 3));
      return mixc(c, PAL.beach, smoothstep(-0.22, -0.02, d));
    },
    clutter(P, M, y) {
      const rnd = mulberry32(s * 17 + 4);
      const rm = M.solid(0x5f5c56, { rough: 0.8 });
      for (const [x, z] of scatter(rnd, 5, 0.1, 0.84, 0.12, (x, z) => shore(x, z) > -0.05))
        rock(P, rm, x, Math.max(y(x, z), -0.04), z, 0.03 + rnd() * 0.03, rnd);
      const tm = M.solid(0x5f6a40, { rough: 0.9 });
      for (const [x, z] of scatter(
        rnd,
        6,
        site ? 0.6 : 0.1,
        0.84,
        0.1,
        (x, z) => shore(x, z) < -0.2,
      ))
        tuft(P, tm, x, y(x, z), z, 1, rnd);
      if (!site) {
        // The Drowned Coast: tilted concrete pylons of something older, half under water.
        const con = M.textured('concrete', 0x8a8880, 0.4, { rough: 0.9 });
        for (const [x, z] of scatter(rnd, 2, 0.25, 0.75, 0.2, (x, z) => shore(x, z) > 0.12)) {
          P.box(con, x, -0.1, z, 0.07, 0.2 + rnd() * 0.1, 0.07, {
            rx: (rnd() - 0.5) * 0.5,
            rz: (rnd() - 0.5) * 0.5,
          });
        }
      }
    },
  };
}

function lookFor(t: TerrainId, v: number, site: boolean): Look {
  switch (t) {
    case 'flats':
      return flatsLook(v, site);
    case 'forest':
      return forestLook(v, site);
    case 'canyon':
      return canyonLook(v, site);
    case 'mountains':
      return mountainsLook(v, site);
    case 'glass':
      return glassLook(v, site);
    case 'ash':
      return ashLook(v, site);
    case 'coast':
      return coastLook(v, site);
  }
}

/** Bake one terrain tile (TILE frame). `variant` -1 is the `site` look. */
export function bakeTerrain(
  f: Foundry,
  M: EdenMats,
  t: TerrainId,
  variant: number,
  scale: number,
): HTMLCanvasElement {
  const site = variant < 0;
  const look = lookFor(t, Math.max(0, variant), site);
  const scene = new Scene();
  addPlinth(scene, M);
  const ground = new Mesh(
    groundGeometry(look, look.facets ?? 22),
    M.ground(look.detail, {
      rough: look.rough,
      metal: look.metal,
      env: look.env,
      facets: !!look.facets,
    }),
  );
  ground.receiveShadow = true;
  ground.castShadow = true;
  scene.add(ground);
  if (look.water !== undefined) {
    const w = new Mesh(
      new CircleGeometry(PR - 0.004, 6, Math.PI / 6),
      M.solid(0x465a5b, { rough: 0.22, metal: 0.05, env: 0.35 }),
    );
    w.rotation.x = -Math.PI / 2;
    w.position.y = look.water;
    scene.add(w);
  }
  if (look.clutter) {
    const P = new Parts();
    look.clutter(P, M, (x, z) => look.height(x, z));
    scene.add(P.build());
  }
  const rig = lightScene(scene, { extent: 1.4 });
  const out = renderFrame(f, scene, TILE, scale);
  rig.dispose();
  disposeGeometry(scene);
  return out;
}
