/**
 * M4d: the Signal on the war table, at 1 art px = 2 nominal px like the rest of the board.
 *   pulse(level, frame)   DECAL. A noisy hex's Signature: thin dashed rings in the Pale's bile (what they hear),
 *                         widening frame by frame. Level 1..SIGNAL_LEVELS by the hex's net Signature (`signalLevel`):
 *                         more rings and brighter tones as it grows, never a fill, so a busy colony still reads.
 *   quiet(level)          DECAL. A hex under dampening: a muffling dither of the shared shadow, denser as the
 *                         dampening grows (`quietLevel`), with a few hush ticks in deep UTSC blue.
 *   quietEdge(dir)        DECAL. The dampened area's edge on edge `dir` (draw it on edges that face a hex outside the
 *                         area): a dotted blue line just inside the hex edge, not the border's solid stripe.
 *   field(frame)          DECAL. The Pylon's own hex: blue ripples closing in on the mast (the room's ripples).
 *   sweep(frame)          SWEEP. A Pale recon sweep crossing the table's sky: the craft at the top and its scanning
 *                         curtain falling to the table, a bright scan band running down it frame by frame.
 *   reconCraft(frame)     SHUTTLE. The Pale recon craft alone, high over the table (no ground shadow): a bone ribcage
 *                         round a spine, a hooked tail, the bile lens under it lit on alternate frames.
 * DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import { ACCENT, BILE, BONE, SHADOW, SINEW } from '../palette';
import { AF, R_TOP, SQ, edgeDist, hash, inHexPlan, tn } from './inks';
import { each, edgeBand } from './decals';

export const SIGNAL_LEVELS = 4;
export const PULSE_FRAMES = 3;
export const QUIET_LEVELS = 3;
export const FIELD_FRAMES = 2;
export const SWEEP_FRAMES = 4;
export const RECON_FRAMES = 2;

const wrap = (f: number, n: number): number => ((f % n) + n) % n;

/** A hex's Signature pulse, level 1..SIGNAL_LEVELS, frame 0..PULSE_FRAMES-1. */
export function pulse(level: number, frame: number): PixelBuffer {
  const lv = Math.max(1, Math.min(SIGNAL_LEVELS, Math.round(level)));
  const f = wrap(frame, PULSE_FRAMES);
  const rings = Math.min(3, lv);
  const step = 0.2;
  const radii: number[] = [];
  for (let k = 0; k < rings; k++)
    radii.push(0.36 + ((k * step + (f * step) / PULSE_FRAMES) % (rings * step)));
  const hot = lv >= 4;
  return each((x, y, px, py) => {
    if (!inHexPlan(px, py, R_TOP - 1.5)) return null;
    const r = Math.hypot(px, py) / R_TOP;
    if (hot && r < 0.09) return tn(BILE, 4);
    for (const rr of radii) {
      if (Math.abs(r - rr) > 0.022) continue;
      // dashes: longer as the level climbs, gaps keep the board legible
      const a = Math.atan2(py, px);
      const dash = Math.floor(((a + Math.PI) * rr * R_TOP) / (lv >= 3 ? 4 : 3));
      if (dash % 2) return null;
      // the outer ring fades: it is the oldest
      const fade = rings > 1 && rr > 0.36 + (rings - 1) * step - 0.01 ? 1 : 0;
      return tn(
        BILE,
        Math.max(2, Math.min(3, 1 + lv - fade)) + (lv >= 4 && hash(x, y, 9) < 0.15 ? 1 : 0),
      );
    }
    return null;
  });
}

/** A dampened hex, level 1..QUIET_LEVELS. */
export function quiet(level: number): PixelBuffer {
  const lv = Math.max(1, Math.min(QUIET_LEVELS, Math.round(level)));
  return each((x, y, px, py) => {
    if (!inHexPlan(px, py, R_TOP - 0.5)) return null;
    // the hush ticks: short blue dashes on a sparse lattice
    if (
      (y % 8 === 3 && (x + (y >> 3) * 4) % 12 < 3) ||
      (lv >= 3 && y % 8 === 7 && (x + 6) % 12 < 2)
    )
      return tn(ACCENT, lv >= 2 ? 3 : 2);
    // the muffle: 1 in 4, 1 in 2, 3 in 4 pixels of shadow
    const m = (x & 1) + 2 * (y & 1);
    const on = lv === 1 ? m === 0 : lv === 2 ? m === 0 || m === 3 : m !== 3;
    return on ? SHADOW : null;
  });
}

/** The dampened area's edge on edge `dir`. */
export function quietEdge(dir: number): PixelBuffer {
  return each((x, y, px, py) => {
    if (!edgeBand(px, py, dir, 1.2, 2.4)) return null;
    return (x + y) % 3 === 0 ? tn(ACCENT, 4) : (x + y) % 3 === 1 ? tn(ACCENT, 2) : null;
  });
}

/** The Pylon's own hex: ripples closing in, frame 0..FIELD_FRAMES-1. */
export function field(frame: number): PixelBuffer {
  const f = wrap(frame, FIELD_FRAMES);
  return each((_x, _y, px, py) => {
    if (!inHexPlan(px, py, R_TOP - 1)) return null;
    const r = Math.hypot(px, py) / R_TOP;
    for (const [k, rr] of [0.86, 0.62, 0.38].entries()) {
      const at = rr - f * 0.12;
      if (Math.abs(r - at) > 0.024) continue;
      const a = Math.atan2(py, px);
      if (Math.floor(((a + Math.PI) * at * R_TOP) / 2.5) % 2) return null;
      return tn(ACCENT, k === 2 ? 4 : 3);
    }
    if (edgeDist(px, py, R_TOP).d < 1.2) return tn(ACCENT, 2);
    return null;
  });
}

// --- the Pale recon craft ---------------------------------------------------------------------------------------
/** The craft, seen from above at the table's tilt, nose right, into `b` centred at (cx, cy). */
function craftInto(b: PixelBuffer, cx: number, cy: number, frame: number): void {
  const k = new PixelBuffer(b.w, b.h);
  const len = 26;
  const x0 = cx - len / 2;
  // the ribcage: ribs fanning from the spine, curving back, longest amidships
  for (let i = 0; i < 6; i++) {
    const t = (i + 1) / 7;
    const sx = Math.round(x0 + 4 + t * (len - 9));
    const reach = Math.round(2 + Math.sin(t * Math.PI) * 7);
    for (const s of [-1, 1])
      for (let j = 1; j <= reach; j++) {
        const x = sx - Math.round((j * j) / 9);
        const y = cy + s * Math.round(j * SQ);
        k.set(x, y, j === reach ? tn(BONE, 3) : tn(BONE, s < 0 ? 4 : 2));
      }
  }
  // the membrane between the ribs: dark sinew, only near the spine
  for (let x = Math.round(x0 + 5); x < x0 + len - 5; x++)
    for (const dy of [-2, -1, 1, 2]) if (k.get(x, cy + dy) === 0) k.set(x, cy + dy, tn(SINEW, 2));
  // the spine: segmented vertebrae, the head a hooked beak, the tail a curl
  for (let x = Math.round(x0); x < x0 + len; x++) {
    const joint = (x - Math.round(x0)) % 4 === 0;
    k.set(x, cy - 1, joint ? tn(SINEW, 3) : tn(BONE, 5));
    k.set(x, cy, joint ? tn(SINEW, 2) : tn(BONE, 3));
  }
  const hx = Math.round(x0 + len);
  k.rect(hx, cy - 2, 3, 3, tn(BONE, 4));
  k.set(hx + 3, cy - 1, tn(BONE, 4));
  k.set(hx + 3, cy, tn(BONE, 2));
  k.set(hx + 2, cy + 1, tn(BONE, 2));
  for (let j = 0; j < 5; j++)
    k.set(Math.round(x0) - j, cy + Math.round(Math.sin(j * 0.9) * 2), tn(BONE, 3));
  outline(k);
  // the bile lens under the head, lit on frame 1
  const lx = hx - 6;
  k.rect(lx - 1, cy + 1, 3, 2, frame % 2 ? tn(BILE, 4) : tn(BILE, 2));
  k.set(lx, cy + 2, frame % 2 ? tn(BILE, 3) : tn(BILE, 1));
  b.blit(k, 0, 0);
}

/** The Pale recon craft alone (the SHUTTLE frame, hovering high, no shadow), frame 0..RECON_FRAMES-1. */
export function reconCraft(frame: number): PixelBuffer {
  const S = AF.shuttle;
  const b = new PixelBuffer(S.w, S.h);
  craftInto(b, S.ax - 1, S.ay - 18, wrap(frame, RECON_FRAMES));
  return b;
}

// --- the sweep -------------------------------------------------------------------------------------------------
/** Art size of the SWEEP frame and the craft's place in it (the anchor: put it where the craft flies). */
export const SWEEP_ART = AF.sweep;

/** A recon sweep frame, 0..SWEEP_FRAMES-1. */
export function sweep(frame: number): PixelBuffer {
  const f = wrap(frame, SWEEP_FRAMES);
  const S = SWEEP_ART;
  const b = new PixelBuffer(S.w, S.h);
  const top = S.ay + 4;
  const bottom = S.h - 4;
  const band = top + 14 + Math.round(((bottom - top - 24) * f) / SWEEP_FRAMES);
  for (let y = top; y < bottom; y++) {
    const t = (y - top) / (bottom - top);
    const half = 4 + t * (S.w / 2 - 10);
    for (let x = Math.ceil(S.ax - half); x <= Math.floor(S.ax + half); x++) {
      const u = (x - S.ax) / half;
      const edge = Math.abs(u) > 0.97;
      // the curtain: sparse vertical scan lines, thinning away from the craft, a lit fringe at the edges
      const line = (x - S.ax + 64) % 6 === 0 && (y + x) % 2 === 0 && hash(x, y >> 2, 31) > t * 0.7;
      const inBand = Math.abs(y - band) <= 1;
      if (inBand) b.set(x, y, Math.abs(y - band) === 0 ? tn(BILE, 4) : tn(BILE, 2));
      else if (edge) b.set(x, y, (y >> 1) % 2 ? tn(BILE, 3) : tn(BILE, 1));
      else if (line) b.set(x, y, t < 0.3 ? tn(BILE, 2) : tn(BILE, 1));
    }
  }
  // the ellipse where the curtain meets the table, dashed
  const ry = (S.w / 2 - 10) * SQ * 0.28;
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * Math.PI * 2;
    if (Math.floor(i / 6 + f) % 2) continue;
    b.set(
      Math.round(S.ax + Math.cos(a) * (S.w / 2 - 10)),
      Math.round(bottom - ry + Math.sin(a) * ry),
      tn(BILE, 3),
    );
  }
  craftInto(b, S.ax, S.ay, f);
  return b;
}
