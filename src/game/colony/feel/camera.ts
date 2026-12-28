/**
 * The ship camera (M4k, "The ship under the hand"): pure math, no Phaser. It follows the hand exactly, glides to a
 * stop, gives softly at its edges, and zooms continuously towards a point before settling on a crisp step.
 * A view's `scroll` is the world point at the viewport's top-left corner; screen values are CSS pixels.
 */
import type { Rect, View, Viewport } from '../layout';

/** The glide slows by a factor of e in this long. */
export const GLIDE_TAU_MS = 325;
/** Slower than this (screen px/s) the glide is over. */
export const GLIDE_STOP = 12;
/** A release slower than this does not glide at all (the hand had stopped). */
export const FLICK_MIN = 80;
export const GLIDE_MAX = 4000;
/** How far (screen px) the view can be pulled past an edge, however hard. */
export const GIVE_PX = 90;
const SPRING_TAU_MS = 110;
const BRAKE_TAU_MS = 45;
/** Keys: top speed in screen px/s and the run-up to it. */
export const KEY_SPEED = 900;
export const KEY_RUNUP_MS = 130;
const ZOOM_TAU_MS = 60;
/** No zoom input for this long: the gesture is over and the zoom settles on a step. */
export const ZOOM_IDLE_MS = 180;
/** A gesture that moved this share of the way to the next step goes on to it. */
export const SETTLE_SHARE = 0.08;
/** How far past the last steps a gesture may pull before it springs back. */
export const ZOOM_GIVE = 1.12;

export interface Span {
  lo: number;
  hi: number;
}

/** What the camera keeps to, world px; its corner is 0, 0 unless it says otherwise. */
export interface World {
  x?: number;
  y?: number;
  w: number;
  h: number;
}
/** The same, where it depends on how near the view is. */
export type WorldAt = (zoom: number) => World;

/** What a sheet lies over, at the viewport's right and bottom (screen px): the view may scroll that much further. */
export interface Cover {
  right: number;
  bottom: number;
}

export const NO_COVER: Cover = { right: 0, bottom: 0 };

function span(from: number, world: number, viewport: number, zoom: number, cover: number): Span {
  const visible = viewport / zoom;
  const lo = from + (world <= visible ? -(visible - world) / 2 : 0);
  const hi = world <= visible ? lo : from + world - visible;
  return { lo, hi: hi + cover / zoom };
}

/** The scroll range on both axes at a zoom. */
export function limits(
  zoom: number,
  world: World,
  vp: Viewport,
  cover: Cover = NO_COVER,
): { x: Span; y: Span } {
  return {
    x: span(world.x ?? 0, world.w, vp.w, zoom, cover.right),
    y: span(world.y ?? 0, world.h, vp.h, zoom, cover.bottom),
  };
}

const within = (v: number, s: Span): number => Math.min(s.hi, Math.max(s.lo, v));

export function clampScroll(view: View, world: World, vp: Viewport, cover = NO_COVER): View {
  const l = limits(view.zoom, world, vp, cover);
  return {
    zoom: view.zoom,
    scrollX: within(view.scrollX, l.x),
    scrollY: within(view.scrollY, l.y),
  };
}

/** Where a scroll pulled past an edge is shown: it follows less and less, and never more than `give` past. */
export function softScroll(raw: number, s: Span, give: number): number {
  const over = raw < s.lo ? raw - s.lo : raw > s.hi ? raw - s.hi : 0;
  if (over === 0 || give <= 0) return within(raw, s);
  const eased = give * (1 - 1 / ((Math.abs(over) * 0.6) / give + 1));
  return (over < 0 ? s.lo : s.hi) + Math.sign(over) * eased;
}

/**
 * The view while the hand holds it: the world point that was under the press stays under the pointer (`dx`, `dy` are
 * the pointer's travel in screen px), softly past the edges. `still` (reduced motion) stops dead at them.
 */
export function dragView(
  from: View,
  dx: number,
  dy: number,
  world: World,
  vp: Viewport,
  still: boolean,
  cover = NO_COVER,
): View {
  const z = from.zoom;
  const l = limits(z, world, vp, cover);
  const give = still ? 0 : GIVE_PX / z;
  return {
    zoom: z,
    scrollX: softScroll(from.scrollX - dx / z, l.x, give),
    scrollY: softScroll(from.scrollY - dy / z, l.y, give),
  };
}

// --- the hand's speed ------------------------------------------------------------------------------------
export interface Sample {
  t: number;
  x: number;
  y: number;
}

/**
 * The speed is read over about this long. A pointer quiet for longer than STILL_MS had stopped, unless its events
 * were coming further apart than that anyway (a slow device hands them over a frame at a time).
 */
const FLICK_WINDOW_MS = 90;
const STILL_MS = 70;
const STILL_MAX_MS = 150;

/**
 * The pointer's speed (screen px/s) over the last moments before it let go. The times are the input events' own, so a
 * slow frame does not lose the flick; when events come far apart the last two still tell it.
 */
export function flickVelocity(samples: readonly Sample[], now: number): { vx: number; vy: number } {
  const b = samples[samples.length - 1];
  const prev = samples[samples.length - 2];
  if (!b || !prev) return { vx: 0, vy: 0 };
  if (now - b.t > Math.min(STILL_MAX_MS, Math.max(STILL_MS, b.t - prev.t))) return { vx: 0, vy: 0 };
  let a: Sample | undefined;
  for (let i = samples.length - 2; i >= 0; i--) {
    const s = samples[i]!;
    if (b.t - s.t > FLICK_WINDOW_MS && a) break;
    a = s;
    if (b.t - s.t > FLICK_WINDOW_MS) break;
  }
  if (!a || b.t - a.t < 4 || b.t - a.t > 250) return { vx: 0, vy: 0 };
  const dt = (b.t - a.t) / 1000;
  let vx = (b.x - a.x) / dt;
  let vy = (b.y - a.y) / dt;
  const speed = Math.hypot(vx, vy);
  if (speed < FLICK_MIN) return { vx: 0, vy: 0 };
  if (speed > GLIDE_MAX) {
    vx *= GLIDE_MAX / speed;
    vy *= GLIDE_MAX / speed;
  }
  return { vx, vy };
}

// --- the free camera ------------------------------------------------------------------------------------
interface ZoomGoal {
  target: number;
  /** The screen point that stays where it is. */
  sx: number;
  sy: number;
  /** The zoom the gesture began at, and when it last had input. */
  start: number;
  idle: number;
  /** A finger still holds it (pinch): do not settle yet. */
  held: boolean;
  settled: boolean;
  /** Where the view is to stand once it is there (a flight that an edge has bent). */
  end?: Goal;
}

/** Where the camera is going by itself (a jump to a room, the F key). */
interface Goal {
  scrollX: number;
  scrollY: number;
}

export interface Camera {
  view: View;
  /** World px per second. */
  vx: number;
  vy: number;
  zoom: ZoomGoal | null;
  goal: Goal | null;
}

export const newCamera = (view: View): Camera => ({
  view: { ...view },
  vx: 0,
  vy: 0,
  zoom: null,
  goal: null,
});

/** Stop everything where it stands (a hand takes hold). */
export function halt(cam: Camera): void {
  cam.vx = 0;
  cam.vy = 0;
  cam.goal = null;
  if (cam.zoom) cam.zoom.held = false;
}

/** Let go with the pointer's speed: the view carries on and slows. */
export function fling(cam: Camera, vx: number, vy: number, still: boolean): void {
  if (still) return;
  cam.vx = -vx / cam.view.zoom;
  cam.vy = -vy / cam.view.zoom;
}

/** WASD: run up towards the top speed while held. `dx`, `dy` are -1, 0 or 1. */
export function drive(cam: Camera, dx: number, dy: number, dtMs: number, still: boolean): void {
  if (dx === 0 && dy === 0) return;
  cam.goal = null;
  const k = still ? 1 : 1 - Math.exp(-dtMs / KEY_RUNUP_MS);
  const top = KEY_SPEED / cam.view.zoom;
  if (dx !== 0) cam.vx += (dx * top - cam.vx) * k;
  if (dy !== 0) cam.vy += (dy * top - cam.vy) * k;
}

/** Ask for another zoom, keeping the screen point (sx, sy) on what it shows. */
export function zoomTo(
  cam: Camera,
  zoom: number,
  sx: number,
  sy: number,
  steps: readonly number[],
  held = false,
): void {
  const min = steps[0]! / ZOOM_GIVE;
  const max = steps[steps.length - 1]! * ZOOM_GIVE;
  const target = Math.min(max, Math.max(min, zoom));
  const start = cam.zoom && !cam.zoom.settled ? cam.zoom.start : cam.view.zoom;
  cam.zoom = { target, sx, sy, start, idle: 0, held, settled: false };
  cam.goal = null;
}

/** The pinch let go: settle from here. */
export function releaseZoom(cam: Camera): void {
  if (cam.zoom) {
    cam.zoom.held = false;
    cam.zoom.idle = ZOOM_IDLE_MS;
  }
}

/**
 * The crisp step a finished gesture rests on: the next one in the direction it went once it moved a little of the way
 * there, so no turn of the wheel is ignored; otherwise the nearest.
 */
export function settleStep(zoom: number, start: number, steps: readonly number[]): number {
  const min = steps[0]!;
  const max = steps[steps.length - 1]!;
  // already there (a key or a button asked for this very step)
  const on = steps.find((s) => Math.abs(zoom - s) < s * 0.005);
  if (on !== undefined) return on;
  if (zoom <= min) return min;
  if (zoom >= max) return max;
  let i = 0;
  while (i < steps.length - 2 && zoom > steps[i + 1]!) i++;
  const lo = steps[i]!;
  const hi = steps[i + 1]!;
  const share = Math.log(zoom / lo) / Math.log(hi / lo);
  const moved = Math.abs(Math.log(zoom / start)) / Math.log(hi / lo);
  if (moved >= SETTLE_SHARE) return zoom > start ? hi : lo;
  return share < 0.5 ? lo : hi;
}

function zoomAt(view: View, vp: Viewport, zoom: number, sx: number, sy: number): View {
  const wx = (sx - vp.x) / view.zoom + view.scrollX;
  const wy = (sy - vp.y) / view.zoom + view.scrollY;
  return { zoom, scrollX: wx - (sx - vp.x) / zoom, scrollY: wy - (sy - vp.y) / zoom };
}

/** Send the camera to a view's scroll (eased; at once when `still`). */
export function goTo(cam: Camera, to: View, still: boolean): void {
  cam.vx = 0;
  cam.vy = 0;
  if (still) {
    cam.view = { ...cam.view, scrollX: to.scrollX, scrollY: to.scrollY };
    cam.goal = null;
  } else cam.goal = { scrollX: to.scrollX, scrollY: to.scrollY };
}

/**
 * Move to another view, zoom and all: the zoom eases about the one screen point that leaves the camera exactly there.
 */
export function flyTo(cam: Camera, to: View, vp: Viewport, still: boolean): void {
  cam.vx = 0;
  cam.vy = 0;
  if (still) {
    cam.view = { ...to };
    cam.zoom = null;
    cam.goal = null;
    return;
  }
  const from = cam.view;
  const k = 1 / from.zoom - 1 / to.zoom;
  if (Math.abs(k) < 1e-9) {
    cam.zoom = null;
    goTo(cam, to, false);
    return;
  }
  const sx = vp.x + (to.scrollX - from.scrollX) / k;
  const sy = vp.y + (to.scrollY - from.scrollY) / k;
  cam.zoom = {
    target: to.zoom,
    sx,
    sy,
    start: from.zoom,
    idle: 0,
    held: false,
    settled: true,
    end: { scrollX: to.scrollX, scrollY: to.scrollY },
  };
  cam.goal = null;
}

/**
 * One frame. `held` is true while a pointer drags the view (then only the zoom moves). Returns true when the view
 * changed. `still` is reduced motion: no glide, no give, no easing.
 */
export function stepCamera(
  cam: Camera,
  dtMs: number,
  bounds: World | WorldAt,
  vp: Viewport,
  steps: readonly number[],
  opts: { still: boolean; held: boolean; cover?: Cover },
): boolean {
  const world: WorldAt = typeof bounds === 'function' ? bounds : () => bounds;
  const before = cam.view;
  let v = { ...before };
  const z = cam.zoom;
  if (z) {
    z.idle += dtMs;
    if (!z.settled && !z.held && z.idle >= ZOOM_IDLE_MS) {
      z.target = settleStep(z.target, z.start, steps);
      z.settled = true;
    }
    const k = opts.still ? 1 : 1 - Math.exp(-dtMs / ZOOM_TAU_MS);
    let next = Math.exp(Math.log(v.zoom) + (Math.log(z.target) - Math.log(v.zoom)) * k);
    if (Math.abs(next - z.target) < z.target * 0.002) next = z.target;
    if (next !== v.zoom)
      v = clampScroll(zoomAt(v, vp, next, z.sx, z.sy), world(next), vp, opts.cover);
    cam.goal = null;
    if (z.settled && next === z.target) {
      cam.zoom = null;
      if (z.end) cam.goal = { ...z.end };
    }
  }
  if (!opts.held) {
    const l = limits(v.zoom, world(v.zoom), vp, opts.cover);
    if (cam.goal) {
      const k = opts.still ? 1 : 1 - Math.exp(-dtMs / 70);
      const gx = within(cam.goal.scrollX, l.x);
      const gy = within(cam.goal.scrollY, l.y);
      v.scrollX += (gx - v.scrollX) * k;
      v.scrollY += (gy - v.scrollY) * k;
      if (Math.abs(gx - v.scrollX) < 0.3 && Math.abs(gy - v.scrollY) < 0.3) {
        v.scrollX = gx;
        v.scrollY = gy;
        cam.goal = null;
      }
    } else {
      const x = stepAxis(v.scrollX, cam.vx, l.x, v.zoom, dtMs, opts.still);
      const y = stepAxis(v.scrollY, cam.vy, l.y, v.zoom, dtMs, opts.still);
      v.scrollX = x.p;
      v.scrollY = y.p;
      cam.vx = x.v;
      cam.vy = y.v;
    }
  }
  cam.view = v;
  return v.zoom !== before.zoom || v.scrollX !== before.scrollX || v.scrollY !== before.scrollY;
}

function stepAxis(
  p: number,
  v: number,
  s: Span,
  zoom: number,
  dtMs: number,
  still: boolean,
): { p: number; v: number } {
  if (still) return { p: within(p + (v * dtMs) / 1000, s), v: 0 };
  if (v !== 0) {
    const tau = GLIDE_TAU_MS;
    const decay = Math.exp(-dtMs / tau);
    p += (v * (1 - decay) * tau) / 1000;
    v *= decay;
  }
  const edge = p < s.lo ? s.lo : p > s.hi ? s.hi : null;
  if (edge !== null) {
    v *= Math.exp(-dtMs / BRAKE_TAU_MS);
    const give = GIVE_PX / zoom;
    p = Math.min(s.hi + give, Math.max(s.lo - give, p));
    p += (edge - p) * (1 - Math.exp(-dtMs / SPRING_TAU_MS));
    if (Math.abs(edge - p) * zoom < 0.5) p = edge;
  }
  if (Math.abs(v * zoom) < GLIDE_STOP) v = 0;
  return { p, v };
}

/** True when nothing is moving. */
export const atRest = (cam: Camera): boolean =>
  cam.vx === 0 && cam.vy === 0 && cam.zoom === null && cam.goal === null;

/** Is a world rectangle wholly inside the uncovered part of the view? */
export function rectShows(view: View, vp: Viewport, r: Rect, cover = NO_COVER): boolean {
  const w = (vp.w - cover.right) / view.zoom;
  const h = (vp.h - cover.bottom) / view.zoom;
  return (
    r.x >= view.scrollX - 0.5 &&
    r.y >= view.scrollY - 0.5 &&
    r.x + Math.min(r.w, w) <= view.scrollX + w + 0.5 &&
    r.y + Math.min(r.h, h) <= view.scrollY + h + 0.5
  );
}

/**
 * The opening view's zoom: the largest step (up to the usual one) at which the ship's open decks fit across the
 * screen, or the smallest readable step when none does.
 */
export const READABLE_ZOOM = 0.6;
export function openingZoom(
  deckWidth: number,
  screenWidth: number,
  steps: readonly number[],
  usual: number,
): number {
  const readable = steps.filter((s) => s >= READABLE_ZOOM);
  const list = readable.length > 0 ? readable : [...steps];
  const fits = list.filter((s) => s <= usual && deckWidth * s <= screenWidth);
  return fits.length > 0 ? fits[fits.length - 1]! : list[0]!;
}

/**
 * The zoom that shows a box of the world whole: the current one if it does, else the closest step that does, else
 * whatever it takes.
 */
export function zoomToShow(
  box: { w: number; h: number },
  screen: { w: number; h: number },
  now: number,
  steps: readonly number[],
): number {
  const shows = (z: number) => box.w * z <= screen.w && box.h * z <= screen.h;
  if (shows(now)) return now;
  const step = [...steps].reverse().find((z) => z < now && shows(z));
  return step ?? Math.min(screen.w / box.w, screen.h / box.h);
}

/** Kept clear round a spot that is brought into view. */
const SPOT_EDGE = 6;

/**
 * Where to look so that somebody can press one of these boxes of the world: null when one already stands whole inside
 * `free` (screen px), else the view that puts the one nearest to the middle there, further out if it has to be.
 */
export function spotView(
  boxes: readonly { x: number; y: number; w: number; h: number }[],
  view: View,
  vp: { x: number; y: number; w: number; h: number },
  free: { x: number; y: number; w: number; h: number },
  steps: readonly number[],
): View | null {
  const z = view.zoom;
  const clear = boxes.some((b) => {
    const x = vp.x + (b.x - view.scrollX) * z;
    const y = vp.y + (b.y - view.scrollY) * z;
    return (
      x >= free.x && y >= free.y && x + b.w * z <= free.x + free.w && y + b.h * z <= free.y + free.h
    );
  });
  if (clear) return null;
  const mx = view.scrollX + (free.x + free.w / 2 - vp.x) / z;
  const my = view.scrollY + (free.y + free.h / 2 - vp.y) / z;
  const far = (b: { x: number; y: number; w: number; h: number }) =>
    Math.hypot(b.x + b.w / 2 - mx, b.y + b.h / 2 - my);
  const near = [...boxes].sort((a, b) => far(a) - far(b))[0];
  if (!near) return null;
  const room = { w: free.w - 2 * SPOT_EDGE, h: free.h - 2 * SPOT_EDGE };
  const zoom = zoomToShow(near, room, z, steps);
  return {
    zoom,
    scrollX: near.x + near.w / 2 - (free.x + free.w / 2 - vp.x) / zoom,
    scrollY: near.y + near.h / 2 - (free.y + free.h / 2 - vp.y) / zoom,
  };
}
