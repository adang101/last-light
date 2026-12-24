/**
 * Eden's features. The Precursor sites the Aegis holds (power relay, sensor dampener, fabrication vault,
 * uplink) are angular, monolithic pearl-violet shells with teal light seams: elegant and alien, nothing like
 * the UTSC's boxy steel. The ruin is the same language, dead and weathered. The Aegis structures the player
 * must destroy (Foundry, stronghold) are hostile: near-black carapace, blades and spikes, and red-hot light.
 */
import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  OctahedronGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  type Material,
} from 'three';
import type { FeatureId } from '../../../shared/colony/types';
import { MODEL } from '../../eden/art';
import type { Foundry } from '../foundry';
import type { EdenMats } from './mats';
import { renderModel, type ModelCtx } from './model';

export const PRECURSOR = {
  pearl: 0x9a84b4,
  pearlLight: 0xc4b6d2,
  shell: 0x4a3a60,
  silver: 0xbab6cc,
  teal: 0x2fe0cc,
  violet: 0xa86cff,
  stone: 0x8e8994,
  stoneDark: 0x5d5868,
};
export const HOSTILE = {
  carapace: 0x241f2c,
  plate: 0x3d3349,
  edge: 0x5a4a66,
  red: 0xff4636,
  ember: 0xff7a3a,
};

type V3 = [number, number, number];

/** A square frustum (a tapering monolith) with its base centre at p, tilted by (rx, rz) and turned by ry. */
function monolith(
  c: ModelCtx,
  m: Material,
  p: V3,
  rb: number,
  rt: number,
  h: number,
  r: V3 = [0, 0, 0],
) {
  c.P.b.add(m, new CylinderGeometry(rt, rb, h, 4), {
    p: [
      p[0] - Math.sin(r[2]) * h * 0.5,
      p[1] + (h / 2) * Math.cos(r[0]) * Math.cos(r[2]),
      p[2] + Math.sin(r[0]) * h * 0.5,
    ],
    r: [r[0], r[1] + Math.PI / 4, r[2]],
  });
}

function hexSlab(
  c: ModelCtx,
  m: Material,
  y0: number,
  rb: number,
  rt: number,
  h: number,
  x = 0,
  z = 0,
) {
  c.P.b.add(m, new CylinderGeometry(rt, rb, h, 6), { p: [x, y0 + h / 2, z] });
}

/** A thin glowing seam: a box from a to b. */
export function seam(c: ModelCtx, m: Material, a: V3, b: V3, t = 0.012) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.acos(Math.max(-1, Math.min(1, dy / len)));
  c.P.b.add(m, new CylinderGeometry(t, t, len, 4), {
    p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    r: [pitch, yaw, 0],
  });
}

function mats(M: EdenMats) {
  return {
    pearl: M.gloss(PRECURSOR.pearl, 0.34, 0.08, 0.5),
    pearlLight: M.gloss(PRECURSOR.pearlLight, 0.3, 0.08, 0.5),
    shell: M.gloss(PRECURSOR.shell, 0.36, 0.1, 0.45),
    silver: M.gloss(PRECURSOR.silver, 0.25, 0.7, 0.9),
    teal: M.glow(PRECURSOR.teal, 2.4),
    tealDim: M.glow(PRECURSOR.teal, 1.1),
    violet: M.glow(PRECURSOR.violet, 2),
  };
}

function relay(c: ModelCtx): void {
  const m = mats(c.M);
  hexSlab(c, m.shell, 0, 0.46, 0.42, 0.06);
  hexSlab(c, m.pearl, 0.06, 0.34, 0.3, 0.05);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * 0.25;
    const z = Math.sin(a) * 0.25;
    // Lean each pylon in towards the crystal.
    monolith(c, m.pearl, [x, 0.1, z], 0.075, 0.018, 0.68, [
      -Math.sin(a) * 0.2,
      -a,
      Math.cos(a) * 0.2,
    ]);
    seam(c, m.teal, [x * 1.22, 0.14, z * 1.22], [x * 0.55, 0.7, z * 0.55], 0.008);
  }
  // The floating crystal and its light column.
  c.P.b.add(m.silver, new OctahedronGeometry(0.075, 0), { p: [0, 0.86, 0], s: [1, 1.7, 1] });
  c.P.b.add(m.teal, new OctahedronGeometry(0.05, 0), { p: [0, 0.86, 0], s: [1.2, 2.1, 1.2] });
  c.P.b.add(c.M.beam(PRECURSOR.teal, 0.16), new CylinderGeometry(0.03, 0.07, 0.72, 8), {
    p: [0, 0.47, 0],
  });
  hexSlab(c, m.teal, 0.11, 0.1, 0.1, 0.008);
  c.points.push({ color: PRECURSOR.teal, intensity: 1.2, pos: [0, 0.8, 0.1] });
}

function dampener(c: ModelCtx): void {
  const m = mats(c.M);
  hexSlab(c, m.shell, 0, 0.52, 0.48, 0.05);
  c.P.b.add(m.teal, new TorusGeometry(0.4, 0.008, 4, 6), {
    p: [0, 0.052, 0],
    r: [Math.PI / 2, 0, Math.PI / 6],
  });
  // Six inward-leaning fins hold the field.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 0.37;
    const z = Math.sin(a) * 0.37;
    c.P.box(m.pearl, x, 0.04, z, 0.05, 0.24, 0.12, { ry: -a, rz: 0, rx: 0 });
    c.P.b.add(m.pearlLight, new ConeGeometry(0.035, 0.12, 4), {
      p: [x * 0.92, 0.34, z * 0.92],
      r: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5],
    });
  }
  // The squat core with its violet crown.
  c.P.b.add(m.pearlLight, new CylinderGeometry(0.06, 0.13, 0.3, 6), { p: [0, 0.2, 0] });
  c.P.b.add(m.violet, new TorusGeometry(0.075, 0.012, 4, 6), {
    p: [0, 0.36, 0],
    r: [Math.PI / 2, 0, 0],
  });
  c.P.b.add(m.silver, new OctahedronGeometry(0.05, 0), { p: [0, 0.44, 0] });
  // The dampening field: a faint violet dome.
  c.P.b.add(
    c.M.glass(0x7c5cc8, 0.16),
    new SphereGeometry(0.47, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    {
      p: [0, 0.04, 0],
      s: [1, 0.78, 1],
    },
  );
  c.points.push({ color: PRECURSOR.violet, intensity: 1.0, pos: [0, 0.5, 0.2] });
}

function vault(c: ModelCtx): void {
  const m = mats(c.M);
  // Stepped, monolithic block.
  c.P.box(m.shell, 0, 0, 0, 0.72, 0.1, 0.56, { r: 0.02 });
  c.P.box(m.pearl, 0, 0.1, -0.02, 0.56, 0.16, 0.44, { r: 0.025 });
  c.P.box(m.pearlLight, 0, 0.26, -0.04, 0.4, 0.16, 0.32, { r: 0.025 });
  c.P.box(m.shell, 0, 0.42, -0.05, 0.24, 0.06, 0.2, { r: 0.02 });
  // A sealed door on the front face, framed in light.
  const zf = 0.18;
  c.P.box(m.shell, 0, 0.1, zf, 0.16, 0.24, 0.012);
  seam(c, m.teal, [-0.09, 0.1, zf + 0.008], [-0.09, 0.35, zf + 0.008], 0.007);
  seam(c, m.teal, [0.09, 0.1, zf + 0.008], [0.09, 0.35, zf + 0.008], 0.007);
  seam(c, m.teal, [-0.09, 0.35, zf + 0.008], [0.09, 0.35, zf + 0.008], 0.007);
  seam(c, m.tealDim, [0, 0.1, zf + 0.008], [0, 0.33, zf + 0.008], 0.004);
  // Glyph bands along the tiers.
  for (const [y, w, z] of [
    [0.205, 0.56, 0.2],
    [0.36, 0.4, 0.12],
  ] as const) {
    seam(c, m.tealDim, [-w / 2 + 0.03, y, z], [-0.12, y, z], 0.005);
    seam(c, m.tealDim, [0.12, y, z], [w / 2 - 0.03, y, z], 0.005);
  }
  // The floating keystone.
  c.P.box(m.silver, 0, 0.58, -0.05, 0.1, 0.1, 0.1, { rx: 0.6, ry: 0.78, r: 0.01 });
  c.P.b.add(c.M.beam(PRECURSOR.teal, 0.12), new CylinderGeometry(0.04, 0.06, 0.1, 6), {
    p: [0, 0.51, -0.05],
  });
  c.points.push({ color: PRECURSOR.teal, intensity: 0.8, pos: [0, 0.3, 0.45] });
}

function uplink(c: ModelCtx): void {
  const m = mats(c.M);
  hexSlab(c, m.shell, 0, 0.34, 0.3, 0.07);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    monolith(c, m.pearl, [Math.cos(a) * 0.17, 0.06, Math.sin(a) * 0.17], 0.06, 0.012, 0.3, [
      -Math.sin(a) * 0.35,
      -a,
      Math.cos(a) * 0.35,
    ]);
  }
  monolith(c, m.pearlLight, [0, 0.06, 0], 0.085, 0.006, 1.2);
  seam(c, m.teal, [0, 0.1, 0.05], [0, 1.05, 0.006], 0.006);
  for (const [y, r] of [
    [0.48, 0.2],
    [0.8, 0.13],
  ] as const) {
    c.P.b.add(m.silver, new TorusGeometry(r, 0.016, 4, 6), {
      p: [0, y, 0],
      r: [Math.PI / 2 + 0.18, 0, 0.1],
    });
    c.P.b.add(m.teal, new TorusGeometry(r - 0.02, 0.005, 4, 6), {
      p: [0, y, 0],
      r: [Math.PI / 2 + 0.18, 0, 0.1],
    });
  }
  // The beam to orbit (the Vigil's link).
  c.P.b.add(c.M.beam(PRECURSOR.teal, 0.18), new CylinderGeometry(0.012, 0.03, 0.6, 6), {
    p: [0, 1.5, 0],
  });
  c.points.push({ color: PRECURSOR.teal, intensity: 1.0, pos: [0, 0.9, 0.2] });
}

function ruin(c: ModelCtx): void {
  const stone = c.M.solid(PRECURSOR.stone, { rough: 0.8 });
  const dark = c.M.solid(PRECURSOR.stoneDark, { rough: 0.85 });
  const moss = c.M.solid(0x5b6440, { rough: 0.95 });
  hexSlab(c, dark, -0.02, 0.4, 0.38, 0.05);
  // A toppled pylon in two pieces, and the broken stump it fell from.
  monolith(c, stone, [-0.22, 0.03, -0.12], 0.08, 0.06, 0.24);
  c.P.b.add(stone, new CylinderGeometry(0.035, 0.06, 0.36, 4), {
    p: [0.02, 0.06, -0.1],
    r: [0, Math.PI / 4 + 0.3, Math.PI / 2 - 0.12],
  });
  c.P.b.add(stone, new CylinderGeometry(0.02, 0.034, 0.2, 4), {
    p: [0.3, 0.035, -0.02],
    r: [0.2, Math.PI / 4 + 0.5, Math.PI / 2 + 0.1],
  });
  // Half an arch ring, sunk in the ground.
  c.P.b.add(stone, new TorusGeometry(0.22, 0.03, 4, 7, Math.PI * 0.85), {
    p: [0.08, -0.04, 0.12],
    r: [0, -0.5, 0],
  });
  // Slabs and rubble.
  for (let i = 0; i < 7; i++) {
    const a = c.rnd() * Math.PI * 2;
    const d = 0.15 + c.rnd() * 0.25;
    c.P.blob(
      i % 3 ? stone : dark,
      Math.cos(a) * d,
      0.015,
      Math.sin(a) * d * 0.8,
      0.025 + c.rnd() * 0.025,
      0.6,
      0,
      c.rnd() * 6,
    );
  }
  c.P.box(dark, -0.05, 0, 0.24, 0.16, 0.025, 0.1, { ry: 0.4, rz: 0.15 });
  c.P.blob(moss, -0.18, 0.06, -0.06, 0.05, 0.4, 0, 1);
  c.P.blob(moss, 0.2, 0.02, 0.18, 0.04, 0.4, 0, 2);
  // One dim seam still holds a little light.
  seam(c, c.M.glow(PRECURSOR.teal, 0.7), [-0.27, 0.08, -0.04], [-0.27, 0.22, -0.06], 0.005);
}

/** A curved, hooked blade (the Foundry's ribs and the stronghold's thorns) as an extruded profile. */
function blade(h: number, w: number, hook: number, depth: number): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.quadraticCurveTo(-w * 0.4, h * 0.6, hook, h);
  s.quadraticCurveTo(w * 0.2, h * 0.55, w / 2, 0);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function hostile(M: EdenMats) {
  return {
    carapace: M.gloss(HOSTILE.carapace, 0.32, 0.55, 1.0),
    plate: M.gloss(HOSTILE.plate, 0.35, 0.5, 1.0),
    edge: M.gloss(HOSTILE.edge, 0.3, 0.6, 1.1),
    red: M.glow(HOSTILE.red, 3),
    ember: M.glow(HOSTILE.ember, 2.6),
  };
}

function foundry(c: ModelCtx): void {
  const m = hostile(c.M);
  hexSlab(c, m.carapace, 0, 0.5, 0.45, 0.08);
  hexSlab(c, m.plate, 0.08, 0.4, 0.36, 0.04);
  // Spikes round the base.
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    c.P.b.add(m.edge, new ConeGeometry(0.022, 0.12, 4), {
      p: [Math.cos(a) * 0.47, 0.06, Math.sin(a) * 0.47],
      r: [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2],
    });
  }
  // The crucible: a dark core with molten slits and a red-hot mouth.
  c.P.b.add(m.plate, new CylinderGeometry(0.15, 0.2, 0.42, 6), { p: [0, 0.33, 0] });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    seam(
      c,
      m.red,
      [Math.cos(a) * 0.19, 0.16, Math.sin(a) * 0.19],
      [Math.cos(a) * 0.155, 0.48, Math.sin(a) * 0.155],
      0.01,
    );
  }
  c.P.b.add(m.ember, new CylinderGeometry(0.12, 0.12, 0.02, 6), { p: [0, 0.545, 0] });
  // Six hooked ribs arch in over the crucible like a claw.
  const rib = blade(0.72, 0.1, -0.16, 0.045);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const x = Math.cos(a) * 0.36;
    const z = Math.sin(a) * 0.36;
    c.P.b.add(k % 2 ? m.carapace : m.edge, rib, { p: [x, 0.1, z], r: [0, -a, 0] });
  }
  // Exhaust stacks venting dark smoke.
  for (const [x, z, h] of [
    [-0.26, -0.18, 0.62],
    [0.22, -0.24, 0.52],
  ] as const) {
    c.P.b.add(m.carapace, new CylinderGeometry(0.03, 0.045, h, 6), { p: [x, 0.1 + h / 2, z] });
    c.P.b.add(m.red, new CylinderGeometry(0.032, 0.032, 0.03, 6), { p: [x, 0.1 + h, z] });
    for (let i = 0; i < 3; i++) {
      c.P.b.add(c.M.glass(0x1a1618, 0.42 - i * 0.1), new SphereGeometry(0.05 + i * 0.025, 8, 6), {
        p: [x + i * 0.03, 0.2 + h + i * 0.08, z - i * 0.01],
      });
    }
  }
  c.points.push({ color: HOSTILE.red, intensity: 2.2, pos: [0, 0.6, 0.15] });
  c.points.push({ color: HOSTILE.ember, intensity: 1.0, pos: [0, 0.25, 0.45] });
}

function stronghold(c: ModelCtx): void {
  const m = hostile(c.M);
  hexSlab(c, m.carapace, 0, 0.5, 0.46, 0.06);
  // A ring of outward-leaning thorn walls.
  const thorn = blade(0.4, 0.16, 0.05, 0.05);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.2;
    const h = k % 2 ? 0.85 : 1.1;
    c.P.b.add(k % 3 ? m.plate : m.edge, thorn, {
      p: [Math.cos(a) * 0.4, 0.04, Math.sin(a) * 0.4],
      r: [0, -a, 0],
      s: [1, h, 1],
    });
  }
  // The keep, with a red eye band and a crown of spikes.
  c.P.b.add(m.plate, new CylinderGeometry(0.1, 0.19, 0.7, 6), { p: [0, 0.4, 0] });
  c.P.b.add(m.red, new CylinderGeometry(0.135, 0.14, 0.035, 6), { p: [0, 0.56, 0] });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    c.P.b.add(m.edge, new ConeGeometry(0.035, 0.24, 4), {
      p: [Math.cos(a) * 0.06, 0.84, Math.sin(a) * 0.06],
      r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35],
    });
  }
  c.P.b.add(m.red, new OctahedronGeometry(0.035, 0), { p: [0, 0.8, 0] });
  // Two gun pods on the ring.
  for (const a of [-0.5, Math.PI + 0.5]) {
    const x = Math.cos(a) * 0.3;
    const z = Math.sin(a) * 0.3 + 0.08;
    c.P.b.add(m.carapace, new SphereGeometry(0.06, 8, 6), { p: [x, 0.12, z], s: [1, 0.7, 1] });
    c.P.b.add(m.edge, new CylinderGeometry(0.01, 0.012, 0.14, 5), {
      p: [x, 0.14, z + 0.07],
      r: [Math.PI / 2, 0, 0],
    });
    c.P.b.add(m.red, new SphereGeometry(0.012, 6, 4), { p: [x, 0.15, z + 0.04] });
  }
  c.points.push({ color: HOSTILE.red, intensity: 1.8, pos: [0, 0.6, 0.3] });
}

const BUILDERS: Record<FeatureId, (c: ModelCtx) => void> = {
  ruin,
  relay,
  dampener,
  vault,
  uplink,
  foundry,
  stronghold,
  // M4e: an Aegis pylon stands as a relay mast until its own art lands.
  pylon: relay,
  // M4f: the probe wreck is the pixel model here too (../../eden/regionDecals); a ruin if ever asked of this module.
  probe: ruin,
};

export function bakeFeature(
  f: Foundry,
  M: EdenMats,
  id: FeatureId,
  scale: number,
): HTMLCanvasElement {
  return renderModel(f, M, MODEL, scale, BUILDERS[id], { seed: id.length * 97 + 3 });
}
