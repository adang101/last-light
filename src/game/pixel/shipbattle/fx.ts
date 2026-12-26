/**
 * K3: weapons and hits of a ship battle (bible: M4k part 2). Every effect is a strip of frames with a size, an anchor and a
 * time per frame, listed in `FX`; `fxFrame(name, frame)` paints one. Shots are drawn travelling right (the Ember's) and
 * the scene flips the enemy's; the beams are tiles repeated along x. No enemy shot is a surprise: the Pale's are nearly the
 * colour of space when they leave and only bone-white close in (`pale.fly`, frame by how near they are), so the
 * marked room is what warns of them. DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  AMBER,
  BONE,
  EMBER,
  FLASH,
  HULL,
  IVORY,
  ORANGE,
  OUTLINE,
  PEARL,
  ROCK,
  SPACE,
  STAR,
  TEAL,
  VIOLET,
  VISOR,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { flames, smoke } from './flame';
import { Sculpt, tn, vnoise } from './sculpt';

export interface FxDef {
  frames: number;
  /** Time a frame stays, ms. */
  ms: number;
  w: number;
  h: number;
  /** The point put on the shot, the room or the muzzle, in the picture's px. */
  ax: number;
  ay: number;
  /** Plays round and round; else once and gone. */
  cycles: boolean;
  /** The frame that stands still with reduced motion. */
  still: number;
  /** Repeated along x (a beam or a tracer). */
  tile?: boolean;
  paint: (b: PixelBuffer, frame: number) => void;
}

type Tones = readonly [core: number, hot: number, mid: number, edge: number];
const FIRE: Tones = [tn(IVORY, 5), tn(FLASH, 3), tn(FLASH, 2), tn(EMBER, 3)];
const COLD: Tones = [tn(IVORY, 5), tn(BONE, 5), tn(BONE, 4), tn(STAR, 1)];
const LIGHT: Tones = [tn(IVORY, 5), tn(TEAL, 4), tn(TEAL, 3), tn(TEAL, 2)];

/** A ragged ball of `t` tones, hollow from `hollow` inward. */
function burst(
  b: PixelBuffer,
  cx: number,
  cy: number,
  r: number,
  hollow: number,
  t: Tones,
  seed: number,
  rag = 0.5,
): void {
  for (let y = Math.floor(cy - r * 1.3); y <= cy + r * 1.3; y++)
    for (let x = Math.floor(cx - r * 1.3); x <= cx + r * 1.3; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const wob = r * (1 - rag / 2 + rag * vnoise(x + 200, y + 200, Math.max(3, r / 3), seed));
      if (d > wob || d < hollow * (0.7 + 0.6 * vnoise(x + 90, y + 90, 4, seed + 1))) continue;
      const k = (d - hollow) / Math.max(1, wob - hollow);
      b.set(x, y, k < 0.3 ? t[0] : k < 0.58 ? t[1] : k < 0.84 ? t[2] : t[3]);
    }
}

/** Straight splinters thrown from a point: each a short line that shortens as it goes. */
function spray(
  b: PixelBuffer,
  cx: number,
  cy: number,
  k: number,
  o: {
    n: number;
    reach: number;
    len: number;
    seed: number;
    hot: number;
    cool: number;
    from?: number;
    to?: number;
    fall?: number;
  },
): void {
  const a0 = o.from ?? 0;
  const a1 = o.to ?? Math.PI * 2;
  for (let i = 0; i < o.n; i++) {
    const a = a0 + ((a1 - a0) * (i + hash(i, o.seed, 1) * 0.8)) / o.n;
    const speed = 0.45 + 0.55 * hash(i, o.seed, 2);
    const d = o.reach * speed * (1 - (1 - k) ** 2);
    const L = Math.max(1, o.len * (1 - k) * speed);
    for (let j = 0; j < L; j++) {
      const x = cx + Math.cos(a) * (d - j);
      const y = cy + Math.sin(a) * (d - j) + (o.fall ?? 0) * k * k;
      if (d - j < 2) break;
      b.set(Math.round(x), Math.round(y), j < L * 0.4 ? o.hot : o.cool);
    }
  }
}

/** A strike on a room: flash, ball, the ball breaking up, splinters out, smoke. */
function strike(b: PixelBuffer, f: number, n: number, t: Tones, seed: number): void {
  const c = b.w / 2;
  const cy = b.h / 2;
  const k = f / (n - 1);
  if (f >= 2)
    smoke(b, c, cy + 8, {
      rise: 14 + 26 * k,
      r: (9 + 5 * k) * (k > 0.8 ? 0.6 : 1),
      n: 5,
      frame: f,
      frames: n,
      seed,
    });
  if (f === 0) {
    burst(b, c, cy, 13, 0, [t[0], t[0], t[1], t[1]], seed, 0.3);
    for (let i = 0; i < 24; i++) {
      const w = i < 14 ? 1 : 0;
      for (let j = -w; j <= w; j++) {
        b.set(Math.round(c + i), cy + j, t[1]);
        b.set(Math.round(c - i), cy + j, t[1]);
        if (i < 18) b.set(c + j, Math.round(cy - i), t[1]);
        if (i < 18) b.set(c + j, Math.round(cy + i), t[1]);
      }
    }
  } else if (f === 1) burst(b, c, cy, 27, 0, t, seed + 1);
  else if (f === 2) burst(b, c, cy, 33, 12, [t[1], t[2], t[2], t[3]], seed + 2, 0.7);
  else if (f === 3) burst(b, c, cy, 36, 25, [t[2], t[3], t[3], t[3]], seed + 3, 0.8);
  if (f >= 1 && f < n - 1)
    spray(b, c, cy, (f - 0.4) / (n - 1), {
      n: 14,
      reach: b.w * 0.52,
      len: 12,
      seed,
      hot: t[1],
      cool: t[3],
      fall: 6,
    });
}

/** A hull splinter tumbling (4 turns), in the plate of whoever lost it. */
function chip(b: PixelBuffer, f: number, r: Ramp, seed: number): void {
  const s = new Sculpt(b.w, b.h);
  const a = (f / 4) * Math.PI + seed;
  const L = b.w * 0.36;
  const w = b.w * (0.12 + 0.16 * Math.abs(Math.sin(a * 2 + seed)));
  const c = b.w / 2;
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  s.plate(
    [
      [c + ux * L, c + uy * L],
      [c + ux * L * 0.3 - uy * w, c + uy * L * 0.3 + ux * w],
      [c - ux * L * 0.9 - uy * w * 0.6, c - uy * L * 0.9 + ux * w * 0.6],
      [c - ux * L * 0.6 + uy * w, c - uy * L * 0.6 - ux * w],
    ],
    { ramp: r },
    1.6,
  );
  b.blit(s.render(), 0, 0);
}

/** A shot's body made in the sculptor, laid on the frame. */
function sculpted(b: PixelBuffer, make: (s: Sculpt) => void, line: number | null = OUTLINE): void {
  const s = new Sculpt(b.w, b.h);
  make(s);
  b.blit(s.render({ outline: line, seam: 1.2 }), 0, 0);
}

/** A tail of light behind a shot: from x0 (faint) to x1 (hot). */
function tail(
  b: PixelBuffer,
  x0: number,
  x1: number,
  cy: number,
  half: number,
  t: Tones,
  f: number,
): void {
  for (let x = x0; x <= x1; x++) {
    const k = (x - x0) / Math.max(1, x1 - x0);
    const h = Math.round(half * k);
    for (let d = -h; d <= h; d++) {
      const a = Math.abs(d) / Math.max(1, half);
      if (k < 0.45 && (x + d + f * 3) % 4 === 0) continue;
      b.set(x, cy + d, a < 0.25 && k > 0.6 ? t[0] : k > 0.62 ? t[1] : k > 0.3 ? t[2] : t[3]);
    }
  }
}

/** The Pale's shots by how near they are: far, near, close, on you. */
const palePhase = (b: PixelBuffer, f: number, long: number, thick: number): void => {
  const cx = b.w / 2;
  const cy = b.h / 2;
  if (f === 0) {
    // hardly there: a sliver of a darker dark, one cold grain on its point
    for (let i = -long * 0.3; i < long * 0.3; i++) b.set(Math.round(cx + i), cy, tn(SPACE, 3));
    b.set(Math.round(cx + long * 0.3), cy, tn(STAR, 0));
    return;
  }
  const r: Ramp =
    f === 1
      ? ([BONE[0], BONE[0], BONE[1], BONE[2]] as unknown as Ramp)
      : f === 2
        ? ([BONE[0], BONE[1], BONE[2], BONE[3]] as unknown as Ramp)
        : BONE;
  const L = long * (0.6 + f * 0.133);
  sculpted(
    b,
    (s) => {
      s.limb(
        [
          [cx - L / 2, cy, 0.7, 0],
          [cx - L * 0.1, cy, thick * 0.6, 0],
          [cx + L * 0.28, cy, thick, 0],
          [cx + L / 2, cy, 0.7, 0],
        ],
        { ramp: r },
      );
      if (f > 1)
        for (const e of [-1, 1])
          s.limb(
            [
              [cx - L * 0.02, cy + e * thick * 0.5, 0.9, 2],
              [cx - L * 0.22, cy + e * thick * 1.5, 0.6, 2],
            ],
            { ramp: r, bias: -1 },
          );
    },
    f > 2 ? OUTLINE : null,
  );
  if (f === 3) b.set(Math.round(cx + L / 2) - 1, cy, tn(STAR, 2));
};

/** A round plate of light at a barrel's mouth, thrown forward (right). */
function mouth(b: PixelBuffer, f: number, n: number, t: Tones, seed: number): void {
  const cy = b.h / 2;
  const k = f / (n - 1);
  const L = b.w * [0.55, 0.92, 0.7, 0.4, 0.3][Math.min(4, f)]!;
  for (let x = 0; x < L; x++) {
    const v = x / L;
    const half =
      (b.h / 2) *
      (1 - k * 0.7) *
      Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.14)) *
      (0.6 + 0.4 * hash(x >> 2, f, seed));
    for (let d = -half; d <= half; d++) {
      const a = Math.abs(d) / Math.max(1, half);
      if (k > 0.5 && hash(x >> 1, Math.round(d) >> 1, seed + f) < k * 0.6) continue;
      b.set(
        x,
        Math.round(cy + d),
        v < 0.35 && a < 0.4 && k < 0.5 ? t[0] : a < 0.5 && v < 0.7 ? t[1] : a < 0.8 ? t[2] : t[3],
      );
    }
  }
}

const CELL = { w: 176, h: 148 } as const;
const BEAM = 32;

/** The Dawnbreaker's beam half width by frame: lit, opening, full, full, closing, a thread. */
const DAWN_HALF = [2, 9, 17, 16, 9, 3] as const;

function dawnBeam(b: PixelBuffer, f: number): void {
  const half = DAWN_HALF[f] as number;
  const cy = b.h / 2 - 0.5;
  for (let x = 0; x < b.w; x++) {
    // everything repeats over the tile, so the beam has no joints
    const p = (x / b.w) * Math.PI * 2;
    const skin = half + 1.6 * Math.sin(p * 2 + f * 2) + 1.1 * Math.sin(p * 5 - f * 3);
    for (let y = 0; y < b.h; y++) {
      const d = Math.abs(y - cy);
      if (d <= skin) {
        const k = d / Math.max(1, skin);
        const strand = Math.sin(p * 3 + y * 0.7 + f * 2.1) > 0.82;
        b.set(
          x,
          y,
          k < 0.34
            ? tn(IVORY, 5)
            : k < 0.56
              ? strand
                ? tn(IVORY, 5)
                : tn(FLASH, 3)
              : k < 0.8
                ? strand
                  ? tn(FLASH, 3)
                  : tn(FLASH, 2)
                : tn(EMBER, 3),
        );
      } else if (d <= skin + 5 && f > 0 && hash(x, y, 200 + f) < 0.16)
        b.set(x, y, tn(EMBER, d < skin + 3 ? 3 : 2));
    }
  }
}

export const FX = {
  // --- the Ember's guns ---------------------------------------------------------------------------------------------
  'shell.fly': {
    frames: 2,
    ms: 60,
    w: 34,
    h: 9,
    ax: 28,
    ay: 4,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      tail(b, 1 + f, 25, 4, 2, FIRE, f);
      sculpted(
        b,
        (s) =>
          void s.limb(
            [
              [23, 4.5, 2.6, 0],
              [28, 4.5, 2.6, 0],
              [32, 4.5, 1, 0],
            ],
            { ramp: AMBER, bands: [0.1, 0.6], lo: 1 },
          ),
      );
      b.set(28, 3, tn(IVORY, 5));
    },
  },
  'shell.flash': {
    frames: 4,
    ms: 45,
    w: 40,
    h: 22,
    ax: 0,
    ay: 11,
    cycles: false,
    still: 1,
    paint: (b, f) => mouth(b, f, 4, FIRE, 3),
  },
  'missile.fly': {
    frames: 3,
    ms: 60,
    w: 46,
    h: 15,
    ax: 36,
    ay: 7,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      const L = [15, 11, 17][f] as number;
      tail(b, 18 - L, 18, 7, 3, FIRE, f);
      sculpted(b, (s) => {
        s.limb(
          [
            [19, 7.5, 3, 4],
            [36, 7.5, 3.2, 4],
            [43, 7.5, 1, 4],
          ],
          { ramp: IVORY },
        );
        s.limb(
          [
            [34, 7.5, 3.5, 5],
            [36, 7.5, 3.5, 5],
          ],
          { ramp: ORANGE, lo: 2 },
        );
        for (const e of [-1, 1])
          s.plate(
            [
              [17, 7.5 + e],
              [25, 7.5 + e],
              [18, 7.5 + e * 6.4],
              [15, 7.5 + e * 6.4],
            ],
            { ramp: ROCK },
            1.5,
            3,
          );
      });
    },
  },
  'missile.smoke': {
    frames: 5,
    ms: 90,
    w: 18,
    h: 18,
    ax: 9,
    ay: 9,
    cycles: false,
    still: 1,
    paint: (b, f) => {
      const r = [3, 5, 6.5, 6, 4][f] as number;
      for (let y = 0; y < 18; y++)
        for (let x = 0; x < 18; x++) {
          const d = Math.hypot(x - 8.5, y - 8.5) + vnoise(x, y, 3, 210) * 3;
          if (d < r + 1 && !(f > 2 && hash(x >> 1, y >> 1, 211) < (f - 2) * 0.34))
            b.set(x, y, tn(ROCK, y < 8 ? 4 - (f >> 1) : 3 - (f >> 1)));
        }
    },
  },
  // the Dawnbreaker: motes drawn in, the light standing in the muzzle, the beam, what it leaves
  'dawn.gather': {
    frames: 6,
    ms: 70,
    w: 96,
    h: 96,
    ax: 40,
    ay: 48,
    cycles: true,
    still: 3,
    paint: (b, f) => {
      for (let i = 0; i < 40; i++) {
        const a = hash(i, 1, 220) * Math.PI * 2;
        const k = (hash(i, 2, 220) + f / 6) % 1;
        const d = 7 + 40 * (1 - k) ** 1.4;
        const L = 2 + 5 * (1 - k);
        for (let j = 0; j < L; j++)
          b.set(
            Math.round(40 + Math.cos(a + k * 0.7) * (d + j)),
            Math.round(48 + Math.sin(a + k * 0.7) * (d + j) * 0.9),
            j < 2 ? tn(FLASH, 3) : tn(EMBER, k > 0.4 ? 3 : 2),
          );
      }
      burst(b, 40, 48, 8 + (f % 2), 0, FIRE, 221 + f, 0.3);
    },
  },
  'dawn.muzzle': {
    frames: 6,
    ms: 90,
    w: 112,
    h: 96,
    ax: 48,
    ay: 48,
    cycles: false,
    still: 2,
    paint: (b, f) => {
      const r = [10, 24, 34, 32, 20, 8][f] as number;
      burst(b, 48, 48, r, 0, FIRE, 230 + f, 0.5);
      if (f > 0 && f < 5)
        spray(b, 48, 48, f / 6, {
          n: 16,
          reach: 58,
          len: 16,
          seed: 231,
          hot: tn(FLASH, 3),
          cool: tn(EMBER, 3),
          from: -1.3,
          to: 1.3,
        });
      if (f >= 1 && f <= 3)
        for (let i = -40; i < 40; i++)
          for (let w = -1; w <= 1; w++)
            if (Math.abs(i) < r * 1.2 - Math.abs(w) * 8) b.set(48 + w, 48 + i, tn(IVORY, 5));
    },
  },
  'dawn.beam': {
    frames: 6,
    ms: 90,
    w: BEAM,
    h: 48,
    ax: 0,
    ay: 24,
    cycles: false,
    still: 2,
    tile: true,
    paint: dawnBeam,
  },
  'dawn.hit': {
    frames: 8,
    ms: 80,
    w: 120,
    h: 120,
    ax: 60,
    ay: 60,
    cycles: false,
    still: 2,
    paint: (b, f) => {
      const r = [14, 34, 48, 52, 50, 44, 34, 0][f] as number;
      const hollow = [0, 0, 0, 10, 26, 36, 32, 0][f] as number;
      if (f >= 3)
        smoke(b, 60, 70, { rise: 40, r: 10 + (f - 3) * 1.2, n: 8, frame: f, frames: 8, seed: 240 });
      if (r)
        burst(
          b,
          60,
          60,
          r,
          hollow,
          f < 4 ? FIRE : [FIRE[1], FIRE[2], FIRE[3], FIRE[3]],
          241 + f,
          0.6,
        );
      if (f > 0)
        spray(b, 60, 60, f / 8, {
          n: 26,
          reach: 66,
          len: 18,
          seed: 242,
          hot: tn(FLASH, 3),
          cool: tn(EMBER, 3),
        });
    },
  },
  // the afterglow: a wound of heat along the line of rooms, cooling
  'dawn.after': {
    frames: 6,
    ms: 160,
    w: BEAM,
    h: 26,
    ax: 0,
    ay: 13,
    cycles: false,
    still: 1,
    tile: true,
    paint: (b, f) => {
      const cool = [
        tn(FLASH, 3),
        tn(FLASH, 2),
        tn(EMBER, 3),
        tn(EMBER, 2),
        tn(EMBER, 1),
        tn(EMBER, 0),
      ];
      for (let x = 0; x < b.w; x++) {
        const p = (x / b.w) * Math.PI * 2;
        const h = 7 - f * 0.8 + 1.6 * Math.sin(p * 2) + 1.2 * Math.sin(p * 5 + 1);
        for (let y = 0; y < b.h; y++) {
          const d = Math.abs(y - 12.5);
          if (d > h || (f > 3 && hash(x >> 1, y >> 1, 250) < (f - 3) * 0.3)) continue;
          b.set(
            x,
            y,
            cool[Math.min(5, f + (d > h * 0.45 ? 1 : 0) + (d > h * 0.8 ? 1 : 0))] as number,
          );
        }
        if (hash(x, f, 251) < 0.1)
          b.set(x, Math.round(12.5 - h - 2 - f), cool[Math.min(5, f + 1)] as number);
      }
    },
  },
  // --- the enemy's -----------------------------------------------------------------------------------------------------
  // pick the frame by nearness: `paleFrame(progress)`
  'pale.fly': {
    frames: 4,
    ms: 0,
    w: 44,
    h: 13,
    ax: 22,
    ay: 6,
    cycles: false,
    still: 3,
    paint: (b, f) => palePhase(b, f, 40, 3),
  },
  'spine.fly': {
    frames: 4,
    ms: 0,
    w: 66,
    h: 21,
    ax: 33,
    ay: 10,
    cycles: false,
    still: 3,
    paint: (b, f) => palePhase(b, f, 62, 4.6),
  },
  'bolt.fly': {
    frames: 2,
    ms: 60,
    w: 34,
    h: 11,
    ax: 27,
    ay: 5,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      tail(b, 2 + f, 24, 5, 3, LIGHT, f);
      burst(b, 27, 5.5, 5, 0, LIGHT, 260 + f, 0.2);
    },
  },
  'dart.fly': {
    frames: 3,
    ms: 60,
    w: 46,
    h: 17,
    ax: 36,
    ay: 8,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      tail(b, 6 - f * 2 + 2, 18, 8, 3, LIGHT, f);
      sculpted(b, (s) => {
        s.limb(
          [
            [18, 8.5, 2.6, 4],
            [32, 8.5, 3.6, 4],
            [44, 8.5, 0.8, 4],
          ],
          { ramp: PEARL },
        );
        for (const e of [-1, 1])
          s.limb(
            [
              [30, 8.5 + e * 2, 1.6, 2],
              [18, 8.5 + e * 7, 0.7, 2],
            ],
            { ramp: VIOLET, bias: 1 },
          );
        s.dome(34, 8.5, 1.6, 1.6, 2, { ramp: TEAL, glow: 4 }, 8);
      });
    },
  },
  'pod.fly': {
    frames: 2,
    ms: 90,
    w: 40,
    h: 25,
    ax: 26,
    ay: 12,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      tail(b, 1 + f * 2, 11, 12, 4, LIGHT, f);
      sculpted(b, (s) => {
        s.limb(
          [
            [14, 12.5, 6, 2],
            [24, 12.5, 8, 2],
            [31, 12.5, 6, 2],
          ],
          { ramp: PEARL },
        );
        for (const e of [-1, 0, 1])
          s.limb(
            [
              [30, 12.5 + e * 7, 2, 4],
              [38, 12.5 + e * 9, 0.8, 4],
            ],
            { ramp: VIOLET, bias: 1 },
          );
        s.dome(24, 12.5, 2.4, 2.4, 2, { ramp: TEAL, glow: 3 }, 10);
      });
    },
  },
  // a knot of the Vigil's drones on their way over (they fire as they pass: a "shot" of the swarm)
  'swarm.fly': {
    frames: 4,
    ms: 80,
    w: 64,
    h: 44,
    ax: 32,
    ay: 22,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      const p = (f / 4) * Math.PI * 2;
      for (let i = 0; i < 13; i++) {
        const x = Math.round(8 + hash(i, 1, 270) * 46 + 2 * Math.sin(p + i));
        const y = Math.round(7 + hash(i, 2, 270) * 30 + 2.4 * Math.cos(p + i * 2.1));
        // a drone: a bent wing with one eye, beating
        const beat = (f + i) % 2;
        for (const [dx, dy, c] of [
          [-3, beat ? -1 : 1, tn(VIOLET, 3)],
          [-2, 0, tn(PEARL, 3)],
          [-1, 0, tn(PEARL, 4)],
          [0, 0, tn(TEAL, 4)],
          [1, 0, tn(PEARL, 4)],
          [2, 0, tn(PEARL, 3)],
          [3, beat ? -1 : 1, tn(VIOLET, 3)],
          [0, -1, tn(PEARL, 5)],
        ] as const)
          b.set(x + dx, y + dy, c);
      }
      outline(b);
      for (let i = 0; i < 13; i++)
        b.set(
          Math.round(8 + hash(i, 1, 270) * 46 + 2 * Math.sin(p + i)) - 6,
          Math.round(7 + hash(i, 2, 270) * 30 + 2.4 * Math.cos(p + i * 2.1)),
          tn(TEAL, 1),
        );
    },
  },
  // the Vigil's lance: light run up the tines, a thread that shows the line it will take, then the lance
  'lance.charge': {
    frames: 6,
    ms: 90,
    w: 96,
    h: 56,
    ax: 14,
    ay: 28,
    cycles: true,
    still: 4,
    paint: (b, f) => {
      for (let i = 0; i < 26; i++) {
        const k = (hash(i, 1, 280) + f / 6) % 1;
        const e = i % 2 ? 1 : -1;
        const x = 92 - k * 78;
        const y = 28 + e * (18 - 15 * k ** 2) + (hash(i, 2, 280) - 0.5) * 4;
        for (let j = 0; j < 4; j++)
          b.set(Math.round(x + j), Math.round(y), j ? tn(TEAL, 2) : tn(TEAL, 4));
      }
      burst(b, 14, 28, 7 + (f % 3) * 1.4, 0, LIGHT, 281 + f, 0.35);
    },
  },
  'lance.aim': {
    frames: 2,
    ms: 120,
    w: BEAM,
    h: 7,
    ax: 0,
    ay: 3,
    cycles: true,
    still: 0,
    tile: true,
    paint: (b, f) => {
      for (let x = 0; x < b.w; x++) {
        if ((x + f * 8) % 16 < 9) b.set(x, 3, tn(TEAL, 3));
        if ((x + f * 8) % 16 === 9) for (const d of [-2, -1, 1, 2]) b.set(x, 3 + d, tn(TEAL, 2));
      }
    },
  },
  'lance.beam': {
    frames: 5,
    ms: 80,
    w: BEAM,
    h: 34,
    ax: 0,
    ay: 17,
    cycles: false,
    still: 1,
    tile: true,
    paint: (b, f) => {
      const half = [3, 11, 10, 5, 1][f] as number;
      for (let x = 0; x < b.w; x++) {
        const p = (x / b.w) * Math.PI * 2;
        for (let y = 0; y < b.h; y++) {
          const d = Math.abs(y - 16.5);
          const skin = half + 1.2 * Math.sin(p * 4 + f * 2);
          if (d <= skin)
            b.set(x, y, d < skin * 0.4 ? tn(PEARL, 5) : d < skin * 0.7 ? tn(TEAL, 4) : tn(TEAL, 3));
          // two threads wound round it
          const wind = 16.5 + Math.sin(p * 2 + f * 1.6) * (half + 4);
          if (f < 4 && (Math.abs(y - wind) < 0.8 || Math.abs(y - (33 - wind)) < 0.8))
            b.set(x, y, tn(TEAL, 2));
        }
      }
    },
  },
  // --- what stops a shot ------------------------------------------------------------------------------------------------
  'flak.catch': {
    frames: 6,
    ms: 60,
    w: 56,
    h: 56,
    ax: 28,
    ay: 28,
    cycles: false,
    still: 1,
    paint: (b, f) => {
      // five charges going off round the shot, one after another
      for (let i = 0; i < 5; i++) {
        const k = f - i * 0.6;
        if (k < 0 || k > 4) continue;
        const x = 28 + (hash(i, 1, 290) - 0.5) * 30;
        const y = 28 + (hash(i, 2, 290) - 0.5) * 30;
        if (k < 1) burst(b, x, y, 6, 0, FIRE, 291 + i, 0.3);
        else if (k < 2) burst(b, x, y, 10, 4, [FIRE[1], FIRE[2], FIRE[3], FIRE[3]], 292 + i, 0.6);
        else
          for (let yy = -8; yy <= 8; yy++)
            for (let xx = -8; xx <= 8; xx++) {
              const d = Math.hypot(xx, yy) + vnoise(xx + 20, yy + 20, 3, 293 + i) * 4;
              if (d < 8 - (k - 2) * 2 && hash((x + xx) >> 1, (y + yy) >> 1, 294) > (k - 2) * 0.35)
                b.set(Math.round(x + xx), Math.round(y + yy), tn(HULL, yy < 0 ? 5 : 4));
            }
      }
    },
  },
  'pd.tracer': {
    frames: 3,
    ms: 45,
    w: 24,
    h: 5,
    ax: 0,
    ay: 2,
    cycles: true,
    still: 0,
    tile: true,
    paint: (b, f) => {
      for (let i = 0; i < 9; i++)
        b.set((f * 8 + i) % 24, 2, i > 6 ? tn(IVORY, 5) : i > 3 ? tn(VISOR, 3) : tn(ACCENT, 3));
      b.set((f * 8 + 7) % 24, 1, tn(VISOR, 3));
      b.set((f * 8 + 7) % 24, 3, tn(VISOR, 3));
    },
  },
  'pd.kill': {
    frames: 6,
    ms: 60,
    w: 88,
    h: 88,
    ax: 44,
    ay: 44,
    cycles: false,
    still: 1,
    paint: (b, f) => strike(b, f, 6, FIRE, 300),
  },
  // --- hits ---------------------------------------------------------------------------------------------------------------
  'hit.shell': {
    frames: 7,
    ms: 65,
    w: 88,
    h: 88,
    ax: 44,
    ay: 44,
    cycles: false,
    still: 2,
    paint: (b, f) => strike(b, f, 7, FIRE, 310),
  },
  'hit.light': {
    frames: 7,
    ms: 65,
    w: 88,
    h: 88,
    ax: 44,
    ay: 44,
    cycles: false,
    still: 2,
    paint: (b, f) => strike(b, f, 7, LIGHT, 320),
  },
  // the Pale's: no fire at all, a star of frost that stands a moment and falls to pieces
  'hit.cold': {
    frames: 7,
    ms: 75,
    w: 88,
    h: 88,
    ax: 44,
    ay: 44,
    cycles: false,
    still: 2,
    paint: (b, f) => {
      const n = 13;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + hash(i, 1, 330) * 0.4;
        const L = (18 + 24 * hash(i, 2, 330)) * Math.min(1, (f + 1) / 2.4);
        const from = f < 4 ? 0 : (f - 3) * 9;
        for (let j = from; j < L; j++) {
          const w = Math.max(0, Math.round((1 - j / L) * 3.2) - (f > 3 ? 1 : 0));
          if (f > 4 && hash(i, j >> 1, 331) < 0.45) continue;
          const x = 44 + Math.cos(a) * j;
          const y = 44 + Math.sin(a) * j + (f > 3 ? (f - 3) ** 2 : 0);
          for (let d = -w; d <= w; d++)
            b.set(
              Math.round(x - Math.sin(a) * d),
              Math.round(y + Math.cos(a) * d),
              d < 0 ? COLD[1] : d === 0 ? COLD[0] : j > L * 0.6 ? COLD[3] : COLD[2],
            );
        }
      }
      if (f < 2) burst(b, 44, 44, 9 + f * 4, 0, [COLD[0], COLD[0], COLD[1], COLD[1]], 332, 0.3);
      if (f > 0)
        spray(b, 44, 44, f / 7, {
          n: 16,
          reach: 46,
          len: 5,
          seed: 333,
          hot: COLD[0],
          cool: COLD[3],
          fall: 14,
        });
    },
  },
  sparks: {
    frames: 5,
    ms: 60,
    w: 64,
    h: 52,
    ax: 32,
    ay: 20,
    cycles: false,
    still: 1,
    paint: (b, f) => {
      if (f === 0) burst(b, 32, 20, 5, 0, FIRE, 340, 0.3);
      spray(b, 32, 20, (f + 0.6) / 5.4, {
        n: 18,
        reach: 30,
        len: 9,
        seed: 341,
        hot: tn(FLASH, 3),
        cool: tn(EMBER, 3),
        from: -2.9,
        to: 0.3,
        fall: 24,
      });
    },
  },
  'chip.steel': {
    frames: 4,
    ms: 90,
    w: 16,
    h: 16,
    ax: 8,
    ay: 8,
    cycles: true,
    still: 0,
    paint: (b, f) => chip(b, f, ROCK, 0.4),
  },
  'chip.shell': {
    frames: 4,
    ms: 90,
    w: 16,
    h: 16,
    ax: 8,
    ay: 8,
    cycles: true,
    still: 0,
    paint: (b, f) => chip(b, f, PEARL, 1.1),
  },
  'chip.bone': {
    frames: 4,
    ms: 110,
    w: 16,
    h: 16,
    ax: 8,
    ay: 8,
    cycles: true,
    still: 0,
    paint: (b, f) => chip(b, f, BONE, 2),
  },
  smoke: {
    frames: 8,
    ms: 110,
    w: 56,
    h: 72,
    ax: 28,
    ay: 66,
    cycles: true,
    still: 2,
    paint: (b, f) =>
      smoke(b, 28, 62, { rise: 52, r: 8, n: 6, frame: f, frames: 8, seed: 350, drift: -8 }),
  },
  // --- aboard: over one cell of a room (176 x 148, as colony.fx.*); three strengths of fire ---------------------------------
  'room.fire.1': roomFireDef(1),
  'room.fire.2': roomFireDef(2),
  'room.fire.3': roomFireDef(3),
  'room.breach': {
    frames: 6,
    ms: 80,
    w: CELL.w,
    h: CELL.h,
    ax: 0,
    ay: 0,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      const cx = 92;
      const cy = 64;
      // the tear: a long slit in the back wall, its plates bent outward
      for (let y = 26; y < 104; y++)
        for (let x = 60; x < 126; x++) {
          const dx = (x - cx) / 25;
          const dy = (y - cy) / 33;
          const d = Math.hypot(dx + dy * 0.35, dy) + (vnoise(x, y, 7, 360) - 0.5) * 0.7;
          if (d < 0.74) b.set(x, y, hash(x, y, 361) < 0.012 ? tn(STAR, 1) : tn(SPACE, 0));
          else if (d < 0.8) b.set(x, y, OUTLINE);
          else if (d < 0.98) b.set(x, y, x < cx === y < cy ? tn(ROCK, 4) : tn(HULL, 4));
          else if (d < 1.03) b.set(x, y, OUTLINE);
        }
      // the air going out: streaks that bend in and speed up toward the tear
      for (let i = 0; i < 26; i++) {
        const k = (hash(i, 1, 362) + f / 6) % 1;
        const side = i % 2 ? 1 : -1;
        const x0 = cx + side * (74 - 6 * hash(i, 2, 362));
        const y0 = 30 + hash(i, 3, 362) * 100;
        const e = k * k;
        const L = 3 + 12 * k;
        for (let j = 0; j < L; j++) {
          const q = Math.max(0, e - j * 0.011);
          const x = x0 + (cx - x0) * q;
          const y = y0 + (cy - y0) * q ** 0.6 + Math.sin(q * 5 + i) * 3;
          b.set(Math.round(x), Math.round(y), j < 2 ? tn(IVORY, 5) : tn(STAR, 1));
        }
      }
      for (let i = 0; i < 4; i++) {
        const k = (i / 4 + f / 6) % 1;
        const x = Math.round(24 + i * 34 + (cx - 24 - i * 34) * k * k);
        const y = Math.round(128 + (cy - 128) * k * k);
        b.rect(x, y, 4, 3, OUTLINE);
        b.rect(x + 1, y, 2, 2, tn(AMBER, 1));
      }
    },
  },
  // the same tear from outside the hull: the air as a plume of frost
  vent: {
    frames: 6,
    ms: 70,
    w: 72,
    h: 44,
    ax: 4,
    ay: 22,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      for (let i = 0; i < 60; i++) {
        const k = (hash(i, 1, 370) + f / 6) % 1;
        const a = (hash(i, 2, 370) - 0.5) * 0.8;
        const d = 4 + 64 * k;
        const x = Math.round(4 + Math.cos(a) * d);
        const y = Math.round(22 + Math.sin(a) * d);
        const c = k < 0.3 ? tn(IVORY, 5) : k < 0.65 ? tn(STAR, 2) : tn(STAR, 1);
        b.set(x, y, c);
        if (k < 0.7) b.set(x + 1, y, c);
        if (k < 0.35) b.set(x, y + 1, c);
      }
    },
  },
  // --- the drives and the jump -------------------------------------------------------------------------------------------
  // the bells at work, burning left (the Ember flies right); mouth at the right edge
  plume: {
    frames: 3,
    ms: 70,
    w: 72,
    h: 60,
    ax: 70,
    ay: 30,
    cycles: true,
    still: 0,
    paint: (b, f) => {
      const L = [50, 58, 46][f] as number;
      for (let x = 0; x < 70; x++) {
        const k = (69 - x) / L;
        if (k > 1) continue;
        const half = 18 * (1 - k) ** 0.62 * (1 + 0.07 * Math.sin(k * 12 - f * 2));
        for (let d = -half; d <= half; d++) {
          const a = Math.abs(d) / Math.max(1, half);
          b.set(
            x,
            Math.round(30 + d),
            a < 0.4 && k < 0.6
              ? tn(IVORY, 5)
              : a < 0.7 && k < 0.8
                ? tn(STAR, 2)
                : tn(ACCENT, k < 0.5 ? 4 : 3),
          );
        }
      }
    },
  },
  'spool.1': spoolDef(1),
  'spool.2': spoolDef(2),
  'spool.3': spoolDef(3),
  'spool.4': spoolDef(4),
} satisfies Record<string, FxDef>;

/** Fire in one cell of a room: 1 a corner alight, 2 the floor, 3 the whole room. */
function roomFireDef(level: 1 | 2 | 3): FxDef {
  const tall = [34, 58, 92][level - 1] as number;
  return {
    frames: 6,
    ms: 90,
    w: CELL.w,
    h: CELL.h,
    ax: 0,
    ay: 0,
    cycles: true,
    still: 2,
    paint: (b, f) => {
      const x0 = level === 1 ? 70 : 20;
      const x1 = level === 1 ? 128 : 156;
      if (level > 1)
        smoke(b, 88, 50, {
          rise: 26,
          r: 7 + level * 2,
          n: 6,
          frame: f,
          frames: 6,
          seed: 380 + level,
        });
      if (level > 1)
        smoke(b, 128, 46, {
          rise: 20,
          r: 6 + level * 2,
          n: 5,
          frame: f,
          frames: 6,
          seed: 385 + level,
        });
      flames(b, {
        x0,
        x1,
        foot: () => CELL.h - 12,
        tall,
        frame: f,
        frames: 6,
        seed: 390 + level,
        wide: 20 + level * 4,
      });
      // the ceiling keeps the smoke in
      for (let y = 0; y < 14; y++) for (let x = 0; x < b.w; x++) b.set(x, y, 0);
    },
  };
}

/** The jump drive winding up in a bell (72 x 72): rings that close in on a light, more and quicker by stage. */
function spoolDef(stage: 1 | 2 | 3 | 4): FxDef {
  return {
    frames: 4,
    ms: 130 - stage * 20,
    w: 72,
    h: 72,
    ax: 40,
    ay: 36,
    cycles: true,
    still: 1,
    paint: (b, f) => {
      for (let i = 0; i < stage; i++) {
        const k = 1 - ((i / stage + f / 4 / stage) % 1);
        const rx = 5 + 11 * k;
        const ry = 10 + 24 * k;
        for (let a = 0; a < Math.PI * 2; a += 0.03) {
          const x = Math.round(40 + Math.cos(a) * rx - (1 - k) * 8);
          const y = Math.round(36 + Math.sin(a) * ry);
          b.set(x, y, k > 0.7 ? tn(ACCENT, 3) : k > 0.35 ? tn(ACCENT, 4) : tn(VISOR, 4));
          if (stage > 2) b.set(x + 1, y, tn(ACCENT, 3));
        }
      }
      burst(
        b,
        32,
        36,
        2 + stage * 2.4 + (f % 2),
        0,
        [tn(IVORY, 5), tn(IVORY, 5), tn(VISOR, 4), tn(ACCENT, 4)],
        400 + stage * 4 + f,
        0.3,
      );
    },
  };
}

export type FxName = keyof typeof FX;
export const FX_NAMES = Object.keys(FX) as FxName[];

/** One frame of an effect. */
export function fxFrame(name: FxName, frame = 0): PixelBuffer {
  const d: FxDef = FX[name];
  const b = new PixelBuffer(d.w, d.h);
  d.paint(b, Math.max(0, Math.min(d.frames - 1, frame)));
  return b;
}

/** Which frame of an effect shows `ms` after it began; null once it is over. Reduced motion: one frame, for the same time. */
export function fxAt(name: FxName, ms: number, reduced = false): number | null {
  const d: FxDef = FX[name];
  if (ms < 0) return null;
  const i = d.ms > 0 ? Math.floor(ms / d.ms) : 0;
  if (!d.cycles && i >= d.frames) return null;
  return reduced ? d.still : i % d.frames;
}

/** A Pale shot's frame by how far along it is (0 leaving .. 1 landing): it is nearly invisible for the first half. */
export const paleFrame = (progress: number): 0 | 1 | 2 | 3 =>
  progress < 0.5 ? 0 : progress < 0.7 ? 1 : progress < 0.85 ? 2 : 3;
