/**
 * Which pixel-atlas frame a battle unit shows (pure: no Phaser, so tests run it in node).
 *
 * Priority, highest first: downed (blink loop) > hit (one frame, a white flash on its first beat) >
 * shoot (three frames: muzzle flash, recoil, settle, then back to aim) > aim (shooting or overwatch)
 * > walk (while the unit is moving) > idle (loop, each unit on its own phase). With reduce motion
 * every loop holds its first frame and the shot goes straight to aim.
 */
import { MIN_CHANGE_MS } from '../motion';
import { POSE_FRAMES, POSE_MS, frameName, type UnitPose } from '../pixel/atlas';

/** How long the white hit flash lasts, in ms. */
export const HIT_FLASH_MS = 80;
/** A unit counts as moving for this long after its last position change (bridges tile boundaries). */
export const MOVE_HOLD_MS = 180;

export interface PoseInput {
  status: string;
  /** Firing now (set by the event player), or standing on overwatch. */
  aiming: boolean;
  overwatch: boolean;
  moving: boolean;
  /** ms since the current shot began; null when not shooting. */
  shotAgeMs: number | null;
  /** ms since the unit was last hit; null when it was not. */
  hitAgeMs: number | null;
  timeMs: number;
  /** Per-unit offset so a squad's idle loops do not tick in step. */
  phaseMs: number;
  /** Idle and walk run this many times slower (the Plough's slow stride); 1 when absent. */
  pace?: number;
  /** The idle's own pace, when it is not the walk's. */
  idlePace?: number;
  /** Laying a heavy weapon: hold the aim pose without a shot. */
  laying?: boolean;
  /** False under reduce motion. */
  animate: boolean;
}

export interface PoseFrame {
  pose: UnitPose;
  frame: number;
}

/** Duration of the whole shoot pose. */
export const SHOOT_MS = POSE_FRAMES.shoot * POSE_MS.shoot;

const loop = (pose: UnitPose, ms: number): number =>
  Math.floor(Math.max(0, ms) / POSE_MS[pose]) % POSE_FRAMES[pose];

export function selectPose(i: PoseInput): PoseFrame {
  if (i.status === 'downed')
    return { pose: 'downed', frame: i.animate ? loop('downed', i.timeMs + i.phaseMs) : 0 };
  if (i.hitAgeMs !== null && i.hitAgeMs >= 0 && i.hitAgeMs < POSE_MS.hit)
    return { pose: 'hit', frame: 0 };
  const firing = i.aiming || i.overwatch || i.laying === true;
  const pace = i.pace ?? 1;
  if (i.aiming && i.animate && i.shotAgeMs !== null && i.shotAgeMs >= 0 && i.shotAgeMs < SHOOT_MS)
    return { pose: 'shoot', frame: Math.floor(i.shotAgeMs / POSE_MS.shoot) };
  if (firing) return { pose: 'aim', frame: 0 };
  if (i.moving)
    return {
      pose: 'walk',
      frame: i.animate ? loop('walk', (i.timeMs + (pace > 1 ? i.phaseMs : 0)) / pace) : 0,
    };
  return {
    pose: 'idle',
    frame: i.animate
      ? loop('idle', (i.timeMs + (pace > 1 ? 0 : i.phaseMs)) / (i.idlePace ?? pace))
      : 0,
  };
}

/** The frame name for a unit state and a screen facing (0 = toward the camera). */
export function selectFrameName(i: PoseInput, facing: number): string {
  const p = selectPose(i);
  return frameName(p.pose, facing, p.frame);
}

/** When the white flash of a hit at `now` starts: a quick second hit keeps the last one, within the flash limit. */
export const flashStart = (last: number | null, now: number): number =>
  last === null || now - last >= 2 * MIN_CHANGE_MS ? now : last;

/** True while the white hit flash should tint the figure. */
export const isHitFlash = (hitAgeMs: number | null): boolean =>
  hitAgeMs !== null && hitAgeMs >= 0 && hitAgeMs < HIT_FLASH_MS;

/** A stable 0..259 ms offset for a unit id (idle phase). */
export function idlePhase(id: string): number {
  let h = 0;
  for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
  return (h % 4) * POSE_MS.idle + (h % POSE_MS.idle);
}
