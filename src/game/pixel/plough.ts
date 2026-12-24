/**
 * The Plough (M4g): one walking war machine drawn as the four units the rules make of it, a core and three legs
 * (src/shared/battle/plough.ts). Each part is its own sprite on its own tile, and together they read as one body:
 *
 *   plough_core          the hull, a split carapace carried a storey and a half up with nothing under it but its
 *                        share, the blade that opens the ground on the core's own tile. Closed while the legs hold.
 *   plough_core_open     two legs gone: the hull sags, the carapace stands open and the heart burns ember.
 *   plough_leg           a towering leg: a clawed foot, a long shin bowed outward, a knee fin above the hull and a
 *                        thigh that runs in to the hull. The leg always faces the core (`ploughFacing`), so the
 *                        thigh meets the hull whichever tile the leg stands on.
 *   plough_leg_damaged   at half health: the shin plates are off and the frame burns inside.
 *
 * The downed row of each kind is its wreck, which stays on the board: the snapped shin over its foot, the fallen hull.
 * Model space as in constructs.ts: x forward (for a leg: toward the core), y left, z up, the tile centre at 0.
 */
import type { Grid } from './buffer';
import type { Model } from './model';
import { EMBER, PEARL, SOIL, TEAL, VIOLET, type Ramp } from './palette';
import { blade, p, seam } from './aegis';
import type { Build, BodyPose } from './constructs';
import {
  Z_PER_PX,
  add,
  alongZ,
  mm,
  mul,
  rotX,
  rotY,
  rotZ,
  mv,
  type M3,
  type Prim,
  type V3,
} from './rig';

/** Height of the hull's middle, of an intact machine and of one down to its last leg. */
export const HULL_Z = 102;
export const HULL_SAG = 16;
/** How far in front of its foot a leg's thigh ends (it plugs into the hull a tile away, straight or diagonal). */
export const HIP_REACH = 31;
/** The hull is sculpted small and drawn up to size (its spec's scale). */
export const HULL_SCALE = 1.16;

const pulseOf = (pose: BodyPose, frame: number): number =>
  pose === 'shoot' && frame === 0 ? 4 : pose === 'aim' ? 3 : frame >= 2 ? 3 : 2;

/** A swept fin: a flat spindle that comes to a point. */
const fin = (a: V3, b: V3, w: number, t: number, name: string, up: V3): Prim =>
  p(
    'ell',
    mul(add(a, b), 0.5),
    [w, t, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2],
    PEARL,
    name,
    {
      rot: alongZ(add(b, mul(a, -1)), up),
      rim: true,
    },
  );

// --- the leg ------------------------------------------------------------------------------------------------------
function foot(out: Prim[], at: V3, spread = 1): void {
  out.push(
    p('ell', add(at, [0, 0, 5]), [7, 7, 5], PEARL, 'pl-pad', { bias: -1 }),
    ...[0.55, -0.55, Math.PI - 0.5, Math.PI + 0.5].map((a, i) => {
      const dir: V3 = [Math.cos(a), Math.sin(a), 0];
      return blade(
        add(at, add(mul(dir, 4), [0, 0, 6])),
        add(at, add(mul(dir, 14 * spread), [0, 0, 1.6])),
        2.2,
        3.2,
        PEARL,
        `pl-toe${i}`,
        [0, 0, 1],
      );
    }),
  );
}

function leg(pose: BodyPose, frame: number, hurt: boolean): Model {
  const out: Prim[] = [];
  const pulse = pulseOf(pose, frame);
  // walk: lift, swing, plant, stand
  const lift = pose === 'walk' ? ([6, 11, 3, 0][frame] as number) : 0;
  const swing = pose === 'walk' ? ([-3, 1, 3, 0][frame] as number) : 0;
  const f: V3 = [swing, 0, lift];
  const ankle: V3 = [swing - 1, 0, 15 + lift];
  const knee: V3 = [-15, 0, 96 + lift * 0.4];
  const hip: V3 = [HIP_REACH, 0, HULL_Z - 4];
  const mid = add(ankle, mul(add(knee, mul(ankle, -1)), 0.5));
  foot(out, f);
  out.push(p('ell', ankle, [5, 5.4, 5], VIOLET, 'pl-ankle'));
  // the frame inside the shin, then its plates
  out.push(blade(ankle, knee, 3.4, 4.2, VIOLET, 'pl-bone', [1, 0, 0]));
  if (!hurt) {
    out.push(
      blade(
        add(ankle, [-1.5, 0, 5]),
        add(mid, [-2.4, 0, 2]),
        3.8,
        5,
        PEARL,
        'pl-greave',
        [1, 0, 0],
      ),
      blade(add(mid, [-2, 0, -9]), add(knee, [-3, 0, -3]), 5, 8.6, PEARL, 'pl-shin', [1, 0, 0]),
      fin(add(mid, [-5, 0, -22]), add(knee, [-7, 0, 4]), 3.4, 6, 'pl-spine', [1, 0, 0]),
      seam(add(mid, [3.4, 0, 0]), add(knee, [2.4, 0, -8]), 'pl-seam', pulse, 1),
      seam(add(ankle, [-1, 6.4, 8]), add(knee, [-2, 8.4, -8]), 'pl-seamL', pulse, 0.7),
      seam(add(ankle, [-1, -6.4, 8]), add(knee, [-2, -8.4, -8]), 'pl-seamR', pulse, 0.7),
    );
  } else {
    // half the shin's plate is torn off: the frame shows, burning
    out.push(
      blade(add(ankle, [-1.5, 0, 5]), add(mid, [-3, 1, -8]), 4.2, 6, PEARL, 'pl-greave', [1, 0, 0]),
      blade(add(mid, [-2, 3, 14]), add(knee, [-3, 1, -3]), 5, 6, PEARL, 'pl-shin', [1, 0, 0]),
      p('ell', add(mid, [0, 0, 3]), [5, 6, 8.5], EMBER, 'pl-burn', { glow: frame % 2 ? 3 : 2 }),
      p('box', add(mid, [0, 0, 3]), [5.6, 2.2, 10], VIOLET, 'pl-rib', { round: 0.8 }),
      seam(add(mid, [3.4, 0, 14]), add(knee, [2.4, 0, -8]), 'pl-seam', 1, 0.8),
      blade(add(mid, [2, -6, -4]), add(mid, [8, -10, -16]), 1.2, 3, PEARL, 'pl-shard', [1, 0, 0]),
    );
  }
  // the knee and its fin, above the hull
  out.push(
    p('ell', knee, [8, 8.6, 8], VIOLET, 'pl-knee'),
    p('ell', add(knee, [-7.4, 0, 1]), [2.4, 4.6, 4.6], hurt ? EMBER : TEAL, 'pl-kneeglow', {
      glow: hurt ? 2 : pulse,
    }),
    fin(add(knee, [-1, 0, -8]), add(knee, [-17, 0, hurt ? 14 : 24]), 3.4, 6.4, 'pl-fin', [1, 0, 0]),
  );
  // the thigh, in to the hull
  const top = add(knee, [1, 0, 4]);
  out.push(
    blade(top, hip, 3.6, 5, VIOLET, 'pl-thighbone', [0, 0, 1]),
    blade(add(top, [1, 0, 3]), add(hip, [-6, 0, 5]), 3.6, 6.6, PEARL, 'pl-thigh', [0, 0, 1]),
    seam(add(top, [4, 6.4, 1]), add(hip, [-6, 6.4, 1]), 'pl-thighseam', hurt ? 1 : pulse, 0.7),
    seam(add(top, [4, -6.4, 1]), add(hip, [-6, -6.4, 1]), 'pl-thighseam2', hurt ? 1 : pulse, 0.7),
    p('ell', hip, [6.4, 7.4, 6.4], VIOLET, 'pl-hip'),
  );
  return { prims: out, decals: [] };
}

export const ploughLeg: Build = (pose, frame) => leg(pose, frame, false);
export const ploughLegDamaged: Build = (pose, frame) => leg(pose, frame, true);

/** The leg cut down: its foot still planted, the stump burning, the shin and the knee fin lying by it. */
export const ploughLegWreck: Build = () => {
  const out: Prim[] = [];
  foot(out, [0, 0, 0], 0.9);
  const stump: V3 = [-4, 0, 25];
  out.push(
    p('ell', [-1, 0, 13], [5, 5.4, 5], VIOLET, 'pl-ankle'),
    blade([-1, 0, 13], stump, 3.4, 4.2, VIOLET, 'pl-bone', [1, 0, 0]),
    blade([-3, 0, 14], [-5, 0, 23], 3.6, 5.6, PEARL, 'pl-greave', [1, 0, 0]),
    p('ell', add(stump, [0, 0, 1]), [3, 3.6, 2.2], EMBER, 'pl-burn', { glow: 3 }),
    // the shin, fallen across the tile
    blade([8, -14, 5], [-12, 17, 4.4], 4, 5.6, PEARL, 'pl-shin', [0, 0, 1]),
    blade([10, -17, 5], [4, -8, 5], 2.8, 3.4, VIOLET, 'pl-frame', [0, 0, 1]),
    p('ell', [-13, 18, 5], [5.4, 5.4, 5], VIOLET, 'pl-knee'),
    fin([-13, 20, 7], [-23, 0, 3], 2.4, 5, 'pl-fin', [0, 0, 1]),
    p('ell', [13, 8, 1], [6, 4, 2], SOIL, 'pl-clod', { bias: -1 }),
  );
  return { prims: out, decals: [] };
};

// --- the core -----------------------------------------------------------------------------------------------------
interface CoreLook {
  /** Height of the hull's middle. */
  z: number;
  tilt: M3;
  /** The carapace: 0 shut, 1 standing open. */
  open: number;
  heart: Ramp;
  heartTone: number;
  /** Seam brightness (0 dark). */
  pulse: number;
  share: boolean;
  /** Mortar: elevation direction and recoil. */
  mdir: V3;
  kick: number;
  mouth: number;
}

function core(l: CoreLook): Model {
  const out: Prim[] = [];
  const c: V3 = [0, 0, l.z / HULL_SCALE];
  const H = (v: V3): V3 => add(c, mv(l.tilt, v));
  const put = (r: M3 = rotZ(0)): M3 => mm(l.tilt, r);
  // the keel and the share it drives through the ground
  if (l.share) {
    const root = H([-4, 0, -9]);
    out.push(
      blade(root, [-1, 0, 30], 3, 3, VIOLET, 'pc-spar', [1, 0, 0]),
      blade([-4, 0, 40], [3, 0, 13], 3, 5, PEARL, 'pc-shareroot', [1, 0, 0]),
      blade([2, 0, 17], [13, 0, 1], 2.4, 6.4, PEARL, 'pc-share', [0, 0, 1]),
      seam([-1.4, 0, 60], [-1, 0, 42], 'pc-sparseam', l.pulse, 1),
      p('ell', [15, 5, 0.6], [6, 4.4, 2.6], SOIL, 'pc-clodL'),
      p('ell', [13, -6, 0.6], [5, 4, 2.2], SOIL, 'pc-clodR'),
    );
  }
  // the hull: a violet underbody in a pearl skirt
  out.push(
    p('ell', H([0, 0, -5]), [31, 27, 9.5], VIOLET, 'pc-under', { rot: l.tilt }),
    p('box', H([0, 0, 0]), [27, 25, 4.4], PEARL, 'pc-skirt', {
      rot: l.tilt,
      round: 4.2,
      rim: true,
    }),
    p('box', H([-2, 0, 0]), [18, 30, 3.6], PEARL, 'pc-skirt', {
      rot: l.tilt,
      round: 3.4,
      rim: true,
    }),
    seam(H([-20, -26, -2.6]), H([16, -26, -2.6]), 'pc-seamR', l.pulse, 0.9),
    seam(H([-20, 26, -2.6]), H([16, 26, -2.6]), 'pc-seamL', l.pulse, 0.9),
  );
  // the prow: a wide brow with one slit eye, and the harrow, five tines under it
  out.push(
    p('box', H([29, 0, 1]), [7, 14, 5], PEARL, 'pc-brow', {
      rot: put(rotY(0.22)),
      round: 2.4,
      rim: true,
    }),
    p('box', H([35.6, 0, -1.6]), [1, 11, 1.4], l.pulse ? TEAL : VIOLET, 'pc-eye', {
      rot: put(rotY(0.22)),
      round: 0.4,
      glow: l.pulse ? 4 : 0,
    }),
  );
  for (let i = -2; i <= 2; i++)
    out.push(
      blade(
        H([30 - Math.abs(i) * 2.4, i * 8, -5]),
        H([35 - Math.abs(i) * 3, i * 8.6, -25 + Math.abs(i) * 2.6]),
        1.7,
        2.5,
        PEARL,
        `pc-tine${i}`,
        [0, 1, 0],
        { bias: -1 },
      ),
    );
  // the heart, and the two halves of the carapace over it
  const heart: V3 = [2, 0, 7];
  out.push(
    p('ell', H(heart), [11, 10, 9.6], l.heart, 'pc-heart', { glow: l.heartTone }),
    p('box', H([2, 0, 5]), [14, 13, 2.4], VIOLET, 'pc-cradle', { rot: l.tilt, round: 2 }),
  );
  if (l.open > 0 && l.heartTone > 1)
    out.push(
      p('ell', H([4, 0, 13]), [5, 4.6, 5], l.heart, 'pc-heart', {
        glow: Math.min(4, l.heartTone + 1),
      }),
    );
  for (const s of [-1, 1] as const) {
    // each half hinges along the hull's flank
    const swing = rotX(-s * l.open * 0.95);
    const hinge: V3 = [0, s * 22, 3];
    const at = (v: V3): V3 => H(add(hinge, mv(swing, v)));
    out.push(
      p('ell', at([0, -s * 9.4, 5]), [29, 14, 9.4], PEARL, `pc-shell${s}`, {
        rot: put(swing),
        rim: true,
      }),
      seam(at([-20, -s * 6, 13]), at([20, -s * 6, 13]), `pc-shellseam${s}`, l.pulse, 0.7),
    );
    // the swept fins behind
    out.push(
      // low and swept back, a beetle's wing cases more than horns
      fin(H([-4, s * 21, 1]), H([-41, s * 33, 7]), 6, 3, `pc-fin${s}`, [0, 1, 0]),
      fin(H([-14, s * 12, 9]), H([-41, s * 17, 13]), 4.4, 3, `pc-finb${s}`, [0, 1, 0]),
    );
  }
  // two plates down the spine, over the seam of the carapace
  if (!l.open)
    for (const [x, w, z] of [
      [23, 17, 9],
      [13, 13, 14.6],
    ] as const)
      out.push(
        p('box', H([x, 0, z]), [7.4, w, 2.6], PEARL, `pc-plate${x}`, {
          rot: put(rotY(0.5)),
          round: 1.2,
          rim: true,
        }),
      );
  // the mortar at the back
  const m0 = H([-19, 0, 6]);
  const dir = mv(l.tilt, l.mdir);
  const m1 = add(m0, mul(dir, 27 + l.kick));
  out.push(
    p('ell', m0, [9, 9, 7], VIOLET, 'pc-mount', { rot: l.tilt }),
    p('cap', mul(add(m0, m1), 0.5), [5.4, 11 + l.kick * 0.5, 0], PEARL, 'pc-mortar', {
      rot: alongZ(dir),
      rim: true,
    }),
    p('ell', add(m0, mul(dir, 13)), [6.6, 6.6, 2], VIOLET, 'pc-band', { rot: alongZ(dir) }),
    p('ell', m1, [7, 7, 2.6], VIOLET, 'pc-ring', { rot: alongZ(dir) }),
    p('ell', add(m1, mul(dir, 1.8)), [4.4, 4.4, 1.2], l.mouth ? TEAL : VIOLET, 'pc-mouth', {
      rot: alongZ(dir),
      glow: l.mouth,
    }),
  );
  return { prims: out, decals: [] };
}

const MOUTH = p('ell', [0, 0, 0], [1, 1, 1], TEAL, 'pc-mouth').part;
/** The mortar's report. */
const BLAST: Grid = {
  rows: [
    '......a......',
    '.a....b....a.',
    '..b..bcb..b..',
    '...bccdccb...',
    '...ccdddcc...',
    '..bcdddddcb..',
    'abcdddddddcba',
    '..bcdddddcb..',
    '...ccdddcc...',
    '...bccdccb...',
    '..b..bcb..b..',
    '.a....b....a.',
    '......a......',
  ],
  key: { a: TEAL[1] as number, b: TEAL[2] as number, c: TEAL[3] as number, d: TEAL[4] as number },
};
const REST: V3 = [0.24, 0, 0.97];
const LAID: V3 = [0.5, 0, 0.87];

function standing(pose: BodyPose, frame: number, open: boolean): Model {
  const aiming = pose === 'aim' || pose === 'shoot';
  const bob =
    pose === 'walk'
      ? ([0, 2.4, 1.2, 0][frame] as number)
      : pose === 'idle' && (frame === 1 || frame === 2)
        ? Z_PER_PX
        : 0;
  const roll = pose === 'walk' ? ([0.03, 0, -0.03, 0][frame] as number) : 0;
  const pulse = pulseOf(pose, frame);
  const m = core({
    z: HULL_Z - (open ? HULL_SAG : 0) - (aiming ? 3 : 0) + bob,
    tilt: open ? mm(rotX(0.1 + roll), rotY(0.1)) : rotX(roll),
    open: open ? 1 : 0,
    heart: open ? EMBER : TEAL,
    heartTone: open ? (frame >= 2 ? 3 : 2) : 1,
    pulse: open ? 1 : pulse,
    share: true,
    mdir: aiming ? LAID : REST,
    kick: pose === 'shoot' ? (frame === 0 ? -7 : -3) : aiming ? 2 : 0,
    mouth: aiming ? 4 : pulse - 1,
  });
  if (pose === 'shoot' && frame === 0) {
    const mouth = m.prims.find((q) => q.part === MOUTH) as Prim;
    m.overlays = [{ at: add(mouth.c, mul(LAID, 5)), grid: BLAST }];
  }
  return m;
}

export const ploughCore: Build = (pose, frame) => standing(pose, frame, false);
export const ploughCoreOpen: Build = (pose, frame) => standing(pose, frame, true);

/** The hull on the ground, broken open, its heart going out. */
export const ploughCoreWreck: Build = () =>
  core({
    z: 15,
    tilt: mm(rotX(0.2), rotY(0.16)),
    open: 0.8,
    heart: EMBER,
    heartTone: 1,
    pulse: 0,
    share: false,
    mdir: [-0.5, 0.3, 0.6],
    kick: -4,
    mouth: 0,
  });

// --- the parts together -------------------------------------------------------------------------------------------
/** Grid direction a part looks along so the machine holds together: a leg toward its core. */
export const ploughFacing = (
  leg: { x: number; y: number },
  coreAt: { x: number; y: number },
): { x: number; y: number } => ({ x: coreAt.x - leg.x, y: coreAt.y - leg.y });

/** The screen facing (0 = toward the camera, clockwise) of a grid direction. */
export const facingOf = (d: { x: number; y: number }): number =>
  (Math.round((Math.atan2(d.x + d.y, d.x - d.y) - Math.PI / 2) / (Math.PI / 4)) + 8) % 8;
