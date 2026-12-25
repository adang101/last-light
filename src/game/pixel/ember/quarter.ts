/**
 * P7: the Ember from its starboard bow quarter, above (a hero and lab view), sculpted with the rig (rig.ts) from the
 * same proportions as the side view (side.ts) and then finished as pixel art: hard light bands, seams, the outline,
 * emissive windows, keel lights, the Dawnbreaker's glow and hand-authored decals (CV-77, the Undying Flame). World: x toward the
 * bow, y to starboard, z up, in the side view's master units. Ray-marched, so it costs about a second: the lab and the
 * hero art use it, nothing paints it at load. DOM-free and deterministic.
 */
import { PixelBuffer, type Grid } from '../buffer';
import { partIds, primMaker } from '../model';
import { AMBER, EMBER, HULL, IVORY, LAMP, ORANGE, RUST, STAR, type Ramp } from '../palette';
import {
  cross,
  makeCam,
  norm,
  renderPrims,
  rotY,
  rotZ,
  type Cam,
  type Decal,
  type Prim,
  type V3,
} from '../rig';
import { hash } from '../tiles';
import { stencil, stencilWidth, tn, undyingFlame } from './marks';
import { PLATE } from './side';

const part = partIds(7000);
const P = primMaker(part);
const box = (c: V3, h: V3, ramp: Ramp, name: string, o: Partial<Prim> = {}): Prim =>
  P('box', c, h, ramp, name, { round: 1.5, ...o });

/** The quarter view's camera: yaw `yaw` off the beam toward the bow, looking down at `pitch`. */
export function quarterCam(yaw = 0.4, pitch = 0.32): Cam {
  const right: V3 = [Math.cos(yaw), -Math.sin(yaw), 0];
  const dir: V3 = [
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
  ];
  return makeCam(right, norm(cross(dir, right)));
}

/** A stencil grid from the 3 x 5 rows (for decals). */
function textGrid(s: string, c: number): { rows: string[]; key: Record<string, number> } {
  const F: Record<string, string[]> = {
    H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
    C: ['.xx', 'x..', 'x..', 'x..', '.xx'],
    V: ['x.x', 'x.x', 'x.x', 'x.x', '.x.'],
    '-': ['...', '...', 'xxx', '...', '...'],
    '7': ['xxx', '..x', '.x.', '.x.', '.x.'],
  };
  const rows = ['', '', '', '', ''];
  for (const ch of s) {
    const g = F[ch] ?? ['...', '...', '...', '...', '...'];
    for (let j = 0; j < 5; j++) rows[j] += `${g[j]}.`;
  }
  return { rows, key: { x: c } };
}

function emberPrims(): Prim[] {
  const ps: Prim[] = [];
  const G = PLATE;
  // the engine block, its fins and the drive bells
  ps.push(box([41, 0, 7], [39, 40, 55], G, 'block', { round: 5, rim: true }));
  for (let i = 0; i < 4; i++) {
    const x = 26 + i * 13;
    ps.push(box([x, 0, 66], [3, 34, 5], G, `fin${i}`, { round: 0.8, rot: rotY(0.35) }));
    ps.push(box([x, 0, -52], [3, 34, 5], G, `finb${i}`, { round: 0.8, rot: rotY(-0.35) }));
  }
  for (const [y, z] of [
    [-20, 30],
    [20, 30],
    [-20, -16],
    [20, -16],
  ] as const) {
    ps.push(
      P('cap', [-4, y, z], [11, 7, 0], G, `bell${y}${z}`, {
        rot: [
          [0, 1, 0],
          [0, 0, 1],
          [1, 0, 0],
        ],
        bias: -1,
      }),
    );
    ps.push(P('ell', [-12, y, z], [1.5, 8, 8], STAR, `glow${y}${z}`, { glow: 2 }));
  }
  for (const z of [66, -58]) ps.push(box([12, 0, z], [12, 30, 5], G, `outrig${z}`, { round: 1.5 }));
  // the hull: a core, the three terraces, the prow's jaws
  ps.push(box([208, 0, 6], [132, 30, 22], G, 'hull', { rim: true }));
  ps.push(box([143, 0, 40], [67, 27, 6], G, 't1', { rim: true }));
  ps.push(box([178, 0, 32], [102, 29, 5], G, 't2', { rim: true }));
  ps.push(box([210, 0, 25], [130, 30, 4], G, 't3', { rim: true }));
  // upper jaw: a wedge pitched down toward the tip
  ps.push(box([392, 0, 15], [58, 26, 11], G, 'jawU', { rim: true, rot: rotY(0.09), round: 2 }));
  ps.push(box([418, 0, -10], [26, 24, 6], G, 'jawL', { rim: true, bias: -1 }));
  ps.push(box([428, 0, 0], [40, 40, 4.5], G, 'gap', { cut: true, round: 0 }));
  ps.push(P('ell', [397, 0, 0], [3, 7, 4], EMBER, 'dawnbreaker', { glow: 4 }));
  // the jaws taper toward the tips: bevel cuts on both cheeks
  for (const sgn of [1, -1])
    ps.push(
      box([461, sgn * 23.9, 4], [70, 12, 40], G, `bevel${sgn}`, {
        cut: true,
        round: 0,
        rot: rotZ(-sgn * 0.2),
      }),
    );
  // the armour belt along the flank and the hull ring's dark band under the tower
  ps.push(box([208, 30.8, 18], [130, 1, 1.4], G, 'belt', { round: 0.5, rim: true }));
  ps.push(box([141, 30.5, 4], [55, 0.6, 5], HULL, 'ring', { glow: 1, round: 0 }));
  // the cryo keel
  ps.push(box([216, 0, -29], [96, 24, 13], G, 'keel', { bias: -1, round: 3 }));
  // the Kindling gallery: a dark recess along the starboard flank, eight hazard-banded cradles
  ps.push(box([277, 30.4, 3], [77, 0.6, 12], HULL, 'gallery', { glow: 0, round: 0 }));
  for (let i = 0; i < 8; i++) {
    const x = 210 + i * 19;
    ps.push(box([x, 30.9, 13], [7.5, 0.6, 1.6], ORANGE, `lintel${i}`, { glow: 3, round: 0 }));
    ps.push(box([x - 8.5, 30.9, 2], [1, 0.6, 10], PLATE, `jamb${i}`, { glow: 2, round: 0 }));
    ps.push(box([x, 30.9, -8], [7, 0.6, 0.6], PLATE, `rail${i}`, { glow: 3, round: 0 }));
  }
  ps.push(box([277, 31, -10.5], [78, 1.2, 0.8], PLATE, 'sill', { glow: 4, round: 0 }));
  // the command tower, offset to port, four decks stepping back
  const decks: [number, number, number, number][] = [
    [156, 49, 48, 5.5],
    [146, 59, 41, 4.5],
    [138, 67, 37, 4],
    [127, 78, 30, 6.5],
  ];
  decks.forEach(([x, z, hx, hz], i) =>
    ps.push(box([x, -10 + i * -1.5, z], [hx, 16 - i * 2, hz], G, `deck${i}`, { rim: true })),
  );
  ps.push(box([130, -13, 81], [22, 11.6, 1.2], LAMP, 'bridge', { glow: 2, round: 0 }));
  ps.push(P('cap', [116, -14, 92], [0.8, 8, 0], G, 'mast1'));
  ps.push(P('cap', [134, -14, 88], [0.8, 5, 0], G, 'mast2'));
  ps.push(P('ell', [122, -10, 90], [5, 5, 1.6], G, 'dish', { rot: rotY(-0.5) }));
  // dorsal turrets
  for (const [x, z] of [
    [232, 38],
    [258, 38],
    [300, 30],
    [324, 30],
  ] as const) {
    ps.push(box([x, 0, z + 2], [5, 5, 3], G, `tur${x}`, { round: 1.5, rim: true }));
    ps.push(
      P('cap', [x + 8, 0, z + 3], [0.8, 7, 0], G, `barrel${x}`, {
        rot: [
          [0, 1, 0],
          [0, 0, 1],
          [1, 0, 0],
        ],
      }),
    );
  }
  // oxide primer: a panel on the block, one under the tower
  ps.push(box([66, 40.5, 20], [8, 0.6, 12], RUST, 'primer1', { round: 0 }));
  ps.push(box([96, 30.5, -2], [10, 0.6, 7], RUST, 'primer2', { round: 0 }));
  // the drive plume: short and blue-white, out of the four bells and the outriggers
  for (const [y, z] of [
    [-20, 30],
    [20, 30],
    [-20, -16],
    [20, -16],
  ] as const) {
    ps.push(P('ell', [-24, y, z], [13, 5.5, 5.5], STAR, `plume${y}${z}`, { glow: 1 }));
    ps.push(P('ell', [-19, y, z], [7, 3.5, 3.5], IVORY, `core${y}${z}`, { glow: 3 }));
  }
  return ps;
}

/** Window rows and the keel's amber lights as tiny emissive boxes just proud of the plate. */
function lights(): Prim[] {
  const ps: Prim[] = [];
  for (let x = 92; x < 194; x += 7)
    if (hash(x, 1, 5) > 0.2)
      ps.push(
        box([x, 31, 4], [2, 0.6, 1.6], LAMP, `win${x}`, {
          glow: hash(x, 2, 5) > 0.85 ? 2 : 1,
          round: 0,
        }),
      );
  for (let x = 128; x < 304; x += 4)
    for (const z of [-24, -31])
      if (hash(x, z, 6) > 0.35)
        ps.push(box([x, 24.4, z], [0.6, 0.6, 0.6], AMBER, `keel${x}${z}`, { glow: 1, round: 0 }));
  for (let x = 120; x < 196; x += 5)
    if (hash(x, 3, 5) > 0.3)
      ps.push(box([x, 6.4, 55], [1, 0.5, 0.8], LAMP, `tw${x}`, { glow: 1, round: 0 }));
  return ps;
}

export interface EmberQuarter {
  buf: PixelBuffer;
}

/** The Ember from its starboard bow quarter at `scale` px a master unit (0.8: about 400 px across). */
export function emberQuarter(scale = 0.8): EmberQuarter {
  const cam = quarterCam();
  const prims = [...emberPrims(), ...lights()];
  const w = Math.round(560 * scale);
  const h = Math.round(330 * scale);
  const decals: Decal[] = [
    ...flankDecals(),
    { at: [366, 22, 14], n: [0, 1, 0], grid: textGrid('CV-77', tn0(IVORY, 5)) },
    { at: [166, 6, 58], n: [0, 1, 0], grid: textGrid('CV-77', tn0(IVORY, 4)) },
    { at: [124, 6, 62], n: [0, 1, 0], grid: ringGrid(11) },
  ];
  const b = renderPrims(prims, {
    w,
    h,
    ox: Math.round(w * 0.2),
    oy: Math.round(h * 0.42),
    scale,
    cam,
    steps: 260,
    decals,
  });
  wear(b);
  return { buf: b };
}

/** A string in the stencil font as a decal grid. */
function stencilGrid(s: string, c: number, k = 1): Grid {
  const w = stencilWidth(s, k);
  const b = new PixelBuffer(w, 5 * k);
  stencil(b, s, 0, 0, c, k);
  return gridOf(b);
}

/**
 * The flank's finish as screen-space decals (the flank faces the camera, so its vertical lines stay vertical):
 * plate seams, the radiator ribs on the engine block, missile hatches along the terraces, the name, the hazard bands
 * of the shuttle clamp and deck numbers on the keel.
 */
function flankDecals(): Decal[] {
  const out: Decal[] = [];
  const seam = (h: number): Grid => ({
    rows: Array.from({ length: h }, () => 'a'),
    key: { a: tn(PLATE, 2) },
  });
  // plate seams on the upper flank and the belt below it
  let x = 96;
  let k = 0;
  while (x < 380) {
    if (x < 196 || x > 360) out.push({ at: [x, 30.6, 20], n: [0, 1, 0], grid: seam(9) });
    out.push({ at: [x, 30.6, -14], n: [0, 1, 0], grid: seam(5) });
    x += 18 + Math.floor(hash(k++, 3, 61) * 16);
  }
  // radiator ribs on the engine block's starboard face
  const ribs: Grid = {
    rows: Array.from({ length: 26 }, (_, j) => (j % 13 === 12 ? '.........' : 'ab.ab.ab.')),
    key: { a: tn(PLATE, 1), b: tn(PLATE, 4) },
  };
  out.push({ at: [30, 40.5, 30], n: [0, 1, 0], grid: ribs });
  out.push({ at: [30, 40.5, -14], n: [0, 1, 0], grid: ribs });
  // missile hatches along the terraces' starboard edges (lit sills)
  for (let hx = 222; hx < 380; hx += 9) {
    const zt = hx < 280 ? 34 : 27;
    out.push({
      at: [hx, 29.6, zt],
      n: [0, 1, 0.4],
      grid: { rows: ['aa.', 'bb.'], key: { a: tn(PLATE, 1), b: tn(PLATE, 4) } },
      minFacing: 0.1,
    });
  }
  // the name, small along the flank, and keel deck numbers
  out.push({
    at: [262, 30.8, 25.5],
    n: [0, 1, 0],
    grid: stencilGrid('EMBER IN THE DARK', tn(IVORY, 4)),
  });
  for (const [kx, lab] of [
    [160, '12'],
    [216, '14'],
    [272, '16'],
  ] as const)
    out.push({ at: [kx, 24.5, -20], n: [0, 1, 0], grid: stencilGrid(lab, tn(PLATE, 4)) });
  // hazard bands on the shuttle clamp at the tower's aft foot
  out.push({
    at: [92, 12, 50],
    n: [0, 1, 0],
    grid: { rows: ['ab'.repeat(5), 'ba'.repeat(5)], key: { a: tn(ORANGE, 3), b: tn(HULL, 0) } },
    minFacing: 0.05,
  });
  return out;
}

/** Worn edges: chips in the lit rims, as on the side view. */
function wear(b: PixelBuffer): void {
  const lit = tn(PLATE, 5);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++)
      if (b.get(x, y) === lit && hash(x, y, 77) < 0.12) b.set(x, y, tn(PLATE, 3));
}

function gridOf(b: PixelBuffer): Grid {
  const key: Record<string, number> = {};
  const rows: string[] = [];
  for (let y = 0; y < b.h; y++) {
    let r = '';
    for (let x = 0; x < b.w; x++) {
      const c = b.get(x, y);
      if (!c) {
        r += '.';
        continue;
      }
      let ch = Object.keys(key).find((q) => key[q] === c);
      if (!ch) {
        ch = String.fromCharCode(65 + Object.keys(key).length);
        key[ch] = c;
      }
      r += ch;
    }
    rows.push(r);
  }
  return { rows, key };
}

/** The Undying Flame as a decal grid. */
function ringGrid(size: number): Grid {
  const b = new PixelBuffer(size + 2, size + 2);
  undyingFlame(b, 1, 1, size, { backing: tn0(PLATE, 1) });
  return gridOf(b);
}

function tn0(r: Ramp, t: number): number {
  return r[Math.max(0, Math.min(r.length - 1, t))] as number;
}
