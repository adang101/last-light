/**
 * Poses are data: joint angles in radians (angles are measured from "straight down", positive = swung
 * forward) plus a few body offsets. Side A is the limb nearest the camera in the side view (the figure's
 * right), side B the far one. `poseAt(name, frame, frames)` gives the frame of an animated pose.
 */
import type { Mood } from './types';

export interface LegPose {
  /** Thigh angle from straight down, forward positive. */
  hip: number;
  /** Knee flexion (shin swings back), >= 0. */
  knee: number;
}
export interface ArmPose {
  /** Upper arm angle from straight down, forward positive (PI = straight up). */
  sh: number;
  /** Elbow flexion (forearm swings forward and up), >= 0. */
  el: number;
  /** Abduction: the arm swings out sideways, radians. */
  abd: number;
}

export interface Pose {
  legs: readonly [LegPose, LegPose];
  arms: readonly [ArmPose, ArmPose];
  /** Torso pitch, forward positive. */
  lean: number;
  /** Pelvis shift along the facing direction, rig units. */
  sway: number;
  /** Lift of the whole body off the ground, rig units (jumps). */
  rise: number;
  /** 0..1: exhale to inhale; lifts the chest and shoulders a little. */
  breath: number;
  /** Head pitch (forward / nod) and roll (sideways tilt), radians. */
  headTilt: number;
  headRoll: number;
  /** Whole-body rotation about the feet, radians (downed = -PI / 2). */
  roll: number;
  /** Face mood override (otherwise the spec's mood), eyes shut for blink. */
  mood?: Mood;
  blink?: boolean;
  /** Pupil gaze, -1 (back) .. 1 (forward). */
  gaze: number;
  /** Which arm holds the tool (0 = A, 1 = B, 2 = both). */
  hold: 0 | 1 | 2;
  /** Tool angle relative to the forearm, radians. */
  toolRot: number;
  /** Swing of hanging cloth and hair (ponytail, scarf tail), -1..1. */
  swing: number;
}

const arm = (sh = 0.08, el = 0.18, abd = 0.1): ArmPose => ({ sh, el, abd });
const leg = (hip = 0, knee = 0): LegPose => ({ hip, knee });

export function makePose(p: Partial<Pose> = {}): Pose {
  return {
    legs: [leg(), leg()],
    arms: [arm(), arm()],
    lean: 0,
    sway: 0,
    rise: 0,
    breath: 0,
    headTilt: 0,
    headRoll: 0,
    roll: 0,
    gaze: 0.4,
    hold: 0,
    toolRot: 0,
    swing: 0,
    ...p,
  };
}

export const POSE_NAMES = [
  'idle',
  'walk',
  'work',
  'carry',
  'cheer',
  'slump',
  'aim',
  'downed',
] as const;
export type PoseName = (typeof POSE_NAMES)[number];

/** Frames per animated pose (a still pose has 1). */
export const POSE_FRAMES: Readonly<Record<PoseName, number>> = {
  idle: 2,
  walk: 4,
  work: 2,
  carry: 1,
  cheer: 2,
  slump: 1,
  aim: 1,
  downed: 1,
};

const TAU = Math.PI * 2;

/** Walk cycle at phase 0..1: frame 0 and 2 are passing poses, 1 and 3 are contacts (of 4 frames). */
export function walkPose(phase: number): Pose {
  const s = Math.sin(phase * TAU);
  const c = Math.cos(phase * TAU);
  const stride = 0.62;
  const swingA = s * stride;
  const swingB = -swingA;
  // The knee bends while a leg swings forward (its hip angle is rising: cos > 0) and a little at contact.
  const kneeA = 0.12 + 0.95 * Math.max(0, c) * (1 - Math.abs(s) * 0.5);
  const kneeB = 0.12 + 0.95 * Math.max(0, -c) * (1 - Math.abs(s) * 0.5);
  const armSwing = 0.62;
  return makePose({
    legs: [leg(swingA, kneeA), leg(swingB, kneeB)],
    arms: [
      arm(-s * armSwing + 0.05, 0.28 + Math.max(0, s) * 0.42, 0.12),
      arm(s * armSwing + 0.05, 0.28 + Math.max(0, -s) * 0.42, 0.12),
    ],
    lean: 0.1,
    sway: 0,
    headTilt: 0.04 + Math.abs(c) * 0.03,
    breath: 0.3,
    swing: -s * 0.8,
    gaze: 0.5,
  });
}

/** Idle: weight on one leg, slow breathing (frame 0 exhale, frame 1 inhale), arms relaxed. */
export function idlePose(frame: number, frames = 2): Pose {
  const t = frame / frames;
  const b = 0.5 - 0.5 * Math.cos(t * TAU);
  return makePose({
    legs: [leg(0.03, 0.05 + 0.04 * b), leg(-0.06, 0.2 - 0.06 * b)],
    // arms relaxed a little away from the body, elbows soft, hands by the thighs
    arms: [arm(0.1 - 0.05 * b, 0.42 + 0.06 * b, 0.2 + 0.04 * b), arm(0.02 + 0.04 * b, 0.36, 0.22)],
    lean: 0.03 - 0.02 * b,
    sway: -0.4,
    breath: b,
    headTilt: 0.05 - 0.04 * b,
    swing: 0.2 * b,
  });
}

/** Work: wrench (or any tool) swung at a station; frame 0 raised, frame 1 pulled down hard. */
export function workPose(frame: number): Pose {
  const down = frame % 2 === 1;
  return makePose({
    legs: [leg(0.28, 0.32), leg(-0.3, 0.2)],
    arms: [
      down ? arm(0.78, 1.5, 0.05) : arm(1.55, 1.25, 0.05),
      down ? arm(0.62, 1.0, 0.1) : arm(0.5, 0.9, 0.1),
    ],
    lean: down ? 0.3 : 0.2,
    sway: down ? -2.8 : -3.6,
    breath: down ? 0 : 0.7,
    headTilt: down ? 0.3 : 0.18,
    toolRot: down ? 0.55 : -0.8,
    mood: 'focused',
    gaze: 0.9,
    swing: down ? 0.6 : -0.3,
  });
}

export function carryPose(): Pose {
  return makePose({
    legs: [leg(0.1, 0.1), leg(-0.12, 0.1)],
    arms: [arm(1.15, 1.45, 0.0), arm(1.15, 1.45, 0.0)],
    lean: -0.06,
    hold: 2,
    headTilt: -0.02,
    breath: 0.5,
  });
}

export function cheerPose(frame: number): Pose {
  const up = frame % 2 === 1;
  return makePose({
    legs: [leg(0.1, up ? 0.15 : 0.55), leg(-0.1, up ? 0.2 : 0.5)],
    arms: [arm(up ? 2.15 : 1.85, 0.75, 0.3), arm(up ? 2.0 : 1.7, 0.85, 0.3)],
    lean: -0.08,
    rise: up ? 5 : 0,
    headTilt: -0.15,
    mood: 'happy',
    breath: 1,
    gaze: 0.8,
  });
}

export function slumpPose(): Pose {
  return makePose({
    legs: [leg(0.05, 0.15), leg(-0.1, 0.25)],
    arms: [arm(-0.08, 0.12, 0.1), arm(0.05, 0.1, 0.12)],
    lean: 0.34,
    sway: 1.5,
    headTilt: 0.42,
    mood: 'tired',
    breath: 0,
    gaze: -0.2,
  });
}

export function aimPose(): Pose {
  return makePose({
    legs: [leg(0.3, 0.2), leg(-0.35, 0.25)],
    arms: [arm(1.45, 0.2, 0.0), arm(1.3, 0.75, 0.0)],
    lean: 0.06,
    hold: 2,
    headTilt: 0.04,
    mood: 'focused',
    gaze: 1,
    breath: 0.2,
  });
}

export function downedPose(): Pose {
  return makePose({
    legs: [leg(0.2, 0.2), leg(-0.15, 0.35)],
    arms: [arm(-0.5, 0.5, 0.5), arm(0.5, 0.7, 0.6)],
    lean: 0,
    roll: -Math.PI / 2,
    headTilt: -0.12,
    mood: 'hurt',
    blink: true,
    breath: 0,
    gaze: 0,
  });
}

/** The pose of a named animation at a frame (frame counts in POSE_FRAMES). */
export function poseAt(name: PoseName, frame = 0): Pose {
  const n = POSE_FRAMES[name];
  const f = ((frame % n) + n) % n;
  switch (name) {
    case 'idle':
      return idlePose(f, n);
    case 'walk':
      return walkPose(f / n);
    case 'work':
      return workPose(f);
    case 'carry':
      return carryPose();
    case 'cheer':
      return cheerPose(f);
    case 'slump':
      return slumpPose();
    case 'aim':
      return aimPose();
    case 'downed':
      return downedPose();
  }
}

/** Blend two poses (t = 0 gives a, t = 1 gives b); the discrete fields come from the nearer pose. */
export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const l = (x: number, y: number): number => x + (y - x) * t;
  const near = t < 0.5 ? a : b;
  return {
    legs: [
      { hip: l(a.legs[0].hip, b.legs[0].hip), knee: l(a.legs[0].knee, b.legs[0].knee) },
      { hip: l(a.legs[1].hip, b.legs[1].hip), knee: l(a.legs[1].knee, b.legs[1].knee) },
    ],
    arms: [
      {
        sh: l(a.arms[0].sh, b.arms[0].sh),
        el: l(a.arms[0].el, b.arms[0].el),
        abd: l(a.arms[0].abd, b.arms[0].abd),
      },
      {
        sh: l(a.arms[1].sh, b.arms[1].sh),
        el: l(a.arms[1].el, b.arms[1].el),
        abd: l(a.arms[1].abd, b.arms[1].abd),
      },
    ],
    lean: l(a.lean, b.lean),
    sway: l(a.sway, b.sway),
    rise: l(a.rise, b.rise),
    breath: l(a.breath, b.breath),
    headTilt: l(a.headTilt, b.headTilt),
    headRoll: l(a.headRoll, b.headRoll),
    roll: l(a.roll, b.roll),
    gaze: l(a.gaze, b.gaze),
    hold: near.hold,
    toolRot: l(a.toolRot, b.toolRot),
    swing: l(a.swing, b.swing),
    ...(near.mood ? { mood: near.mood } : {}),
    ...(near.blink ? { blink: true } : {}),
  };
}
