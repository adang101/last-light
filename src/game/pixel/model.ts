/**
 * Shared sculpting helpers for the P1 battle units (rig.ts primitives): a model is primitives plus
 * pinned decals plus emissive overlays (muzzle flashes), in model space (x forward, y to the unit's
 * left, z up, 1 unit ~ 1 px before the unit's scale). Each unit module owns a block of part ids so
 * seams between its parts are stable whatever order the units are baked in.
 */
import type { Grid } from './buffer';
import type { Ramp } from './palette';
import {
  I3,
  add,
  alongX,
  alongZ,
  dot,
  len,
  mm,
  mul,
  mv,
  rotX,
  rotY,
  rotZ,
  sub,
  type Decal,
  type M3,
  type Overlay,
  type Prim,
  type Shape,
  type V3,
} from './rig';

export interface Model {
  prims: Prim[];
  decals: Decal[];
  overlays?: Overlay[];
}

/** A part-id allocator: names map to ids from `base` up (seams are drawn between different ids). */
export function partIds(base: number): (name: string) => number {
  let next = base;
  const ids: Record<string, number> = {};
  return (name) => (ids[name] ??= ++next);
}

/** A primitive builder bound to a part allocator. */
export function primMaker(part: (name: string) => number) {
  return (
    shape: Shape,
    c: V3,
    size: V3,
    ramp: Ramp,
    name: string,
    extra: Partial<Prim> = {},
  ): Prim => ({ shape, c, size, rot: I3, ramp, part: part(name), ...extra });
}

/** Rotate then translate primitives. */
export function xform(ps: readonly Prim[], r: M3, t: V3): Prim[] {
  return ps.map((p) => ({ ...p, c: add(mv(r, p.c), t), rot: mm(r, p.rot) }));
}

/** Rotate then translate a whole model (primitives, decals and overlays). */
export function xformModel(m: Model, r: M3, t: V3): Model {
  return {
    prims: xform(m.prims, r, t),
    decals: m.decals.map((d) => ({ ...d, at: add(mv(r, d.at), t), n: mv(r, d.n) })),
    ...(m.overlays ? { overlays: m.overlays.map((o) => ({ ...o, at: add(mv(r, o.at), t) })) } : {}),
  };
}

/** Rotate a model about a pivot point. */
export function pivotModel(m: Model, r: M3, pivot: V3): Model {
  const moved = xformModel(xformModel(m, I3, mul(pivot, -1)), r, pivot);
  return moved;
}

/** Lowest world z of a set of primitives (their bounding extents). */
export function lowest(ps: readonly Prim[]): number {
  let z = Infinity;
  for (const q of ps) {
    if (q.cut) continue;
    const [ax, ay, az] = [q.rot[0][2], q.rot[1][2], q.rot[2][2]];
    const ext =
      q.shape === 'cap'
        ? Math.abs(az) * q.size[1] + q.size[0]
        : Math.abs(ax) * q.size[0] + Math.abs(ay) * q.size[1] + Math.abs(az) * q.size[2];
    z = Math.min(z, q.c[2] - ext * (q.shape === 'ell' ? 0.8 : 1));
  }
  return z;
}

/** Dim every emissive tone by `k` (a destroyed construct's seams go dark), never below tone 0. */
export function dimGlow(ps: readonly Prim[], k: number): Prim[] {
  return ps.map((p) => (p.glow === undefined ? p : { ...p, glow: Math.max(0, p.glow - k) }));
}

/** Swap one ramp for another across a model's primitives (state looks: enraged seams, cloak). */
export function swapRamp(ps: readonly Prim[], from: Ramp, to: Ramp): Prim[] {
  return ps.map((p) =>
    p.ramp === from
      ? { ...p, ramp: to, glow: p.glow === undefined ? p.glow : Math.min(p.glow, to.length - 1) }
      : p,
  );
}

/**
 * The generic death pose for constructs and aliens: the model topples onto its side, slewed off the
 * facing so it never lies foreshortened down the camera axis (the Marine's downed rule), rolled a
 * little toward the camera, then dropped onto the ground. `yaw` is the facing frame the model was built
 * in (model space, before the facing is applied); the result is in world space.
 */
export function topple(m: Model, yaw: M3, opts: { roll?: number; along?: number } = {}): Model {
  const along = (a: number): V3 => mv(yaw, mv(rotZ(a), [1, 0, 0]));
  const across = (a: number): number => Math.abs(along(a)[0] - along(a)[1]);
  const slewAngle = [Math.PI / 8, -Math.PI / 8, (3 * Math.PI) / 8, (-3 * Math.PI) / 8].reduce(
    (best, a) => (across(a) > across(best) + 1e-6 ? a : best),
  );
  const axis = along(slewAngle);
  let side: V3 = [-axis[1], axis[0], 0];
  if (side[0] + side[1] < 0) side = mul(side, -1);
  const lie = (roll: number): M3 =>
    mm(yaw, mm(rotZ(slewAngle), mm(rotX(roll), rotY(-Math.PI / 2))));
  const chest = (roll: number): V3 => mv(lie(roll), [1, 0, 0]);
  const r0 = opts.roll ?? 0.45;
  const roll = dot(chest(r0), side) > dot(chest(-r0), side) ? r0 : -r0;
  let out = xformModel(m, lie(roll), [0, 0, 0]);
  if (opts.along !== undefined) out = xformModel(out, I3, mul(axis, opts.along));
  else {
    // Centre the lying body on the feet anchor.
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const q of out.prims) {
      x0 = Math.min(x0, q.c[0]);
      x1 = Math.max(x1, q.c[0]);
      y0 = Math.min(y0, q.c[1]);
      y1 = Math.max(y1, q.c[1]);
    }
    out = xformModel(out, I3, [-(x0 + x1) / 2, -(y0 + y1) / 2, 0]);
  }
  out = xformModel(out, I3, [0, 0, -lowest(out.prims) - 0.6]);
  return out;
}

/** A steady number in [0, 1) for a part (its scatter is the same in every bake). */
const chance = (part: number, salt: number): number => {
  const v = Math.sin(part * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * What held the shells on is gone: a fallen body (world space) lies whole in its frame while its plates (the parts of
 * `shell`'s ramp) slip off it. Each slides up to `spread` along the ground, tips by up to `tip` radians, and comes to
 * rest at `sink` of the height it had (0 on the ground, 1 where it was).
 */
export function comeApart(
  m: Model,
  shell: Ramp,
  o: { spread: number; tip: number; sink: number },
): Model {
  const parts = new Map<number, Prim[]>();
  for (const q of m.prims) parts.set(q.part, [...(parts.get(q.part) ?? []), q]);
  const out: Prim[] = [];
  for (const [id, ps] of parts) {
    if (ps[0]?.ramp !== shell) {
      out.push(...ps);
      continue;
    }
    const c = mul(
      ps.reduce<V3>((t, q) => add(t, q.c), [0, 0, 0]),
      1 / ps.length,
    );
    const a = chance(id, 1) * 2 * Math.PI;
    const d = o.spread * chance(id, 2);
    const r = mm(
      rotX((chance(id, 3) * 2 - 1) * o.tip),
      mm(rotY((chance(id, 4) * 2 - 1) * o.tip), rotZ((chance(id, 5) * 2 - 1) * o.tip)),
    );
    const at: V3 = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d, 0];
    const moved = xform(xform(ps, I3, mul(c, -1)), r, at);
    out.push(...xform(moved, I3, [0, 0, Math.max(0, lowest(ps)) * o.sink - lowest(moved)]));
  }
  return { ...m, prims: out };
}

/** A rounded box spanning `a` to `b` (its local z), `w` x `d` half thickness. */
export function slabOf(
  mk: ReturnType<typeof primMaker>,
  a: V3,
  b: V3,
  w: number,
  d: number,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
  up: V3 = [1, 0, 0],
): Prim {
  const c = mul(add(a, b), 0.5);
  return mk('box', c, [w, d, len(sub(b, a)) / 2 + 0.5], ramp, name, {
    rot: alongZ(sub(b, a), up),
    round: Math.min(w, d) * 0.6,
    ...extra,
  });
}

/** A capsule between two points. */
export function capOf(
  mk: ReturnType<typeof primMaker>,
  a: V3,
  b: V3,
  r: number,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
): Prim {
  return mk('cap', mul(add(a, b), 0.5), [r, len(sub(b, a)) / 2, 0], ramp, name, {
    rot: alongZ(sub(b, a)),
    ...extra,
  });
}

/** An ellipsoid stretched between two points (its local z), with radii rx, ry across. */
export function podOf(
  mk: ReturnType<typeof primMaker>,
  a: V3,
  b: V3,
  rx: number,
  ry: number,
  ramp: Ramp,
  name: string,
  extra: Partial<Prim> = {},
): Prim {
  return mk('ell', mul(add(a, b), 0.5), [rx, ry, len(sub(b, a)) / 2 + rx * 0.4], ramp, name, {
    rot: alongZ(sub(b, a), [1, 0, 0]),
    ...extra,
  });
}

/** A frame for a barrel pointing along `dir` (re-exported for unit modules). */
export const barrel = (dir: V3): M3 => alongX(dir);

/** Two-bone IK: the middle joint for a root, an end target and a bend hint. */
export function ik(root: V3, end: V3, l1: number, l2: number, hint: V3): V3 {
  const d = sub(end, root);
  const dist = Math.min(len(d), l1 + l2 - 0.01);
  const l = len(d) || 1;
  const dir: V3 = [d[0] / l, d[1] / l, d[2] / l];
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const hp = sub(hint, mul(dir, dot(hint, dir)));
  const hl = len(hp) || 1;
  return add(add(root, mul(dir, a)), mul(hp, h / hl));
}

/** Hand-authored muzzle flashes (emissive overlays), keyed by FLASH-like ramps. */
export function flashGrid(r: Ramp, big = false): Grid {
  const key = { a: r[0] as number, b: r[1] as number, c: r[2] as number, d: r[3] as number };
  return big
    ? {
        rows: ['...a...', '.a.b.a.', '..bcb..', 'abcdcba', '..bcb..', '.a.b.a.', '...a...'],
        key,
      }
    : { rows: ['..a..', '.bcb.', 'acdca', '.bcb.', '..a..'], key };
}
