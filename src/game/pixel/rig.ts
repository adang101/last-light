/**
 * A tiny "sculpt then pixel" renderer for the style test's units. A unit is described as a handful of
 * solid primitives (rounded boxes, ellipsoids, capsules) in model space; for a facing we sample it once
 * per pixel centre through the battle's exact 2:1 isometric camera (orthographic, 30 degree elevation),
 * so all 8 facings, the aim pose and the downed pose come from one description and keep correct
 * handedness (no mirroring).
 *
 * The result is then treated like hand pixel art, not like a render:
 * - light is fixed in screen space (upper left, toward the viewer) and quantised to 3-5 hard tones per
 *   material ramp; no gradients, no dithering, no anti-aliasing;
 * - single stray tone pixels are cleaned up;
 * - where one part overlaps another, the part behind gets a 1 px line in its own darkest tone
 *   (selective inner lines, the "plate seams" of the references);
 * - a 1 px dark outline is grown around the silhouette.
 */
import { PixelBuffer, gridSize, outline, stamp, type Grid } from './buffer';
import { OUTLINE, TRANSPARENT, type Ramp } from './palette';

export type V3 = readonly [number, number, number];
/** Rotation as three column vectors (local x, y, z axes in world space). */
export type M3 = readonly [V3, V3, V3];

export const I3: M3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Matrix (columns) times vector. */
export function mv(m: M3, v: V3): V3 {
  return [
    m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2],
    m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2],
    m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2],
  ];
}
/** Transpose times vector (world to local for a rotation). */
export function mtv(m: M3, v: V3): V3 {
  return [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
}
export function mm(a: M3, b: M3): M3 {
  return [mv(a, b[0]), mv(a, b[1]), mv(a, b[2])];
}
export function rotX(t: number): M3 {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [
    [1, 0, 0],
    [0, c, s],
    [0, -s, c],
  ];
}
export function rotY(t: number): M3 {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [
    [c, 0, -s],
    [0, 1, 0],
    [s, 0, c],
  ];
}
export function rotZ(t: number): M3 {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return [
    [c, s, 0],
    [-s, c, 0],
    [0, 0, 1],
  ];
}
/** A frame whose local z axis points along `dir` (for limbs and barrels). */
export function alongZ(dir: V3, up: V3 = [0, 0, 1]): M3 {
  const z = norm(dir);
  let x = cross(up, z);
  if (len(x) < 1e-4) x = cross([1, 0, 0], z);
  x = norm(x);
  const y = cross(z, x);
  return [x, y, z];
}
/** A frame whose local x axis points along `dir`. */
export function alongX(dir: V3, up: V3 = [0, 0, 1]): M3 {
  const x = norm(dir);
  let y = cross(up, x);
  if (len(y) < 1e-4) y = cross(x, [0, 1, 0]);
  y = norm(y);
  const z = cross(x, y);
  return [x, y, z];
}

export type Shape = 'box' | 'ell' | 'cap';

/**
 * One solid. `size` is the box half extents, the ellipsoid radii, or for a capsule (radius, half
 * length along local z, unused). `round` rounds a box's edges. `part` groups primitives that should
 * not get seam lines between them. `glow` uses a fixed tone (emissive), `bias` shifts the lit tone.
 */
export interface Prim {
  shape: Shape;
  c: V3;
  rot: M3;
  size: V3;
  round?: number;
  ramp: Ramp;
  part: number;
  glow?: number;
  bias?: number;
  /** Subtractive: carves its volume out of the other primitives (never drawn itself). */
  cut?: boolean;
  /** Top/left edge highlight: a tone lighter (or that many) where the part meets empty space above or left. */
  rim?: boolean | number;
  /**
   * Boxes only: how much wider (+) or narrower (-) the top (local +z) is than the middle, as a fraction of the half
   * extent, along local x and y. The bottom goes the other way.
   */
  taper?: readonly [number, number];
  /** With `RenderOpts.plate`: never throws a cast shadow (thin or emissive things). */
  noCast?: boolean;
  /** With `RenderOpts.plate`: takes no cast shadow, so a big flat plate stays one clean shape. */
  clean?: boolean;
  /** Minimum and maximum tone for lit shading (default 1 .. ramp length - 1). */
  lo?: number;
  hi?: number;
  /**
   * Boxes and capsules only: how much of `size` across is left at the far end (local +z), so 0.3 is a blade that runs
   * to a point and 1.6 a flared greave. A pair tapers local x and y apart. Absent: the same all along.
   */
  endScale?: number | readonly [number, number];
  /** Lower/right edge line: one tone darker where the part meets empty space (or a part behind) below or right. */
  under?: boolean;
}

/** The cross-section of a primitive at local z `qz`: the scale of its x and y sizes there, and the slope to correct for. */
function endScaleAt(p: Prim, qz: number): [number, number, number] {
  const t = p.endScale as number | readonly [number, number];
  const [tx, ty] = typeof t === 'number' ? [t, t] : t;
  const h = p.shape === 'cap' ? p.size[1] : p.size[2];
  const u = h > 0 ? Math.max(0, Math.min(1, (qz + h) / (2 * h))) : 0;
  const w = p.shape === 'cap' ? [p.size[0], p.size[0]] : [p.size[0], p.size[1]];
  const slope = Math.max(
    ((w[0] as number) * Math.abs(1 - tx)) / (2 * h || 1),
    ((w[1] as number) * Math.abs(1 - ty)) / (2 * h || 1),
  );
  return [1 + (tx - 1) * u, 1 + (ty - 1) * u, 1 / Math.sqrt(1 + slope * slope)];
}

/** Signed distance to a tapered box or capsule (a safe under-estimate, so the ray march never oversteps). */
function sdEndScale(p: Prim, q0: number, q1: number, q2: number): number {
  const [kx, ky, safe] = endScaleAt(p, q2);
  const s = p.size;
  if (p.shape === 'cap') {
    const z = Math.max(-s[1], Math.min(s[1], q2));
    return (Math.hypot(q0, q1, q2 - z) - s[0] * kx) * safe;
  }
  const sx = s[0] * kx;
  const sy = s[1] * ky;
  const r = Math.min(p.round ?? 0, sx, sy);
  const dx = Math.abs(q0) - (sx - r);
  const dy = Math.abs(q1) - (sy - r);
  const dz = Math.abs(q2) - (s[2] - r);
  const o = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
  return (o + Math.min(Math.max(dx, dy, dz), 0) - r) * safe;
}

/** Signed distance to a tapered box: the cross-section scaled to the height, kept a safe under-estimate. */
function sdTaper(p: Prim, q0: number, q1: number, q2: number): number {
  const s = p.size;
  const t = p.taper as readonly [number, number];
  const h = Math.max(-1, Math.min(1, q2 / s[2]));
  const kx = 1 + t[0] * h;
  const ky = 1 + t[1] * h;
  const r = p.round ?? 0;
  const dx = Math.abs(q0) / kx - (s[0] - r);
  const dy = Math.abs(q1) / ky - (s[1] - r);
  const dz = Math.abs(q2) - (s[2] - r);
  const o = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
  return (o + Math.min(Math.max(dx, dy, dz), 0) - r) * Math.min(1, kx, ky) * 0.92;
}

function sdLocal(p: Prim, q: V3): number {
  if (p.endScale !== undefined && p.shape !== 'ell') return sdEndScale(p, q[0], q[1], q[2]);
  const s = p.size;
  if (p.taper) return sdTaper(p, q[0], q[1], q[2]);
  if (p.shape === 'box') {
    const r = p.round ?? 0;
    const dx = Math.abs(q[0]) - (s[0] - r);
    const dy = Math.abs(q[1]) - (s[1] - r);
    const dz = Math.abs(q[2]) - (s[2] - r);
    const o = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
    return o + Math.min(Math.max(dx, dy, dz), 0) - r;
  }
  if (p.shape === 'ell') {
    const k0 = Math.hypot(q[0] / s[0], q[1] / s[1], q[2] / s[2]);
    const k1 = Math.hypot(q[0] / (s[0] * s[0]), q[1] / (s[1] * s[1]), q[2] / (s[2] * s[2]));
    return k1 === 0 ? -Math.min(s[0], s[1], s[2]) : (k0 * (k0 - 1)) / k1;
  }
  const z = Math.max(-s[1], Math.min(s[1], q[2]));
  return Math.hypot(q[0], q[1], q[2] - z) - s[0];
}

/** Signed distance from a world point to a primitive. */
export function sd(p: Prim, w: V3): number {
  return sdLocal(p, mtv(p.rot, sub(w, p.c)));
}

/** sd() without allocations (same arithmetic, so the same result to the last bit). */
function sdAt(p: Prim, wx: number, wy: number, wz: number): number {
  const v0 = wx - p.c[0];
  const v1 = wy - p.c[1];
  const v2 = wz - p.c[2];
  const m = p.rot;
  const q0 = m[0][0] * v0 + m[0][1] * v1 + m[0][2] * v2;
  const q1 = m[1][0] * v0 + m[1][1] * v1 + m[1][2] * v2;
  const q2 = m[2][0] * v0 + m[2][1] * v1 + m[2][2] * v2;
  if (p.endScale !== undefined && p.shape !== 'ell') return sdEndScale(p, q0, q1, q2);
  const s = p.size;
  if (p.taper) return sdTaper(p, q0, q1, q2);
  if (p.shape === 'box') {
    const r = p.round ?? 0;
    const dx = Math.abs(q0) - (s[0] - r);
    const dy = Math.abs(q1) - (s[1] - r);
    const dz = Math.abs(q2) - (s[2] - r);
    const ex = dx > 0 ? dx : 0;
    const ey = dy > 0 ? dy : 0;
    const ez = dz > 0 ? dz : 0;
    const o = Math.sqrt(ex * ex + ey * ey + ez * ez);
    return o + Math.min(Math.max(dx, dy, dz), 0) - r;
  }
  if (p.shape === 'ell') {
    const a0 = q0 / s[0];
    const a1 = q1 / s[1];
    const a2 = q2 / s[2];
    const k0 = Math.sqrt(a0 * a0 + a1 * a1 + a2 * a2);
    const b0 = q0 / (s[0] * s[0]);
    const b1 = q1 / (s[1] * s[1]);
    const b2 = q2 / (s[2] * s[2]);
    const k1 = Math.sqrt(b0 * b0 + b1 * b1 + b2 * b2);
    return k1 === 0 ? -Math.min(s[0], s[1], s[2]) : (k0 * (k0 - 1)) / k1;
  }
  const z = Math.max(-s[1], Math.min(s[1], q2));
  const qz = q2 - z;
  return Math.sqrt(q0 * q0 + q1 * q1 + qz * qz) - s[0];
}

function radius(p: Prim): number {
  if (p.endScale !== undefined) {
    const k = Math.max(1, ...(typeof p.endScale === 'number' ? [p.endScale] : p.endScale));
    if (p.shape === 'cap') return p.size[0] * k + p.size[1];
    if (p.shape === 'box') return len([p.size[0] * k, p.size[1] * k, p.size[2]]);
  }
  if (p.shape === 'cap') return p.size[0] + p.size[1];
  if (p.taper)
    return len([
      p.size[0] * (1 + Math.abs(p.taper[0])),
      p.size[1] * (1 + Math.abs(p.taper[1])),
      p.size[2],
    ]);
  return len(p.size);
}

// --- the camera ----------------------------------------------------------------------------------
// World: X and Y are the battle grid axes (X runs down-right on screen, Y down-left), Z is up. The
// projection matches src/game/battle/iso.ts: 1 world unit along X is (+0.707, +0.354) screen px, so a
// tile side of 45.25 units is a 64 x 32 diamond; Z is scaled by cos 30 = 0.866.
const R2 = Math.SQRT1_2;
export const CAM_RIGHT: V3 = [R2, -R2, 0];
export const CAM_UP: V3 = [-0.5 * R2, -0.5 * R2, Math.cos(Math.PI / 6)];
/** Into the scene (away from the viewer). */
export const CAM_DIR: V3 = norm(cross(CAM_RIGHT, CAM_UP));
/** World units a screen pixel is, vertically, for a Z offset. */
export const Z_PER_PX = 1 / Math.cos(Math.PI / 6);

/**
 * An orthographic camera: screen right and up in world space, the view direction (into the scene) and the light
 * (toward the light, fixed in screen space: upper left and toward the viewer). The battle's isometric camera is the
 * default; the Eden war table (src/game/pixel/eden) looks from the south at its own tilt.
 */
export interface Cam {
  right: V3;
  up: V3;
  dir: V3;
  light: V3;
}

/** A camera from its screen axes (the view direction is right x up; the light follows the style's rule). */
export function makeCam(right: V3, up: V3): Cam {
  const dir = norm(cross(right, up));
  return {
    right,
    up,
    dir,
    light: norm(add(add(mul(right, -0.55), mul(up, 0.75)), mul(dir, -0.55))),
  };
}

/** The battle's 2:1 isometric camera. */
export const ISO_CAM: Cam = makeCam(CAM_RIGHT, CAM_UP);

export function project(w: V3, cam: Cam = ISO_CAM): { x: number; y: number; depth: number } {
  return { x: dot(w, cam.right), y: -dot(w, cam.up), depth: dot(w, cam.dir) };
}

export interface RenderOpts {
  w: number;
  h: number;
  /** Screen pixel of the model origin (the feet). */
  ox: number;
  oy: number;
  /** Model units to screen pixels (default 1). */
  scale?: number;
  /** Lit-tone thresholds on N.L (ascending). */
  bands?: readonly number[];
  /** Hand-authored pixel decals pinned to the model (world space), stamped after shading. */
  decals?: readonly Decal[];
  /** Emissive pixel grids (muzzle flashes) stamped after the outline, hidden only behind nearer parts. */
  overlays?: readonly Overlay[];
  /**
   * World-space clip planes (board pieces that continue into the next tile: walls, cliffs, roofs). The model is
   * intersected with the half-spaces x >= x0, x <= x1, y >= y0, y <= y1 (each optional); the cut faces are flat,
   * and no outline or rim light is drawn along them, so neighbouring tiles' pieces join without a seam.
   */
  clip?: Clip;
  /** Ray-march step budget a pixel (default 160; bigger scenes of many parts need more). */
  steps?: number;
  /** The camera (default: the battle's isometric one). */
  cam?: Cam;
  /** Extra shading of a lit pixel: the world point, the primitive hit and its tone in, the tone to use out (shade.ts). */
  shade?: (w: V3, prim: Prim, tone: number) => number;
  /** Plate shading (off by default, so nothing that does not ask for it changes): see PlateShading. */
  plate?: PlateShading;
}

/**
 * The stronger light of armoured figures: the ramp's top tone is kept for small specular hits, parts throw short cast
 * shadows on what is behind and below them, and a part well in front of another is cut out in outline ink.
 */
export interface PlateShading {
  /** N.L thresholds of the lit tones (tone 1 below the first); the ramp's top tone is left to the specular. */
  bands: readonly number[];
  /** N.H above this is a specular hit (the top tone). */
  spec: number;
  /** Reach of a cast shadow, in model units, and the lit tone it holds a surface to. */
  cast: number;
  shade: number;
  /** A seam is drawn in the outline colour where the nearer part stands this far in front (model units). */
  ink: number;
}

export interface Clip {
  x0?: number;
  x1?: number;
  y0?: number;
  y1?: number;
}

/** Signed distance to the clip box (positive outside) and the outward normal of the nearest plane. */
function clipDist(c: Clip, wx: number, wy: number): { d: number; n: V3 } {
  let d = -Infinity;
  let n: V3 = [0, 0, 1];
  if (c.x0 !== undefined && c.x0 - wx > d) {
    d = c.x0 - wx;
    n = [-1, 0, 0];
  }
  if (c.x1 !== undefined && wx - c.x1 > d) {
    d = wx - c.x1;
    n = [1, 0, 0];
  }
  if (c.y0 !== undefined && c.y0 - wy > d) {
    d = c.y0 - wy;
    n = [0, -1, 0];
  }
  if (c.y1 !== undefined && wy - c.y1 > d) {
    d = wy - c.y1;
    n = [0, 1, 0];
  }
  return { d, n };
}

/** True when a world point lies on (within `tol` of) one of the clip planes. */
function onClip(c: Clip, w: V3, tol = 1.7): boolean {
  return (
    (c.x0 !== undefined && Math.abs(w[0] - c.x0) < tol) ||
    (c.x1 !== undefined && Math.abs(w[0] - c.x1) < tol) ||
    (c.y0 !== undefined && Math.abs(w[1] - c.y0) < tol) ||
    (c.y1 !== undefined && Math.abs(w[1] - c.y1) < tol)
  );
}

/**
 * A hand-authored emissive grid pinned to a world point and stamped last, over the outline and into the
 * empty space around the figure (a muzzle flash), except where a nearer part of the model hides it.
 */
export interface Overlay {
  at: V3;
  grid: Grid;
  /** Screen offset of the grid's centre from the projected point, in pixels. */
  dx?: number;
  dy?: number;
}

/**
 * A hand-authored pixel grid pinned to a point on a model's surface. After the model is pixelled,
 * the grid is stamped centred on the point's screen pixel, but only when the surface faces the viewer
 * (`n` against the camera, above `minFacing`) and the point is not hidden behind another part. So a
 * shoulder marking, a vent or a bullet hole appears in exactly the facings where it should, with
 * the handedness of the model.
 */
export interface Decal {
  at: V3;
  n: V3;
  grid: Grid;
  minFacing?: number;
}

const DEFAULT_BANDS = [-0.15, 0.3, 0.68, 0.9];

/**
 * True when something of another part stands between a surface point and the light, within `reach`. A sphere trace over
 * the parts near the ray; emissives and `noCast` parts let the light through.
 */
function inShadow(
  prims: readonly Prim[],
  own: number,
  w: V3,
  n: V3,
  light: V3,
  reach: number,
): boolean {
  const from = add(w, mul(n, 0.5));
  const near: Prim[] = [];
  for (const q of prims) {
    if (q.part === own || q.cut || q.noCast || q.glow !== undefined) continue;
    const v = sub(q.c, from);
    const along = Math.max(0, Math.min(reach, dot(v, light)));
    if (len(sub(v, mul(light, along))) < radius(q)) near.push(q);
  }
  if (!near.length) return false;
  let t = 0.4;
  for (let i = 0; i < 40 && t < reach; i++) {
    let d = Infinity;
    for (const q of near)
      d = Math.min(
        d,
        sdAt(q, from[0] + light[0] * t, from[1] + light[1] * t, from[2] + light[2] * t),
      );
    if (d < 0.05) return true;
    t += Math.max(d, 0.2);
  }
  return false;
}

interface Hit {
  prim: number;
  depth: number;
  tone: number;
  /** World point (only kept when the render has clip planes). */
  w?: V3;
}

/** Sample the primitives at every pixel centre and return a finished, outlined pixel buffer. */
export function renderPrims(prims: readonly Prim[], o: RenderOpts): PixelBuffer {
  const bands = o.bands ?? DEFAULT_BANDS;
  const k = o.scale ?? 1;
  const clip = o.clip;
  const maxSteps = o.steps ?? 160;
  const cam = o.cam ?? ISO_CAM;
  const CAM_RIGHT = cam.right;
  const CAM_UP = cam.up;
  const CAM_DIR = cam.dir;
  const LIGHT = cam.light;
  const plate = o.plate;
  const HALF = norm(sub(LIGHT, CAM_DIR));
  const boxes = prims.map((p) => {
    const s = project(p.c, cam);
    const r = radius(p) + 0.5;
    // `br` pads the bound radius a little: the ellipsoid distance is an approximation.
    return { x0: s.x - r, x1: s.x + r, y0: s.y - r, y1: s.y + r, d: s.depth, r, br: r + 0.5 };
  });
  const hits: (Hit | null)[] = new Array(o.w * o.h).fill(null);
  const cand: number[] = [];
  for (let py = 0; py < o.h; py++)
    for (let px = 0; px < o.w; px++) {
      const sx = (px + 0.5 - o.ox) / k;
      const sy = (py + 0.5 - o.oy) / k;
      cand.length = 0;
      let tmin = Infinity;
      for (let i = 0; i < prims.length; i++) {
        const b = boxes[i] as (typeof boxes)[number];
        if (sx < b.x0 || sx > b.x1 || sy < b.y0 || sy > b.y1) continue;
        cand.push(i);
        tmin = Math.min(tmin, b.d - b.r);
      }
      if (!cand.length) continue;
      // Ray: origin on the screen plane through (sx, sy), marching along CAM_DIR.
      const org = add(mul(CAM_RIGHT, sx), mul(CAM_UP, -sy));
      let t = tmin - 1;
      let hit = -1;
      let anyCut = false;
      for (const i of cand) if ((prims[i] as Prim).cut) anyCut = true;
      const cd0 = CAM_DIR[0];
      const cd1 = CAM_DIR[1];
      const cd2 = CAM_DIR[2];
      for (let step = 0; step < maxSteps; step++) {
        const wx = org[0] + cd0 * t;
        const wy = org[1] + cd1 * t;
        const wz = org[2] + cd2 * t;
        let best = Infinity;
        let bi = -1;
        for (const i of cand) {
          const pr = prims[i] as Prim;
          if (pr.cut) continue;
          // Bounding-sphere early out: a primitive whose sphere is farther than the best distance so
          // far cannot be nearer (exact: the result is the same as evaluating every primitive).
          const e = best + (boxes[i] as (typeof boxes)[number]).br;
          if (e > 0 && e < Infinity) {
            const d0 = wx - pr.c[0];
            const d1 = wy - pr.c[1];
            const d2 = wz - pr.c[2];
            if (d0 * d0 + d1 * d1 + d2 * d2 >= e * e) continue;
          }
          const d = sdAt(pr, wx, wy, wz);
          if (d < best) {
            best = d;
            bi = i;
          }
        }
        // Cuts carve their volume out of everything (chipped concrete, broken tops).
        if (anyCut)
          for (const i of cand) {
            const pr = prims[i] as Prim;
            if (pr.cut) best = Math.max(best, -sdAt(pr, wx, wy, wz));
          }
        if (clip) best = Math.max(best, clipDist(clip, wx, wy).d);
        if (best < 0.02) {
          hit = bi;
          break;
        }
        t += Math.max(best * 0.9, 0.02);
        if (t > tmin + 400) break;
      }
      if (hit < 0) continue;
      const p = prims[hit] as Prim;
      const w = add(org, mul(CAM_DIR, t));
      let tn: number;
      const cutByClip = clip ? clipDist(clip, w[0], w[1]).d > -0.06 : false;
      if (p.glow !== undefined) tn = p.glow;
      else if (cutByClip && clip) {
        const l = dot(clipDist(clip, w[0], w[1]).n, LIGHT);
        let lit = 1;
        for (const b of bands) if (l > b) lit++;
        lit += p.bias ?? 0;
        tn = Math.max(p.lo ?? 1, Math.min(p.hi ?? p.ramp.length - 1, lit));
      } else {
        const e = 0.05;
        // The surface belongs to a cut when the carved volume is what stopped the ray.
        let src = p;
        let sign = 1;
        for (const i of cand) {
          const pr = prims[i] as Prim;
          if (pr.cut && -sd(pr, w) > sd(p, w) - 0.05) {
            src = pr;
            sign = -1;
          }
        }
        const n = mul(
          norm([
            sd(src, add(w, [e, 0, 0])) - sd(src, add(w, [-e, 0, 0])),
            sd(src, add(w, [0, e, 0])) - sd(src, add(w, [0, -e, 0])),
            sd(src, add(w, [0, 0, e])) - sd(src, add(w, [0, 0, -e])),
          ]),
          sign,
        );
        const l = dot(n, LIGHT);
        let lit = 1;
        if (plate) {
          const top = p.ramp.length - 1;
          for (const b of plate.bands) if (l > b) lit++;
          lit = Math.min(lit, top - 1) + (p.bias ?? 0);
          if (dot(n, HALF) > plate.spec) lit = top + (p.bias ?? 0);
          if (!p.clean && lit > plate.shade && inShadow(prims, p.part, w, n, LIGHT, plate.cast))
            lit = plate.shade;
        } else {
          for (const b of bands) if (l > b) lit++;
          lit += p.bias ?? 0;
        }
        tn = Math.max(p.lo ?? 1, Math.min(p.hi ?? p.ramp.length - 1, lit));
      }
      if (o.shade && p.glow === undefined) tn = o.shade(w, p, tn);
      hits[py * o.w + px] = clip
        ? { prim: hit, depth: t, tone: tn, w }
        : { prim: hit, depth: t, tone: tn };
    }

  despeckle(hits, prims, o.w, o.h);
  if (plate) settleOrphans(hits, prims, o.w, o.h);

  const out = new PixelBuffer(o.w, o.h);
  for (let y = 0; y < o.h; y++)
    for (let x = 0; x < o.w; x++) {
      const h = hits[y * o.w + x];
      if (!h) continue;
      const p = prims[h.prim] as Prim;
      let tn = h.tone;
      let ink = false;
      // Seam: a nearer, different part right next to this pixel -> this pixel is the line.
      if (p.glow === undefined) {
        for (const [dx, dy] of NEIGH) {
          const q = x + dx >= 0 && x + dx < o.w ? hits[(y + dy) * o.w + x + dx] : null;
          if (!q || y + dy < 0 || y + dy >= o.h) continue;
          const qp = prims[q.prim] as Prim;
          if (qp.part !== p.part && q.depth < h.depth - 1.6 / k) {
            tn = 0;
            if (!plate) break;
            if (q.depth < h.depth - plate.ink) ink = true;
          }
        }
      }
      // Rim light: the upper-left edge of a rimmed part catches the light.
      if (p.rim && tn > 0) {
        const up = y > 0 ? hits[(y - 1) * o.w + x] : null;
        const lf = x > 0 ? hits[y * o.w + x - 1] : null;
        const edge = (q: Hit | null | undefined): boolean =>
          !q || ((prims[q.prim] as Prim).part !== p.part && q.depth > h.depth + 1.6 / k);
        const open = clip && h.w ? onClip(clip, h.w) : false;
        if (!open && (edge(up) || edge(lf))) tn = Math.min(tn + Number(p.rim), p.ramp.length - 1);
        else if (p.under) {
          const dn = y < o.h - 1 ? hits[(y + 1) * o.w + x] : null;
          const rt = x < o.w - 1 ? hits[y * o.w + x + 1] : null;
          if (edge(dn) || edge(rt)) tn = Math.max(p.lo ?? 1, tn - 1);
        }
      }
      out.set(x, y, ink ? OUTLINE : (p.ramp[Math.min(tn, p.ramp.length - 1)] as number));
    }
  for (const d of o.decals ?? []) {
    if (dot(norm(d.n), CAM_DIR) > -(d.minFacing ?? 0.2)) continue;
    const s = project(d.at, cam);
    const cx = Math.floor(o.ox + s.x * k);
    const cy = Math.floor(o.oy + s.y * k);
    const h = cx >= 0 && cy >= 0 && cx < o.w && cy < o.h ? hits[cy * o.w + cx] : null;
    if (!h || h.depth < s.depth - 2.5) continue;
    const { w, h: gh } = gridSize(d.grid);
    const tmp = new PixelBuffer(w, gh);
    stamp(tmp, d.grid, 0, 0);
    const x0 = cx - (w >> 1);
    const y0 = cy - (gh >> 1);
    for (let j = 0; j < gh; j++)
      for (let i = 0; i < w; i++) {
        const c = tmp.get(i, j);
        if (c !== TRANSPARENT && out.get(x0 + i, y0 + j) !== TRANSPARENT)
          out.set(x0 + i, y0 + j, c);
      }
  }
  if (clip) clipOutline(out, hits, clip);
  else outline(out, OUTLINE);
  for (const ov of o.overlays ?? []) {
    const s = project(ov.at, cam);
    const { w, h: gh } = gridSize(ov.grid);
    const tmp = new PixelBuffer(w, gh);
    stamp(tmp, ov.grid, 0, 0);
    const x0 = Math.floor(o.ox + s.x * k + (ov.dx ?? 0)) - (w >> 1);
    const y0 = Math.floor(o.oy + s.y * k + (ov.dy ?? 0)) - (gh >> 1);
    for (let j = 0; j < gh; j++)
      for (let i = 0; i < w; i++) {
        const c = tmp.get(i, j);
        const x = x0 + i;
        const y = y0 + j;
        if (c === TRANSPARENT || x < 0 || y < 0 || x >= o.w || y >= o.h) continue;
        const h = hits[y * o.w + x];
        if (h && h.depth < s.depth - 2) continue;
        out.set(x, y, c);
      }
  }
  return out;
}

/** The 1 px outline, except where every opaque neighbour lies on a clip plane (the piece runs on there). */
function clipOutline(out: PixelBuffer, hits: readonly (Hit | null)[], clip: Clip): void {
  const add: number[] = [];
  for (let y = 0; y < out.h; y++)
    for (let x = 0; x < out.w; x++) {
      if (out.get(x, y) !== TRANSPARENT) continue;
      let solid = false;
      let open = true;
      for (const [dx, dy] of NEIGH) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= out.w || ny >= out.h) continue;
        if (out.get(nx, ny) === TRANSPARENT) continue;
        solid = true;
        const h = hits[ny * out.w + nx];
        if (!h?.w || !onClip(clip, h.w)) open = false;
      }
      if (solid && !open) add.push(y * out.w + x);
    }
  for (const i of add) out.px[i] = OUTLINE;
}

const NEIGH: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A lit pixel whose 4 neighbours (same primitive) all share another tone takes that tone. */
function despeckle(hits: (Hit | null)[], prims: readonly Prim[], w: number, h: number): void {
  for (let pass = 0; pass < 2; pass++)
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const c = hits[y * w + x];
        if (!c || (prims[c.prim] as Prim).glow !== undefined) continue;
        const ns = NEIGH.map(([dx, dy]) => hits[(y + dy) * w + x + dx]);
        const same = ns.filter((n): n is Hit => !!n && n.prim === c.prim);
        if (same.length < 3) continue;
        const t0 = (same[0] as Hit).tone;
        if (t0 !== c.tone && same.every((n) => n.tone === t0)) c.tone = t0;
      }
}

/** Plate shading: a lit pixel that shares its tone with no neighbour of its own part joins the tone most of them have. */
function settleOrphans(hits: (Hit | null)[], prims: readonly Prim[], w: number, h: number): void {
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const c = hits[y * w + x];
      if (!c || (prims[c.prim] as Prim).glow !== undefined) continue;
      const part = (prims[c.prim] as Prim).part;
      const tones: number[] = [];
      for (const [dx, dy] of NEIGH) {
        const n = hits[(y + dy) * w + x + dx];
        if (n && (prims[n.prim] as Prim).part === part) tones.push(n.tone);
      }
      if (tones.length < 2 || tones.includes(c.tone)) continue;
      const count = (t: number): number => tones.filter((v) => v === t).length;
      c.tone = tones.reduce((b, t) => (count(t) > count(b) ? t : b));
    }
}

/** True when a buffer pixel is opaque. */
export const opaque = (b: PixelBuffer, x: number, y: number): boolean =>
  b.get(x, y) !== TRANSPARENT;
