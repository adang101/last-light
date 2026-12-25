/**
 * The Aegis kit and the Aegis Sentinel (engine id `warden`). The Aegis are ancient precision machines: layered pearl
 * plates hung over a dark violet inner frame, light in the gaps between them, digitigrade legs, blades that taper.
 * What makes them read as machines and not as toys is the value range: the frame is never lit past a dull violet, the
 * plates are mid pearl, and only their upper left edges reach white.
 *
 * The kit (used by constructs.ts and plough.ts): `plate` (a tapering shell plate), `strut` (the frame), `light` and
 * `seam` (what shows in the gaps), `aegisLeg`, the walk (`step`, `stepBob`: from a phase of 0 to 1, so a walk may have
 * any number of frames) and the older `blade` and `pod`.
 *
 * The Sentinel is a wall with a lance: a kite shield nearly as tall as its body, broad shoulders, a long swept crest.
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
import { AEGIS_SHADE, SHELL_BANDS, shadeOf } from './shade';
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

/** A tapering plate from `a` to `b`: half width `w` across, half thickness `t` along `up`, `taper` left at `b`. */
export function plate(
  a: V3,
  b: V3,
  w: number,
  t: number,
  taper: number | readonly [number, number],
  name: string,
  up: V3 = [1, 0, 0],
  x: Partial<Prim> = {},
): Prim {
  return p('box', mul(add(a, b), 0.5), [w, t, len(sub(b, a)) / 2], PEARL, name, {
    rot: alongZ(sub(b, a), up),
    round: Math.min(w, t) * 0.35,
    rim: true,
    under: true,
    endScale: taper,
    ...x,
  });
}

/** The inner frame: a dark violet strut, never lit past a dull mid tone, so the shell reads as a shell. */
export function strut(a: V3, b: V3, r: number, name: string, x: Partial<Prim> = {}): Prim {
  return p('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], VIOLET, name, {
    rot: alongZ(sub(b, a)),
    hi: 2,
    ...x,
  });
}

/** A block of the inner frame. */
export const frameBox = (c: V3, size: V3, name: string, x: Partial<Prim> = {}): Prim =>
  p('box', c, size, VIOLET, name, { hi: 2, round: Math.min(...size) * 0.4, ...x });

/** A slab of teal light behind the plates: it shows as the shape of the gap between them. */
export function light(c: V3, size: V3, name: string, tone: number, x: Partial<Prim> = {}): Prim {
  return p('box', c, size, TEAL, name, { glow: tone, round: 0.2, ...x });
}

/** Turns a primitive about its own middle (`r` before its own rotation). */
export const turn = (q: Prim, r: M3): Prim => ({ ...q, rot: mm(r, q.rot) });

/** Places locally built parts: rotate by `r`, then move to `t`. */
export const place = (ps: readonly Prim[], r: M3, t: V3): Prim[] =>
  ps.map((q) => ({ ...q, c: add(mv(r, q.c), t), rot: mm(r, q.rot) }));

/** The arc rifle's discharge (emissive overlay). */
export const ARC_FLASH: Grid = {
  rows: ['...a...', '.a.b.a.', '..cdc..', 'abdddba', '..cdc..', '.a.b.a.', '...a...'],
  key: { a: TEAL[1] as number, b: TEAL[2] as number, c: TEAL[3] as number, d: TEAL[4] as number },
};

export interface Model {
  prims: Prim[];
  decals: Decal[];
  overlays?: Overlay[];
}

/** Battle poses of the Sentinel body (P1): idle, a walk of any number of frames, the lance raised, and firing. */
export type SentinelPose = 'idle' | 'walk' | 'aim' | 'shoot';

export interface Step {
  /** The foot, ahead of or behind the hip. */
  dx: number;
  lift: number;
  /** 0 (planted) to 1 (highest). */
  up: number;
}

/**
 * Where a foot is at `phase` (0 to 1 is one full stride of both legs; add 0.5 for the other leg). The foot is planted
 * for `stance` of the stride, sliding back under the body, then swings forward. `snap` over 1 makes the swing late and
 * quick: the Aegis hold and snap, the Pale drag and twitch.
 */
export function step(phase: number, reach: number, lift: number, stance = 0.56, snap = 1.5): Step {
  const t = ((phase % 1) + 1) % 1;
  if (t < stance) return { dx: reach * (1 - (2 * t) / stance), lift: 0, up: 0 };
  const u = (t - stance) / (1 - stance);
  const e = u ** snap;
  const k = e / (e + (1 - u) ** snap);
  const up = Math.sin(Math.PI * u);
  return { dx: reach * (2 * k - 1), lift: lift * up, up };
}

/** The body's drop at `phase`, 0 or 1 art px: down as each foot lands, up as the legs pass. */
export const stepBob = (phase: number): number =>
  Math.cos(4 * Math.PI * phase) > 0.01 ? Z_PER_PX : 0;

/** A clean breathing bob for a frame of the 4-frame idle, in art px (0, 1, 1, 0). */
export const idleBob = (frame: number): number =>
  frame % 4 === 1 || frame % 4 === 2 ? Z_PER_PX : 0;

/** Seam brightness for a pose. */
export const pulseAt = (pose: SentinelPose, frame: number): number =>
  pose === 'shoot' && frame === 0
    ? 4
    : pose === 'aim' || pose === 'shoot'
      ? 3
      : pose === 'idle' && frame % 4 >= 2
        ? 3
        : 2;

/** Recoil of a shot, 1 on the discharge and gone by the third frame (however many the pose has). */
export const recoil = (pose: SentinelPose, frame: number): number =>
  pose === 'shoot' ? ([1, 0.45][frame] ?? 0.1) : 0;

export interface LegLook {
  hip: V3;
  /** How far out the knee and the foot stand. */
  out: number;
  /** Size of the whole leg and girth of its plates. */
  k: number;
  w: number;
  pulse: number;
  /** Tone shift of the thigh and the greave (default -1: the legs sit darker than the body). */
  shade?: number;
}

/**
 * An armoured digitigrade leg: thigh plate, knee cop, flared greave, a hock spur and a tapering hoof over a dark strut
 * frame, with light in the knee.
 */
export function aegisLeg(side: -1 | 1, st: Step, l: LegLook, name = ''): Prim[] {
  const s = `${name}${side < 0 ? 'R' : 'L'}`;
  const { k, w } = l;
  const hip = l.hip;
  const knee: V3 = [
    hip[0] + 6.4 * k + st.dx * 0.55 + st.up * 2,
    side * l.out,
    19 * k + st.lift * 0.7,
  ];
  const ankle: V3 = [hip[0] - 3 * k + st.dx - st.up * 1.4, side * (l.out + 0.8), 8 * k + st.lift];
  const toe: V3 = [ankle[0] + 11 * k, ankle[1] + side * 0.8, 1.5 + st.lift * 0.8];
  return [
    strut(hip, knee, 2.5 * w, `thighbone${s}`),
    strut(knee, ankle, 2 * w, `shinbone${s}`),
    strut(ankle, add(toe, [-6 * k, 0, 1.6]), 1.9 * w, `pastern${s}`),
    plate(
      add(hip, [2.2 * w, side * 0.8, 2]),
      add(knee, [0.8, side * 0.4, 3.4]),
      4.4 * w,
      2.6 * w,
      [0.62, 0.7],
      `thigh${s}`,
      [1, 0, 0],
      { bias: l.shade ?? -1 },
    ),
    plate(
      add(hip, [-3 * w, side * 0.8, -0.6]),
      add(knee, [-3.6 * w, side * 0.4, 3]),
      3.2 * w,
      1.2 * w,
      [0.6, 0.8],
      `ham${s}`,
    ),
    plate(
      add(knee, [-3 * w, 0, -2.4]),
      add(ankle, [-2 * w, 0, 3]),
      2.4 * w,
      1 * w,
      [0.6, 0.8],
      `calf${s}`,
    ),
    p(
      'ell',
      add(knee, [0.2, side * 1.7 * w, 0.2]),
      [2.1 * w, 1.7 * w, 2.1 * w],
      TEAL,
      `kneeglow${s}`,
      { glow: l.pulse },
    ),
    plate(
      add(knee, [2.7 * w, 0, 3]),
      add(knee, [1 * w, 0, -3.6]),
      2.5 * w,
      1.5 * w,
      [0.55, 0.8],
      `cop${s}`,
      [1, 0, 0],
      { bias: 1 },
    ),
    plate(
      add(knee, [-0.4, 0, -3.8]),
      add(ankle, [2.6 * w, 0, -1.6]),
      2.1 * w,
      1.8 * w,
      [1.6, 1.1],
      `greave${s}`,
      [1, 0, 0],
      { bias: l.shade ?? -1 },
    ),
    plate(
      add(ankle, [-1.6, 0, 0]),
      add(ankle, [-5.4 * k, 0, 8 * k]),
      1.6 * w,
      1.7 * w,
      [0.5, 0.15],
      `spur${s}`,
      [1, 0, 1],
    ),
    plate(add(ankle, [1.4, 0, -4 * k]), toe, 3.4 * w, 2 * w, [0.42, 0.4], `foot${s}`, [0, 0, 1]),
  ];
}

/** Kite shield, built facing +x with its middle at the origin: two angled halves in two tiers over a dark core. */
function kite(pulse: number): Prim[] {
  const out: Prim[] = [];
  for (const h of [-1, 1] as const) {
    const fold = rotZ(h * 0.42);
    out.push(
      turn(plate([0, h * 4.8, 1], [-1.4, h * 5.4, 18], 4.2, 1.1, [0.9, 1], `kite${h}`), fold),
      turn(plate([0, h * 4.8, -1.4], [0.8, h * 1.8, -21], 4.2, 1.1, [0.2, 1], `kitelow${h}`), fold),
    );
  }
  out.push(
    frameBox([-1.8, 0, 1], [1, 5, 15], 'kiteback'),
    light([0.6, 0, 9.4], [0.8, 1.9, 7], 'kiteglow', pulse),
    light([0.9, 0, -8], [0.6, 1.1, 5], 'kiteglow', pulse),
    plate([2.2, 0, 3.4], [2, 0, -4.6], 2.6, 1.2, [0.3, 0.8], 'kiteboss', [1, 0, 0], { bias: 1 }),
  );
  return out;
}

/**
 * A shoulder shell, built from its inner edge at the origin outward along +y (or -y): three lames, each steeper and
 * narrower than the one above it, over a dark core, with light under the first.
 */
export function shoulder(side: -1 | 1, name: string, pulse: number, k: number): Prim[] {
  const at = (x: number, y: number, z: number): V3 => [x * k, side * y * k, z * k];
  return [
    frameBox(at(0, 5, -4.4), [4 * k, 4 * k, 3 * k], `${name}in`),
    plate(at(0, 0, 0), at(0, 10.4, -3), 6 * k, 1.6 * k, [0.7, 0.9], `${name}1`, [0, 0, 1]),
    plate(at(0, 1, 1.4), at(0, 11.6, -2), 1.4 * k, 1.4 * k, [0.7, 0.6], `${name}ridge`, [0, 0, 1], {
      bias: 1,
    }),
    light(at(0, 7.6, -5), [4.4 * k, 2.6 * k, 0.9 * k], `${name}glow`, pulse),
    plate(at(0, 8.4, -4.6), at(0, 12.4, -10.4), 5 * k, 1.3 * k, [0.8, 1], `${name}2`, [
      0,
      side,
      0.6,
    ]),
    plate(at(0, 10.6, -10.6), at(0, 10.8, -18), 3.8 * k, 1.1 * k, [0.2, 0.8], `${name}3`, [
      0,
      side,
      0,
    ]),
  ];
}

/** The Sentinel's body; `prime` leaves off the crest and the arms, which Kel-Vas has of its own (constructs.ts). */
export function sentinel(
  frame: number,
  pose: SentinelPose = 'idle',
  phase = frame / 4,
  prime = false,
): Model {
  const walking = pose === 'walk';
  const aiming = pose === 'aim' || pose === 'shoot';
  const kick = recoil(pose, frame) * 2;
  const bob = walking ? stepBob(phase) : pose === 'idle' ? idleBob(frame) : 1;
  const pulse = pulseAt(pose, frame);
  const out: Prim[] = [];
  const hi = (v: V3): V3 => [v[0] - kick * 0.5, v[1], v[2] - bob];

  for (const side of [-1, 1] as const) {
    const st: Step = walking
      ? step(phase + (side < 0 ? 0 : 0.5), 6, 3.6)
      : { dx: aiming ? side * 3.4 : side * 1.2, lift: 0, up: 0 };
    out.push(
      ...aegisLeg(side, st, {
        hip: [-1, side * 5.4, 30 - bob * 0.5],
        out: 7.8,
        k: 1,
        w: 1,
        pulse,
      }),
    );
  }

  // Hips and waist: a thin dark waist between a keel of hanging plates and the breastplate.
  out.push(
    frameBox(hi([-1, 0, 31]), [3.6, 6.4, 2.6], 'pelvis'),
    strut(hi([-1.6, 0, 31]), hi([-0.8, 0, 40]), 3.4, 'waist'),
    plate(hi([3, 0, 34.6]), hi([5, 0, 22]), 3.2, 1.3, [0.35, 0.8], 'tasset', [1, 0, 0], {
      bias: -1,
    }),
    plate(hi([-4, 0, 34.6]), hi([-6, 0, 24]), 3.4, 1.2, [0.4, 0.8], 'tail'),
  );
  for (const side of [-1, 1] as const)
    out.push(
      plate(
        hi([-1.6, side * 6, 35]),
        hi([-2.4, side * 10, 24.6]),
        3.6,
        1.2,
        [0.5, 0.8],
        `hipplate${side}`,
        [0, side, 0],
        { bias: -1 },
      ),
    );

  // Torso: two breastplates raked off a glowing keel, over a black-violet drum.
  const chest = hi([0, 0, 45]);
  out.push(
    frameBox(add(chest, [-0.8, 0, 0]), [4, 7, 6.6], 'drum', { round: 2 }),
    light(add(chest, [4.6, 0, 1.6]), [0.9, 2.1, 4.8], 'keel', pulse + 1),
    light(add(chest, [-4.8, 0, 1]), [0.8, 1.3, 4.6], 'backglow', pulse),
  );
  for (const side of [-1, 1] as const)
    out.push(
      turn(
        plate(
          add(chest, [2.2, side * 6, 7]),
          add(chest, [4.6, side * 3.4, -6.6]),
          4.6,
          2,
          [0.45, 0.8],
          `breast${side}`,
        ),
        rotZ(side * 0.3),
      ),
      plate(
        add(chest, [-4.4, side * 4.8, 6.6]),
        add(chest, [-4.8, side * 3, -6.4]),
        3.6,
        1.6,
        [0.5, 0.8],
        `backplate${side}`,
      ),
      plate(
        add(chest, [2.6, side * 2.8, 9.6]),
        add(chest, [-1.6, side * 7, 7.6]),
        2.6,
        1.3,
        [0.7, 0.8],
        `collar${side}`,
        [0, 0, 1],
      ),
    );

  // Head: a broad helm with a black face, and across it a chevron of light, two slits raked down to the middle: it
  // scowls from the front and shows a hard slash from the side. The crest starts behind the brow and sweeps back.
  const head = hi([2.4, 0, 57.6]);
  out.push(
    strut(add(head, [-1.6, 0, -6]), add(head, [-0.6, 0, -1]), 2.2, 'neck'),
    frameBox(add(head, [0.6, 0, -0.6]), [3.4, 4, 3.8], 'face', { hi: 1 }),
    plate(
      add(head, [4, 0, 3.8]),
      add(head, [-5.6, 0, 4]),
      4.4,
      1.7,
      [0.9, 1.1],
      'helm',
      [0, 0, 1],
      { bias: 1 },
    ),
    plate(add(head, [4.6, 0, -2.6]), add(head, [3, 0, -7]), 2.2, 1.2, [0.4, 0.8], 'chin'),
    plate(
      add(head, [-0.6, 0, 5]),
      add(head, [-14.4, 0, 9.6]),
      1.3,
      3.2,
      [0.5, 0.2],
      'crest',
      [0, 0, 1],
      { bias: 1 },
    ),
  );
  for (const side of [-1, 1] as const)
    out.push(
      light(add(head, [4.3, side * 2, 0.5]), [0.7, 2.3, 1.05], 'eye', 2, {
        rot: rotX(side * 0.5),
      }),
      plate(
        add(head, [1.4, side * 4.2, 2.6]),
        add(head, [1, side * 3.6, -5.6]),
        2.8,
        0.9,
        [0.55, 0.8],
        `cheek${side}`,
        [0, side, 0],
      ),
    );

  // Pauldrons: they hang clear of the body, and open a little as the machine draws power.
  const flare = pose === 'idle' && frame % 4 === 2 ? 0.8 : 0;
  for (const side of [-1, 1] as const)
    out.push(
      ...place(
        shoulder(side, side < 0 ? 'shellR' : 'shellL', pulse, 1),
        I3,
        hi([-0.8, side * (8 + flare), 54.6]),
      ),
    );

  if (prime) return { prims: out.filter((q) => q.part !== part('crest')), decals: [] };

  // Right arm: the arc lance, two long prongs closing on a bar of light.
  const shR = hi([-1, -11, 49]);
  const elR = aiming ? hi([0, -14, 41]) : hi([-1, -14.4, 39]);
  const grip = aiming ? hi([8 - kick, -10.6, 43]) : hi([7, -12.6, 33]);
  const dir: V3 = aiming ? [1, 0.06, 0.02] : [0.9, 0.1, -0.42];
  const g = (t: number, y = 0, z = 0): V3 => add(add(grip, mul(dir, t)), [0, y, z]);
  out.push(
    strut(shR, elR, 2.1, 'upperR'),
    strut(elR, grip, 1.9, 'lowerR'),
    plate(
      add(elR, [-1, -0.6, 1.4]),
      add(grip, [-1, -0.8, 1.6]),
      2.8,
      2.2,
      [0.8, 0.8],
      'foreR',
      [0, 0, 1],
    ),
    p('box', g(1), [2.2, 2.7, 4.4], VIOLET, 'lancebody', {
      rot: alongZ(dir),
      round: 0.7,
      hi: 2,
      rim: true,
    }),
    plate(g(-2, 0, 2.7), g(18, 0, 1.6), 1.8, 1.5, [0.5, 0.5], 'prong', [0, 0, 1]),
    plate(g(0, 0, -2.7), g(13, 0, -2), 1.5, 1.2, [0.5, 0.5], 'prong2', [0, 0, 1]),
    seam(g(3, 0, -0.2), g(14, 0, -0.2), 'lance', pulse + 1, 1),
  );

  // Left arm: the shield, a kite nearly as tall as the body, carried across it; swung aside to fire.
  const shL = hi([-1, 11, 49]);
  const elL = aiming ? hi([1, 15, 40]) : hi([2, 14.4, 39]);
  const handL = aiming ? hi([7, 14, 36]) : hi([8, 11, 35]);
  out.push(
    strut(shL, elL, 2.1, 'upperL'),
    strut(elL, handL, 2, 'lowerL'),
    ...place(
      kite(pulse),
      mm(rotZ(aiming ? 0.7 : 0.36), rotY(-0.12)),
      add(handL, aiming ? [2.6, 2, -1] : [3.6, 1.4, -3]),
    ),
  );
  const m: Model = { prims: out, decals: [] };
  if (pose === 'shoot' && frame === 0) m.overlays = [{ at: g(20), grid: ARC_FLASH }];
  return m;
}

export function sentinelPrims(f: Facing, frame = 0): Prim[] {
  return sentinelModel(f, frame).prims;
}

function sentinelModel(f: Facing, frame: number): Model {
  return { prims: place(sentinel(frame).prims, facingFrame(f), [0, 0, 0]), decals: [] };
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
    bands: SHELL_BANDS,
    shade: shadeOf(m.prims, AEGIS_SHADE),
  });
}
