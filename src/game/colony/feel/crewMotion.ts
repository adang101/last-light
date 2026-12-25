/**
 * How people move (M4k, pure): the dangle and swing of a carried person, the drop and landing, walking against
 * running, turning round, the hop of a good collect and the two ways of working. Reduced motion is the caller's:
 * it simply never starts any of these.
 */
/** Walking about a room, px/s, between these; running to a new post. */
export const WALK_SPEED = { min: 24, spread: 16 } as const;
export const RUN_SPEED = 210;
export const WALK_FRAME_MS = 140;
export const RUN_FRAME_MS = 95;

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
export const LAND_MS = 150;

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
export const TURN_MS = 140;

/** Width of the sprite `ms` into a turn: it narrows to a sliver and opens facing the other way. */
export function turnWidth(ms: number): number {
  if (ms < 0 || ms >= TURN_MS) return 1;
  return 0.25 + 0.75 * Math.abs(1 - (2 * ms) / TURN_MS);
}

/** The facing changes half way through. */
export const turnedOver = (ms: number): boolean => ms >= TURN_MS / 2;

// --- hops: the good collect and the climb into the lift --------------------------------------------------
export const CHEER_MS = 720;
export const CLIMB_MS = 220;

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

// --- work ----------------------------------------------------------------------------------------------------
export type WorkMotion = 'tend' | 'strike';

/** One spell at the fixture: which motion, decided from the person and the spell. */
export const workMotion = (seed: number, spell: number): WorkMotion =>
  (seed + spell) % 2 === 0 ? 'tend' : 'strike';

/**
 * The picture at a moment of a work motion, from the two work frames: `tend` bends slowly over the fixture and
 * dips; `strike` winds up and hits three times, then pauses.
 */
export function workPose(motion: WorkMotion, t: number): { frame: 0 | 1; dip: number } {
  if (motion === 'tend') {
    const frame = Math.floor(t / 520) % 2 === 0 ? 0 : 1;
    return { frame, dip: frame === 1 ? 2 : 0 };
  }
  const beat = t % 1200;
  if (beat >= 780) return { frame: 0, dip: 0 };
  const hit = beat % 390 >= 195;
  return { frame: hit ? 1 : 0, dip: hit ? 1 : 0 };
}
