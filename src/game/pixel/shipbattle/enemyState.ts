/**
 * K3: what happens to an enemy ship on screen: the marks over a room (targeted, on fire), the whole ship put together
 * (the reference for how the scene stacks it), and its death. The Pale cutter does not explode: it goes to ash from the tail
 * forward and the ash drifts off, without a sound or a light. An Aegis ship loses its light first, then comes apart along
 * its seams. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  BONE,
  EMBER,
  FLASH,
  OUTLINE,
  PEARL,
  SPACE,
  STAR,
  TEAL,
  TRANSPARENT,
  VIOLET,
} from '../palette';
import { shiftTable } from '../remap';
import { hash } from '../tiles';
import type { EnemyDesign } from './enemy';
import { flames } from './flame';
import { LIP, inOpening, roomArt, type RoomLook, type RoomSpot } from './rooms';
import { tn, vnoise } from './sculpt';

/** The target mark and the fire stand this far out of the room's box on every side. */
export const MARK_PAD = 10;
export const TARGET_FRAMES = 2;
export const ROOM_FIRE_FRAMES = 4;
export const DEATH_FRAMES = 12;
export const DEATH_MS = 120;
/** The death's picture is this much larger than the ship on every side. */
export const DEATH_PAD = 64;

/**
 * Targeted: dashes that follow the opening's own outline, and four corner hooks with a pointer in the middle of each side. The
 * hooks close in by one px on the second frame. Shape first; the red only helps.
 */
export function roomTarget(r: RoomSpot, frame: number): PixelBuffer {
  const P = MARK_PAD;
  const b = new PixelBuffer(r.w + P * 2, r.h + P * 2);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const inside = (g: number): boolean => inOpening(r, x - P, y - P, g);
      if (inside(5) && !inside(3.4) && (x + y * 2 + frame * 4) % 10 < 7) b.set(x, y, tn(ALERT, 2));
    }
  const i = frame ? 1 : 0;
  const x1 = b.w - 1 - i;
  const y1 = b.h - 1 - i;
  const L = 9;
  const hook = (x: number, y: number, sx: number, sy: number): void => {
    for (let k = 0; k < L; k++)
      for (let t = 0; t < 2; t++) {
        b.set(x + sx * k, y + sy * t, tn(ALERT, k < 2 ? 2 : 1));
        b.set(x + sx * t, y + sy * k, tn(ALERT, k < 2 ? 2 : 1));
      }
  };
  hook(i, i, 1, 1);
  hook(x1, i, -1, 1);
  hook(i, y1, 1, -1);
  hook(x1, y1, -1, -1);
  const cx = b.w >> 1;
  for (let k = 0; k < 4; k++) {
    b.hline(cx - 3 + k, cx + 3 - k, i + k, tn(ALERT, 2));
    b.hline(cx - 3 + k, cx + 3 - k, y1 - k, tn(ALERT, 2));
  }
  const out = new PixelBuffer(b.w, b.h);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (b.get(x, y) !== TRANSPARENT) out.set(x, y, b.get(x, y));
      else if (b.get(x - 1, y) || b.get(x + 1, y) || b.get(x, y - 1) || b.get(x, y + 1))
        out.set(x, y, OUTLINE);
    }
  return out;
}

/** Fire in a room: tongues from the foot of the opening, some licking out over the top lip, smoke above. */
export function roomFire(r: RoomSpot, frame: number): PixelBuffer {
  const P = MARK_PAD;
  const b = new PixelBuffer(r.w + P * 2, r.h + P * 2);
  const foot = (x: number): number | null => {
    for (let y = b.h - 1; y >= 0; y--) if (inOpening(r, x - P, y - P)) return y;
    return null;
  };
  flames(b, {
    x0: P + 2,
    x1: P + r.w - 3,
    foot,
    tall: r.h * 0.95,
    frame,
    frames: ROOM_FIRE_FRAMES,
    seed: r.x,
  });
  return b;
}

export interface EnemyLook {
  stage: number;
  rooms: readonly RoomLook[];
  /** Milliseconds of the ship's life, for the moving parts (0: the still frames). */
  ms?: number;
}

/** The frame of a moving part at a time. With reduced motion it stands on `still`. */
export const partFrame = (
  p: Pick<EnemyDesign['parts'][number], 'frames' | 'ms' | 'still'>,
  ms: number,
  reduced = false,
): number => (reduced ? p.still : Math.floor(ms / p.ms) % p.frames);

/** The whole ship in one picture, stacked as the scene stacks it. */
export function enemyWhole(d: EnemyDesign, look: EnemyLook): PixelBuffer {
  const b = new PixelBuffer(d.w, d.h);
  const parts = (behind: boolean): void => {
    for (const p of d.parts)
      if (p.behind === behind) b.blit(p.paint(partFrame(p, look.ms ?? 0), look.stage), p.x, p.y);
  };
  parts(true);
  b.blit(d.hull(look.stage), 0, 0);
  d.rooms.forEach((r, i) =>
    b.blit(roomArt(r, d.style, look.rooms[i] ?? 'whole'), r.x - LIP, r.y - LIP),
  );
  parts(false);
  return b;
}

const DARK1 = shiftTable(1, 1, false);
/** An Aegis ship with its light gone. */
const LIGHTS_OUT: Uint8Array = (() => {
  const t = shiftTable(1, 1, true);
  TEAL.forEach((c, i) => (t[c] = tn(VIOLET, i < 3 ? 0 : 1)));
  return t;
})();

const wrecks = new WeakMap<EnemyDesign, PixelBuffer>();
function wreck(d: EnemyDesign): PixelBuffer {
  let b = wrecks.get(d);
  if (!b) {
    b = enemyWhole(d, { stage: 3, rooms: d.rooms.map(() => 'wrecked') });
    wrecks.set(d, b);
  }
  return b;
}

/** One frame of a ship's end (0 .. DEATH_FRAMES - 1), DEATH_PAD larger than the ship all round. The last is empty space. */
export function enemyDeath(d: EnemyDesign, frame: number): PixelBuffer {
  return d.id === 'pale_cutter'
    ? ash(wreck(d), frame)
    : apart(wreck(d), frame, d.rooms[2] as RoomSpot);
}

function ash(src: PixelBuffer, frame: number): PixelBuffer {
  const P = DEATH_PAD;
  const b = new PixelBuffer(src.w + P * 2, src.h + P * 2);
  const front = (frame / (DEATH_FRAMES - 1)) * 1.6;
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const c = src.get(x, y);
      if (c === TRANSPARENT) continue;
      // how long ago the front passed here: it runs from the tail to the beak, ragged
      const gone =
        front - (1 - x / src.w) * 1.05 - 0.1 - 0.3 * vnoise(x, y, 14, 90) - 0.05 * hash(x, y, 91);
      if (gone <= 0) {
        b.set(x + P, y + P, gone > -0.1 && hash(x >> 1, y >> 1, 92) < 0.4 ? tn(BONE, 1) : c);
        continue;
      }
      // flakes: fewer and fewer, carried aft and up
      const cell = hash(x >> 1, y >> 1, 93);
      if (cell > 0.5 - gone * 1.1) continue;
      const k = gone * 70;
      const fx = Math.round(x + k * (0.5 + cell));
      const fy = Math.round(
        y - k * (0.2 + 0.7 * hash(x >> 1, y >> 1, 94)) + Math.sin(x * 0.1) * k * 0.1,
      );
      b.set(fx + P, fy + P, tn(BONE, gone < 0.14 ? 4 : gone < 0.3 ? 3 : 2));
    }
  return b;
}

/** Where the pieces of an Aegis ship break from (fractions of its picture) and drift to. */
const PIECES: readonly (readonly [number, number])[] = [
  [0.14, 0.52],
  [0.34, 0.26],
  [0.36, 0.78],
  [0.56, 0.5],
  [0.62, 0.14],
  [0.68, 0.86],
  [0.86, 0.34],
  [0.88, 0.7],
];

function apart(src: PixelBuffer, frame: number, core: RoomSpot): PixelBuffer {
  const P = DEATH_PAD;
  const b = new PixelBuffer(src.w + P * 2, src.h + P * 2);
  const k = Math.max(0, frame - 2) / (DEATH_FRAMES - 3);
  const cx = core.x + core.w / 2;
  const cy = core.y + core.h / 2;
  const pieceAt = (x: number, y: number): [number, number] => {
    let best = 0;
    let d0 = Infinity;
    let d1 = Infinity;
    const jx = x + (vnoise(x, y, 11, 95) - 0.5) * 34;
    const jy = y + (vnoise(x, y, 11, 96) - 0.5) * 34;
    PIECES.forEach(([px, py], i) => {
      const d = Math.hypot(jx - px * src.w, jy - py * src.h);
      if (d < d0) {
        d1 = d0;
        d0 = d;
        best = i;
      } else if (d < d1) d1 = d;
    });
    return [best, d1 - d0];
  };
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      let c = src.get(x, y);
      if (c === TRANSPARENT) continue;
      const [i, rim] = pieceAt(x, y);
      if (frame >= 1) c = LIGHTS_OUT[c] as number;
      if (frame === 0 && TEAL.includes(c)) c = tn(TEAL, 4);
      if (k > 0.45) c = DARK1[c] as number;
      if (k > 0.7) c = DARK1[c] as number;
      if (k >= 1) continue;
      // the last frames: each piece crumbles from its broken edges inward
      if (k > 0.5 && hash(x >> 2, y >> 2, 97) < (k - 0.5) * 2.4 - rim / 90) continue;
      if (rim < 2.2 && frame >= 2)
        c = k < 0.5 ? (hash(x, y, 98) < 0.4 ? tn(FLASH, 2) : tn(EMBER, 2)) : tn(EMBER, 1);
      const [px, py] = PIECES[i] as readonly [number, number];
      const ux = px * src.w - cx;
      const uy = py * src.h - cy;
      const n = Math.hypot(ux, uy) || 1;
      const go = 62 * Math.sqrt(k);
      b.set(Math.round(x + P + (ux / n) * go), Math.round(y + P + (uy / n) * go + 6 * k * k), c);
    }
  // the core lets go: a hard flash on the break, then its light runs out along the seams
  if (frame >= 1 && frame <= 5) {
    const r = [0, 24, 46, 58, 64, 68][frame] as number;
    const hollow = [0, 0, 14, 38, 54, 64][frame] as number;
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y) + (vnoise(x + 90, y + 90, 6, 99 + frame) - 0.5) * 14;
        if (d > r || d < hollow) continue;
        const t = (d - hollow) / Math.max(1, r - hollow);
        b.set(
          Math.round(cx + P + x),
          Math.round(cy + P + y),
          frame < 3
            ? t < 0.5
              ? tn(PEARL, 5)
              : t < 0.8
                ? tn(TEAL, 4)
                : tn(TEAL, 3)
            : t < 0.5
              ? tn(TEAL, 2)
              : tn(TEAL, 3),
        );
      }
  }
  if (frame >= 3)
    for (let i = 0; i < 40; i++) {
      const a = hash(i, 1, 100) * Math.PI * 2;
      const d = (40 + hash(i, 2, 100) * 150) * Math.sqrt(k + 0.1);
      const x = Math.round(cx + P + Math.cos(a) * d);
      const y = Math.round(cy + P + Math.sin(a) * d * 0.7);
      b.set(x, y, i % 3 ? tn(VIOLET, 3) : tn(STAR, 1));
      if (i % 2) b.set(x + 1, y, tn(SPACE, 3));
    }
  return b;
}
