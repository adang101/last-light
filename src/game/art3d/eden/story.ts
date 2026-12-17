/**
 * Act I's story sites on the war table (M3e), in 3D: the Ember's escape pod in its furrow, the wrecked lander,
 * and the Sentinel line across a canyon mouth. The two crash sites speak the UTSC's language (blue-grey
 * panels, the Ember's orange livery, scorched ground, small warm fires); the Sentinel line the Aegis's
 * (pearl-violet pylons, teal seams and a teal light fence, one red eye: this one is watching).
 */
import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  OctahedronGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { MODEL, type StorySite } from '../../eden/art';
import type { Foundry } from '../foundry';
import type { EdenMats } from './mats';
import { renderModel, type ModelCtx } from './model';
import { HOSTILE, PRECURSOR, seam } from './features';
import { UTSC, kit, strut } from './human';

type V3 = [number, number, number];

/** Scorched ground: a dark irregular patch with a few cinders. */
function scorch(c: ModelCtx, x: number, z: number, rx: number, rz: number, ry = 0): void {
  const burnt = c.M.solid(0x1d1814, { rough: 1 });
  const ash = c.M.solid(0x3b332c, { rough: 1 });
  c.P.b.add(ash, new CylinderGeometry(1, 1, 0.004, 12), {
    p: [x, 0.003, z],
    s: [rx * 1.15, 1, rz * 1.15],
    r: [0, ry, 0],
  });
  c.P.b.add(burnt, new CylinderGeometry(1, 1, 0.005, 10), {
    p: [x, 0.005, z],
    s: [rx, 1, rz],
    r: [0, ry, 0],
  });
}

/** A small fire: an ember core and two flame cones, with a point light. */
function fire(c: ModelCtx, x: number, z: number, k = 1, light = true): void {
  const ember = c.M.glow(HOSTILE.ember, 3);
  const flame = c.M.glow(0xffc25a, 3.2);
  c.P.blob(c.M.solid(0x2a2420, { rough: 1 }), x, 0.01, z, 0.03 * k, 0.5);
  c.P.b.add(ember, new ConeGeometry(0.03 * k, 0.09 * k, 6), { p: [x, 0.05 * k, z] });
  c.P.b.add(flame, new ConeGeometry(0.016 * k, 0.07 * k, 5), {
    p: [x + 0.008, 0.05 * k, z + 0.01],
  });
  if (light) c.points.push({ color: HOSTILE.ember, intensity: 0.5 * k, pos: [x, 0.14, z + 0.08] });
}

/** A thin smoke plume: stacked translucent puffs drifting east. */
function smoke(c: ModelCtx, x: number, y: number, z: number, n = 4): void {
  for (let i = 0; i < n; i++) {
    const t = i / n;
    c.P.b.add(c.M.beam(0x6a6460, 0.22 - t * 0.12), new SphereGeometry(0.04 + t * 0.05, 8, 6), {
      p: [x + t * 0.14, y + i * 0.08, z - t * 0.04],
    });
  }
}

// --- the escape pod -------------------------------------------------------------------------------------
/**
 * The Ember's lifeboat: a stubby capsule (heat shield down, now on its side) at the end of a furrow it
 * ploughed, its hatch blown open, the orange livery band scorched, a drogue chute dragged out behind it and a
 * distress blinker on a whip mast.
 */
function escapePod(c: ModelCtx): void {
  const k = kit(c.M);
  const hull = c.M.textured('panel', 0x8a939c, 0.25, { rough: 0.55, metal: 0.45 });
  const shield = c.M.textured('scrap', 0x2e2622, 0.3, { rough: 0.9, metal: 0.2 });
  const dirt = c.M.solid(0x5e4c3a, { rough: 0.95 });
  // The furrow from the back-left to the pod, with its spoil banks.
  scorch(c, -0.18, -0.12, 0.46, 0.14, 0.45);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = -0.56 + t * 0.48 + (c.rnd() - 0.5) * 0.05;
    const z = -0.36 + t * 0.3;
    const side = i % 2 ? 1 : -1;
    c.P.blob(
      dirt,
      x + side * 0.05,
      0.006,
      z - side * 0.1,
      0.02 + c.rnd() * 0.015,
      0.45,
      0,
      c.rnd() * 6,
    );
  }
  // The capsule lies along the furrow, tipped nose-up: a lathe-free build from a cylinder and caps.
  const yaw = -0.6;
  const tilt = 0.35;
  const at = (l: number, h: number): V3 => [
    0.06 + Math.cos(yaw) * l * Math.cos(tilt),
    0.12 + l * Math.sin(tilt) + h,
    0.02 - Math.sin(yaw) * l * Math.cos(tilt),
  ];
  const rot: V3 = [0, yaw, Math.PI / 2 + tilt];
  c.P.b.add(hull, new CylinderGeometry(0.11, 0.12, 0.26, 14), { p: at(0, 0), r: rot });
  c.P.b.add(hull, new SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), {
    p: at(0.13, 0),
    r: [0, yaw, -Math.PI / 2 + tilt],
  });
  c.P.b.add(shield, new CylinderGeometry(0.13, 0.13, 0.035, 14), { p: at(-0.14, 0), r: rot });
  // The scorched livery band and the dark windows.
  c.P.b.add(k.orange, new CylinderGeometry(0.122, 0.122, 0.04, 14), { p: at(0.04, 0), r: rot });
  c.P.b.add(c.M.solid(0x3a2a22, { rough: 0.9 }), new CylinderGeometry(0.123, 0.123, 0.012, 14), {
    p: at(0.075, 0),
    r: rot,
  });
  // The open hatch: a dark hole on top and the hatch door flung back.
  c.P.b.add(k.dark, new CylinderGeometry(0.05, 0.05, 0.02, 10), {
    p: at(-0.04, 0.1),
    r: [tilt * 0.4, yaw, 0],
  });
  c.P.box(hull, ...at(-0.12, 0.13), 0.1, 0.012, 0.09, { ry: yaw, rz: 1.1 });
  c.P.b.add(k.warm, new CylinderGeometry(0.03, 0.03, 0.004, 10), {
    p: at(-0.04, 0.112),
    r: [tilt * 0.4, yaw, 0],
  });
  // Thrusters on the shoulder.
  for (const s of [-1, 1])
    c.P.b.add(k.panelDark, new CylinderGeometry(0.014, 0.02, 0.04, 6), {
      p: [at(0.1, 0)[0] + s * 0.06, at(0.1, 0)[1] + 0.06, at(0.1, 0)[2] + s * 0.07],
    });
  // The drogue chute dragged out behind: a crumpled orange-and-white canopy and its lines.
  const chute = c.M.textured('weave', 0xd8d2c4, 0.12, { rough: 0.95 });
  const chuteO = c.M.textured('weave', UTSC.orange, 0.12, { rough: 0.95 });
  for (let i = 0; i < 5; i++) {
    const a = -0.4 + i * 0.22;
    c.P.box(
      i % 2 ? chuteO : chute,
      -0.42 + Math.cos(a) * 0.12,
      0.01,
      0.2 + Math.sin(a) * 0.09,
      0.12,
      0.018,
      0.08,
      { ry: a + 0.4, rx: (c.rnd() - 0.5) * 0.4, r: 0.02 },
    );
  }
  const base = at(-0.15, 0);
  strut(c, k.steel, [base[0], base[1] - 0.06, base[2]], [-0.36, 0.02, 0.2], 0.002);
  strut(c, k.steel, [base[0], base[1] - 0.06, base[2]], [-0.42, 0.02, 0.28], 0.002);
  // The distress blinker on a whip mast stuck in the ground by the hatch.
  const mx = 0.26;
  const mz = 0.2;
  c.P.tube(k.dark, mx, 0.0, mz, 0.006, 0.36, 5);
  c.P.b.add(c.M.glow(0xff7a3a, 3.2), new SphereGeometry(0.022, 10, 6), { p: [mx, 0.38, mz] });
  c.P.b.add(c.M.beam(0xff7a3a, 0.22), new SphereGeometry(0.06, 10, 8), { p: [mx, 0.38, mz] });
  c.P.box(k.dark, mx + 0.05, 0.0, mz + 0.02, 0.06, 0.04, 0.05, { ry: 0.3 });
  // Supplies the survivors dragged out: two cases, a foil blanket.
  c.P.box(k.hazard, 0.36, 0.0, -0.02, 0.07, 0.04, 0.05, { ry: 0.5 });
  c.P.box(k.olive, 0.3, 0.0, -0.12, 0.06, 0.035, 0.05, { ry: -0.3 });
  c.P.box(c.M.solid(0xd9c27a, { rough: 0.3, metal: 0.8 }), 0.16, 0.0, 0.3, 0.14, 0.006, 0.09, {
    ry: 0.2,
  });
  smoke(c, 0.12, 0.32, -0.02, 4);
  c.points.push({ color: 0xff7a3a, intensity: 0.6, pos: [mx, 0.45, mz + 0.1] });
  c.points.push({ color: 0xfff2e0, intensity: 0.4, pos: [0, 0.5, 0.5] });
}

// --- the wrecked lander -----------------------------------------------------------------------------------
/** The lander's hull section (side profile extruded across its width), nose at +x. */
function hullPiece(front: boolean): ExtrudeGeometry {
  const s = new Shape();
  if (front) {
    s.moveTo(0, 0);
    s.lineTo(0.2, 0);
    s.lineTo(0.3, 0.05);
    s.lineTo(0.27, 0.1);
    s.lineTo(0.12, 0.14);
    s.lineTo(0.02, 0.15);
    s.lineTo(-0.02, 0.1);
    s.lineTo(0.03, 0.06);
  } else {
    s.moveTo(-0.3, 0);
    s.lineTo(0, 0);
    s.lineTo(-0.03, 0.05);
    s.lineTo(0.02, 0.1);
    s.lineTo(-0.02, 0.15);
    s.lineTo(-0.24, 0.15);
    s.lineTo(-0.32, 0.1);
  }
  s.closePath();
  const g = new ExtrudeGeometry(s, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  g.translate(0, 0, -0.1);
  return g;
}

/**
 * The crew lander: broken in two across the middle, the cockpit half nosed into the ground, the engine half
 * on its side, one wing torn off and standing up in the dirt, a landing leg in the air, debris and small
 * fires along a long scorch.
 */
function landerWreck(c: ModelCtx): void {
  const k = kit(c.M);
  const hull = c.M.textured('panel', 0x9aa4ae, 0.3, { rough: 0.55, metal: 0.4 });
  const burnt = c.M.textured('scrap', 0x5a524c, 0.3, { rough: 0.85, metal: 0.3 });
  scorch(c, -0.02, 0.02, 0.56, 0.22, -0.15);
  // The cockpit half: nose down to the front right.
  c.P.b.add(hull, hullPiece(true), { p: [0.1, 0.02, 0.04], r: [0.1, 0.35, -0.22] });
  c.P.b.add(k.glass, new SphereGeometry(0.06, 10, 6), {
    p: [0.33, 0.06, -0.04],
    s: [1.5, 0.6, 1.1],
    r: [0, 0.35, -0.3],
  });
  c.P.box(k.orange, 0.2, 0.13, 0.0, 0.18, 0.008, 0.03, { ry: 0.35, rz: -0.22 });
  // The engine half, rolled on its side to the back left, with a dead nozzle.
  c.P.b.add(burnt, hullPiece(false), { p: [-0.14, 0.09, -0.1], r: [1.2, -0.25, 0.1] });
  c.P.b.add(k.panelDark, new CylinderGeometry(0.06, 0.08, 0.1, 10), {
    p: [-0.46, 0.09, -0.06],
    r: [0, 0, Math.PI / 2],
  });
  c.P.b.add(c.M.solid(0x14110f, { rough: 1 }), new CylinderGeometry(0.055, 0.055, 0.012, 10), {
    p: [-0.52, 0.09, -0.06],
    r: [0, 0, Math.PI / 2],
  });
  // The torn wing standing in the dirt, and a landing leg sticking up.
  c.P.box(k.panelDark, -0.04, 0.0, 0.26, 0.3, 0.014, 0.12, { ry: -0.4, rx: 1.1, rz: 0.15 });
  c.P.box(k.hazard, -0.04, 0.11, 0.2, 0.06, 0.012, 0.11, { ry: -0.4, rx: 1.1, rz: 0.15 });
  strut(c, k.steel, [-0.2, 0.16, -0.02], [-0.24, 0.38, 0.04], 0.012);
  c.P.b.add(k.steel, new CylinderGeometry(0.04, 0.04, 0.012, 8), {
    p: [-0.24, 0.39, 0.04],
    r: [0.3, 0, 0.2],
  });
  // Debris: plates and a strut scatter along the scorch.
  for (let i = 0; i < 9; i++) {
    const x = -0.6 + c.rnd() * 1.2;
    const z = -0.24 + c.rnd() * 0.5;
    if (Math.abs(x) < 0.15 && Math.abs(z) < 0.15) continue;
    c.P.box(i % 3 ? hull : burnt, x, 0.0, z, 0.04 + c.rnd() * 0.05, 0.01, 0.03 + c.rnd() * 0.03, {
      ry: c.rnd() * 6,
      rz: (c.rnd() - 0.5) * 0.4,
    });
  }
  fire(c, 0.02, 0.1, 1.2);
  fire(c, -0.38, 0.12, 0.8, false);
  fire(c, 0.46, -0.16, 0.7);
  smoke(c, 0.0, 0.18, 0.06, 5);
  smoke(c, -0.4, 0.14, 0.1, 3);
  c.points.push({ color: 0xfff2e0, intensity: 0.35, pos: [0, 0.5, 0.5] });
}

// --- the Sentinel line ------------------------------------------------------------------------------------
/** A canyon wall: stacked, slightly offset slabs of red rock leaning in. */
function cliff(c: ModelCtx, x: number, side: number): void {
  const rock = c.M.textured('concrete', 0x8a6a52, 0.35, { rough: 0.95 });
  const rockDark = c.M.textured('concrete', 0x5c4638, 0.35, { rough: 0.95 });
  // A rough buttress of boulders, tallest at the back, with a cap stone leaning in.
  for (let i = 0; i < 5; i++) {
    const z = -0.34 + i * 0.17;
    const r = 0.13 - i * 0.012;
    const h = 0.42 - i * 0.07;
    c.P.b.add(i % 2 ? rock : rockDark, new CylinderGeometry(r * 0.7, r, h, 5), {
      p: [x + side * 0.02 * (i % 2), h / 2, z],
      r: [0, c.rnd() * 2, -side * 0.12],
    });
    c.P.blob(rock, x - side * 0.02, h, z, r * 0.75, 0.5, 0, c.rnd() * 6);
  }
  c.P.blob(rockDark, x - side * 0.14, 0.02, 0.34, 0.05, 0.6, 0, c.rnd() * 6);
  c.P.blob(rock, x - side * 0.16, 0.015, -0.2, 0.04, 0.6, 0, c.rnd() * 6);
}

/** One Sentinel pylon: a tall faceted blade on a hex foot, with a teal seam and a node at the top. */
function pylon(c: ModelCtx, x: number, z: number, h: number): void {
  const pearl = c.M.gloss(PRECURSOR.pearl, 0.3, 0.15, 0.7);
  const shell = c.M.gloss(PRECURSOR.shell, 0.34, 0.12, 0.5);
  c.P.b.add(shell, new CylinderGeometry(0.045, 0.055, 0.03, 6), { p: [x, 0.015, z] });
  c.P.b.add(pearl, new CylinderGeometry(0.012, 0.03, h, 4), {
    p: [x, 0.03 + h / 2, z],
    r: [0, Math.PI / 4, 0],
  });
  seam(
    c,
    c.M.glow(PRECURSOR.teal, 2.4),
    [x, 0.05, z + 0.022],
    [x, 0.03 + h * 0.85, z + 0.01],
    0.004,
  );
  c.P.b.add(c.M.glow(PRECURSOR.teal, 2.6), new OctahedronGeometry(0.018, 0), {
    p: [x, 0.04 + h, z],
  });
}

/**
 * The Sentinel line: a canyon mouth with red-rock walls on either side and, across the gap, a row of
 * Sentinel pylons joined by a two-strand teal light fence; in the middle a taller spire, ringed, with a
 * single red eye.
 */
function sentinelLine(c: ModelCtx): void {
  const pearlLight = c.M.gloss(PRECURSOR.pearlLight, 0.26, 0.2, 0.9);
  const shell = c.M.gloss(PRECURSOR.shell, 0.34, 0.12, 0.5);
  const silver = c.M.gloss(PRECURSOR.silver, 0.22, 0.6, 1.0);
  const floor = c.M.solid(0x5e4a3c, { rough: 1 });
  c.P.b.add(floor, new CylinderGeometry(0.5, 0.5, 0.006, 10), {
    p: [0, 0.003, 0],
    s: [1.1, 1, 0.7],
  });
  cliff(c, -0.62, -1);
  cliff(c, 0.62, 1);
  // The pylons and the fence between them.
  const xs = [-0.44, -0.24, 0.24, 0.44];
  const zs = [0.02, -0.02, -0.02, 0.02];
  for (let i = 0; i < xs.length; i++) pylon(c, xs[i]!, zs[i]!, 0.26 + (i % 3 === 0 ? 0 : 0.04));
  const fence = c.M.glow(PRECURSOR.teal, 1.8);
  const halo = c.M.beam(PRECURSOR.teal, 0.12);
  const posts: V3[] = [
    [-0.44, 0, 0.02],
    [-0.24, 0, -0.02],
    [-0.07, 0, 0.0],
    [0.07, 0, 0.0],
    [0.24, 0, -0.02],
    [0.44, 0, 0.02],
  ];
  for (let i = 0; i < posts.length - 1; i++) {
    if (i === 2) continue;
    const a = posts[i]!;
    const b = posts[i + 1]!;
    for (const y of [0.09, 0.18]) {
      seam(c, fence, [a[0], y, a[2]], [b[0], y, b[2]], 0.003);
      seam(c, halo, [a[0], y, a[2]], [b[0], y, b[2]], 0.012);
    }
  }
  // The spire: a stepped hex foot, a long faceted shaft with two rings and the eye.
  c.P.b.add(shell, new CylinderGeometry(0.1, 0.12, 0.04, 6), { p: [0, 0.02, 0] });
  c.P.b.add(pearlLight, new CylinderGeometry(0.07, 0.09, 0.04, 6), { p: [0, 0.06, 0] });
  c.P.b.add(pearlLight, new CylinderGeometry(0.018, 0.05, 0.62, 4), {
    p: [0, 0.39, 0],
    r: [0, Math.PI / 4, 0],
  });
  for (const [y, r] of [
    [0.36, 0.08],
    [0.52, 0.06],
  ] as const)
    c.P.b.add(silver, new TorusGeometry(r, 0.008, 6, 18), {
      p: [0, y, 0],
      r: [Math.PI / 2 - 0.25, 0, 0.1],
    });
  for (const s of [-1, 1])
    seam(c, c.M.glow(PRECURSOR.teal, 2.6), [s * 0.03, 0.1, 0.03], [s * 0.008, 0.62, 0.008], 0.004);
  c.P.b.add(c.M.glow(HOSTILE.red, 3.4), new SphereGeometry(0.022, 10, 8), { p: [0, 0.44, 0.03] });
  c.P.b.add(c.M.beam(HOSTILE.red, 0.2), new SphereGeometry(0.05, 10, 8), { p: [0, 0.44, 0.03] });
  c.P.b.add(c.M.glow(PRECURSOR.violet, 2.4), new OctahedronGeometry(0.03, 0), {
    p: [0, 0.73, 0],
    s: [1, 1.6, 1],
  });
  c.points.push({ color: PRECURSOR.teal, intensity: 0.3, pos: [0, 0.3, 0.2] });
  c.points.push({ color: HOSTILE.red, intensity: 0.3, pos: [0, 0.46, 0.2] });
}

const BUILDERS: Record<StorySite, (c: ModelCtx) => void> = {
  escape_pod: escapePod,
  lander_wreck: landerWreck,
  sentinel_line: sentinelLine,
};

export function bakeStorySite(
  f: Foundry,
  M: EdenMats,
  id: StorySite,
  scale: number,
): HTMLCanvasElement {
  return renderModel(f, M, MODEL, scale, BUILDERS[id], {
    seed: id.length * 131 + 7,
    blob: id === 'sentinel_line' ? [1.1, 0.5] : [0.9, 0.55],
    size: id === 'escape_pod' ? 1.2 : id === 'lander_wreck' ? 1.1 : 1,
  });
}
