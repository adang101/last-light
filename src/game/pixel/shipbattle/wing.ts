/**
 * K3: the Kindling wing in a ship battle: sixteen frigates, K-01 to K-16, before the Fall, and the two that came home after
 * it. `kindlingFlying` paints one under way or burning, `wingNumber` the number she carries; `wingPlace` says where each of
 * them is, for launching, screening, a run, breaking off, falling and coming home. They always fly the Ember's own way, and
 * as large as they lie in her hangars. It is a pure function of time, so a replay and a resumed battle see the same sky.
 * DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { FRIGATE, bareFrigate, frigateNumber } from '../ship/frigate';
import { hash } from '../tiles';
import { flames } from './flame';

export const WING = 16;
/** Her picture under way, and the px of it that her place means: the middle of her length and height. */
export const KINDLING = { w: FRIGATE.w, h: FRIGATE.h, ax: FRIGATE.ax, ay: FRIGATE.h >> 1 } as const;
/** Under way 0-1 (engine beat), falling 0-1 (burning). */
export const KINDLING_POSES = ['fly0', 'fly1', 'fall0', 'fall1'] as const;
export type KindlingPose = (typeof KINDLING_POSES)[number];

/** Any of the sixteen, without her number. */
export function kindlingFlying(pose: KindlingPose): PixelBuffer {
  if (pose === 'fly0' || pose === 'fly1') return bareFrigate(pose);
  const b = bareFrigate('burnt');
  // out of the holes the fight made in her
  for (const [i, x, y, wide, tall] of [
    [0, 206, 98, 84, 60],
    [1, 396, 112, 70, 46],
    [2, 96, 128, 60, 40],
  ] as const)
    // prettier-ignore
    flames(b, {
      x0: x,
      x1: x + wide,
      foot: () => y,
      tall,
      frame: pose === 'fall0' ? 0 : 1,
      frames: 2,
      seed: i,
      wide: 14,
    });
  return b;
}
/** The number of craft `i` (0 to 15), where it lies on her picture. */
export const wingNumber = (i: number): PixelBuffer => frigateNumber(i + 1);
export const WING_NUMBER_AT = FRIGATE.no;

export type WingPhase = 'launch' | 'screen' | 'attack' | 'break' | 'fall' | 'home';
export interface WingPlace {
  x: number;
  y: number;
  pose: KindlingPose;
  /** Not out of the bay yet, out of the picture, or gone. */
  shown: boolean;
}
/** What the wing flies in, in px of the screen. */
export interface WingField {
  /** Where each stands in her hangars, and whether those are the lower ones, whose doors are in her belly. */
  berths: readonly { x: number; y: number; low?: boolean }[];
  /** How many there are when all are out. */
  n: number;
  /** One of them, bells to bow and keel to bridge, as large as she is drawn. */
  long: number;
  high: number;
  /** The space the wing holds station in. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** The edges of the picture they come and go by. */
  left: number;
  right: number;
  /** Under her keel: those from the lower hangars go out below it. */
  foot: number;
  /** No more than a few of them near at hand: each clear of the next, not in ranks. */
  few?: boolean;
}
/** A run at the enemy as the window that shows her has it: its edges, and the height they pass at. */
export interface WingRun {
  left: number;
  right: number;
  y: number;
  long: number;
}
export const LAUNCH_MS = 2600;
/** After the Fall she first runs out of the opening of her Hangar (`slideOut`), and only then is she behind the hull. */
export const OUT_MS = 900;
/** How far along her way out of the Hangar's opening flyer `i` is, 0 to 1, `since` the launch, ms. */
export const slideOut = (i: number, since: number): number => {
  const k = Math.max(0, Math.min(1, (since - launchDelay(i) + 300) / (OUT_MS + 200)));
  return k * k;
};
/** The first of each hangar, one hangar after another, then the second of each. */
export const launchDelay = (i: number): number => 450 + (i % 4) * 440 + (i >> 2) * 110;
export const SCREEN_LOOP_MS = 5200;
/** A run at the enemy: ahead out of the Ember's view, across the window, and up from astern to their station again. */
export const ATTACK_MS = 5400;
const AWAY = [1700, 1800, 3500, 3600] as const;
const FILE_MS = 120;
export const ATTACK_BEAT = ATTACK_MS + 3 * FILE_MS + 40;
export const FALL_MS = 3000;

const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const beat = (ms: number, i: number): KindlingPose =>
  Math.floor(ms / 120 + i) % 2 ? 'fly1' : 'fly0';

/** Where craft `i` keeps station: ranks of four one behind another, the far ones higher, each rank a little out of line. */
function station(i: number, ms: number, f: WingField, still: boolean): WingPlace {
  if (f.few) {
    // one height each, the middle one lowest, the foremost highest
    const gaps = Math.max(1, f.n - 1);
    const gy = Math.max(0, Math.min((f.y1 - f.y0 - f.high) / gaps, f.high * 1.6));
    const p = still ? 0 : (ms / SCREEN_LOOP_MS) * Math.PI * 2 + i * 2.1;
    return {
      x: Math.round(f.x0 + f.long / 2 + (i * Math.max(0, f.x1 - f.x0 - f.long)) / gaps),
      y: Math.round(f.y1 - f.high / 2 - ([1, 0, 2][i] ?? 0) * gy + Math.sin(p) * f.high * 0.04),
      pose: still ? 'fly0' : beat(ms, i),
      shown: true,
    };
  }
  const cols = Math.min(4, f.n);
  const rows = Math.ceil(f.n / 4);
  const col = i % 4;
  const row = Math.floor(i / 4);
  const out = rows > 1 ? 0.42 : 0;
  const gx = Math.max(0, Math.min((f.x1 - f.x0 - f.long) / (cols - 1 + out), f.long * 1.5));
  const deep = rows - 1 + (cols > 1 ? 0.5 : 0);
  const gy = Math.max(0, Math.min((f.y1 - f.y0 - f.high) / Math.max(1, deep), f.high * 1.25));
  const p = still ? 0 : (ms / SCREEN_LOOP_MS) * Math.PI * 2 + i * 0.9;
  const sway = still ? 0 : 1;
  const x =
    (f.x0 + f.x1) / 2 +
    (col - (cols - 1) / 2 + ((row % 2) - 0.5) * out) * gx +
    sway * Math.sin(p) * f.long * 0.03;
  const y =
    f.y1 -
    f.high / 2 -
    (rows - 1 - row) * gy -
    (col % 2) * gy * 0.5 +
    sway * Math.sin(p * 2) * f.high * 0.05;
  return {
    x: Math.round(x),
    y: Math.round(y),
    pose: still ? 'fly0' : beat(ms, i),
    shown: true,
  };
}

/** The point `k` (0..1) of the way along a line of points. */
function along(way: readonly { x: number; y: number }[], k: number): { x: number; y: number } {
  const len = way.slice(1).map((p, i) => Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y));
  let left = k * len.reduce((a, b) => a + b, 0);
  let leg = 0;
  while (leg < len.length - 1 && left > len[leg]!) left -= len[leg++]!;
  const [a, b] = [way[leg]!, way[leg + 1]!];
  const q = len[leg]! > 0 ? Math.min(1, left / len[leg]!) : 1;
  return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q };
}
const soft = (k: number): number => ease(k) * 0.35 + k * 0.65;
/** Half her length and a little: so far past an edge nothing of her shows. */
const past = (long: number): number => long * 0.55 + 12;

/** Up from astern onto her station, `k` 0..1 of the way. */
function fromAstern(k: number, post: WingPlace, f: WingField): { x: number; y: number } {
  return along([{ x: Math.min(post.x, f.left - past(f.long)), y: post.y }, post], soft(k));
}

/**
 * Where craft `i` is `ms` into a phase. `launch` ends on the station `screen` starts from (both take the battle's own clock
 * through `at`), `attack` leaves it and comes back to it, `break` scatters to it from close in, `fall` starts from it.
 */
export function wingPlace(
  i: number,
  phase: WingPhase,
  ms: number,
  f: WingField,
  at = 0,
  reduced = false,
): WingPlace {
  const post = station(i, at + ms, f, reduced);
  if (reduced) return { ...post, shown: phase !== 'fall' && phase !== 'home' };
  if (phase === 'screen') return post;
  const put = (p: { x: number; y: number }, t: number): WingPlace => ({
    x: Math.round(p.x),
    y: Math.round(p.y),
    pose: beat(t, i),
    shown: true,
  });
  if (phase === 'launch' || phase === 'home') {
    // the doors are in her hull: out of the upper hangars over her back and to the station; out of the lower ones under her
    // keel, ahead, and up from astern. Nobody crosses the rooms. From hangars out of sight all of them come up from astern
    const door: WingField['berths'][number] = f.berths[i] ?? f.berths[0] ?? post;
    const t = ms - launchDelay(i);
    const k = phase === 'launch' ? t / LAUNCH_MS : 1 - t / LAUNCH_MS;
    if (k <= 0) return { ...post, x: Math.round(door.x), y: Math.round(door.y), shown: false };
    if (k >= 1) return post;
    if (door.x > f.right) return put(fromAstern(k, post, f), t);
    if (!door.low) return put(along([door, { x: door.x, y: post.y }, post], soft(k)), t);
    const [gone, back] = [0.52, 0.56];
    if (k < gone) {
      const way = [door, { x: door.x, y: f.foot }, { x: f.right + past(f.long), y: f.foot }];
      return put(along(way, soft(k / gone)), t);
    }
    return k < back
      ? { ...post, shown: false }
      : put(fromAstern((k - back) / (1 - back), post, f), t);
  }
  if (phase === 'attack') {
    // ahead and out of the view, and later up from astern; between the two `wingRun` has them
    const t = ms - (i >> 2) * FILE_MS;
    if (t <= 0 || t >= ATTACK_MS) return post;
    if (t > AWAY[0] && t < AWAY[3]) return { ...post, shown: false };
    if (t >= AWAY[3]) return put(fromAstern((t - AWAY[3]) / (ATTACK_MS - AWAY[3]), post, f), t);
    const out = { x: Math.max(post.x, f.right + past(f.long)), y: post.y };
    return put(along([post, out], soft(t / AWAY[0])), t);
  }
  if (phase === 'break') {
    // a shot went through them: each gives way a little and settles back
    const k = Math.max(0, Math.min(1, ms / 1100));
    const a = hash(i, 5, 600) * Math.PI * 2;
    const d = Math.sin(k * Math.PI) * f.high * 0.6;
    return put({ x: post.x + Math.cos(a) * d, y: post.y + Math.sin(a) * d }, ms);
  }
  return wingFall(station(i, at, f, false), ms, f);
}

/** One that was hit where `from` says: she burns, loses way, and is left astern. */
export function wingFall(from: { x: number; y: number }, ms: number, f: WingField): WingPlace {
  const k = Math.max(0, ms / FALL_MS);
  return {
    x: Math.round(from.x + (f.left - past(f.long) - from.x) * k * k),
    // near at hand she sinks as well, behind the ship
    y: Math.round(from.y + f.high * (f.few ? 1.3 * k * k : -0.25 * k * (1 - k))),
    pose: Math.floor(ms / 110) % 2 ? 'fall1' : 'fall0',
    shown: k < 1,
  };
}

/** Craft `i` in the enemy's window, `ms` into its run: in level from the left, under her, and out ahead. */
export function wingRun(i: number, ms: number, f: WingRun): WingPlace {
  const t = ms - (i >> 2) * FILE_MS;
  const k = (t - AWAY[1]) / (AWAY[2] - AWAY[1]);
  const [a, b] = [f.left - past(f.long), f.right + past(f.long)];
  return {
    x: Math.round(a + (b - a) * Math.max(0, Math.min(1, k)) - (i >> 2) * f.long * 0.12),
    y: Math.round(f.y + ((i >> 2) - 1.5) * f.long * 0.075),
    pose: beat(t, i),
    shown: k > 0 && k < 1,
  };
}
