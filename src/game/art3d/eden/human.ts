/**
 * The UTSC on Eden: improvements, construction, the settlement (Landfall Base prefabs) and the shuttle, in
 * the colony's language: blue-grey prefab panels, concrete pads, olive tarps, rusted steel, faded hazard
 * ochre and warm sodium windows. A blue beacon on the settlement's mast marks the friendly side.
 */
import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  RingGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  type Material,
} from 'three';
import type { ImprovementId } from '../../../shared/colony/types';
import { PALETTE } from '../../ui/theme';
import { MODEL, SHUTTLE, type SettlementTier } from '../../eden/art';
import type { Foundry } from '../foundry';
import type { EdenMats } from './mats';
import { renderModel, type ModelCtx } from './model';
import { PRECURSOR } from './features';

export const UTSC = {
  panel: 0x7a8694,
  panelDark: 0x434c57,
  roof: 0x535c66,
  concrete: 0x8d8f8a,
  rust: 0x7d4c30,
  olive: 0x5d6746,
  hazard: 0xb98f2c,
  orange: 0xc0622c,
  warm: 0xffb35a,
  crop: 0x56633a,
  wheat: 0x7a7048,
  soil: 0x4a3c2e,
};

type V3 = [number, number, number];

function kit(M: EdenMats) {
  return {
    panel: M.textured('panel', UTSC.panel, 0.25, { rough: 0.6, metal: 0.4 }),
    panelDark: M.textured('panel', UTSC.panelDark, 0.25, { rough: 0.65, metal: 0.4 }),
    roof: M.textured('steel', UTSC.roof, 0.3, { rough: 0.55, metal: 0.5 }),
    concrete: M.textured('concrete', UTSC.concrete, 0.35, { rough: 0.92 }),
    steel: M.solid(0x8b96a1, { rough: 0.45, metal: 0.7 }),
    dark: M.solid(0x2a3038, { rough: 0.6, metal: 0.4 }),
    rust: M.textured('scrap', UTSC.rust, 0.3, { rough: 0.85, metal: 0.3 }),
    olive: M.textured('weave', UTSC.olive, 0.15, { rough: 0.95 }),
    hazard: M.textured('hazard', UTSC.hazard, 0.12, { rough: 0.7 }),
    orange: M.solid(UTSC.orange, { rough: 0.6 }),
    warm: M.glow(UTSC.warm, 2.6),
    beacon: M.glow(PALETTE.squad, 3),
    red: M.glow(0xff4a3a, 3),
    glass: M.glass(0x2a3a48, 0.7),
  };
}
type Kit = ReturnType<typeof kit>;

/** A prefab module: a panelled box with a darker roof cap, a warm window strip and a door on the front. */
function module(
  c: ModelCtx,
  k: Kit,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
) {
  const { P } = c;
  P.box(k.panel, x, 0.01, z, w, h, d, { ry, r: 0.008 });
  P.box(k.roof, x, 0.01 + h, z, w + 0.012, 0.018, d + 0.012, { ry, r: 0.004 });
  // Window strip and door on the face towards the camera (+z before turning).
  const cs = Math.cos(ry);
  const sn = Math.sin(ry);
  const at = (lx: number, lz: number): [number, number] => [
    x + lx * cs + lz * sn,
    z - lx * sn + lz * cs,
  ];
  const [wx, wz] = at(w * 0.12, d / 2 + 0.002);
  P.box(k.warm, wx, h * 0.55, wz, w * 0.45, h * 0.16, 0.006, { ry });
  const [dx, dz] = at(-w * 0.32, d / 2 + 0.002);
  P.box(k.dark, dx, 0.01, dz, w * 0.16, h * 0.7, 0.008, { ry });
}

function tank(c: ModelCtx, m: Material, x: number, z: number, r: number, h: number) {
  c.P.tube(m, x, 0.01, z, r, h, 10);
  c.P.b.add(m, new SphereGeometry(r, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), {
    p: [x, 0.01 + h, z],
  });
}

function lamp(c: ModelCtx, k: Kit, x: number, z: number, h = 0.2) {
  c.P.tube(k.dark, x, 0.01, z, 0.006, h, 5);
  c.P.box(k.warm, x + 0.012, h, z, 0.028, 0.012, 0.014);
}

/** A thin strut from a to b. */
function strut(c: ModelCtx, m: Material, a: V3, b: V3, t = 0.006) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  c.P.b.add(m, new CylinderGeometry(t, t, len, 4), {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    r: [Math.acos(Math.max(-1, Math.min(1, dy / len))), Math.atan2(dx, dz), 0],
  });
}

function crates(c: ModelCtx, k: Kit, x: number, z: number) {
  c.P.box(k.olive, x, 0.01, z, 0.06, 0.05, 0.05, { ry: 0.3 });
  c.P.box(k.rust, x + 0.06, 0.01, z + 0.02, 0.05, 0.04, 0.05, { ry: -0.2 });
  c.P.box(k.olive, x + 0.02, 0.06, z + 0.005, 0.045, 0.04, 0.04, { ry: 0.1 });
}

// --- improvements ---------------------------------------------------------------------------------------
function farm(c: ModelCtx): void {
  const k = kit(c.M);
  const soil = c.M.solid(UTSC.soil, { rough: 0.95 });
  const crop = c.M.solid(UTSC.crop, { rough: 0.9 });
  const wheat = c.M.solid(UTSC.wheat, { rough: 0.9 });
  c.P.box(soil, 0, 0, 0, 0.92, 0.02, 0.66, { r: 0.005 });
  for (let i = 0; i < 13; i++) {
    const z = -0.28 + i * 0.047;
    const half = i < 6;
    c.P.box(half ? wheat : crop, 0.02, 0.016, z, 0.82, 0.022, 0.028, { r: 0.01 });
  }
  // The irrigation boom on wheeled A-frames.
  for (const x of [-0.36, -0.06, 0.24]) {
    strut(c, k.steel, [x - 0.03, 0.02, 0.02], [x, 0.13, 0.02]);
    strut(c, k.steel, [x + 0.03, 0.02, 0.02], [x, 0.13, 0.02]);
    c.P.b.add(k.dark, new TorusGeometry(0.018, 0.006, 4, 8), {
      p: [x, 0.03, 0.02],
      r: [0, Math.PI / 2, 0],
    });
  }
  c.P.pipeX(k.steel, -0.06, 0.135, 0.02, 0.009, 0.66);
  // A shed and a water tank at the field's corner.
  module(c, k, 0.36, -0.36, 0.16, 0.1, 0.12, -0.2);
  tank(c, k.panelDark, 0.44, -0.16, 0.05, 0.14);
  lamp(c, k, 0.27, -0.24, 0.18);
  c.points.push({ color: UTSC.warm, intensity: 0.5, pos: [0.36, 0.2, -0.2] });
}

function mine(c: ModelCtx): void {
  const k = kit(c.M);
  const ore = c.M.solid(0x6e5040, { rough: 0.95 });
  const ore2 = c.M.solid(0x6e665c, { rough: 0.95 });
  c.P.box(k.concrete, -0.02, 0, -0.04, 0.56, 0.02, 0.42, { r: 0.005 });
  // The headframe: four legs to a sheave wheel.
  const top: V3 = [-0.1, 0.62, -0.1];
  for (const [x, z] of [
    [-0.22, -0.22],
    [0.02, -0.22],
    [-0.22, 0.02],
    [0.02, 0.02],
  ] as const) {
    strut(
      c,
      k.rust,
      [x, 0.02, z],
      [top[0] + (x + 0.1) * 0.2, top[1], top[2] + (z + 0.1) * 0.2],
      0.012,
    );
  }
  for (const y of [0.2, 0.38]) {
    const s = 1 - y / 0.62;
    const a = 0.12 * s + 0.024;
    strut(c, k.rust, [-0.1 - a, y, -0.1 - a], [-0.1 + a, y, -0.1 - a], 0.006);
    strut(c, k.rust, [-0.1 - a, y, -0.1 + a], [-0.1 + a, y, -0.1 + a], 0.006);
    strut(c, k.rust, [-0.1 - a, y, -0.1 - a], [-0.1 - a, y, -0.1 + a], 0.006);
    strut(c, k.rust, [-0.1 + a, y, -0.1 - a], [-0.1 + a, y, -0.1 + a], 0.006);
  }
  c.P.b.add(k.steel, new TorusGeometry(0.07, 0.012, 5, 14), {
    p: [-0.1, 0.64, -0.08],
    r: [0, 0, 0],
  });
  c.P.box(k.dark, -0.1, 0.6, -0.1, 0.1, 0.04, 0.06);
  // Hoist house and its cable.
  module(c, k, 0.2, -0.22, 0.18, 0.12, 0.14);
  strut(c, k.dark, [-0.08, 0.66, -0.08], [0.14, 0.12, -0.2], 0.003);
  // Ore piles, a conveyor and a cart.
  c.P.b.add(ore, new ConeGeometry(0.11, 0.12, 7), { p: [0.2, 0.07, 0.14] });
  c.P.b.add(ore2, new ConeGeometry(0.08, 0.08, 7), { p: [0.32, 0.05, 0.02] });
  c.P.box(k.dark, 0.02, 0.06, 0.08, 0.3, 0.02, 0.05, { rz: 0.35, ry: -0.2 });
  c.P.box(k.rust, -0.3, 0.02, 0.18, 0.1, 0.05, 0.06, { ry: 0.3 });
  lamp(c, k, 0.06, 0.22, 0.22);
  c.points.push({ color: UTSC.warm, intensity: 0.7, pos: [0.06, 0.3, 0.3] });
}

function habitat(c: ModelCtx): void {
  const k = kit(c.M);
  c.P.box(k.concrete, 0, 0, 0, 0.66, 0.02, 0.5, { r: 0.005 });
  // Three ribbed pods round a dome.
  for (const [x, z, ry] of [
    [-0.18, -0.1, 0.4],
    [0.2, -0.12, -0.4],
    [0.02, 0.16, 0],
  ] as const) {
    c.P.b.add(k.panel, new CylinderGeometry(0.07, 0.07, 0.26, 10), {
      p: [x, 0.09, z],
      r: [0, ry, Math.PI / 2],
    });
    for (const t of [-0.09, 0, 0.09])
      c.P.b.add(k.panelDark, new TorusGeometry(0.072, 0.006, 4, 12), {
        p: [x + Math.cos(ry) * t, 0.09, z - Math.sin(ry) * t],
        r: [0, ry + Math.PI / 2, 0],
      });
    c.P.box(k.warm, x + Math.sin(ry) * 0.07, 0.09, z + Math.cos(ry) * 0.066, 0.12, 0.022, 0.006, {
      ry,
    });
  }
  c.P.b.add(k.concrete, new SphereGeometry(0.13, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), {
    p: [0, 0.02, -0.02],
  });
  c.P.b.add(k.warm, new TorusGeometry(0.128, 0.006, 4, 16, Math.PI * 0.6), {
    p: [0, 0.06, -0.02],
    r: [Math.PI / 2, 0, Math.PI * 0.2],
  });
  // Solar panels behind.
  for (const x of [-0.24, -0.08, 0.08]) {
    c.P.box(k.dark, x, 0.04, -0.3, 0.13, 0.006, 0.08, { rx: -0.6 });
    strut(c, k.steel, [x, 0.01, -0.28], [x, 0.05, -0.3], 0.004);
  }
  lamp(c, k, 0.3, 0.1, 0.18);
  c.points.push({ color: UTSC.warm, intensity: 0.8, pos: [0, 0.2, 0.3] });
}

function landingPad(c: ModelCtx): void {
  const k = kit(c.M);
  c.P.b.add(k.concrete, new CylinderGeometry(0.5, 0.52, 0.04, 6), {
    p: [0, 0.02, 0],
    r: [0, Math.PI / 6, 0],
  });
  const paint = c.M.solid(0x9a7c38, { rough: 0.75 });
  c.P.b.add(paint, new RingGeometry(0.24, 0.27, 6, 1, Math.PI / 6), {
    p: [0, 0.042, 0],
    r: [-Math.PI / 2, 0, 0],
  });
  c.P.b.add(paint, new RingGeometry(0.42, 0.44, 6, 1, Math.PI / 6), {
    p: [0, 0.042, 0],
    r: [-Math.PI / 2, 0, 0],
  });
  // Approach chevrons, pointing at the pad's centre.
  for (let i = 0; i < 3; i++) {
    const r = 0.06 + i * 0.05;
    for (const s of [-1, 1])
      c.P.box(paint, s * 0.028, 0.04, r, 0.06, 0.004, 0.014, { ry: s * 0.6 });
  }
  // Edge lights on the corners.
  for (let k6 = 0; k6 < 6; k6++) {
    const a = (k6 / 6) * Math.PI * 2 + Math.PI / 6;
    c.P.box(
      k6 % 2 ? k.warm : c.M.glow(0xffd27a, 2.4),
      Math.cos(a) * 0.46,
      0.04,
      Math.sin(a) * 0.46,
      0.022,
      0.014,
      0.022,
    );
  }
  // A small control hut and a fuel bowser at the back.
  module(c, k, -0.3, -0.3, 0.13, 0.1, 0.1, 0.5);
  tank(c, k.orange, 0.32, -0.28, 0.035, 0.08);
  c.points.push({ color: UTSC.warm, intensity: 0.6, pos: [0, 0.2, 0.2] });
}

function sensorMast(c: ModelCtx): void {
  const k = kit(c.M);
  c.P.box(k.concrete, 0, 0, 0, 0.3, 0.02, 0.3, { r: 0.004 });
  const H = 0.98;
  const legs: [number, number][] = [
    [-0.07, 0.05],
    [0.07, 0.05],
    [0, -0.07],
  ];
  for (const [x, z] of legs) strut(c, k.steel, [x, 0.02, z], [x * 0.25, H, z * 0.25], 0.007);
  for (let i = 1; i < 7; i++) {
    const y = (i / 7) * H;
    const s = 1 - (y / H) * 0.75;
    for (let j = 0; j < 3; j++) {
      const [ax, az] = legs[j]!;
      const [bx, bz] = legs[(j + 1) % 3]!;
      strut(c, k.steel, [ax * s, y, az * s], [bx * s, y + H / 7, bz * s], 0.003);
    }
  }
  // Dish, antennae and the red warning light.
  c.P.b.add(k.steel, new SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3.2), {
    p: [0.06, H * 0.78, 0.04],
    r: [0.9, 0.6, 0],
  });
  strut(c, k.dark, [0, H, 0], [0, H + 0.14, 0], 0.004);
  c.P.b.add(k.red, new SphereGeometry(0.014, 6, 4), { p: [0, H + 0.15, 0] });
  // Guy wires and the equipment hut.
  for (const [x, z] of [
    [-0.34, 0.1],
    [0.32, 0.16],
    [0.02, -0.38],
  ] as const) {
    strut(c, k.dark, [x, 0.01, z], [0, H * 0.7, 0], 0.0018);
    c.P.box(k.concrete, x, 0, z, 0.025, 0.015, 0.025);
  }
  module(c, k, 0.18, 0.2, 0.13, 0.09, 0.1, -0.3);
  c.points.push({ color: 0xff4a3a, intensity: 0.4, pos: [0, H + 0.1, 0.1] });
}

function digSite(c: ModelCtx): void {
  const k = kit(c.M);
  const dirt = c.M.solid(0x5e4c3a, { rough: 0.95 });
  const pit = c.M.solid(0x1c1814, { rough: 1 });
  // The excavation: a dark pit with its spoil heaped round it.
  c.P.b.add(pit, new CylinderGeometry(0.22, 0.22, 0.004, 8), { p: [0, 0.004, 0], s: [1.3, 1, 1] });
  const wall = c.M.solid(0x3a3026, { rough: 1 });
  c.P.b.add(wall, new CylinderGeometry(0.2, 0.18, 0.012, 8, 1, true), {
    p: [0, 0.008, 0],
    s: [1.3, 1, 1],
  });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + c.rnd() * 0.3;
    c.P.blob(
      dirt,
      Math.cos(a) * 0.3,
      0.02,
      Math.sin(a) * 0.25,
      0.05 + c.rnd() * 0.03,
      0.5,
      1,
      c.rnd() * 6,
    );
  }
  // What they found: a Precursor edge catching the light.
  c.P.box(c.M.gloss(PRECURSOR.pearl, 0.3, 0.35, 1.2), -0.04, 0, -0.02, 0.16, 0.05, 0.05, {
    ry: 0.4,
    rz: 0.15,
  });
  c.P.box(c.M.glow(PRECURSOR.teal, 1.4), -0.04, 0.045, 0.006, 0.1, 0.006, 0.006, {
    ry: 0.4,
    rz: 0.15,
  });
  // Scaffold walkway and a ladder over the pit.
  for (const x of [-0.24, 0.24]) {
    strut(c, k.steel, [x, 0.01, -0.12], [x, 0.18, -0.12]);
    strut(c, k.steel, [x, 0.01, 0.08], [x, 0.18, 0.08]);
  }
  c.P.box(c.M.textured('weave', 0x9a7b4f, 0.15, { rough: 0.9 }), 0, 0.18, -0.12, 0.52, 0.012, 0.06);
  strut(c, k.steel, [0.1, 0.0, 0.0], [0.16, 0.2, -0.1], 0.004);
  // A tarp lean-to, crates and work lights.
  c.P.box(k.olive, -0.28, 0.01, -0.26, 0.2, 0.004, 0.16, { rx: 0.7, ry: 0.2 });
  crates(c, k, 0.22, -0.3);
  lamp(c, k, -0.33, 0.16, 0.22);
  lamp(c, k, 0.34, 0.1, 0.2);
  c.points.push({ color: UTSC.warm, intensity: 0.8, pos: [0, 0.3, 0.3] });
}

function construction(c: ModelCtx): void {
  const k = kit(c.M);
  const crane = c.M.solid(0xa0843a, { rough: 0.65, metal: 0.2 });
  c.P.box(k.concrete, 0, 0, 0, 0.5, 0.02, 0.42, { r: 0.004 });
  // A scaffold box round an unfinished frame.
  const X = 0.17;
  const Z = 0.13;
  for (const [x, z] of [
    [-X, -Z],
    [X, -Z],
    [-X, Z],
    [X, Z],
  ] as const)
    c.P.box(k.steel, x, 0.02, z, 0.012, 0.3, 0.012);
  for (const y of [0.12, 0.24]) {
    c.P.span(k.steel, -X, X, y, y + 0.01, -Z - 0.006, -Z + 0.006);
    c.P.span(k.steel, -X, X, y, y + 0.01, Z - 0.006, Z + 0.006);
    c.P.span(k.steel, -X - 0.006, -X + 0.006, y, y + 0.01, -Z, Z);
    c.P.span(k.steel, X - 0.006, X + 0.006, y, y + 0.01, -Z, Z);
  }
  c.P.span(
    c.M.textured('weave', 0x9a7b4f, 0.15, { rough: 0.9 }),
    -X,
    X,
    0.12,
    0.13,
    Z - 0.05,
    Z + 0.02,
  );
  c.P.box(k.panelDark, 0, 0.02, -0.02, 0.24, 0.1, 0.16);
  c.P.span(k.hazard, -X - 0.01, X + 0.01, 0.06, 0.08, Z + 0.01, Z + 0.016);
  // The tower crane.
  const cx = 0.28;
  const cz = -0.22;
  c.P.box(crane, cx, 0.02, cz, 0.03, 0.72, 0.03);
  c.P.box(crane, cx - 0.16, 0.72, cz, 0.5, 0.025, 0.025);
  c.P.box(k.dark, cx + 0.1, 0.68, cz, 0.06, 0.04, 0.04);
  strut(c, k.dark, [cx - 0.32, 0.72, cz], [cx - 0.32, 0.36, cz], 0.0025);
  c.P.box(k.rust, cx - 0.32, 0.32, cz, 0.06, 0.04, 0.04);
  c.P.b.add(c.M.solid(0xff7a2a), new ConeGeometry(0.018, 0.05, 6), { p: [-0.22, 0.045, 0.2] });
  c.P.b.add(c.M.solid(0xff7a2a), new ConeGeometry(0.018, 0.05, 6), { p: [-0.14, 0.045, 0.22] });
  crates(c, k, -0.3, -0.1);
  c.P.box(c.M.glow(0xffd27a, 2.4), cx + 0.1, 0.7, cz + 0.022, 0.03, 0.012, 0.004);
}

// --- settlement -----------------------------------------------------------------------------------------
function containerStack(c: ModelCtx, x: number, z: number, ry: number, n: number) {
  const tints = [UTSC.olive, UTSC.rust, 0x5a6a78];
  for (let i = 0; i < n; i++) {
    c.P.box(
      c.M.textured('steel', tints[(i + Math.abs(Math.round(x * 10))) % 3]!, 0.2, {
        rough: 0.7,
        metal: 0.4,
      }),
      x,
      0.01 + i * 0.055,
      z,
      0.17,
      0.055,
      0.07,
      {
        ry: ry + (i ? 0.08 : 0),
      },
    );
  }
}

function settlement(tier: SettlementTier) {
  return (c: ModelCtx): void => {
    const k = kit(c.M);
    const pad = c.M.textured('concrete', 0x74766f, 0.35, { rough: 0.92 });
    // The base pad: poured concrete over the landing zone.
    c.P.b.add(pad, new CylinderGeometry(0.44 + tier * 0.05, 0.46 + tier * 0.05, 0.02, 6), {
      p: [0, 0.0, 0],
      r: [0, Math.PI / 6, 0],
    });
    // Landfall's first prefabs round the command block.
    module(c, k, -0.04, -0.06, 0.24, 0.2, 0.18, 0);
    c.P.box(k.panelDark, -0.04, 0.22, -0.06, 0.12, 0.06, 0.1);
    module(c, k, -0.28, 0.06, 0.2, 0.12, 0.14, 0.35);
    module(c, k, 0.24, -0.02, 0.2, 0.12, 0.14, -0.3);
    module(c, k, 0.04, 0.22, 0.18, 0.1, 0.12, 0.05);
    containerStack(c, -0.3, -0.22, 0.4, 2);
    tank(c, k.panelDark, 0.3, 0.2, 0.04, 0.11);
    tank(c, k.panelDark, 0.36, 0.12, 0.032, 0.09);
    // The comms mast with the colony's blue beacon: the friendly marker on the table.
    const mx = 0.14;
    const mz = -0.24;
    const mh = 0.52 + tier * 0.08;
    c.P.tube(k.steel, mx, 0.02, mz, 0.011, mh, 6);
    c.P.b.add(k.steel, new SphereGeometry(0.055, 10, 5, 0, Math.PI * 2, 0, Math.PI / 3), {
      p: [mx + 0.045, mh * 0.66, mz + 0.02],
      r: [0.9, 0.5, 0],
    });
    c.P.b.add(k.beacon, new SphereGeometry(0.024, 8, 6), { p: [mx, mh + 0.03, mz] });
    c.P.b.add(c.M.beam(PALETTE.squad, 0.16), new CylinderGeometry(0.008, 0.03, 0.3, 8), {
      p: [mx, mh + 0.19, mz],
    });
    lamp(c, k, -0.4, -0.06, 0.18);
    lamp(c, k, 0.36, 0.3, 0.18);
    if (tier >= 2) {
      // A habitat dome, more prefabs and parked vehicles.
      c.P.b.add(k.concrete, new SphereGeometry(0.12, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), {
        p: [-0.36, 0.02, -0.38],
      });
      c.P.b.add(k.warm, new TorusGeometry(0.118, 0.005, 4, 16, Math.PI * 0.7), {
        p: [-0.36, 0.06, -0.38],
        r: [Math.PI / 2, 0, Math.PI * 0.15],
      });
      module(c, k, 0.42, -0.3, 0.16, 0.1, 0.12, -0.5);
      module(c, k, -0.22, 0.34, 0.18, 0.1, 0.12, 0.25);
      containerStack(c, 0.3, 0.4, -0.3, 1);
      c.P.box(k.olive, 0.46, 0.01, 0.02, 0.1, 0.05, 0.06, { ry: -0.6 });
    }
    if (tier >= 3) {
      // Barrier walls with a gate, a watchtower, a second command block.
      for (let i = 0; i < 12; i++) {
        if (i === 3 || i === 4) continue;
        const a = (i / 12) * Math.PI * 2 + 0.26;
        const r = 0.68;
        c.P.box(k.concrete, Math.cos(a) * r, 0.01, Math.sin(a) * r * 0.92, 0.2, 0.06, 0.035, {
          ry: -a + Math.PI / 2,
        });
      }
      const tx = -0.5;
      const tz = 0.18;
      for (const [dx, dz] of [
        [-0.03, -0.03],
        [0.03, -0.03],
        [-0.03, 0.03],
        [0.03, 0.03],
      ] as const)
        c.P.box(k.steel, tx + dx, 0.01, tz + dz, 0.01, 0.32, 0.01);
      c.P.box(k.panelDark, tx, 0.32, tz, 0.1, 0.06, 0.1);
      c.P.box(k.roof, tx, 0.38, tz, 0.12, 0.012, 0.12);
      c.P.box(k.warm, tx, 0.35, tz + 0.051, 0.06, 0.012, 0.004);
      module(c, k, 0.46, -0.08, 0.14, 0.18, 0.14, -0.2);
    }
    c.points.push({ color: UTSC.warm, intensity: 1.2, pos: [0, 0.3, 0.4] });
    c.points.push({ color: PALETTE.squad, intensity: 0.6, pos: [mx, mh + 0.1, mz + 0.1] });
  };
}

// --- shuttle --------------------------------------------------------------------------------------------
function shuttle(c: ModelCtx): void {
  const k = kit(c.M);
  const hover = 0.52;
  const yaw = -0.75;
  // Side profile of the hull (x along the length, nose at +x), extruded across its width.
  const s = new Shape();
  s.moveTo(-0.2, 0);
  s.lineTo(0.12, 0);
  s.lineTo(0.22, 0.03);
  s.lineTo(0.2, 0.06);
  s.lineTo(0.08, 0.09);
  s.lineTo(-0.16, 0.09);
  s.lineTo(-0.22, 0.06);
  s.closePath();
  const hull = new ExtrudeGeometry(s, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  hull.translate(0, 0, -0.06);
  c.P.b.add(k.panel, hull, { p: [0, hover, 0], r: [0, yaw, 0] });
  const at = (lx: number, ly: number, lz: number): V3 => [
    lx * Math.cos(yaw) + lz * Math.sin(yaw),
    hover + ly,
    -lx * Math.sin(yaw) + lz * Math.cos(yaw),
  ];
  // Cockpit glass, wings, an orange UTSC stripe.
  c.P.b.add(k.glass, new SphereGeometry(0.05, 10, 6), {
    p: at(0.13, 0.065, 0),
    s: [1.4, 0.6, 1],
    r: [0, yaw, 0],
  });
  c.P.box(k.panelDark, ...at(-0.06, 0.03, 0), 0.16, 0.014, 0.36, { ry: yaw });
  c.P.box(k.orange, ...at(0.0, 0.092, 0), 0.24, 0.006, 0.02, { ry: yaw });
  // Engine pods and their blue-white downward thrust.
  for (const lz of [-0.17, 0.17]) {
    const p = at(-0.08, 0.03, lz);
    c.P.b.add(k.panelDark, new CylinderGeometry(0.035, 0.04, 0.07, 10), { p });
    c.P.b.add(c.M.glow(0xbfe4ff, 3), new CylinderGeometry(0.03, 0.03, 0.006, 10), {
      p: [p[0], p[1] - 0.038, p[2]],
    });
    c.P.b.add(c.M.beam(0x9fd4ff, 0.14), new ConeGeometry(0.05, 0.22, 10, 1, true), {
      p: [p[0], p[1] - 0.15, p[2]],
      r: [Math.PI, 0, 0],
    });
  }
  c.P.b.add(k.red, new SphereGeometry(0.008, 6, 4), { p: at(-0.06, 0.03, -0.18) });
  c.P.b.add(c.M.glow(0x6aff9a, 2.5), new SphereGeometry(0.008, 6, 4), { p: at(-0.06, 0.03, 0.18) });
  c.points.push({ color: 0x9fd4ff, intensity: 0.8, pos: [0, 0.2, 0] });
}

const IMPROVEMENT_BUILDERS: Partial<Record<ImprovementId, (c: ModelCtx) => void>> = {
  farm,
  mine,
  habitat,
  landing_pad: landingPad,
  sensor_mast: sensorMast,
  dig_site: digSite,
};

export function bakeImprovement(
  f: Foundry,
  M: EdenMats,
  id: ImprovementId,
  scale: number,
): HTMLCanvasElement {
  const build = IMPROVEMENT_BUILDERS[id];
  if (!build) throw new Error(`eden art: no model for improvement ${id}`);
  return renderModel(f, M, MODEL, scale, build, { seed: id.length * 53 + 11, size: 1.25 });
}

export function bakeConstruction(f: Foundry, M: EdenMats, scale: number): HTMLCanvasElement {
  return renderModel(f, M, MODEL, scale, construction, { seed: 77, size: 1.25 });
}

export function bakeSettlement(
  f: Foundry,
  M: EdenMats,
  tier: SettlementTier,
  scale: number,
): HTMLCanvasElement {
  return renderModel(f, M, MODEL, scale, settlement(tier), {
    seed: 5 + tier,
    blob: [1 + tier * 0.12, 0.8 + tier * 0.1],
    size: 1.05 + tier * 0.07,
  });
}

export function bakeShuttle(f: Foundry, M: EdenMats, scale: number): HTMLCanvasElement {
  return renderModel(f, M, SHUTTLE, scale, shuttle, {
    seed: 9,
    blob: [0.5, 0.36],
    catcher: false,
    size: 1.45,
  });
}
