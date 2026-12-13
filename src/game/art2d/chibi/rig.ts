/**
 * The rig: body proportions, forward kinematics and the 3D to 2D projection.
 *
 * Coordinates are body-local `Local3` = (f forward, u up, l lateral). Lateral +1 is "side A" (the figure's
 * right: the side nearest the camera in the side view). A view is a facing angle `a` (0 = faces right,
 * PI/2 = faces the camera); a point projects to x = f cos a - l sin a, depth z = f sin a + l cos a, and
 * y = -u + pitch * z (the camera looks down a little, so nearer things sit lower). Rig units are about
 * 0.66 px at zoom 1 in the colony; the sole line is y = 0 and the figure stands about 92 units tall.
 */
import type { Pt, Pt3 } from './geom';
import { clamp } from './geom';
import type { Pose } from './pose';
import type { Build, ChibiSpec, View } from './types';
import { VIEW_ANGLE } from './types';

export const PITCH_BODY = 0.2;
export const PITCH_HEAD = 0.12;

export interface Local3 {
  f: number;
  u: number;
  l: number;
}

export interface BuildDims {
  /** Half-widths (lateral) at shoulders, waist and hips. */
  Ws: number;
  Ww: number;
  Wh: number;
  /** Torso depth as a fraction of its width. */
  depth: number;
  armR: number;
  thighR: number;
  shinR: number;
  hipSep: number;
}

export const BUILDS: Readonly<Record<Build, BuildDims>> = {
  slim: {
    Ws: 12.6,
    Ww: 11.4,
    Wh: 12,
    depth: 0.74,
    armR: 3.9,
    thighR: 4.7,
    shinR: 4.1,
    hipSep: 5.4,
  },
  average: {
    Ws: 14.6,
    Ww: 13.4,
    Wh: 14,
    depth: 0.8,
    armR: 4.4,
    thighR: 5.3,
    shinR: 4.6,
    hipSep: 6.2,
  },
  sturdy: { Ws: 16.6, Ww: 16, Wh: 16, depth: 0.86, armR: 5, thighR: 6, shinR: 5.2, hipSep: 6.8 },
};

/** Fixed lengths of the skeleton, rig units. */
export const BODY = {
  torso: 29,
  thigh: 11,
  shin: 10.5,
  ankle: 4.5,
  upperArm: 10,
  foreArm: 9,
  shoulderDrop: 3.6,
  handR: 5.6,
  footBack: 5.5,
  footFront: 12.5,
  footW: 5.6,
} as const;

/**
 * Head proportions (ellipsoid semi-axes, rig units): a big round head, wider than tall. Soldier helmets and
 * Vael heads reuse the same frame and just paint something else over it.
 */
export const HEAD = { Rf: 16.8, Ru: 16.4, Rl: 19, chin: 2.5 } as const;

/**
 * How far the head may turn away from the camera, radians from straight-on. Bodies turn to walk, work and
 * aim; the head stays at most this far from the camera so both eyes, the brows and the mouth always show
 * (the Fallout Shelter convention). Back views are not clamped (you see the back of the head).
 */
export const HEAD_TURN_MAX = 0.6;

export interface RigOptions {
  /** Override HEAD_TURN_MAX (a soldier visor can turn further). */
  headTurnMax?: number;
}

export interface View3 {
  a: number;
  ca: number;
  sa: number;
}

export function viewOf(view: View | number): View3 {
  const a = typeof view === 'number' ? view : VIEW_ANGLE[view];
  return { a, ca: Math.cos(a), sa: Math.sin(a) };
}

export function project(v: View3, p: Local3, pitch = PITCH_BODY): Pt3 {
  const z = p.f * v.sa + p.l * v.ca;
  return { x: p.f * v.ca - p.l * v.sa, y: -p.u + pitch * z, z };
}

/** An elliptical cross-section of the torso or a coat at a height. */
export interface Ring {
  c: Local3;
  D: number;
  W: number;
}

export interface RigLeg {
  side: 1 | -1;
  hip: Local3;
  knee: Local3;
  ankle: Local3;
  /** Foot pitch, toes down positive. */
  pitch: number;
  thighAng: number;
  shinAng: number;
}
export interface RigArm {
  side: 1 | -1;
  shoulder: Local3;
  elbow: Local3;
  hand: Local3;
  upperAng: number;
  foreAng: number;
}

export interface HeadFrame {
  /** Screen position of the head ellipsoid centre and its screen rotation. */
  c: Pt;
  rot: number;
  Rf: number;
  Ru: number;
  Rl: number;
  v: View3;
  /** Lowest point of the chin below the ellipsoid centre. */
  chin: number;
  /** A point on the head surface at (lateral, up) relative to the centre, inflated by `infl`. */
  surf(lat: number, up: number, infl?: number): { x: number; y: number; z: number; nz: number };
}

export interface Rig {
  spec: ChibiSpec;
  pose: Pose;
  v: View3;
  dims: BuildDims;
  P(p: Local3, pitch?: number): Pt3;
  spine(h: number): Local3;
  /** Torso cross-section at spine height h (0 = pelvis, BODY.torso = shoulder line). */
  ring(h: number, grow?: number): Ring;
  legs: readonly [RigLeg, RigLeg];
  arms: readonly [RigArm, RigArm];
  head: HeadFrame;
}

const sinCos = (ang: number): { s: number; c: number } => ({ s: Math.sin(ang), c: Math.cos(ang) });

function torsoWidth(d: BuildDims, h: number): number {
  const t = clamp(h / BODY.torso, 0, 1);
  const keys: ReadonlyArray<readonly [number, number]> = [
    [0, d.Wh * 0.88],
    [0.1, d.Wh],
    [0.4, d.Ww],
    [0.72, d.Ww + (d.Ws - d.Ww) * 0.8],
    [0.9, d.Ws],
    [1, d.Ws * 0.62],
  ];
  for (let i = 1; i < keys.length; i++) {
    const [t1, w1] = keys[i]!;
    const [t0, w0] = keys[i - 1]!;
    if (t <= t1) return w0 + ((w1 - w0) * (t - t0)) / (t1 - t0);
  }
  return keys[keys.length - 1]![1];
}

/** Foot pitch (toes down positive) for a shin angle: toes lift on a forward leg, heel lifts on a back leg. */
export function footPitch(shinAng: number): number {
  return clamp(-0.55 * shinAng, -0.7, 0.9);
}

/** The head's own view: the body view with the yaw clamped towards the camera (front views and sides only). */
export function headViewOf(v: View3, max = HEAD_TURN_MAX): View3 {
  let a = v.a;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  if (a < -0.05 || a > Math.PI + 0.05) return v;
  const turn = Math.max(-max, Math.min(max, a - Math.PI / 2));
  const h = Math.PI / 2 + turn;
  return { a: h, ca: Math.cos(h), sa: Math.sin(h) };
}

export function solveRig(
  spec: ChibiSpec,
  pose: Pose,
  view: View | number,
  opts: RigOptions = {},
): Rig {
  const v = viewOf(view);
  const hv = headViewOf(v, opts.headTurnMax);
  const dims = BUILDS[spec.build];
  const P = (p: Local3, pitch = PITCH_BODY): Pt3 => project(v, p, pitch);

  // Legs relative to the pelvis, then ground the lowest sole at u = 0.
  const legRel = ([0, 1] as const).map((i) => {
    const lp = pose.legs[i];
    const side: 1 | -1 = i === 0 ? 1 : -1;
    const l = side * dims.hipSep;
    const t = sinCos(lp.hip);
    const knee: Local3 = { f: BODY.thigh * t.s, u: -BODY.thigh * t.c, l };
    const shinAng = lp.hip - lp.knee;
    const sh = sinCos(shinAng);
    const ankle: Local3 = { f: knee.f + BODY.shin * sh.s, u: knee.u - BODY.shin * sh.c, l };
    const pitch = footPitch(shinAng);
    const pc = Math.cos(pitch);
    const ps = Math.sin(pitch);
    const sole = Math.min(
      -BODY.footFront * ps - BODY.ankle * pc,
      BODY.footBack * ps - BODY.ankle * pc,
    );
    return { side, knee, ankle, pitch, thighAng: lp.hip, shinAng, soleU: ankle.u + sole };
  });
  const pelvisU = -Math.min(legRel[0]!.soleU, legRel[1]!.soleU) + pose.rise;
  const pelvisF = pose.sway;
  const legs = legRel.map((r): RigLeg => ({
    side: r.side,
    hip: { f: pelvisF, u: pelvisU - 1, l: r.side * dims.hipSep },
    knee: { f: pelvisF + r.knee.f, u: pelvisU - 1 + r.knee.u, l: r.knee.l },
    ankle: { f: pelvisF + r.ankle.f, u: pelvisU - 1 + r.ankle.u, l: r.ankle.l },
    pitch: r.pitch,
    thighAng: r.thighAng,
    shinAng: r.shinAng,
  })) as unknown as readonly [RigLeg, RigLeg];

  const lean = sinCos(pose.lean);
  const lift = 0.7 * pose.breath;
  const spine = (h: number): Local3 => ({
    f: pelvisF + h * lean.s,
    u: pelvisU + h * lean.c + (h > BODY.torso * 0.4 ? lift * (h / BODY.torso) : 0),
    l: 0,
  });
  const ring = (h: number, grow = 0): Ring => {
    const chest = h > BODY.torso * 0.4 ? 1 + 0.035 * pose.breath : 1;
    const W = (torsoWidth(dims, h) + grow) * chest;
    return { c: spine(h), D: W * dims.depth + (grow > 0 ? grow * 0.3 : 0), W };
  };

  const shoulderH = BODY.torso - BODY.shoulderDrop;
  const sp = spine(shoulderH);
  const shW = torsoWidth(dims, shoulderH) + 0.4;
  const arms = ([0, 1] as const).map((i) => {
    const ap = pose.arms[i];
    const side: 1 | -1 = i === 0 ? 1 : -1;
    const shoulder: Local3 = { f: sp.f, u: sp.u, l: side * shW };
    const a1 = sinCos(ap.sh);
    const abd = Math.sin(ap.abd);
    const elbow: Local3 = {
      f: shoulder.f + BODY.upperArm * a1.s,
      u: shoulder.u - BODY.upperArm * a1.c,
      l: shoulder.l + side * BODY.upperArm * abd,
    };
    const foreAng = ap.sh + ap.el;
    const a2 = sinCos(foreAng);
    const hand: Local3 = {
      f: elbow.f + BODY.foreArm * a2.s,
      u: elbow.u - BODY.foreArm * a2.c,
      l: elbow.l + side * BODY.foreArm * abd * 0.5,
    };
    return { side, shoulder, elbow, hand, upperAng: ap.sh, foreAng } satisfies RigArm;
  }) as unknown as readonly [RigArm, RigArm];

  // Head: an ellipsoid sitting on the shoulders.
  const { Rf, Ru, Rl, chin } = HEAD;
  const hA = pose.lean * 0.45 + pose.headTilt * 0.6;
  const neck = spine(BODY.torso - 1);
  const hc: Local3 = {
    f: neck.f + (Ru - 3.4) * Math.sin(hA),
    u: neck.u + (Ru - 3.4) * Math.cos(hA),
    l: 0,
  };
  const hp = P(hc);
  const rot = pose.headTilt * 0.55 * hv.ca + pose.headRoll * hv.sa;
  const nod = pose.headTilt * 2.2 * Math.abs(hv.sa);
  const head: HeadFrame = {
    c: { x: hp.x, y: hp.y + nod },
    rot,
    Rf,
    Ru,
    Rl,
    v: hv,
    chin,
    surf(lat, up, infl = 1) {
      const a = Rf * infl;
      const b = Ru * infl;
      const c = Rl * infl;
      const q = 1 - (lat / c) ** 2 - (up / b) ** 2;
      const f = a * Math.sqrt(Math.max(0, q));
      const z = f * hv.sa + lat * hv.ca;
      const nf = f / (a * a);
      const nu = up / (b * b);
      const nl = lat / (c * c);
      const len = Math.hypot(nf, nu, nl) || 1;
      return {
        x: f * hv.ca - lat * hv.sa,
        y: -up + PITCH_HEAD * z,
        z,
        nz: (nf * hv.sa + nl * hv.ca) / len,
      };
    },
  };

  return { spec, pose, v, dims, P, spine, ring, legs, arms, head };
}

/** Projected point of a ring at angle theta (0 = front of the body, PI / 2 = side A). */
export function ringPt(rig: Rig, r: Ring, theta: number): Pt3 {
  return rig.P({ f: r.c.f + r.D * Math.cos(theta), u: r.c.u, l: r.W * Math.sin(theta) });
}
