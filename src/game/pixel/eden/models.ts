/**
 * P4: the small models on the war table (MODEL frame, 64 x 64 art px, standing on (32, 44)), sculpted with the rig
 * and seen through the table's camera: the settlement (Landfall Base prefabs, three tiers), the improvements, the
 * construction scaffold, the Wall's pieces, the Aegis and Precursor sites, and Act I's story sites. Colour language
 * as the bible's board: the UTSC in blue-grey prefab paint, concrete, olive tarps and warm windows with a blue
 * beacon; the Precursor sites pearl and violet with teal seams; the hostile Aegis structures near-black with
 * red-hot light. DOM-free and deterministic.
 */
import type { FeatureId, ImprovementId } from '../../../shared/colony/types';
import type { SettlementTier, StorySite } from '../../eden/art';
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  ASPHALT,
  CHARCOAL,
  CONCRETE,
  CRATE,
  EMBER,
  FLASH,
  GLASS,
  GRASS,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
  ORANGE,
  OUTLINE,
  PAINT,
  PEARL,
  ROCK,
  RUST,
  SOIL,
  TEAL,
  VIOLET,
  WOOD,
} from '../palette';
import type { Prim, V3 } from '../rig';
import { AF, R_TOP, SQ, edgeNormal, fillPoly, hash, planDisc, tn } from './inks';
import { box, cap, ell, place, renderModel, screenOf, strut, type RenderOpt } from './sculpt';
import { pylonModel } from './ground';
import { probeWreck } from './regions';

const M = AF.model;

// --- the UTSC kit -----------------------------------------------------------------------------------------------
/** A prefab module: panelled box, darker roof cap, a warm window strip on the front and a door. */
function prefab(
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  name: string,
  yaw = 0,
): Prim[] {
  const ps: Prim[] = [
    box([0, 0, h / 2], [w, d, h / 2], PAINT, `${name}.body`, { rim: true, bias: 1 }),
    box([0, 0, h + 0.6], [w + 0.4, d + 0.4, 0.6], CONCRETE, `${name}.roof`, {
      round: 0.2,
      rim: true,
    }),
    box([-w * 0.25, d + 0.1, h * 0.62], [w * 0.55, 0.3, 0.6], LAMP, `${name}.win`, {
      glow: 2,
      round: 0,
    }),
    box([w * 0.62, d + 0.1, h * 0.4], [w * 0.2, 0.3, h * 0.4], HULL, `${name}.door`, { round: 0 }),
  ];
  return place(ps, yaw, [x, y, 0]);
}

/** A concrete pad. */
const pad = (hx: number, hy: number, name: string, z = 0.8): Prim =>
  box([0, 0, z / 2], [hx, hy, z / 2], ASPHALT, name, { round: 0.6, rim: true });

/** A mast with a beacon light on top. */
function mast(x: number, y: number, h: number, ramp = ACCENT, name = 'mast'): Prim[] {
  return [
    strut([x, y, 0], [x, y, h], 0.5, ARMOR, `${name}.pole`),
    ell([x, y, h + 1], [1.3, 1.3, 1.3], ramp, `${name}.light`, { glow: ramp.length - 1 }),
  ];
}

function settlement(tier: SettlementTier): PixelBuffer {
  const ps: Prim[] = [pad(15, 12, 'set.pad')];
  ps.push(...prefab(-7, -5, 5, 3.4, 6.5, 'set.m1'));
  ps.push(...prefab(5, 4, 5, 3.4, 5.5, 'set.m2', Math.PI / 2));
  ps.push(ell([6, -6, 1], [4.5, 4.5, 4.5], IVORY, 'set.dome', { rim: true, bias: -1 }));
  ps.push(...mast(-12, 5, 14));
  if (tier >= 2) {
    ps.push(...prefab(-6, 7, 4.5, 3, 5, 'set.m3'));
    ps.push(...prefab(12, -3, 3.4, 4.5, 6, 'set.m4'));
    ps.push(cap([-14, -6, 3], 2.2, 2.2, CONCRETE, 'set.tank'));
    ps.push(cap([-15.5, -2, 3], 2.2, 2.2, CONCRETE, 'set.tank2'));
  }
  if (tier >= 3) {
    // a two-storey command block and a comms tower
    ps.push(...prefab(0, -1, 4, 3.4, 12, 'set.hq'));
    ps.push(strut([16, 7, 0], [16, 7, 18], 0.6, ARMOR, 'set.tower'));
    ps.push(ell([16, 7, 15], [3, 3, 1.2], ARMOR, 'set.dish', { rim: true }));
    ps.push(ell([16, 7, 19], [1.3, 1.3, 1.3], ACCENT, 'set.tlight', { glow: 4 }));
    ps.push(...prefab(-14, 9, 3.4, 2.6, 3, 'set.m5', Math.PI / 2));
  }
  return renderModel(ps, { shadow: [22, 19] });
}

// --- improvements ---------------------------------------------------------------------------------------------
function farm(): PixelBuffer {
  const under = (b: PixelBuffer): void => {
    // crop rows across a field in front of the barn
    const pts = [
      { x: M.ax - 22, y: M.ay - 2 },
      { x: M.ax + 6, y: M.ay - 10 },
      { x: M.ax + 24, y: M.ay + 3 },
      { x: M.ax - 4, y: M.ay + 13 },
    ];
    fillPoly(b, pts, (x, y) => {
      const row = Math.floor((x * 0.35 + y) / 2) % 2 === 0;
      return row ? tn(GRASS, 4 + (hash(x, y, 3) < 0.2 ? 1 : 0)) : tn(SOIL, 2);
    });
  };
  const ps: Prim[] = [
    ...prefab(-12, -8, 4.5, 3.4, 4, 'farm.barn'),
    cap([-3, -11, 4], 2.4, 3.4, CONCRETE, 'farm.silo'),
    ell([-3, -11, 8], [2.4, 2.4, 1.6], HULL, 'farm.silotop'),
    box([10, -9, 1.4], [2.4, 1.6, 1.4], CRATE, 'farm.bales', { round: 1 }),
  ];
  return renderModel(ps, { shadow: [14, 8], shadowAt: [-6, -9], under });
}

function mine(): PixelBuffer {
  const ps: Prim[] = [pad(12, 10, 'mine.pad')];
  // a headframe: four splayed legs, a deck and the winding wheel
  const top = 15;
  for (const [x, y] of [
    [-4, -3],
    [4, -3],
    [-4, 3],
    [4, 3],
  ] as const)
    ps.push(
      strut([x * 1.3, y * 1.3, 0.8], [x * 0.5, y * 0.5, top], 0.55, RUST, `mine.leg${x}${y}`),
    );
  ps.push(box([0, 0, top], [3, 2.4, 0.6], RUST, 'mine.deck'));
  ps.push(ell([0, 0, top + 3], [3, 0.8, 3], GUN, 'mine.wheel', { rim: true }));
  ps.push(strut([0, 0, top + 3], [10, 4, 3], 0.35, GUN, 'mine.cable'));
  ps.push(...prefab(10, 4, 3.6, 3, 3.4, 'mine.shed', Math.PI / 2));
  // ore heaps
  ps.push(ell([-10, 6, 0], [5, 4, 3.6], SOIL, 'mine.ore', { rim: true }));
  ps.push(ell([-13, -3, 0], [3.6, 3, 2.6], RUST, 'mine.ore2', { rim: true }));
  ps.push(box([-1, 9, 1.2], [2.6, 1.4, 1.2], HAZARD, 'mine.cart'));
  return renderModel(ps, { shadow: [16, 12] });
}

function habitat(): PixelBuffer {
  const ps: Prim[] = [
    pad(14, 11, 'hab.pad'),
    ell([-4, -2, 0.8], [8, 8, 7.5], IVORY, 'hab.dome', { rim: true, bias: -1 }),
    box([-4, 6.2, 2], [2, 1.2, 1.4], LAMP, 'hab.door', { glow: 2, round: 0 }),
    ...prefab(9, 2, 4, 3, 3.4, 'hab.mod', Math.PI / 2),
    ell([9, -7, 0.8], [3.6, 3.6, 3.4], IVORY, 'hab.pod', { rim: true, bias: -1 }),
  ];
  const over = (b: PixelBuffer): void => {
    // a ring of warm windows round the dome
    for (const a of [-0.9, -0.3, 0.3]) {
      const p = screenOf([-4 + Math.sin(a) * 7.6, -2 + Math.cos(a) * 7.6, 5]);
      b.set(p.x, p.y, tn(LAMP, 2));
      b.set(p.x + 1, p.y, tn(LAMP, 3));
    }
  };
  return renderModel(ps, { shadow: [16, 12], over });
}

/** A landing pad: a concrete hex-ish slab with a painted H, edge lights and a fuel bowser. */
function landingPad(): PixelBuffer {
  const ps: Prim[] = [
    box([0, 0, 0.9], [15, 13, 0.9], CONCRETE, 'pad.slab', { round: 1.2, rim: true }),
    box([15, -8, 1.6], [2.6, 1.4, 1.6], HAZARD, 'pad.bowser'),
  ];
  const lights: V3[] = [
    [-14, -12, 2],
    [14, -12, 2],
    [-14, 12, 2],
    [14, 12, 2],
  ];
  for (const [i, l] of lights.entries())
    ps.push(ell(l, [0.8, 0.8, 0.8], AMBER, `pad.l${i}`, { glow: 2 }));
  const over = (b: PixelBuffer): void => {
    // the H, painted flat on the slab (screen space, after the yaw it is close to square)
    const c = screenOf([0, 0, 1.8]);
    const H = ['h...h', 'h...h', 'hhhhh', 'h...h', 'h...h'];
    H.forEach((row, j) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] === 'h') {
          b.set(c.x - 4 + i * 2, c.y - 4 + j * 2, tn(HAZARD, 2));
          b.set(c.x - 3 + i * 2, c.y - 4 + j * 2, tn(HAZARD, 2));
        }
    });
    // a painted ring round it
    planRingOn(b, c.x, c.y + 1, 9, 9, tn(HAZARD, 1));
  };
  return renderModel(ps, { shadow: [17, 15], over });
}

function planRingOn(
  b: PixelBuffer,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  c: number,
): void {
  const n = Math.ceil(rx * 8);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.floor(i / 4) % 2) continue;
    const x = Math.floor(cx + Math.cos(a) * rx);
    const y = Math.floor(cy + Math.sin(a) * ry * SQ);
    if (b.get(x, y) !== 0 && b.get(x, y) !== OUTLINE) b.set(x, y, c);
  }
}

function sensorMast(): PixelBuffer {
  const h = 24;
  const ps: Prim[] = [pad(7, 6, 'sm.pad')];
  for (const [x, y] of [
    [-3, -3],
    [3, -3],
    [0, 3],
  ] as const)
    ps.push(strut([x, y, 0.8], [x * 0.25, y * 0.25, h], 0.45, ARMOR, `sm.leg${x}${y}`));
  for (const z of [7, 14])
    ps.push(box([0, 0, z], [2.2 - z * 0.06, 2.2 - z * 0.06, 0.35], ARMOR, `sm.brace${z}`));
  ps.push(ell([2, 1, h - 5], [4.4, 1.2, 4.4], IVORY, 'sm.dish', { rim: true }));
  ps.push(strut([2, 1, h - 5], [2, 4, h - 5], 0.3, ARMOR, 'sm.feed'));
  ps.push(ell([0, 0, h + 1], [1.2, 1.2, 1.2], ALERT, 'sm.light', { glow: 2 }));
  ps.push(box([-7, 4, 1.8], [2.4, 1.8, 1.8], PAINT, 'sm.hut'));
  return renderModel(ps, { shadow: [10, 8] });
}

/**
 * The Dampener Pylon (M4d): a tapered UTSC mast on a concrete footing, three dark baffle discs stacked up it with a
 * dim blue field ring under each (the hush it throws over its hex and the six round it), a blue lamp on top and a
 * squat power cell at its foot. Solid and quiet where the Sensor Mast is a lattice with a dish and a red light.
 */
function dampenerPylon(): PixelBuffer {
  const h = 25;
  const ps: Prim[] = [
    pad(8, 7, 'dp.pad'),
    box([0, 0, 2], [3.2, 3.2, 1.4], CONCRETE, 'dp.foot', { rim: true, round: 0.6 }),
    strut([0, 0, 2], [0, 0, h], 1.3, ARMOR, 'dp.mast', { rim: true }),
  ];
  for (const [i, z] of [7.5, 13.5, 19].entries()) {
    const r = 6.2 - i * 1.3;
    ps.push(ell([0, 0, z], [r, r, 0.9], GUN, `dp.baffle${i}`, { rim: true }));
    ps.push(ell([0, 0, z - 1.3], [r - 0.8, r - 0.8, 0.3], ACCENT, `dp.ring${i}`, { glow: 2 }));
  }
  ps.push(ell([0, 0, h + 1.4], [1.3, 1.3, 1.3], ACCENT, 'dp.lamp', { glow: 4 }));
  ps.push(box([-6.5, 3.5, 1.6], [2, 1.6, 1.6], PAINT, 'dp.cell', { rim: true }));
  ps.push(box([-6.5, 5.2, 2.2], [0.9, 0.2, 0.5], ACCENT, 'dp.cellLed', { glow: 2, round: 0 }));
  ps.push(strut([-5, 3, 2.4], [-1.2, 0.6, 4], 0.3, GUN, 'dp.lead'));
  return renderModel(ps, { shadow: [10, 8] });
}

function digSite(): PixelBuffer {
  const under = (b: PixelBuffer): void => {
    planDisc(b, M.ax - 2, M.ay - 1, 12, 9, (x, y, k) =>
      k > 0.78 ? tn(SOIL, 4) : k > 0.55 ? tn(SOIL, 2) : tn(SOIL, hash(x, y, 4) < 0.2 ? 1 : 0),
    );
    // a grid of survey string over the pit
    planDisc(b, M.ax - 2, M.ay - 1, 9, 6, (x, y) =>
      (x - M.ax) % 5 === 0 || (y - M.ay) % 4 === 0 ? tn(HAZARD, 1) : null,
    );
  };
  const ps: Prim[] = [
    // a tripod hoist over the pit
    strut([-9, -5, 0], [-2, -1, 14], 0.45, RUST, 'dig.t1'),
    strut([5, -5, 0], [-2, -1, 14], 0.45, RUST, 'dig.t2'),
    strut([-2, 7, 0], [-2, -1, 14], 0.45, RUST, 'dig.t3'),
    strut([-2, -1, 14], [-2, -1, 5], 0.2, GUN, 'dig.rope'),
    box([-2, -1, 4.2], [1.2, 1.2, 1], PEARL, 'dig.relic', { rim: true }),
    // a tarp shelter and crates
    box([13, -4, 3.2], [4, 3.4, 0.4], OLIVE, 'dig.tarp', { round: 0.2, rim: true }),
    strut([9.5, -1, 0], [9.5, -1, 3], 0.3, GUN, 'dig.p1'),
    strut([16.5, -1, 0], [16.5, -1, 3], 0.3, GUN, 'dig.p2'),
    box([12, 6, 1.2], [1.6, 1.4, 1.2], CRATE, 'dig.c1'),
    box([15.5, 5, 1], [1.4, 1.2, 1], CRATE, 'dig.c2'),
  ];
  return renderModel(ps, { shadow: [0, 0], under });
}

/** A sandbag course along a plan line. */
function sandbags(
  a: [number, number],
  b: [number, number],
  z: number,
  n: number,
  name: string,
): Prim[] {
  const out: Prim[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) / n / 2 + 0.2;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    out.push(
      ...place([ell([0, 0, 0], [len, 1.4, 1.1], CRATE, `${name}${i}`, { rim: true })], ang, [
        x,
        y,
        z,
      ]),
    );
  }
  return out;
}

function turretNest(): PixelBuffer {
  const ps: Prim[] = [pad(10, 9, 'tn.pad')];
  // a hexagonal sandbag ring, open at the back
  for (let k = 0; k < 6; k++) {
    if (k === 2) continue;
    const a0 = (k * Math.PI) / 3 + Math.PI / 6;
    const a1 = a0 + Math.PI / 3;
    const r = 11;
    const p0: [number, number] = [Math.cos(a0) * r, -Math.sin(a0) * r];
    const p1: [number, number] = [Math.cos(a1) * r, -Math.sin(a1) * r];
    ps.push(...sandbags(p0, p1, 1.6, 3, `tn.sb${k}a`));
    ps.push(...sandbags(p0, p1, 3.6, 2, `tn.sb${k}b`));
  }
  // pedestal, mount and twin barrels pointing to the front right
  ps.push(cap([0, 0, 3], 2.4, 2, GUN, 'tn.ped'));
  ps.push(box([0, 0, 7], [3.4, 2.6, 1.8], ARMOR, 'tn.mount', { rim: true }));
  ps.push(box([-1.4, 1.6, 7.4], [0.4, 2.2, 2], ARMOR, 'tn.shield'));
  ps.push(strut([1, 0.9, 7.6], [11, 6, 8.4], 0.55, GUN, 'tn.b1'));
  ps.push(strut([1, -0.9, 7.6], [11, 4, 8.4], 0.55, GUN, 'tn.b2'));
  ps.push(ell([-3, -2, 9.2], [0.7, 0.7, 0.7], AMBER, 'tn.lamp', { glow: 2 }));
  ps.push(box([-6, -6, 1.6], [1.6, 1.2, 1], CRATE, 'tn.ammo'));
  return renderModel(ps, { shadow: [14, 12] });
}

// --- the Wall ------------------------------------------------------------------------------------------------
const WALL_IN = 0.8;

/** Rampart on edge `d`: three jersey barriers, a sandbag parapet, steel posts at the ends (no yaw: edges are fixed). */
function wallSegmentPrims(d: number): Prim[] {
  const n = edgeNormal(d);
  const ap = ((R_TOP * Math.sqrt(3)) / 2) * WALL_IN;
  const cx = n.x * ap;
  const cy = n.y * ap;
  const tx = -n.y;
  const ty = n.x;
  const half = (R_TOP / 2) * WALL_IN;
  const ang = Math.atan2(ty, tx);
  const out: Prim[] = [];
  for (let i = -1; i <= 1; i++) {
    const x = cx + tx * i * half * 0.66;
    const y = cy + ty * i * half * 0.66;
    out.push(
      ...place(
        [
          box([0, 0, 2], [half * 0.32, 1.4, 2], CONCRETE, `wall.${d}.j${i}`, {
            rim: true,
            round: 0.8,
          }),
        ],
        ang,
        [x, y, 0],
      ),
    );
  }
  out.push(
    ...sandbags(
      [cx - tx * half * 0.95, cy - ty * half * 0.95],
      [cx + tx * half * 0.95, cy + ty * half * 0.95],
      4.6,
      4,
      `wall.${d}.sb`,
    ),
  );
  for (const s of [-1, 1])
    out.push(
      strut(
        [cx + tx * s * half, cy + ty * s * half, 0],
        [cx + tx * s * half, cy + ty * s * half, 7],
        0.5,
        ARMOR,
        `wall.${d}.post${s}`,
      ),
    );
  return out;
}

function wallCorePrims(): Prim[] {
  return [
    ...sandbags([-4, 3], [4, 3], 1.2, 3, 'wall.core.sb1'),
    ...sandbags([-4, -3], [-4, 3], 1.2, 2, 'wall.core.sb2'),
    ...sandbags([4, -3], [4, 3], 1.2, 2, 'wall.core.sb3'),
    strut([-2.5, -2, 0], [-2.5, -2, 11], 0.45, ARMOR, 'wall.core.l1'),
    strut([2.5, -2, 0], [2.5, -2, 11], 0.45, ARMOR, 'wall.core.l2'),
    strut([-2.5, 2, 0], [-2.5, 2, 11], 0.45, ARMOR, 'wall.core.l3'),
    strut([2.5, 2, 0], [2.5, 2, 11], 0.45, ARMOR, 'wall.core.l4'),
    box([0, 0, 11], [3.4, 3, 1.4], PAINT, 'wall.core.cab', { rim: true }),
    box([0, 0, 13], [4, 3.6, 0.5], HULL, 'wall.core.roof'),
    ell([0, 3.2, 11.5], [0.8, 0.6, 0.6], LAMP, 'wall.core.lamp', { glow: 3 }),
    strut([3.5, -3, 13], [3.5, -3, 19], 0.3, ARMOR, 'wall.core.flagpole'),
    box([5, -3, 18], [1.6, 0.2, 1], ACCENT, 'wall.core.flag', { round: 0 }),
  ];
}

const wallRender = (ps: Prim[]): PixelBuffer => renderModel(ps, { yaw: 0 });

export function wallSegment(d: number): PixelBuffer {
  return wallRender(wallSegmentPrims(d));
}
export function wallCore(): PixelBuffer {
  return renderModel(wallCorePrims(), { yaw: 0, shadow: [6, 5] });
}
/** The full ring: every edge but a gate gap in the front (south-east), round the watch post. */
function wallRing(): PixelBuffer {
  const ps: Prim[] = [];
  for (const d of [0, 1, 2, 3, 4]) ps.push(...wallSegmentPrims(d));
  ps.push(...wallCorePrims());
  return wallRender(ps);
}

// --- construction ----------------------------------------------------------------------------------------------
function construction(): PixelBuffer {
  const ps: Prim[] = [pad(12, 10, 'con.pad')];
  // scaffold: a 2 x 2 frame of poles and planks round a half-built module
  ps.push(box([-2, 0, 2], [5, 3.6, 2], PAINT, 'con.core', { rim: true }));
  for (const [x, y] of [
    [-8, -5],
    [4, -5],
    [-8, 5],
    [4, 5],
  ] as const)
    ps.push(strut([x, y, 0], [x, y, 10], 0.35, RUST, `con.pole${x}${y}`));
  for (const z of [4, 8]) {
    ps.push(box([-2, 5, z], [6.4, 0.6, 0.3], WOOD, `con.plank${z}`));
    ps.push(box([-8, 0, z], [0.6, 5.4, 0.3], WOOD, `con.plankb${z}`));
  }
  // a tower crane: mast, jib and counterweight
  ps.push(strut([10, -4, 0], [10, -4, 22], 0.7, HAZARD, 'con.mast'));
  ps.push(strut([4, -4, 21], [22, -4, 21], 0.5, HAZARD, 'con.jib'));
  ps.push(box([3, -4, 20.5], [1.4, 1.2, 1.2], CONCRETE, 'con.cw'));
  ps.push(strut([18, -4, 21], [18, -4, 13], 0.2, GUN, 'con.hook'));
  ps.push(box([18, -4, 12], [1.6, 1.6, 1], CRATE, 'con.load'));
  ps.push(box([-12, 8, 1.2], [1.6, 1.4, 1.2], CRATE, 'con.c1'));
  const over = (b: PixelBuffer): void => {
    // hazard tape along the front
    const a = screenOf([-14, 10, 2]);
    const c = screenOf([12, 10, 2]);
    for (let x = a.x; x <= c.x; x++) {
      const y = Math.round(a.y + ((c.y - a.y) * (x - a.x)) / Math.max(1, c.x - a.x));
      b.set(x, y, Math.floor(x / 2) % 2 ? tn(HAZARD, 2) : tn(ASPHALT, 1));
    }
  };
  return renderModel(ps, { shadow: [15, 12], over });
}

// --- the Precursor and Aegis sites ------------------------------------------------------------------------------
function relay(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 0.6], [11, 10, 2], PEARL, 'relay.base', { rim: true }),
    box([0, 0, 6], [2.6, 2.6, 6], PEARL, 'relay.p1', { rim: true, round: 1 }),
    box([0, 0, 14], [1.8, 1.8, 3.6], PEARL, 'relay.p2', { rim: true, round: 0.8 }),
    box([0, 0, 20], [1.1, 1.1, 3], PEARL, 'relay.p3', { rim: true, round: 0.5 }),
    ell([0, 0, 25], [2.2, 2.2, 2.2], TEAL, 'relay.orb', { glow: 3 }),
    ell([0, 0, 9], [5.6, 5.6, 0.6], TEAL, 'relay.ring1', { glow: 2 }),
    ell([0, 0, 17], [4, 4, 0.5], TEAL, 'relay.ring2', { glow: 2 }),
    box([0, 2.7, 6], [0.5, 0.2, 5], TEAL, 'relay.seam', { glow: 3, round: 0 }),
    // three violet vanes round the foot
    ...[0, 2.09, 4.19].flatMap((a, i) =>
      place(
        [box([6, 0, 3], [2.6, 0.7, 3], VIOLET, `relay.vane${i}`, { rim: true, round: 0.6 })],
        a,
      ),
    ),
  ];
  return renderModel(ps, { shadow: [13, 11] });
}

function dampener(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 0.6], [12, 11, 2], PEARL, 'damp.base', { rim: true }),
    ell([0, 0, 2], [8, 7, 6], PEARL, 'damp.dome', { rim: true }),
    ell([0, 0, 7.5], [9.5, 9.5, 0.7], TEAL, 'damp.ring', { glow: 2 }),
    ell([0, 0, 9], [3, 3, 2.4], VIOLET, 'damp.cap', { rim: true }),
    ell([0, 0, 11.4], [1.2, 1.2, 1.2], TEAL, 'damp.eye', { glow: 4 }),
    ...[0.5, 2.6, 4.7].flatMap((a, i) =>
      place([box([10, 0, 4], [1, 0.8, 4], VIOLET, `damp.fin${i}`, { rim: true, round: 0.5 })], a),
    ),
  ];
  return renderModel(ps, { shadow: [14, 12] });
}

function vault(): PixelBuffer {
  const ps: Prim[] = [
    box([0, 0, 1], [14, 11, 1], VIOLET, 'vault.step', { rim: true, round: 0.8 }),
    box([0, -1, 9], [10, 7, 8], PEARL, 'vault.block', { rim: true, round: 2 }),
    box([0, -1, 18], [7, 5, 1.4], PEARL, 'vault.crown', { rim: true, round: 1 }),
    // the sealed door: a teal seam frame on the front face
    box([0, 6.2, 7], [4, 0.4, 6], VIOLET, 'vault.door', { round: 0.4 }),
    box([0, 6.6, 7], [0.4, 0.3, 5.6], TEAL, 'vault.seam', { glow: 3, round: 0 }),
    box([0, 6.6, 13.2], [4.2, 0.3, 0.4], TEAL, 'vault.lintel', { glow: 3, round: 0 }),
    box([-10.2, -1, 9], [0.3, 5, 0.4], TEAL, 'vault.side', { glow: 2, round: 0 }),
  ];
  return renderModel(ps, { shadow: [16, 13] });
}

function uplink(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 0.6], [9, 8, 2], PEARL, 'up.base', { rim: true }),
    box([0, 0, 6], [2.2, 2.2, 6], PEARL, 'up.foot', { rim: true, round: 1 }),
    strut([0, 0, 10], [0, 0, 30], 1.1, PEARL, 'up.spire', { rim: true }),
    ell([0, 0, 32], [2, 2, 2], TEAL, 'up.tip', { glow: 4 }),
    ell([0, 0, 22], [4.6, 4.6, 0.5], TEAL, 'up.halo', { glow: 2 }),
    ...[0, 3.14].flatMap((a, i) =>
      place([box([4, 0, 15], [2.6, 0.4, 5], VIOLET, `up.vane${i}`, { rim: true, round: 0.4 })], a),
    ),
  ];
  return renderModel(ps, { shadow: [10, 9] });
}

function ruin(): PixelBuffer {
  const dull = { rim: true, bias: -1 } as const;
  const ps: Prim[] = [
    box([0, 0, 0.6], [13, 10, 0.6], ROCK, 'ruin.floor', { round: 0.4 }),
    box([-7, -4, 6], [2.2, 2.2, 6], PEARL, 'ruin.col1', dull),
    box([-7, -4, 12.6], [2.6, 2.6, 0.8], PEARL, 'ruin.cap1', dull),
    box([5, -5, 3.6], [2.2, 2.2, 3.6], PEARL, 'ruin.col2', dull),
    box([-1, -5, 13], [7, 1.6, 1], PEARL, 'ruin.beam', { ...dull, cut: false }),
    // a toppled block in front and rubble
    ...place([box([0, 0, 1.6], [5, 2, 1.6], PEARL, 'ruin.fallen', dull)], 0.5, [4, 5, 0]),
    ell([-8, 5, 0], [2.4, 2, 1.6], ROCK, 'ruin.rub1', { rim: true }),
    ell([10, 1, 0], [1.8, 1.6, 1.4], ROCK, 'ruin.rub2', { rim: true }),
    box([5, -3.2, 4], [0.3, 0.3, 2], TEAL, 'ruin.ember', { glow: 1, round: 0 }),
  ];
  return renderModel(ps, { shadow: [15, 11] });
}

/** Hostile: the Foundry, a near-black carapace hunched round a red-hot core, ribbed with hooked blades. */
function foundry(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 0.5], [15, 12, 2], GLASS, 'fnd.base', { rim: true }),
    ell([0, -1, 3], [10, 8, 9], CHARCOAL, 'fnd.shell', { rim: true }),
    ell([0, 5.5, 5], [4.2, 2.4, 4], EMBER, 'fnd.maw', { glow: 3 }),
    ell([0, 6.8, 5], [2.4, 1.4, 2.6], EMBER, 'fnd.core', { glow: 4 }),
    ell([0, -1, 13], [2, 2, 3], ALERT, 'fnd.stack', { glow: 2 }),
  ];
  // hooked ribs over the shell
  for (let i = 0; i < 5; i++) {
    const a = -1.1 + i * 0.55;
    ps.push(
      ...place(
        [
          strut([0, 0, 2], [0, 0, 13], 0.9, GLASS, `fnd.rib${i}`, { rim: true }),
          strut([0, 0, 13], [0, 3, 16], 0.6, GLASS, `fnd.hook${i}`, { rim: true }),
        ],
        a + Math.PI,
        [Math.sin(a) * 10, -Math.cos(a) * 8 - 1, 0],
      ),
    );
  }
  return renderModel(ps, { shadow: [17, 14] });
}

function stronghold(): PixelBuffer {
  const ps: Prim[] = [ell([0, 0, 0.5], [16, 13, 2], GLASS, 'sh.base', { rim: true })];
  // a ring of black wall plates with thorns
  for (let k = 0; k < 6; k++) {
    if (k === 4) continue;
    const a = (k * Math.PI) / 3;
    ps.push(
      ...place(
        [
          box([0, 0, 4], [4.6, 1.2, 4], CHARCOAL, `sh.wall${k}`, { rim: true, round: 0.6 }),
          strut([0, 0, 7], [0, 2, 13], 0.8, GLASS, `sh.thorn${k}`, { rim: true }),
        ],
        a + Math.PI / 2,
        [Math.cos(a) * 11, -Math.sin(a) * 9, 0],
      ),
    );
  }
  ps.push(box([0, -1, 7], [4, 4, 7], CHARCOAL, 'sh.keep', { rim: true, round: 1 }));
  ps.push(strut([0, -1, 14], [0, -1, 22], 1, GLASS, 'sh.spike', { rim: true }));
  ps.push(ell([0, 3.1, 10], [1.6, 0.6, 1.4], ALERT, 'sh.eye', { glow: 2 }));
  ps.push(box([-4.2, 3, 5], [0.3, 0.3, 3], ALERT, 'sh.seam', { glow: 1, round: 0 }));
  return renderModel(ps, { shadow: [17, 14] });
}

// --- Act I story sites ------------------------------------------------------------------------------------------
function escapePod(): PixelBuffer {
  const under = (b: PixelBuffer): void => {
    // the scorched furrow it ploughed
    fillPoly(
      b,
      [
        { x: M.ax - 26, y: M.ay - 12 },
        { x: M.ax - 20, y: M.ay - 16 },
        { x: M.ax + 2, y: M.ay - 3 },
        { x: M.ax - 4, y: M.ay + 2 },
      ],
      (x, y) => (hash(x, y, 8) < 0.3 ? tn(SOIL, 1) : tn(SOIL, 0)),
    );
  };
  // the lifeboat lies along its furrow, nose in the dirt, hatch open toward the viewer
  const ps: Prim[] = place(
    [
      strut([-6, 0, 4], [5, 0, 3.4], 4, IVORY, 'pod.hull', { rim: true }),
      ell([7.4, 0, 3.2], [2.6, 3.4, 3.2], HULL, 'pod.nose', { rim: true }),
      box([-1, 3.8, 4], [2.4, 0.5, 2.2], HULL, 'pod.hatch', { round: 0.3 }),
      box([-1, 4.2, 4], [1.8, 0.3, 1.6], LAMP, 'pod.inside', { glow: 1, round: 0 }),
      box([-6.5, 0, 4], [0.5, 3.4, 3.4], ORANGE, 'pod.band', { round: 0.4 }),
    ],
    -0.5,
    [-3, -1, 0],
  );
  ps.push(strut([-12, -8, 0], [-12, -8, 6], 0.3, ARMOR, 'pod.beacon'));
  ps.push(ell([-12, -8, 7], [1, 1, 1], ORANGE, 'pod.blink', { glow: 4 }));
  return renderModel(ps, { shadow: [12, 7], under, yaw: 0 });
}

function landerWreck(): PixelBuffer {
  const ps: Prim[] = [
    // the fore section, nose down
    ...place(
      [
        box([0, 0, 4], [7, 4, 3.4], ARMOR, 'wreck.fore', { rim: true, round: 1.4 }),
        box([5, 0, 5], [2, 3, 1.4], ACCENT, 'wreck.cockpit', { glow: 1, round: 0.6 }),
      ],
      0.3,
      [-6, -2, 0],
    ),
    // the aft section, broken off and rolled
    ...place(
      [
        box([0, 0, 3.4], [5, 4, 3.4], ARMOR, 'wreck.aft', { rim: true, round: 1.2, bias: -1 }),
        cap([-5, 0, 3.6], 2, 1.2, GUN, 'wreck.engine'),
      ],
      -0.4,
      [10, 4, 0],
    ),
    // a torn wing stuck in the ground
    ...place([box([0, 0, 3], [6, 0.6, 3], HULL, 'wreck.wing', { rim: true })], 1.1, [2, -9, 0]),
    // small fires
    ell([2, 2, 2], [1.4, 1.4, 2], FLASH, 'wreck.fire1', { glow: 2 }),
    ell([2, 2, 3.4], [0.8, 0.8, 1.2], FLASH, 'wreck.fire1b', { glow: 3 }),
    ell([13, 7, 1.6], [1, 1, 1.6], FLASH, 'wreck.fire2', { glow: 1 }),
  ];
  return renderModel(ps, { shadow: [19, 11], yaw: 0 });
}

function sentinelLine(): PixelBuffer {
  const ps: Prim[] = [];
  const xs = [-18, -9, 9, 18];
  for (const [i, x] of xs.entries()) {
    const y = i % 2 ? 2 : -1;
    ps.push(box([x, y, 5], [1.6, 1.6, 5], PEARL, `sent.py${i}`, { rim: true, round: 0.8 }));
    ps.push(box([x, y, 11], [1, 1, 1.4], VIOLET, `sent.cap${i}`, { rim: true }));
    ps.push(ell([x, y, 12.8], [0.8, 0.8, 0.8], TEAL, `sent.l${i}`, { glow: 3 }));
  }
  // the light fence between them
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i] as number;
    const b = xs[i + 1] as number;
    const ya = i % 2 ? 2 : -1;
    const yb = (i + 1) % 2 ? 2 : -1;
    if (a < 0 && b > 0) continue;
    for (const z of [3, 6, 9])
      ps.push(strut([a, ya, z], [b, yb, z], 0.3, TEAL, `sent.f${i}${z}`, { glow: 2 }));
  }
  // the spire in the middle, its red eye
  ps.push(box([0, -2, 9], [2.4, 2.4, 9], PEARL, 'sent.spire', { rim: true, round: 1 }));
  ps.push(strut([0, -2, 18], [0, -2, 25], 1, PEARL, 'sent.tip', { rim: true }));
  ps.push(ell([0, 0.6, 14], [1.4, 0.6, 1.4], ALERT, 'sent.eye', { glow: 2 }));
  for (const s of [-1, 1])
    for (const z of [3, 6, 9])
      ps.push(
        strut([s * 2.4, -2, z], [s * 9, s < 0 ? -1 : 2, z], 0.3, TEAL, `sent.c${s}${z}`, {
          glow: 2,
        }),
      );
  return renderModel(ps, { shadow: [21, 6], yaw: 0 });
}

// --- the dispatch ------------------------------------------------------------------------------------------------
const FEATURES: Readonly<Record<FeatureId, () => PixelBuffer>> = {
  relay,
  dampener,
  vault,
  uplink,
  ruin,
  foundry,
  stronghold,
  // M4e: the Aegis pylon (./ground)
  pylon: pylonModel,
  // M4f: the Pale whisper probe's wreck (./regions)
  probe: probeWreck,
};

const IMPROVEMENTS: Readonly<Record<Exclude<ImprovementId, 'road'>, () => PixelBuffer>> = {
  farm,
  mine,
  habitat,
  landing_pad: landingPad,
  sensor_mast: sensorMast,
  dig_site: digSite,
  turret_nest: turretNest,
  wall: wallRing,
  dampener_pylon: dampenerPylon,
};

const STORY: Readonly<Record<StorySite, () => PixelBuffer>> = {
  escape_pod: escapePod,
  lander_wreck: landerWreck,
  sentinel_line: sentinelLine,
};

export const featureModel = (f: FeatureId): PixelBuffer => FEATURES[f]();
export const improvementModel = (i: Exclude<ImprovementId, 'road'>): PixelBuffer =>
  IMPROVEMENTS[i]();
export const settlementModel = (t: SettlementTier): PixelBuffer => settlement(t);
export const constructionModel = (): PixelBuffer => construction();
export const storyModel = (s: StorySite): PixelBuffer => STORY[s]();
export type { RenderOpt };
