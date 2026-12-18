/**
 * An Aegis Sentinel (engine id `warden`) for the pixel style test. Bible: "smooth pearl and violet
 * shells with no hard edges, teal glowing seams and eyes ... Sentinel (tall, a shield gauntlet and a
 * long head crest)". Everything is ellipsoids and capsules (the Marines are rounded boxes), it stands
 * on digitigrade legs, its shoulder shells float free of the body, and it glows teal, not cyan.
 *
 * Idle: 4 frames. The floating shells and head bob 1 px, the core and seams pulse.
 */
import type { PixelBuffer } from './buffer';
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
  sub,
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

function p(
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
function pod(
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

function sentinel(frame: number): Prim[] {
  const bob = frame === 1 || frame === 2 ? Z_PER_PX : 0;
  const pulse = frame === 2 || frame === 3 ? 3 : 2;
  const out: Prim[] = [];
  const hi = (v: V3): V3 => [v[0], v[1], v[2] - bob * 0.5];

  // Digitigrade legs: hip -> knee (forward) -> ankle (back) -> toe (forward).
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const hip: V3 = [-1, side * 6, 30];
    const knee: V3 = [5, side * 7, 20];
    const ankle: V3 = [-3, side * 7.5, 8];
    const toe: V3 = [7, side * 7.5, 1.6];
    out.push(
      pod(hip, knee, 4.4, 4, PEARL, `thigh${s}`),
      pod(knee, ankle, 2.6, 2.6, VIOLET, `shin${s}`),
      pod(ankle, toe, 2.4, 3.2, PEARL, `foot${s}`, { bias: -1 }),
      p('ell', knee, [2, 2, 2], TEAL, `kneeglow${s}`, { glow: pulse }),
      p('ell', ankle, [1.8, 1.8, 1.8], VIOLET, `ankle${s}`),
    );
  }

  // Waist joint and the pelvis shell.
  out.push(
    p('ell', [-1, 0, 30.5], [5.5, 8.5, 4], PEARL, 'pelvis', { bias: -1 }),
    p('cap', [-1, 0, 35], [3.6, 2.6, 0], VIOLET, 'waist'),
  );

  // Torso: an inverted teardrop with a teal core and a seam down the front.
  const chest = hi([0, 0, 44]);
  out.push(
    p('ell', chest, [7.2, 9.6, 8.6], PEARL, 'torso', { rot: rotY(0.15) }),
    p('ell', add(chest, [-1.6, 0, -5.6]), [5.4, 6.8, 5], PEARL, 'torso'),
    p('ell', add(chest, [6.4, 0, 0.6]), [1.4, 2.4, 2.4], TEAL, 'core', { glow: pulse + 1 }),
    p('box', add(chest, [6.6, 0, -4.6]), [0.6, 0.5, 2.6], TEAL, 'seam', { glow: pulse }),
    p('ell', add(chest, [-6, 0, 1]), [3, 6, 6], VIOLET, 'spine'),
  );

  // Head: a small smooth helm, an eye slit and a long crest sweeping back.
  const head = hi([1.4, 0, 56.5 - bob * 0.5]);
  out.push(
    p('cap', add(head, [0, 0, -3.4]), [2.4, 1.6, 0], VIOLET, 'neck'),
    p('ell', head, [5, 4, 4.4], PEARL, 'head', { rot: rotY(0.2) }),
    p('ell', add(head, [3.2, 0, 0.2]), [2.4, 3.6, 1.9], VIOLET, 'face', { lo: 1, hi: 2 }),
    p('box', add(head, [5, 0, 0.4]), [0.8, 3, 0.85], TEAL, 'eye', { glow: 3, round: 0.3 }),
    pod(add(head, [0, 0, 3.4]), add(head, [-14, 0, 5.4]), 1.7, 1.3, PEARL, 'crest', { bias: 1 }),
    pod(add(head, [-3, 0, 4.9]), add(head, [-12.5, 0, 6.2]), 0.6, 0.5, TEAL, 'crestglow', {
      glow: pulse,
    }),
  );

  // Floating shoulder shells (they hover clear of the torso).
  for (const side of [-1, 1] as const) {
    const s = side < 0 ? 'R' : 'L';
    const c = hi([-0.6, side * 13, 50.5 - bob * 0.5]);
    out.push(
      p('ell', c, [6.4, 2.6, 5], PEARL, `shell${s}`, { rot: rotX(side * -0.75), bias: 0 }),
      p('ell', add(c, [0, side * -1.6, -1]), [4.6, 1.6, 3.6], VIOLET, `shellunder${s}`, {
        rot: rotX(side * -0.75),
      }),
    );
  }

  // Arms: slender violet upper arms; the right forearm is a lance emitter, the left carries the
  // shield gauntlet (a broad pearl plate with a teal rim).
  const shR = hi([-1, -10.5, 47]);
  const elR = hi([3, -12, 37]);
  const handR = hi([11, -10, 33]);
  out.push(
    pod(shR, elR, 2.2, 2.2, VIOLET, 'upperR'),
    pod(elR, handR, 3, 3, PEARL, 'foreR'),
    p('ell', add(handR, mul(sub(handR, elR), 0.18)), [1.4, 1.4, 1.4], TEAL, 'lance', {
      glow: pulse + 1,
    }),
  );
  const shL = hi([-1, 10.5, 47]);
  const elL = hi([2, 13, 37]);
  const handL = hi([9, 11, 35]);
  out.push(pod(shL, elL, 2.2, 2.2, VIOLET, 'upperL'), pod(elL, handL, 2.8, 2.8, PEARL, 'foreL'));
  const shieldRot: M3 = mm(rotY(-0.25), [
    [0, 1, 0],
    [-1, 0, 0],
    [0, 0, 1],
  ]);
  const sc = add(handL, [1.5, 3.2, 1]);
  out.push(
    p('ell', sc, [5.8, 1.5, 9.5], PEARL, 'shield', { rot: shieldRot, bias: 0 }),
    p('ell', add(sc, mv(shieldRot, [0, 0.7, 0])), [6.6, 1.2, 10.4], TEAL, 'shieldrim', {
      rot: shieldRot,
      glow: pulse - 1,
    }),
  );
  return out;
}

export function sentinelPrims(f: Facing, frame = 0): Prim[] {
  const r = facingFrame(f);
  return sentinel(frame).map((q) => ({ ...q, c: mv(r, q.c), rot: mm(r, q.rot) }));
}

export function sentinelFrame(f: Facing, frame = 0): PixelBuffer {
  return renderPrims(sentinelPrims(f, frame), {
    w: SENTINEL_CELL.w,
    h: SENTINEL_CELL.h,
    ox: SENTINEL_ANCHOR.x,
    oy: SENTINEL_ANCHOR.y,
    scale: UNIT_SCALE,
  });
}
