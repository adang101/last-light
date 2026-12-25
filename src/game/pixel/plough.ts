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
import { blade, light, p, plate, pulseAt, recoil, step } from './aegis';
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

/** Two plates down either side of a spar with the light between them. */
const pair = (a: V3, b: V3, out: number, w: number, t: number, k: number, n: string): Prim[] =>
  ([-1, 1] as const).map((s) =>
    plate(add(a, [0, s * out, 0]), add(b, [0, s * out, 0]), t, w, [0.8, k], `${n}${s}`, [0, s, 0]),
  );

// --- the leg ------------------------------------------------------------------------------------------------------
/** The foot: a black pad and four long claws, each with a plated knuckle. */
function foot(out: Prim[], at: V3, spread = 1): void {
  out.push(p('ell', add(at, [0, 0, 5]), [6.6, 6.6, 5], VIOLET, 'pl-pad', { hi: 2, rim: true }));
  [0.6, -0.6, Math.PI - 0.6, Math.PI + 0.6].forEach((a, i) => {
    const d: V3 = [Math.cos(a), Math.sin(a), 0];
    const k = add(at, add(mul(d, 9.4 * spread), [0, 0, 7.4]));
    out.push(
      plate(add(at, add(mul(d, 2), [0, 0, 8.6])), k, 3.4, 2.2, 0.9, `pl-toe${i}`, [0, 0, 1], {
        bias: 1,
      }),
      plate(
        add(k, [0, 0, 0.6]),
        add(at, add(mul(d, 17 * spread), [0, 0, 0])),
        2.6,
        2,
        [0.3, 0.5],
        `pl-claw${i}`,
        [0, 0, 1],
      ),
    );
  });
}

function leg(pose: BodyPose, frame: number, phase: number, hurt: boolean): Model {
  const out: Prim[] = [];
  const pulse = hurt ? 1 : pulseAt(pose, frame);
  const st = pose === 'walk' ? step(phase, 4, 11, 0.4, 1.4) : { dx: 0, lift: 0, up: 0 };
  const f: V3 = [st.dx, 0, st.lift];
  const ankle: V3 = [st.dx - 1, 0, 15 + st.lift];
  const knee: V3 = [-15, 0, 96 + st.lift * 0.4];
  const hip: V3 = [HIP_REACH, 0, HULL_Z - 4];
  const on = (t: number, x = 0, y = 0): V3 => {
    const q = add(mul(ankle, 1 - t), mul(knee, t));
    return [q[0] + x, q[1] + y, q[2]];
  };
  foot(out, f);
  // the frame inside the shin: two black spars and the light that runs up between them
  out.push(
    p('ell', ankle, [5, 5.6, 5], VIOLET, 'pl-ankle', { hi: 2, rim: true }),
    p('box', on(0.5), [3, 4.4, 40], VIOLET, 'pl-bone', {
      rot: alongZ(add(knee, mul(ankle, -1)), [1, 0, 0]),
      hi: 1,
      round: 1,
    }),
  );
  if (!hurt) {
    out.push(
      // three lames down the front, the light in the two gaps between them, a blade down the calf
      plate(on(0.98, 4), on(0.66, 5), 7.4, 2.4, 0.86, 'pl-shin1', [1, 0, 0], { bias: 1 }),
      plate(on(0.6, 4.4), on(0.34, 4.6), 6.6, 2.2, 0.82, 'pl-shin2'),
      plate(on(0.28, 4), on(0.02, 3.4), 5.6, 2.2, 1.2, 'pl-shin3'),
      ...pair(on(0.92, -1), on(0.42, -1), 5.4, 4.6, 1.4, 0.5, 'pl-side'),
      ...pair(on(0.36, -1), on(0.06, -1), 4.6, 3.4, 1.3, 1, 'pl-calfside'),
      plate(on(0.9, -5), on(0.24, -6), 3.6, 2.2, [0.3, 0.5], 'pl-calf', [1, 0, 0]),
      light(on(0.63, 1.6), [3.4, 6.6, 1.7], 'pl-seam', pulse),
      light(on(0.31, 1.2), [3.2, 5.6, 1.6], 'pl-seam2', pulse),
    );
  } else {
    // The plates are torn off the middle of the shin: the frame shows, bent and burning, one plate hanging.
    out.push(
      plate(on(0.98, 4, 1), on(0.76, 5, 2), 6.6, 2.2, [0.6, 0.8], 'pl-shin1', [1, 0.2, 0]),
      plate(on(0.24, 4, -1), on(0.02, 3.4), 5.4, 2.2, 1.2, 'pl-shin3'),
      plate(on(0.62, 6, -6), on(0.4, 11, -11), 4.6, 1.6, [0.4, 0.7], 'pl-shard', [1, -0.5, 0]),
      ...pair(on(0.92, -1), on(0.74, -1), 5.4, 4, 1.4, 0.4, 'pl-side'),
      plate(on(0.3, -5), on(0.1, -5), 3, 1.8, 0.6, 'pl-calf'),
      p('ell', on(0.5), [5.4, 6.4, 11], EMBER, 'pl-burn', { glow: frame % 4 >= 2 ? 3 : 2 }),
      p('ell', on(0.5, 2.6), [4, 3.6, 5.6], EMBER, 'pl-burn', { glow: frame % 4 >= 2 ? 4 : 3 }),
      p('box', on(0.52, 3, 3.4), [2.6, 1.3, 13], VIOLET, 'pl-rib', { round: 0.5, rot: rotX(0.12) }),
      p('box', on(0.46, 3, -3.6), [2.6, 1.3, 11], VIOLET, 'pl-rib', {
        round: 0.5,
        rot: rotX(-0.2),
      }),
    );
  }
  // the knee: a lamp in a black joint, a guard before it and a horn standing over the hull
  out.push(
    p('ell', knee, [7.4, 8, 7.4], VIOLET, 'pl-knee', { hi: 2, rim: true }),
    p('cap', knee, [4.4, 5.4, 0], hurt ? EMBER : TEAL, 'pl-kneeglow', {
      glow: hurt ? 2 : pulse,
      rot: alongZ([0, 1, 0]),
    }),
    plate(
      add(knee, [-4, 0, -9]),
      add(knee, [-9, 0, 6]),
      6.6,
      2.4,
      [0.8, 0.8],
      'pl-guard',
      [1, 0, 0.3],
      {
        bias: 1,
      },
    ),
    plate(
      add(knee, [-7, 0, 2]),
      add(knee, hurt ? [-13, 3, 15] : [-15, 0, 30]),
      5,
      2.8,
      hurt ? 0.7 : [0.2, 0.4],
      'pl-horn',
      [1, 0, 0.4],
      { bias: 1 },
    ),
  );
  // the thigh, in to the hull
  const top = add(knee, [1, 0, 4]);
  const T = (t: number, y = 0, z = 0): V3 => {
    const q = add(mul(top, 1 - t), mul(hip, t));
    return [q[0], q[1] + y, q[2] + z];
  };
  out.push(
    blade(top, hip, 3.6, 5, VIOLET, 'pl-thighbone', [0, 0, 1]),
    plate(T(0.02, 0, 5), T(0.5, 0, 5.4), 7, 2.2, 0.9, 'pl-thigh1', [0, 0, 1], { bias: 1 }),
    plate(T(0.52, 0, 4.4), T(0.92, 0, 4), 6.2, 2, [0.7, 0.8], 'pl-thigh2', [0, 0, 1]),
    ...pair(T(0.08, 0, -1), T(0.46, 0, -1), 6, 3, 1.2, 0.8, 'pl-thighside'),
    ...pair(T(0.54, 0, -1), T(0.88, 0, -1), 5.4, 2.6, 1.2, 0.6, 'pl-thighside2'),
    light(T(0.5), [1.6, 6.4, 5], 'pl-thighseam', pulse),
    p('ell', hip, [6.4, 7.4, 6.4], VIOLET, 'pl-hip', { hi: 2 }),
  );
  return { prims: out, decals: [] };
}

export const ploughLeg: Build = (pose, frame, phase = frame / 4) => leg(pose, frame, phase, false);
export const ploughLegDamaged: Build = (pose, frame, phase = frame / 4) =>
  leg(pose, frame, phase, true);

/** The leg cut down: its foot still planted, the stump burning, the shin, the guard and the horn lying by it. */
export const ploughLegWreck: Build = () => {
  const out: Prim[] = [];
  foot(out, [0, 0, 0], 0.9);
  const stump: V3 = [-4, 0, 27];
  out.push(
    p('ell', [-1, 0, 13], [5, 5.6, 5], VIOLET, 'pl-ankle', { hi: 2, rim: true }),
    blade([-1, 0, 13], stump, 3.2, 4.4, VIOLET, 'pl-bone', [1, 0, 0]),
    plate([2, 0, 14], [0.6, 0.6, 27], 5, 1.8, [0.3, 0.8], 'pl-shin3'),
    plate([-5, 0, 14], [-8, -1, 23], 3, 1.6, 0.4, 'pl-calf'),
    p('ell', add(stump, [0, 0, 0.6]), [2.8, 3.4, 2.2], EMBER, 'pl-burn', { glow: 3 }),
    // the shin, fallen across the tile and split along its lames
    blade([12, -17, 4], [-12, 16, 4], 3.4, 4, VIOLET, 'pl-frame', [0, 0, 1]),
    plate([9, -15, 7.6], [0.6, -3, 7.6], 6, 1.8, 0.86, 'pl-shin2', [0.2, 0.2, 1], { bias: 1 }),
    plate([-2, 1.4, 7.4], [-9, 13, 6.4], 6.6, 1.8, 0.9, 'pl-shin1', [-0.2, 0.1, 1]),
    p('ell', [-14, 18, 5], [5.6, 5.6, 5], VIOLET, 'pl-knee', { hi: 2, rim: true }),
    plate([-12, 23, 3], [-27, 6, 2.4], 4, 2, [0.2, 0.5], 'pl-horn', [0, 0, 1], { bias: 1 }),
    plate([17, 4, 2], [12, 13, 2], 4, 1.4, 0.6, 'pl-shard', [0.3, 0, 1]),
    p('ell', [13, 8, 0.6], [6, 4, 1.8], SOIL, 'pl-clod', { bias: -1 }),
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
  const hp = (
    a: V3,
    b: V3,
    w: number,
    t: number,
    k: number | readonly [number, number],
    n: string,
    up: V3 = [0, 0, 1],
    x: Partial<Prim> = {},
  ): Prim => plate(H(a), H(b), w, t, k, n, mv(l.tilt, up), x);
  const lit = (v: V3, size: V3, n: string, r: M3 = rotZ(0)): Prim =>
    light(H(v), size, n, l.pulse, { rot: put(r) });
  // the keel and the share it drives through the ground: one great blade, its edge forward
  if (l.share) {
    const root = H([-4, 0, -9]);
    out.push(
      blade(root, [-1, 0, 28], 3, 3, VIOLET, 'pc-spar', [1, 0, 0]),
      plate([1.4, 0, 72], [2, 0, 44], 3.4, 1.4, 0.7, 'pc-sparplate'),
      light([1.6, 0, 40], [1.4, 1.6, 4], 'pc-sparseam', l.pulse),
      plate([-3, 0, 37], [2, 0, 14], 3, 6, [1, 0.9], 'pc-shareroot', [1, 0, 0]),
      plate([1, 0, 21], [17, 0, -1], 3, 7, [0.3, 0.45], 'pc-share', [0.6, 0, 0.8], { bias: 1 }),
      p('ell', [15, 6, 0.4], [6, 4.4, 2.4], SOIL, 'pc-clodL'),
      p('ell', [13, -7, 0.4], [5, 4, 2], SOIL, 'pc-clodR'),
    );
  }
  // the hull: a black underbody, and a skirt of five plates a side with the light between them
  out.push(
    p('ell', H([0, 0, -4]), [31, 27, 9.5], VIOLET, 'pc-under', { rot: l.tilt, hi: 1 }),
    p('box', H([-1, 0, 0]), [26, 25, 4], VIOLET, 'pc-frame', { rot: l.tilt, round: 4, hi: 2 }),
    p('ell', H([-2, 0, -12]), [9, 9, 3.6], l.pulse ? TEAL : VIOLET, 'pc-belly', {
      rot: l.tilt,
      ...(l.pulse ? { glow: Math.min(3, l.pulse) } : {}),
    }),
  );
  for (const s of [-1, 1] as const) {
    (
      [
        [22, 19, 11, 26.4],
        [8, 26.6, -5, 28.6],
        [-8, 28.6, -21, 24],
      ] as const
    ).forEach(([x0, y0, x1, y1], i) => {
      out.push(
        hp([x0, s * y0, 0.6], [x1, s * y1, 0.6], 5.4, 2, 0.94, `pc-skirt${s}${i}`, [
          0.1 - i * 0.1,
          s,
          0.24,
        ]),
      );
    });
    out.push(
      lit([9.6, s * 25.6, 0], [1.6, 2.6, 4], `pc-gap${s}a`),
      lit([-6.6, s * 27, 0], [1.6, 2.6, 4], `pc-gap${s}b`),
    );
  }
  // the prow: a wide low wedge over one slit of an eye, and the harrow, five hooked tines, under it
  out.push(
    hp([22, 0, 9.4], [30.4, 0, 6.2], 13, 2.6, [1.1, 0.8], 'pc-browtop', [0.35, 0, 1], { bias: 1 }),
    hp([33.4, 0, 4.4], [42, 0, -1], 14.6, 2.8, [0.6, 0.6], 'pc-brow', [0.5, 0, 1]),
    hp([24, 0, -4.6], [36, 0, -4.4], 13, 2.4, [0.7, 0.7], 'pc-jaw', [0, 0, 1], { bias: -1 }),
    p('box', H([31.6, 0, 4]), [2.6, 12.4, 2.6], VIOLET, 'pc-socket', { rot: l.tilt, hi: 1 }),
    p('box', H([32.4, 0, 5.4]), [1.7, 9.4, 1.6], l.pulse ? TEAL : VIOLET, 'pc-eye', {
      rot: l.tilt,
      round: 0.4,
      glow: l.pulse ? 4 : 0,
    }),
  );
  for (let i = -2; i <= 2 && l.share; i++) {
    const k = Math.abs(i);
    const y = i * 7;
    out.push(
      hp(
        [31 - k * 2.4, y, -5],
        [37 - k * 2.4, y * 1.1, -15 + k],
        1.9,
        2.8,
        0.85,
        `pc-tine${i}`,
        [1, 0, 0.4],
      ),
      hp(
        [37 - k * 2.4, y * 1.1, -14 + k],
        [31 - k * 2.6, y * 1.12, -27 + k * 2.4],
        1.7,
        2.6,
        [0.4, 0.2],
        `pc-tinetip${i}`,
        [1, 0, -0.3],
      ),
    );
  }
  // the heart in its cradle, and the two halves of the carapace over it
  out.push(
    p('box', H([2, 0, 4]), [16, 14, 3], VIOLET, 'pc-cradle', { rot: l.tilt, round: 2, hi: 2 }),
    p('ell', H([2, 0, 8]), [12.4, 10.6, 10], l.heart, 'pc-heart', { glow: l.heartTone }),
  );
  if (l.open > 0) {
    if (l.heartTone > 1)
      out.push(
        p('ell', H([4, 0, 13.6]), [6.4, 5.6, 6], l.heart, 'pc-heart', {
          glow: Math.min(4, l.heartTone + 1),
        }),
      );
    // the cage that held it, broken open
    for (const x of [-7, 2, 11])
      for (const s of [-1, 1] as const)
        out.push(
          hp(
            [x, s * 11, 5],
            [x + 1, s * 7.6, 18 - (x === 2 ? 5 : 0)],
            1.2,
            1.4,
            0.4,
            `pc-cage${x}${s}`,
            [1, 0, 0],
          ),
        );
  }
  for (const s of [-1, 1] as const) {
    // each half hinges along the hull's flank: three lames, each riding over the one behind
    const swing = rotX(-s * l.open * 0.95);
    const hinge: V3 = [0, s * 22, 3];
    const at = (v: V3): V3 => H(add(hinge, mv(swing, v)));
    const up = (v: V3): V3 => mv(put(swing), v);
    (
      [
        [15, 3, 8.4, 11],
        [0, 1, 12.6, 9.6],
        [-15, 0, 9.4, 8.6],
      ] as const
    ).forEach(([x, lo, hiZ, half], i) => {
      out.push(
        plate(
          at([x, s * 3, lo - 3]),
          at([x - 1.6, -s * 12, hiZ - 0.6]),
          half,
          2.4,
          [0.94, 0.9],
          `pc-shell${s}${i}`,
          up([0.22 - i * 0.22, s * 0.62, 1]),
          { bias: i === 1 ? 1 : 0 },
        ),
        plate(
          at([x, -s * 11, hiZ]),
          at([x - 1.6, -s * 21, hiZ + 3.4]),
          half * 0.9,
          2.2,
          [0.8, 0.9],
          `pc-shelltop${s}${i}`,
          up([0.3 - i * 0.3, s * 0.3, 1]),
          { bias: i === 1 ? 1 : 0 },
        ),
      );
    });
    out.push(
      light(at([7.4, -s * 7, 7.4]), [1.4, 9, 2.2], `pc-shellseam${s}`, l.pulse, {
        rot: put(mm(swing, rotX(-s * 0.4))),
      }),
      light(at([-9, -s * 7, 6.8]), [1.4, 9, 2.2], `pc-shellseam${s}`, l.pulse, {
        rot: put(mm(swing, rotX(-s * 0.4))),
      }),
      // the swept fins behind, low, a beetle's wing cases more than horns
      hp([-8, s * 23, 2], [-46, s * 34, 8], 6.4, 2, [0.2, 0.5], `pc-fin${s}`, [0, s * 0.2, 1]),
      hp([-14, s * 13, 8], [-46, s * 19, 16], 5, 1.8, [0.2, 0.5], `pc-finb${s}`, [0, s * 0.2, 1], {
        bias: 1,
      }),
    );
  }
  // two plates down the spine, over the seam of the carapace
  if (!l.open)
    out.push(
      hp([20, 0, 13], [31, 0, 6.4], 9, 2.2, [0.6, 0.8], 'pc-plate1', [0.5, 0, 1], { bias: 1 }),
      hp([-9, 0, 20], [19, 0, 14.6], 4.4, 2, [1.3, 0.8], 'pc-plate2', [0.2, 0, 1], { bias: 1 }),
    );
  // the mortar at the back: a black tube in three staves, ringed at the mouth
  const m0 = H([-19, 0, 6]);
  const dir = mv(l.tilt, l.mdir);
  const reach = 27 + l.kick;
  const m1 = add(m0, mul(dir, reach));
  const mrot = alongZ(dir);
  out.push(
    p('ell', m0, [10, 10, 7], VIOLET, 'pc-mount', { rot: l.tilt, hi: 2, rim: true }),
    p('cap', mul(add(m0, m1), 0.5), [5, 11 + l.kick * 0.5, 0], VIOLET, 'pc-mortar', {
      rot: mrot,
      hi: 2,
    }),
    p('ell', add(m0, mul(dir, reach * 0.52)), [6.4, 6.4, 2.4], l.pulse ? TEAL : VIOLET, 'pc-band', {
      rot: mrot,
      ...(l.pulse ? { glow: l.pulse } : {}),
    }),
  );
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const r = mv(mrot, [Math.cos(a), Math.sin(a), 0]);
    out.push(
      plate(
        add(add(m0, mul(dir, 3)), mul(r, 5.6)),
        add(add(m0, mul(dir, reach * 0.44)), mul(r, 5.6)),
        4,
        1.5,
        0.94,
        `pc-stave${i}`,
        r,
      ),
      plate(
        add(add(m0, mul(dir, reach * 0.6)), mul(r, 5.4)),
        add(add(m0, mul(dir, reach * 0.92)), mul(r, 5.8)),
        3.8,
        1.5,
        1.1,
        `pc-staveb${i}`,
        r,
      ),
    );
  }
  out.push(
    p('ell', m1, [8, 8, 2.8], PEARL, 'pc-ring', { rot: mrot, rim: true, under: true, bias: 1 }),
    p('ell', add(m1, mul(dir, 2.2)), [4.8, 4.8, 1.4], l.mouth ? TEAL : VIOLET, 'pc-mouth', {
      rot: mrot,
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

function standing(pose: BodyPose, frame: number, phase: number, open: boolean): Model {
  const aiming = pose === 'aim' || pose === 'shoot';
  const walking = pose === 'walk';
  const bob = walking
    ? 1.2 - 1.2 * Math.cos(phase * 4 * Math.PI)
    : pose === 'idle' && (frame % 4 === 1 || frame % 4 === 2)
      ? Z_PER_PX
      : 0;
  const roll = walking ? 0.03 * Math.cos(phase * 2 * Math.PI) : 0;
  const pulse = pulseAt(pose, frame);
  const m = core({
    z: HULL_Z - (open ? HULL_SAG : 0) - (aiming ? 3 : 0) + bob,
    tilt: open ? mm(rotX(0.1 + roll), rotY(0.1)) : rotX(roll),
    open: open ? 1 : 0,
    heart: open ? EMBER : TEAL,
    heartTone: open ? (frame % 4 >= 2 ? 3 : 2) : 1,
    pulse: open ? 1 : pulse,
    share: true,
    mdir: aiming ? LAID : REST,
    kick: pose === 'shoot' ? -7 * recoil(pose, frame) : aiming ? 2 : 0,
    mouth: aiming ? 4 : pulse - 1,
  });
  if (pose === 'shoot' && frame === 0) {
    const mouth = m.prims.find((q) => q.part === MOUTH) as Prim;
    m.overlays = [{ at: add(mouth.c, mul(LAID, 5)), grid: BLAST }];
  }
  return m;
}

export const ploughCore: Build = (pose, frame, phase = frame / 4) =>
  standing(pose, frame, phase, false);
export const ploughCoreOpen: Build = (pose, frame, phase = frame / 4) =>
  standing(pose, frame, phase, true);

/** The hull on the ground, broken open, its heart going out. */
export const ploughCoreWreck: Build = () =>
  core({
    z: 17,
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
