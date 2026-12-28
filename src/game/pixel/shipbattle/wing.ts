/**
 * K3: the Kindling wing in a ship battle: sixteen snub-nosed boats, K-01 to K-16, small enough for a phone and still told
 * apart by the number on the flank (3 x 5 letters at double size, dark on an ivory band, never flipped). `kindlingSprite`
 * paints one; `wingPlace` says where each of them is, for launching, screening, breaking off, falling and coming home.
 * It is a pure function of time, so a replay and a resumed battle see the same sky. DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { ACCENT, ALERT, EMBER, FLASH, IVORY, ORANGE, OUTLINE, ROCK, STAR, VISOR } from '../palette';
import { stencil, stencilWidth } from '../ember/marks';
import { hash } from '../tiles';
import { flames } from './flame';
import { Sculpt, tn } from './sculpt';

export const WING = 16;
export const KINDLING = { w: 58, h: 30, ax: 32, ay: 15 } as const;
/** level 0-1 (engine beat), climbing, diving, hit, falling 0-1 (burning). */
export const KINDLING_POSES = [
  'level0',
  'level1',
  'climb',
  'dive',
  'hit',
  'fall0',
  'fall1',
] as const;
export type KindlingPose = (typeof KINDLING_POSES)[number];

/** The boat's number as painted: K-01 .. K-16. */
export const kindlingNumber = (i: number): string => `K-${String(i + 1).padStart(2, '0')}`;

/** The same picture facing the other way. */
export function mirrored(b: PixelBuffer): PixelBuffer {
  const o = new PixelBuffer(b.w, b.h);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) o.px[y * b.w + b.w - 1 - x] = b.px[y * b.w + x] as number;
  return o;
}

/** One Kindling, `i` 0..15, nose right (or left, with the number still reading left to right). */
export function kindlingSprite(i: number, pose: KindlingPose, facing: 1 | -1 = 1): PixelBuffer {
  const { w, h } = KINDLING;
  const s = new Sculpt(w, h);
  const lean =
    pose === 'climb' ? -1 : pose === 'dive' || pose === 'fall0' ? 1 : pose === 'fall1' ? 1.6 : 0;
  const fall = pose === 'fall0' || pose === 'fall1';
  const y = (x: number, v: number): number => 15 + v + (lean * (x - 30)) / 12;
  const steel = { ramp: ROCK, bias: 1 } as const;
  // tail fin and engine
  s.plate(
    [
      [14, y(14, -6)],
      [22, y(22, -6)],
      [16, y(16, -14)],
      [10, y(10, -14)],
    ],
    { ramp: ORANGE, lo: 2 },
    1.5,
    2,
  );
  s.limb(
    [
      [9, y(9, 0), 5, 3],
      [15, y(15, 0), 5.6, 3],
    ],
    steel,
  );
  // the body: a blunt snub hull
  s.limb(
    [
      [17, y(17, 0), 7.4, 4],
      [38, y(38, 0), 8, 4],
      [48, y(48, 1), 5, 4],
      [51, y(51, 1.4), 3.4, 4],
    ],
    { ramp: IVORY, bands: [-0.3, 0.05, 0.5, 0.85] },
  );
  // the stub wing under the number, and the gun
  s.plate(
    [
      [20, y(20, 7)],
      [36, y(36, 7)],
      [28, y(28, 12)],
      [16, y(16, 12)],
    ],
    { ramp: ORANGE, lo: 2 },
    1.5,
    10,
  );
  s.limb(
    [
      [44, y(44, 6), 1.6, 8],
      [56, y(56, 6), 1.3, 8],
    ],
    steel,
  );
  const b = s.render();
  // canopy
  const cx = 43;
  const cy = Math.round(y(43, -4));
  b.rect(cx - 3, cy - 2, 7, 4, OUTLINE);
  b.rect(cx - 2, cy - 1, 5, 2, tn(VISOR, 3));
  b.set(cx + 1, cy - 1, tn(VISOR, 4));
  const out = facing === 1 ? b : mirrored(b);
  // the number last, on its own clean band, so it reads whichever way she flies
  const label = kindlingNumber(i);
  const lw = stencilWidth(label, 2);
  const lx = facing === 1 ? 15 : w - 15 - lw;
  const ly = 10;
  for (let x = 0; x < lw + 2; x++)
    for (let v = 0; v < 12; v++) out.set(lx - 1 + x, ly - 1 + v, tn(IVORY, v === 0 ? 5 : 4));
  stencil(out, label, lx, ly, OUTLINE, 2);
  const X = (x: number): number => (facing === 1 ? x : w - 1 - x);
  if (!fall) {
    const L = pose === 'level1' ? 8 : 6;
    for (let x = 0; x < L; x++) {
      const half = Math.round(3.4 * (1 - x / L));
      for (let d = -half; d <= half; d++)
        out.set(
          X(4 - x),
          15 + d - Math.round(lean * 2),
          Math.abs(d) < half * 0.5 ? tn(IVORY, 5) : x > 4 ? tn(ACCENT, 3) : tn(STAR, 2),
        );
    }
  }
  if (pose === 'hit') {
    for (let v = 0; v < h; v++)
      for (let x = 0; x < w; x++)
        if (out.get(x, v) !== 0 && out.get(x, v) !== OUTLINE && (x + v) % 2 === 0)
          out.set(x, v, tn(IVORY, 5));
    for (let a = 0; a < 14; a++) {
      const t = (a / 14) * Math.PI * 2;
      for (let d = 3; d < 8 + 5 * hash(a, i, 3); d++)
        out.set(
          Math.round(X(24) + Math.cos(t) * d),
          Math.round(9 + Math.sin(t) * d),
          d < 6 ? tn(FLASH, 3) : tn(EMBER, 3),
        );
    }
  }
  if (fall) {
    const x0 = facing === 1 ? 2 : w - 24;
    flames(out, {
      x0,
      x1: x0 + 21,
      foot: () => 8,
      tall: 11,
      frame: pose === 'fall0' ? 0 : 1,
      frames: 2,
      seed: i,
      wide: 7,
    });
    out.rect(X(38), 9, 2, 2, tn(ALERT, 2));
  }
  return out;
}

export type WingPhase = 'launch' | 'screen' | 'attack' | 'break' | 'fall' | 'home';
export interface WingPlace {
  x: number;
  y: number;
  pose: KindlingPose;
  facing: 1 | -1;
  /** Not out of the bay yet, or gone. */
  shown: boolean;
}
export interface WingField {
  /** Where each stands in her hangars (`emberBattleLayout().berths`), ahead of the bulkhead. */
  berths: readonly { x: number; y: number }[];
  /** The right edge of what is seen: a phone at the rooms does not show the hangars. */
  right?: number;
  /** The lowest anyone flies: the rooms begin under it. */
  floor?: number;
  /** The height they come and go at, where the enemy's window lies beside the station: under it. */
  lane?: number;
  /** The middle of the space the wing holds, ahead of the bow, and how wide and tall it is. */
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
/** The other end of a run, in the window that shows the enemy: its left edge, and where to turn. */
export interface WingRun {
  left: number;
  x: number;
  y: number;
}
export const LAUNCH_MS = 1550;
/** The first of each hangar, one hangar after another, then the second of each. */
export const launchDelay = (i: number): number => 450 + (i % 4) * 440 + (i >> 2) * 110;
export const SCREEN_LOOP_MS = 5200;
/** A run at the enemy: out of the Ember's view, across the window, and back into her view; the last of four a little later. */
export const ATTACK_MS = 4200;
const AWAY = [1200, 1300, 2900, 3000] as const;
const FILE_MS = 120;
export const ATTACK_BEAT = ATTACK_MS + 3 * FILE_MS + 40;
export const FALL_MS = 1800;

const ease = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));

/** Craft `i`'s place on the screen, round the field: a slow figure of eight, each on its own station. */
function station(i: number, ms: number, f: WingField, still: boolean): WingPlace {
  const col = i % 4;
  const row = Math.floor(i / 4);
  const p = still ? 0 : (ms / SCREEN_LOOP_MS) * Math.PI * 2 + i * 0.9;
  const vx = Math.cos(p);
  const x =
    f.cx + ((col - 1.5) / 2) * f.rx + (row % 2 ? 0.16 : -0.1) * f.rx + Math.sin(p) * f.rx * 0.12;
  const y =
    f.cy +
    ((row - 1.5) / 2) * f.ry * 1.2 +
    ((col - 1.5) / 2) * f.ry * 0.2 +
    Math.sin(p * 2) * f.ry * 0.07;
  const vy = Math.cos(p * 2);
  return {
    x: Math.round(x),
    y: Math.round(y),
    pose: still
      ? 'level0'
      : vy > 0.75 && vx > 0
        ? 'dive'
        : vy < -0.75 && vx > 0
          ? 'climb'
          : Math.floor(ms / 120 + i) % 2
            ? 'level1'
            : 'level0',
    facing: 1,
    shown: true,
  };
}

/** The point `k` (0..1) of the way along a line of points, and which stretch it is on. */
function along(
  way: readonly { x: number; y: number }[],
  k: number,
): { x: number; y: number; leg: number } {
  const len = way.slice(1).map((p, i) => Math.hypot(p.x - way[i]!.x, p.y - way[i]!.y));
  let left = k * len.reduce((a, b) => a + b, 0);
  let leg = 0;
  while (leg < len.length - 1 && left > len[leg]!) left -= len[leg++]!;
  const [a, b] = [way[leg]!, way[leg + 1]!];
  const q = len[leg]! > 0 ? Math.min(1, left / len[leg]!) : 1;
  return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, leg };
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
  if (reduced)
    return {
      ...post,
      shown: phase !== 'fall' && phase !== 'home',
      pose: phase === 'break' ? 'hit' : 'level0',
    };
  const door = f.berths[i] ?? f.berths[0] ?? { x: f.cx, y: f.cy };
  if (phase === 'screen') return post;
  if (phase === 'launch' || phase === 'home') {
    // out of her hangars, up over her back and away to the station; nobody crosses the rooms
    const t = ms - launchDelay(i);
    const k = phase === 'launch' ? t / LAUNCH_MS : 1 - t / LAUNCH_MS;
    if (k <= 0) return { ...post, x: Math.round(door.x), y: Math.round(door.y), shown: false };
    if (k >= 1) return post;
    const out = phase === 'launch';
    const row = (i % 4) * 7;
    const over = (f.lane ?? Math.min(f.floor ?? Infinity, post.y + 16)) - row;
    // hangars in sight: straight out of them, up her flank ahead of the rooms, and over her back to the station. Hangars past
    // the edge of the view: the craft come round into it over her back, one behind another, pass the whole of it and turn in
    const seen = f.right === undefined || door.x < f.right;
    const way = seen
      ? [
          door,
          { x: door.x + 30, y: door.y + 12 },
          { x: door.x + 64, y: Math.min(door.y, over) },
          ...(f.lane === undefined ? [] : [{ x: Math.min(door.x + 64, post.x + 10), y: over }]),
          post,
        ]
      : [
          { x: (f.right ?? 0) + 46, y: over },
          { x: post.x + (f.lane === undefined ? -34 : 10), y: over },
          post,
        ];
    const at = along(way, ease(k) * 0.35 + k * 0.65);
    const [a, b] = [way[at.leg]!, way[at.leg + 1]!];
    const ahead = b.x >= a.x;
    const steep = Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * 0.6;
    return {
      x: Math.round(at.x),
      y: Math.round(at.y),
      pose: steep ? (b.y < a.y === out ? 'climb' : 'dive') : Math.floor(t / 90 + i) % 2 ? 'level1' : 'level0', // prettier-ignore
      facing: ahead === out ? 1 : -1,
      shown: true,
    };
  }
  if (phase === 'attack') {
    // ahead and out of the view, and later back the same way; between the two `wingRun` has them
    const t = ms - (i >> 2) * FILE_MS;
    if (t <= 0 || t >= ATTACK_MS) return post;
    const y = (f.lane ?? post.y) - (f.lane === undefined ? 0 : (i >> 2) * 6);
    const way = [post, { x: post.x + 10, y }, { x: (f.right ?? f.cx + f.rx * 2) + 46, y }];
    const back = t > AWAY[3];
    if (t > AWAY[0] && !back) return { ...way[2]!, pose: 'level0', facing: 1, shown: false };
    const k = back ? (ATTACK_MS - t) / (ATTACK_MS - AWAY[3]) : t / AWAY[0];
    const at = along(way, ease(k) * 0.35 + k * 0.65);
    return {
      x: Math.round(at.x),
      y: Math.round(at.y),
      pose: Math.floor(t / 90 + i) % 2 ? 'level1' : 'level0',
      facing: back ? -1 : 1,
      shown: true,
    };
  }
  if (phase === 'break') {
    // a shot went through them: each jinks away from the middle and settles back
    const k = Math.max(0, Math.min(1, ms / 1100));
    const a = hash(i, 5, 600) * Math.PI * 2;
    const d = Math.sin(k * Math.PI) * 46;
    return {
      ...post,
      x: Math.round(post.x + Math.cos(a) * d),
      y: Math.round(post.y + Math.sin(a) * d),
      pose: k < 0.12 ? 'hit' : k < 0.8 ? (Math.sin(a) > 0 ? 'dive' : 'climb') : post.pose,
    };
  }
  // fall: hit, then down and back, burning, out of the fight
  const base = station(i, at, f, false);
  const k = ms / FALL_MS;
  return {
    x: Math.round(base.x - 30 * k),
    y: Math.round(base.y + 240 * k * k),
    pose: ms < 140 ? 'hit' : Math.floor(ms / 110) % 2 ? 'fall1' : 'fall0',
    facing: 1,
    shown: k < 1,
  };
}

/** Craft `i` in the enemy's window, `ms` into its run: in level from the left, under her, about, and out as it came. */
export function wingRun(i: number, ms: number, f: WingRun): WingPlace {
  const t = ms - (i >> 2) * FILE_MS;
  const k = (t - AWAY[1]) / (AWAY[2] - AWAY[1]);
  const on = Math.max(0, Math.min(1, k));
  const back = on > 0.5;
  const out = Math.sin(on * Math.PI) ** 0.9;
  const side = i & 4 ? 1 : -1;
  return {
    x: Math.round(f.left - 30 + (f.x - f.left + 30) * out),
    y: Math.round(f.y + side * (3 + (i >> 3) * 5) + Math.sin(on * Math.PI * 2) * 7),
    pose: Math.floor(t / 90 + i) % 2 ? 'level1' : 'level0',
    facing: back ? -1 : 1,
    shown: k > 0 && k < 1,
  };
}
