/**
 * The human rig: Fallout Shelter proportions, forward kinematics and the head frame.
 *
 * Proportions: a big head (about 40% of the height, wider than the shoulders' plate line) on a short, broad
 * body with thick arms, big hands and short sturdy legs ending in chunky boots. Rig units: the sole line is
 * u = 0 and a standing figure is about 86 units to the top of the skull (hair and hats add to that).
 *
 * The head is a skull ellipsoid plus a jaw ellipsoid (the jaw gives the broad cartoon chin). The head turns
 * on its own: in side and front views it stays at most `HEAD_TURN_MAX` from the camera, so the face always
 * looks out of the screen (the Fallout Shelter convention); back views are not clamped. Soldiers pass a
 * larger turn so a helmet can go to full profile.
 */
import type { Pt, Pt3 } from './geom';
import { clamp, hull } from './geom';
import type { Pose } from './pose';
import type { Local3, View3 } from './space';
import { PITCH_BODY, PITCH_HEAD, project, viewOf } from './space';
import type { Build, ChibiSpec, JawShape, View } from './types';

export type { Local3, View3 } from './space';

export interface BuildDims {
  /** Half-widths (lateral) at the shoulders, waist and hips. */
  Ws: number;
  Ww: number;
  Wh: number;
  /** Torso depth as a fraction of its width. */
  depth: number;
  armR: number;
  foreR: number;
  thighR: number;
  shinR: number;
  hipSep: number;
  handR: number;
}

export const BUILDS: Readonly<Record<Build, BuildDims>> = {
  slim: {
    Ws: 13,
    Ww: 10.5,
    Wh: 11.5,
    depth: 0.72,
    armR: 4.4,
    foreR: 4.2,
    thighR: 5.6,
    shinR: 5,
    hipSep: 5.6,
    handR: 5,
  },
  average: {
    Ws: 15,
    Ww: 12.5,
    Wh: 13,
    depth: 0.76,
    armR: 5,
    foreR: 4.8,
    thighR: 6.2,
    shinR: 5.6,
    hipSep: 6.4,
    handR: 5.4,
  },
  sturdy: {
    Ws: 17.4,
    Ww: 15.8,
    Wh: 15.4,
    depth: 0.82,
    armR: 5.8,
    foreR: 5.5,
    thighR: 7,
    shinR: 6.2,
    hipSep: 7.2,
    handR: 6,
  },
};

/** Fixed lengths of the skeleton, rig units. */
export const BODY = {
  /** Pelvis centre to the shoulder line. */
  torso: 24,
  thigh: 10.5,
  shin: 10,
  /** Ankle joint above the sole. */
  ankle: 5.5,
  upperArm: 10,
  foreArm: 9,
  /** Shoulder joints sit this far below the top of the torso. */
  shoulderDrop: 4,
  footBack: 5,
  footFront: 11,
  footW: 6.2,
} as const;

export type BodyDims = { readonly [K in keyof typeof BODY]: number };

/**
 * The colonists' skeleton: Fallout Shelter dweller proportions rather than the stocky soldier's. The head is
 * about three eighths of the height, with a real torso with a waist, long legs, long slim arms whose hands hang
 * at the top of the thigh, and small feet.
 */
export const DWELLER_BODY: BodyDims = {
  torso: 30,
  thigh: 16.5,
  shin: 15.5,
  ankle: 3.6,
  upperArm: 14,
  foreArm: 13,
  shoulderDrop: 3.6,
  footBack: 3.2,
  footFront: 8.4,
  footW: 4.2,
};

/**
 * The soldiers' skeleton: taller than the old stocky chibi so a squad stands with the colonists as one family,
 * but heavier set (a longer torso for the armour, sturdier limbs, bigger boots) than a dweller.
 */
export const SOLDIER_BODY: BodyDims = {
  torso: 28,
  thigh: 14.5,
  shin: 13.5,
  ankle: 5,
  upperArm: 12.5,
  foreArm: 11.5,
  shoulderDrop: 4,
  footBack: 4.4,
  footFront: 9.6,
  footW: 5.6,
};

/** Dweller builds: slim limbs that taper at the joints, a narrow waist, shoulders about a head wide. */
export const DWELLER_BUILDS: Readonly<Record<Build, BuildDims>> = {
  slim: {
    Ws: 12,
    Ww: 8.4,
    Wh: 10,
    depth: 0.64,
    armR: 3,
    foreR: 2.7,
    thighR: 4.6,
    shinR: 3.7,
    hipSep: 5,
    handR: 3.5,
  },
  average: {
    Ws: 13.6,
    Ww: 10,
    Wh: 11.2,
    depth: 0.66,
    armR: 3.4,
    foreR: 3,
    thighR: 5.1,
    shinR: 4.1,
    hipSep: 5.6,
    handR: 3.8,
  },
  sturdy: {
    Ws: 15.6,
    Ww: 13.2,
    Wh: 13.2,
    depth: 0.74,
    armR: 4,
    foreR: 3.6,
    thighR: 5.9,
    shinR: 4.7,
    hipSep: 6.4,
    handR: 4.2,
  },
};

/** Skull ellipsoid semi-axes (rig units) and the head centre's height above the neck base. */
export const HEAD = { Rf: 15, Ru: 19.5, Rl: 15.2, chin: 3, lift: 15.5 } as const;

/**
 * The colonists' head: a broad oval, wide through the cheeks and jaw (a dweller's head is not an egg), set on a
 * short visible neck.
 */
export const DWELLER_HEAD = { Rf: 15, Ru: 18.6, Rl: 16.4, chin: 3, lift: 17.2 } as const;

/** Head size under a soldier's helmet (rounder and wider than a colonist's oval head). */
export const HELMET_HEAD = { Rf: 16, Ru: 17, Rl: 18, lift: 14 } as const;

export interface HeadDims {
  Rf: number;
  Ru: number;
  Rl: number;
  lift: number;
}

/** How far the face may turn away from the camera (radians from straight on) for colonists. */
export const HEAD_TURN_MAX = 0.36;

export interface RigOptions {
  /** Override HEAD_TURN_MAX (a helmet can turn to full profile). */
  headTurnMax?: number;
  /** Raise the head above the shoulders (a helmet sits on a gorget). */
  headLift?: number;
  /** Head size (default HEAD, a tall oval). */
  head?: HeadDims;
  /** Skeleton lengths and builds (default BODY and BUILDS, the stocky soldier). */
  body?: BodyDims;
  builds?: Readonly<Record<Build, BuildDims>>;
  /** Smooth cartoon anatomy (colonists) rather than hard armour shapes (soldiers). */
  soft?: boolean;
}

/** An elliptical cross-section of the torso at a height (centre, depth and lateral half-axes). */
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

/** Jaw ellipsoid per jaw shape: width and depth factors, centre drop, and the chin's extra length. */
const JAWS: Readonly<Record<JawShape, { w: number; d: number; drop: number; chin: number }>> = {
  round: { w: 0.93, d: 0.86, drop: 7.5, chin: 0.4 },
  soft: { w: 0.9, d: 0.84, drop: 7.4, chin: 0.9 },
  square: { w: 0.98, d: 0.88, drop: 8, chin: 1.4 },
  pointed: { w: 0.8, d: 0.82, drop: 8.4, chin: 2 },
};

export interface HeadFrame {
  /** Screen position of the skull centre and the head's screen rotation (tilt). */
  c: Pt;
  rot: number;
  Rf: number;
  Ru: number;
  Rl: number;
  /** The head's own view (the body view with the yaw clamped towards the camera). */
  v: View3;
  /** Lowest point of the chin below the skull centre (head-local, positive down). */
  chin: number;
  /** Project a head-local 3D point (relative to the skull centre) to head-local screen space. */
  P(p: Local3): Pt3;
  /**
   * The front surface of the skull at (lateral, up) from the centre, inflated by `infl`; nz is the
   * surface normal's component towards the camera (> 0 faces the viewer).
   */
  surf(lat: number, up: number, infl?: number): { x: number; y: number; z: number; nz: number };
  /** The head silhouette (skull + jaw), inflated by `infl`, in head-local screen space. */
  outline(infl?: number): Pt[];
  /** True when the face is towards the camera (front half of the turn). */
  facing: boolean;
}

export interface Rig {
  spec: ChibiSpec;
  pose: Pose;
  v: View3;
  dims: BuildDims;
  /** The skeleton lengths of this figure. */
  B: BodyDims;
  /** Smooth cartoon anatomy (colonists) rather than hard armour shapes (soldiers). */
  soft: boolean;
  P(p: Local3, pitch?: number): Pt3;
  spine(h: number): Local3;
  /** Torso cross-section at spine height h (0 = pelvis, BODY.torso = top of the shoulders). */
  ring(h: number, grow?: number): Ring;
  legs: readonly [RigLeg, RigLeg];
  arms: readonly [RigArm, RigArm];
  head: HeadFrame;
  /** The neck base (top of the torso). */
  neck: Local3;
}

const sinCos = (ang: number): { s: number; c: number } => ({ s: Math.sin(ang), c: Math.cos(ang) });

/** Torso half-width at spine height h: hips, a little waist, a broad chest and rounded shoulders. */
export function torsoWidth(d: BuildDims, h: number, torso: number = BODY.torso): number {
  const t = clamp(h / torso, 0, 1);
  const keys: ReadonlyArray<readonly [number, number]> = [
    [0, d.Wh * 0.92],
    [0.14, d.Wh],
    [0.42, d.Ww],
    [0.7, d.Ww + (d.Ws - d.Ww) * 0.85],
    [0.86, d.Ws],
    [1, d.Ws * 0.72],
  ];
  for (let i = 1; i < keys.length; i++) {
    const [t1, w1] = keys[i]!;
    const [t0, w0] = keys[i - 1]!;
    if (t <= t1) return w0 + ((w1 - w0) * (t - t0)) / (t1 - t0);
  }
  return keys[keys.length - 1]![1];
}

/** Foot pitch (toes down positive) for a shin angle: toes lift on a forward leg, the heel lifts behind. */
export function footPitch(shinAng: number): number {
  return clamp(-0.5 * shinAng, -0.6, 0.85);
}

/** The head's own view: the body yaw clamped towards the camera (side and front views only). */
export function headViewOf(v: View3, max = HEAD_TURN_MAX): View3 {
  let a = v.a;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  if (a < -0.05 || a > Math.PI + 0.05) return v;
  const turn = Math.max(-max, Math.min(max, a - Math.PI / 2));
  const h = Math.PI / 2 + turn;
  return { a: h, ca: Math.cos(h), sa: Math.sin(h) };
}

function makeHead(c: Pt, rot: number, hv: View3, jaw: JawShape, dims: HeadDims): HeadFrame {
  const { Rf, Ru, Rl } = dims;
  const J = JAWS[jaw];
  const P = (p: Local3): Pt3 => {
    const z = p.f * hv.sa + p.l * hv.ca;
    return { x: p.f * hv.ca - p.l * hv.sa, y: -p.u + PITCH_HEAD * z, z };
  };
  const ell = (cf: number, cu: number, a: number, b: number, w: number, infl: number): Pt[] => {
    const pts: Pt[] = [];
    for (let i = 0; i < 10; i++) {
      const th = (i / 10) * Math.PI - Math.PI / 2;
      for (let j = 0; j < 16; j++) {
        const ph = (j / 16) * Math.PI * 2;
        const p = P({
          f: cf + a * infl * Math.cos(th) * Math.cos(ph),
          u: cu + b * infl * Math.sin(th),
          l: w * infl * Math.cos(th) * Math.sin(ph),
        });
        pts.push(p);
      }
    }
    return pts;
  };
  const outline = (infl = 1): Pt[] =>
    hull([
      ...ell(0, 0, Rf, Ru, Rl, infl),
      ...ell(1.6, -J.drop, Rf * J.d, Ru * 0.6 + J.chin * 0.5, Rl * J.w, infl),
    ]);
  return {
    c,
    rot,
    Rf,
    Ru,
    Rl,
    v: hv,
    chin: J.drop + Ru * 0.6 + J.chin * 0.5,
    P,
    facing: hv.sa > 0.05,
    outline,
    surf(lat, up, infl = 1) {
      // the front of the skull or of the jaw, whichever sticks out further
      const skull = (): { f: number; nf: number; nu: number; nl: number } => {
        const a = Rf * infl;
        const b = Ru * infl;
        const w = Rl * infl;
        const q = 1 - (lat / w) ** 2 - (up / b) ** 2;
        const f = a * Math.sqrt(Math.max(0, q));
        return { f, nf: f / (a * a), nu: up / (b * b), nl: lat / (w * w) };
      };
      const jaw = (): { f: number; nf: number; nu: number; nl: number } => {
        const a = Rf * J.d * infl;
        const b = (Ru * 0.6 + J.chin * 0.5) * infl;
        const w = Rl * J.w * infl;
        const uu = up + J.drop;
        const q = 1 - (lat / w) ** 2 - (uu / b) ** 2;
        if (q <= 0) return { f: -99, nf: 0, nu: 0, nl: 0 };
        const ff = a * Math.sqrt(q);
        return { f: ff + 1.6, nf: ff / (a * a), nu: uu / (b * b), nl: lat / (w * w) };
      };
      const s0 = skull();
      const s1 = jaw();
      const s = s1.f > s0.f ? s1 : s0;
      const z = s.f * hv.sa + lat * hv.ca;
      const len = Math.hypot(s.nf, s.nu, s.nl) || 1;
      return {
        x: s.f * hv.ca - lat * hv.sa,
        y: -up + PITCH_HEAD * z,
        z,
        nz: (s.nf * hv.sa + s.nl * hv.ca) / len,
      };
    },
  };
}

export function solveRig(
  spec: ChibiSpec,
  pose: Pose,
  view: View | number,
  opts: RigOptions = {},
): Rig {
  const v = viewOf(view);
  const hv = headViewOf(v, opts.headTurnMax ?? HEAD_TURN_MAX);
  const B = opts.body ?? BODY;
  const dims = (opts.builds ?? BUILDS)[spec.build];
  const P = (p: Local3, pitch = PITCH_BODY): Pt3 => project(v, p, pitch);

  // Legs relative to the pelvis; then the lowest sole is grounded at u = 0.
  const legRel = ([0, 1] as const).map((i) => {
    const lp = pose.legs[i];
    const side: 1 | -1 = i === 0 ? 1 : -1;
    const l = side * dims.hipSep;
    const t = sinCos(lp.hip);
    const knee: Local3 = { f: B.thigh * t.s, u: -B.thigh * t.c, l };
    const shinAng = lp.hip - lp.knee;
    const sh = sinCos(shinAng);
    const ankle: Local3 = { f: knee.f + B.shin * sh.s, u: knee.u - B.shin * sh.c, l };
    const pitch = footPitch(shinAng);
    const pc = Math.cos(pitch);
    const ps = Math.sin(pitch);
    const sole = Math.min(-B.footFront * ps - B.ankle * pc, B.footBack * ps - B.ankle * pc);
    return { side, knee, ankle, pitch, thighAng: lp.hip, shinAng, soleU: ankle.u + sole };
  });
  const pelvisU = -Math.min(legRel[0]!.soleU, legRel[1]!.soleU) + pose.rise;
  const pelvisF = pose.sway;
  const legs = legRel.map((r): RigLeg => ({
    side: r.side,
    hip: { f: pelvisF, u: pelvisU, l: r.side * dims.hipSep },
    knee: { f: pelvisF + r.knee.f, u: pelvisU + r.knee.u, l: r.knee.l },
    ankle: { f: pelvisF + r.ankle.f, u: pelvisU + r.ankle.u, l: r.ankle.l },
    pitch: r.pitch,
    thighAng: r.thighAng,
    shinAng: r.shinAng,
  })) as unknown as readonly [RigLeg, RigLeg];

  const lean = sinCos(pose.lean);
  const lift = 0.8 * pose.breath;
  const spine = (h: number): Local3 => ({
    f: pelvisF + h * lean.s,
    u: pelvisU + h * lean.c + (h > B.torso * 0.4 ? lift * (h / B.torso) : 0),
    l: 0,
  });
  const ring = (h: number, grow = 0): Ring => {
    const chest = h > B.torso * 0.4 ? 1 + 0.03 * pose.breath : 1;
    const W = (torsoWidth(dims, h, B.torso) + grow) * chest;
    return { c: spine(h), D: W * dims.depth + (grow > 0 ? grow * 0.3 : 0), W };
  };

  const shoulderH = B.torso - B.shoulderDrop;
  const sp = spine(shoulderH);
  const shW = dims.Ws - dims.armR * 0.35;
  const arms = ([0, 1] as const).map((i) => {
    const ap = pose.arms[i];
    const side: 1 | -1 = i === 0 ? 1 : -1;
    const shoulder: Local3 = { f: sp.f, u: sp.u, l: side * shW };
    const a1 = sinCos(ap.sh);
    const abd = Math.sin(ap.abd);
    const elbow: Local3 = {
      f: shoulder.f + B.upperArm * a1.s,
      u: shoulder.u - B.upperArm * a1.c,
      l: shoulder.l + side * B.upperArm * abd,
    };
    const foreAng = ap.sh + ap.el;
    const a2 = sinCos(foreAng);
    const hand: Local3 = {
      f: elbow.f + B.foreArm * a2.s,
      u: elbow.u - B.foreArm * a2.c,
      l: elbow.l + side * B.foreArm * abd * 0.5,
    };
    return { side, shoulder, elbow, hand, upperAng: ap.sh, foreAng } satisfies RigArm;
  }) as unknown as readonly [RigArm, RigArm];

  // Head: sits low on the shoulders (almost no neck), tilting with the torso a little.
  const hA = pose.lean * 0.4 + pose.headTilt * 0.6;
  const dimsH = opts.head ?? HEAD;
  const headLift = dimsH.lift + (opts.headLift ?? 0);
  const neck = spine(B.torso);
  const hc: Local3 = {
    f: neck.f + headLift * Math.sin(hA) + 1,
    u: neck.u + headLift * Math.cos(hA),
    l: 0,
  };
  const hp = P(hc);
  const rot = pose.headTilt * 0.5 * hv.ca + pose.headRoll * hv.sa;
  const nod = pose.headTilt * 2 * Math.abs(hv.sa);
  const head = makeHead({ x: hp.x, y: hp.y + nod }, rot, hv, spec.jaw, dimsH);

  return { spec, pose, v, dims, B, soft: !!opts.soft, P, spine, ring, legs, arms, head, neck };
}

/** Projected point of a ring at angle theta (0 = front of the body, PI / 2 = the figure's right). */
export function ringPt(rig: Rig, r: Ring, theta: number): Pt3 {
  return rig.P({ f: r.c.f + r.D * Math.cos(theta), u: r.c.u, l: r.W * Math.sin(theta) });
}

/** Total standing height of the rig to the top of the skull, rig units. */
export function rigHeight(rig: Rig): number {
  return -(rig.head.c.y - rig.head.Ru);
}
