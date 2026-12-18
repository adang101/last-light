/**
 * An Aegis Sentinel (engine id `warden`) for the pixel style test. Bible: "smooth pearl and violet
 * shells with no hard edges, teal glowing seams and eyes ... Sentinel (tall, a shield gauntlet and a
 * long head crest)". Everything is ellipsoids and capsules (the Marines are rounded boxes), it stands
 * on digitigrade legs, its shoulder shells float free of the body, and it glows teal, not cyan.
 *
 * Second pass: plates are sharp-edged blades (boxes with small rounding) rather than stacked
 * ellipsoids, joined by violet joints and teal seams; ellipsoids are kept for joints and glow nodes.
 *
 * Idle: 4 frames. The floating shells and head bob 1 px, the core and seams pulse.
 */
import type { Grid, PixelBuffer } from './buffer';
import { PEARL, TEAL, VIOLET, type Ramp } from './palette';
import {
  I3,
  Z_PER_PX,
  add,
  alongZ,
  len,
  mm,
  mul,
  mv,
  renderPrims,
  rotX,
  rotY,
  rotZ,
  sub,
  type Decal,
  type Overlay,
  type M3,
  type Prim,
  type Shape,
  type V3,
} from './rig';
import { UNIT_CELL, UNIT_SCALE, facingFrame, type Facing } from './soldier';

export const SENTINEL_FRAMES = 4;
/** The Sentinel is taller than a Marine; its cell is 64 x 80 with the feet at (32, 72). */
export const SENTINEL_CELL = { w: UNIT_CELL, h: 80 } as const;
export const SENTINEL_ANCHOR = { x: 32, y: 72 } as const;

let PART = 100;
const parts: Record<string, number> = {};
const part = (n: string): number => (parts[n] ??= ++PART);

export function p(
  shape: Shape,
  c: V3,
  size: V3,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
): Prim {
  return { shape, c, size, rot: I3, ramp, part: part(name), ...extra };
}

/** An ellipsoid stretched between two points (its local z), with radii rx, ry across. */
export function pod(
  a: V3,
  b: V3,
  rx: number,
  ry: number,
  ramp: Ramp,
  name: string,
  x: Partial<Prim> = {},
): Prim {
  return p('ell', mul(add(a, b), 0.5), [rx, ry, len(sub(b, a)) / 2 + rx * 0.4], ramp, name, {
    rot: alongZ(sub(b, a), [1, 0, 0]),
    ...x,
  });
}

/** A blade-like plate: a thin, sharp-edged box spanning `a` to `b`, `w` wide and `t` thick. */
export function blade(
  a: V3,
  b: V3,
  w: number,
  t: number,
  ramp: Ramp,
  name: string,
  up: V3 = [1, 0, 0],
  x: Partial<Prim> = {},
): Prim {
  return p('box', mul(add(a, b), 0.5), [w, t, len(sub(b, a)) / 2], ramp, name, {
    rot: alongZ(sub(b, a), up),
    round: Math.min(w, t) * 0.45,
    rim: true,
    ...x,
  });
}

/** A glowing seam line between two points. */
export function seam(a: V3, b: V3, name: string, tone: number, r = 0.45): Prim {
  return p('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], TEAL, name, {
    rot: alongZ(sub(b, a)),
    glow: tone,
  });
}

/** Hex lattice on the shield face (hand-authored). */
const G_HEX: Grid = {
  rows: ['.t.t.', 't.t.t', '.t.t.'],
  key: { t: TEAL[2] as number },
};

/** The arc rifle's discharge (emissive overlay). */
export const ARC_FLASH: Grid = {
  rows: ['..a..', '.bcb.', 'acdca', '.bcb.', '..a..'],
  key: { a: TEAL[1] as number, b: TEAL[2] as number, c: TEAL[3] as number, d: TEAL[4] as number },
};

interface Model {
  prims: Prim[];
  decals: Decal[];
  overlays?: Overlay[];
}

/** Battle poses of the Sentinel body (P1): idle, a 4-frame walk, the lance raised, and firing. */
export type SentinelPose = 'idle' | 'walk' | 'aim' | 'shoot';

export function sentinel(frame: number, pose: SentinelPose = 'idle'): Model {
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const bob = walking
    ? frame % 2 === 0
      ? Z_PER_PX
      : 0
    : aiming
      ? 0
      : frame === 1 || frame === 2
        ? Z_PER_PX
        : 0;
  const pulse = pose === 'shoot' && frame === 0 ? 4 : frame === 2 || frame === 3 ? 3 : 2;
  const out: Prim[] = [];
  const decals: Decal[] = [];
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob * 0.5];

  // Digitigrade legs: hip -> knee (forward) -> ankle (back) -> toe (forward), blade plates over
  // violet joints, a seam down each thigh plate.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const hip: V3 = [-1, side * 6, 30];
    let knee: V3 = [5, side * 7, 20];
    let ankle: V3 = [-3, side * 7.5, 8];
    let toe: V3 = [7.5, side * 7.5, 1.4];
    if (walking || aiming) {
      // Walk: contact, pass, contact, pass (the passing foot lifts); aim: a braced stagger.
      const ph = side < 0 ? frame % 4 : (frame + 2) % 4;
      const dx = walking ? ([5, 0, -5, 0][ph] as number) : side < 0 ? -3 : 3;
      const lift = walking && ph === 3 ? 3.2 : 0;
      knee = [5 + dx * 0.5 + lift * 0.4, side * 7, 20 + lift * 0.5];
      ankle = [-3 + dx, side * 7.5, 8 + lift];
      toe = [7.5 + dx, side * 7.5, 1.4 + lift];
    }
    out.push(
      blade(hip, knee, 4, 4.8, PEARL, `thigh${s}`, [1, 0, 0]),
      seam(add(hip, [2.6, 0, -2]), add(knee, [2.4, 0, 1.5]), `thighseam${s}`, pulse, 0.4),
      pod(knee, ankle, 2.4, 2.4, VIOLET, `shin${s}`),
      blade(add(knee, [1.6, 0, -1]), add(ankle, [1.4, 0, 3]), 1.4, 3, PEARL, `shinblade${s}`),
      blade(ankle, toe, 1.8, 3.4, PEARL, `foot${s}`, [0, 0, 1], { bias: -1 }),
      p('ell', knee, [2.1, 2.1, 2.1], TEAL, `kneeglow${s}`, { glow: pulse }),
      p('ell', ankle, [1.7, 1.7, 1.7], VIOLET, `ankle${s}`),
    );
  }

  // Pelvis keel and the segmented violet waist.
  out.push(
    p('box', [-1, 0, 30], [4.6, 7.4, 3.2], PEARL, 'pelvis', {
      rot: rotY(0.2),
      round: 1,
      bias: -1,
      rim: true,
    }),
    p('box', [-1, 0, 34], [3.6, 5.2, 1.1], VIOLET, 'waist', { round: 0.8 }),
    p('box', [-1, 0, 36.2], [4, 5.8, 1.1], VIOLET, 'waist2', { round: 0.8 }),
  );

  // Torso: two angled breast plates meeting at a glowing keel, a teal core, a violet spine.
  const chest = hi([0, 0, 44]);
  for (const side of [-1, 1] as const)
    out.push(
      p('box', add(chest, [1.4, side * 4.4, 0]), [3.6, 5.4, 7.2], PEARL, `breast${side}`, {
        rot: mm(rotZ(side * 0.42), rotX(side * -0.12)),
        round: 1.2,
        rim: true,
      }),
    );
  out.push(
    seam(add(chest, [5.4, 0, -6]), add(chest, [5.4, 0, 5.6]), 'keel', pulse),
    p('box', add(chest, [5.6, 0, 1.4]), [1, 1.8, 1.8], TEAL, 'core', {
      glow: pulse + 1,
      round: 0.4,
      rot: rotX(Math.PI / 4),
    }),
    p('box', add(chest, [-4.4, 0, 0.5]), [3.4, 6, 7.4], VIOLET, 'spine', { round: 2 }),
    p('box', add(chest, [-1, 0, -7.6]), [3.6, 5.4, 2.2], PEARL, 'belly', { round: 1, rim: true }),
  );

  // Head: a narrow faceted helm, a single eye slit in a violet face band, a long crest blade.
  const head = hi([1.4, 0, 56.5 - bob * 0.5]);
  out.push(
    p('cap', add(head, [0, 0, -3.6]), [2.2, 1.6, 0], VIOLET, 'neck'),
    p('box', head, [4.6, 3.4, 3.6], PEARL, 'head', { rot: rotY(0.25), round: 1.4, rim: true }),
    p('box', add(head, [3.6, 0, 0.1]), [1.6, 3.4, 1.6], VIOLET, 'face', {
      round: 0.4,
      lo: 1,
      hi: 2,
    }),
    p('box', add(head, [5.1, 0, 0.3]), [0.6, 3, 0.85], TEAL, 'eye', { glow: 4, round: 0.2 }),
    blade(add(head, [1, 0, 2.6]), add(head, [-17, 0, 4.6]), 0.9, 2.6, PEARL, 'crest', [0, 0, 1], {
      bias: 1,
    }),
    seam(add(head, [-2, 0, 4.1]), add(head, [-15.5, 0, 5.4]), 'crestglow', pulse, 0.4),
  );

  // Floating shoulder blades (they hover clear of the torso), a seam on each underside.
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const c = hi([-0.6, side * 13.2, 51 - bob * 0.5]);
    const r = rotX(side * -0.6);
    out.push(
      p('box', c, [6.4, 1.3, 4.6], PEARL, `shell${s}`, { rot: r, round: 0.6, rim: true }),
      p('box', add(c, mv(r, [0, side * -1.3, -0.6])), [5.6, 0.5, 3.6], TEAL, `shellglow${s}`, {
        rot: r,
        glow: pulse - 1,
        round: 0.3,
      }),
    );
  }

  // Arms: slender violet upper arms; the right forearm is a lance emitter, the left carries the
  // shield gauntlet (a broad diamond plate with a teal rim and a hex lattice).
  const shR = hi([-1, -10.5, 47]);
  const elR = aiming ? hi([5, -13, 41]) : hi([3, -12, 37]);
  const handR = aiming ? hi([15, -9, 44]) : hi([11, -10, 33]);
  out.push(
    pod(shR, elR, 2, 2, VIOLET, 'upperR'),
    blade(elR, handR, 2.4, 2.8, PEARL, 'foreR', [0, 0, 1]),
    p('ell', add(handR, mul(sub(handR, elR), 0.2)), [1.5, 1.5, 1.5], TEAL, 'lance', {
      glow: pulse + 1,
    }),
  );
  const shL = hi([-1, 10.5, 47]);
  const elL = aiming ? hi([5, 13, 39]) : hi([2, 13, 37]);
  const handL = aiming ? hi([12, 9, 39]) : hi([9, 11, 35]);
  out.push(
    pod(shL, elL, 2, 2, VIOLET, 'upperL'),
    blade(elL, handL, 2.4, 2.6, PEARL, 'foreL', [0, 0, 1]),
  );
  const shieldRot: M3 = mm(rotY(-0.25), [
    [0, Math.SQRT1_2, Math.SQRT1_2],
    [-1, 0, 0],
    [0, -Math.SQRT1_2, Math.SQRT1_2],
  ]);
  const sc = add(handL, [1.8, 3.2, 1]);
  out.push(
    p('box', sc, [6.4, 0.9, 6.4], PEARL, 'shield', { rot: shieldRot, round: 0.6, rim: true }),
    p('box', add(sc, mv(shieldRot, [0, 0.8, 0])), [7.2, 0.5, 7.2], TEAL, 'shieldrim', {
      rot: shieldRot,
      glow: pulse - 1,
      round: 0.3,
    }),
  );
  decals.push({
    at: add(sc, mv(shieldRot, [0, -1, 0])),
    n: mv(shieldRot, [0, -1, 0]),
    grid: G_HEX,
  });
  if (pose === 'shoot' && frame === 0)
    return {
      prims: out,
      decals,
      overlays: [{ at: add(handR, mul(sub(handR, elR), 0.45)), grid: ARC_FLASH }],
    };
  return { prims: out, decals };
}

export function sentinelPrims(f: Facing, frame = 0): Prim[] {
  return sentinelModel(f, frame).prims;
}

function sentinelModel(f: Facing, frame: number): Model {
  const r = facingFrame(f);
  const m = sentinel(frame);
  return {
    prims: m.prims.map((q) => ({ ...q, c: mv(r, q.c), rot: mm(r, q.rot) })),
    decals: m.decals.map((d) => ({ ...d, at: mv(r, d.at), n: mv(r, d.n) })),
  };
}

export function sentinelFrame(f: Facing, frame = 0): PixelBuffer {
  const m = sentinelModel(f, frame);
  return renderPrims(m.prims, {
    w: SENTINEL_CELL.w,
    h: SENTINEL_CELL.h,
    ox: SENTINEL_ANCHOR.x,
    oy: SENTINEL_ANCHOR.y,
    scale: UNIT_SCALE,
    decals: m.decals,
  });
}
