/**
 * How people move (M4k, pure): the swing of a carried person, the drop and landing, walking against running, turning
 * round, the hop of a good collect, and which of the drawn motions (`pixel/ship/crewMotions.ts`) shows. Reduced
 * motion is the caller's: it starts none of the movements and shows the motions' still frames.
 */
import type { CrewMotion } from '../../pixel/ship/crewMotions';

/** Walking about a room, px/s, between these; running to a new post. */
export const WALK_SPEED = { min: 24, spread: 16 } as const;
export const RUN_SPEED = 210;
export const WALK_FRAME_MS = 140;

// --- the carried swing: a damped pendulum driven by the hand -----------------------------------------------
export interface Swing {
  /** Radians from hanging straight; positive swings the feet to the left. */
  angle: number;
  speed: number;
}

export const SWING_MAX = 0.85;
const SWING_PERIOD_MS = 620;
const SWING_DAMP = 3.2;
const SWING_DRIVE = 0.012;

export const hanging = (): Swing => ({ angle: 0, speed: 0 });

/** `dx` is how far the hand moved sideways (screen px) in these `dtMs`. */
export function stepSwing(s: Swing, dx: number, dtMs: number): Swing {
  const dt = Math.min(dtMs, 50) / 1000;
  const w = (2 * Math.PI * 1000) / SWING_PERIOD_MS;
  let speed = s.speed + dx * SWING_DRIVE * w;
  speed += (-w * w * s.angle - SWING_DAMP * speed) * dt;
  let angle = s.angle + speed * dt;
  if (Math.abs(angle) > SWING_MAX) {
    angle = Math.sign(angle) * SWING_MAX;
    speed = 0;
  }
  return { angle, speed };
}

// --- the drop ----------------------------------------------------------------------------------------------
export const GRAVITY = 2600;
export const LAND_MS = 300;

export interface Fall {
  y: number;
  v: number;
  /** Ms since landing, or -1 while still in the air. */
  landed: number;
}

export const startFall = (y: number): Fall => ({ y, v: 0, landed: -1 });

export function stepFall(f: Fall, floor: number, dtMs: number): Fall {
  if (f.landed >= 0) return { y: floor, v: 0, landed: f.landed + dtMs };
  const dt = dtMs / 1000;
  const v = f.v + GRAVITY * dt;
  const y = f.y + v * dt;
  return y >= floor ? { y: floor, v: 0, landed: 0 } : { y, v, landed: -1 };
}

export const fallDone = (f: Fall): boolean => f.landed >= LAND_MS;

/** The knees giving on landing: the sprite's scale (x, y), back to 1, 1 by the end. */
export function landSquash(ms: number): { sx: number; sy: number } {
  if (ms < 0 || ms >= LAND_MS) return { sx: 1, sy: 1 };
  const k = Math.sin((Math.PI * ms) / LAND_MS);
  return { sx: 1 + 0.22 * k, sy: 1 - 0.24 * k };
}

// --- turning round ------------------------------------------------------------------------------------------
export const TURN_MS = 220;

/** Width of the sprite `ms` into a turn: it narrows to a sliver and opens facing the other way. */
export function turnWidth(ms: number): number {
  if (ms < 0 || ms >= TURN_MS) return 1;
  return 0.25 + 0.75 * Math.abs(1 - (2 * ms) / TURN_MS);
}

/** The facing changes half way through. */
export const turnedOver = (ms: number): boolean => ms >= TURN_MS / 2;

// --- hops: the good collect and the climb into the lift --------------------------------------------------
export const CHEER_MS = 720;
export const CLIMB_MS = 390;

/** Height off the floor (world px) `ms` into a cheer: two hops, the second smaller. */
export function cheerLift(ms: number): number {
  if (ms < 0 || ms >= CHEER_MS) return 0;
  const half = CHEER_MS / 2;
  const h = ms < half ? 12 : 7;
  return h * Math.sin((Math.PI * (ms % half)) / half);
}

/** Height above the straight line while stepping up into the car. */
export function climbLift(k: number): number {
  return k <= 0 || k >= 1 ? 0 : 14 * Math.sin(Math.PI * k);
}

// --- which motion ---------------------------------------------------------------------------------------------
/** Two neighbours at one bench start on different ways of working, and each changes over after this long at it. */
export const WORK_SPELL_MS = 5200;

/** True when the room's second way of working is due: `slot` is the worker's place in the room. */
export function secondSpell(slot: number, workedMs: number): boolean {
  return (slot + Math.floor(workedMs / WORK_SPELL_MS)) % 2 === 1;
}

export interface Doing {
  carried: boolean;
  /** Ms since landing, -1 in the air; null when not dropped. */
  fall: number | null;
  climb: number | null;
  /** The trip's stage, when on one. */
  trip: 'walk' | 'wait' | 'ride' | 'fade' | null;
  /** Carrying a hurt colleague. */
  bearing: boolean;
  stagger: number;
  cheer: number;
  hurt: boolean;
  /** The kind of incident where they stand. */
  incident: string | null;
  turn: number;
  strolling: boolean;
  working: boolean;
  /** The second way of working is due, and which it is here. */
  second: CrewMotion | null;
}

export interface Pick {
  motion: CrewMotion | 'carry';
  /** Ms into a motion that plays once; null for one that cycles (the caller's clock). */
  at: number | null;
}

const once = (motion: CrewMotion, at: number): Pick => ({ motion, at });
const loop = (motion: CrewMotion | 'carry'): Pick => ({ motion, at: null });

/** The motion for what somebody is doing now; null for the plain sheet (standing, strolling, the first work). */
export function pickMotion(d: Doing): Pick | null {
  if (d.carried) return loop('dangle');
  if (d.fall !== null) return d.fall < 0 ? loop('fall') : once('land', d.fall);
  if (d.climb !== null) return loop('climb');
  if (d.trip === 'ride') return loop('ride');
  if (d.trip === 'walk') return loop(d.bearing ? 'carry' : 'run');
  if (d.trip !== null) return d.bearing ? loop('carry') : null;
  if (d.stagger >= 0) return once('stagger', d.stagger);
  if (d.cheer >= 0) return loop('cheer');
  if (d.turn >= 0 && d.strolling) return once('turn', turnBeat(d.turn));
  if (d.strolling) return null;
  if (d.hurt) return loop('hurt');
  if (d.incident === 'fire') return loop('douse');
  if (d.incident === 'boarding') return loop('drill');
  if (d.incident !== null) return loop('patch');
  if (d.working && d.second) return loop(d.second);
  return null;
}

/** The turn's strip plays 0, 1, flips, then 1, 0: the time to ask `motionFrame` for. */
export function turnBeat(ms: number): number {
  const beat = Math.floor(ms / (TURN_MS / 4));
  return beat === 1 || beat === 2 ? TURN_MS / 4 : 0;
}
