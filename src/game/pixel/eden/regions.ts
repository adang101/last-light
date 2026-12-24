/**
 * M4f: the pieces of the Act II board that are not terrain tiles (art px, the AF frames; keys in src/game/eden/art.ts):
 *
 *   broadRiverArm(dir)   DECAL. The Silverrun: a broad winding river with silt banks and silver on the water. The bend
 *                        leaves every edge at its middle, so arms meet across a seam.
 *   roadLoop()           DECAL. A Road past another improvement: a lane round the hex, clear of the model.
 *   restorableDecal()    DECAL. Ash that may be restored: survey stakes with green flags, the first shoots between.
 *   restoringDecal(s)    DECAL. Ash Restoration under way in three stages: furrows, shoots, nearly grass.
 *   probeWreck()         MODEL. The Pale whisper probe: a ten-thousand-year-old bone dart broken in its furrow of
 *                        glass, sinew hanging from its open ribs, one dead lens.
 *   uplinkSilent()       MODEL. A captured Uplink: the halo down, the tip dark, scaffolding and a blue UTSC flag.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  ARMOR,
  ASPHALT,
  BILE,
  BONE,
  GLASS,
  GRASS,
  GREEN,
  HAZARD,
  IVORY,
  KHAKI,
  OUTLINE,
  PEARL,
  SCREEN,
  SINEW,
  SOIL,
  STAR,
  VIOLET,
  WOOD,
} from '../palette';
import type { Prim } from '../rig';
import { RESTORE_STAGES } from '../../eden/art';
import {
  AF,
  R_TOP,
  SQ,
  WATER,
  edgeDist,
  edgeNormal,
  hash,
  inHexPlan,
  noise,
  planDisc,
  planRing,
  tn,
} from './inks';
import { box, ell, place, renderModel, strut } from './sculpt';

const D = AF.decal;
const M = AF.model;
const AP = (R_TOP * Math.sqrt(3)) / 2;

/** Run `f` for every pixel of a decal frame with its plan offset from the hex centre. */
function decal(f: (x: number, y: number, px: number, py: number) => number | null): PixelBuffer {
  const b = new PixelBuffer(D.w, D.h);
  for (let y = 0; y < D.h; y++)
    for (let x = 0; x < D.w; x++) {
      const c = f(x, y, x + 0.5 - D.ax, (y + 0.5 - D.ay) / SQ);
      if (c !== null) b.set(x, y, c);
    }
  return b;
}

// --- the Silverrun ----------------------------------------------------------------------------------------------
export function broadRiverArm(dir: number): PixelBuffer {
  const n = edgeNormal(dir);
  // opposite arms bend opposite ways about the centre, so the river swings through the hex in one S
  const side = dir < 3 ? 1 : -1;
  return decal((x, y, px, py) => {
    if (!inHexPlan(px, py, R_TOP + 1)) return null;
    const s = px * n.x + py * n.y;
    if (s < -7) return null;
    const along = Math.max(0, Math.min(AP + 2, s));
    // zero at the centre and at the edge
    const bend = Math.sin((along / AP) * Math.PI) * 5 * side;
    const off = -px * n.y + py * n.x;
    const d = s < 0 ? Math.hypot(off, s) : Math.abs(off - bend * side);
    const half = 5.4 + Math.sin((along / AP) * Math.PI * 2) * 0.8;
    const k = half - d;
    if (k < -2.2 || (s < 0 && k < 0)) return null;
    if (k < -0.8) return hash(x, y, dir + 3) < 0.3 ? tn(KHAKI, 2) : tn(KHAKI, 4); // silt bank
    if (k < 0.4) return tn(WATER, 1);
    // silver on the current: short dashes running with the river
    const run = Math.floor(s + noise(x, y, 5, 9) * 3);
    if (k > 1.6 && ((run % 9) + 9) % 9 < 4 && (Math.floor(off * 1.1) + 40) % 4 === 0)
      return tn(STAR, 2);
    if (k > 2.6 && hash(x >> 1, y, 12) < 0.22) return tn(SCREEN, 3);
    return tn(WATER, k > 2.4 ? 3 : 2);
  });
}

// --- a road past an improvement ---------------------------------------------------------------------------------
const LOOP_R = 21.5;
export const roadLoop = (): PixelBuffer =>
  decal((_x, _y, px, py) => {
    const r = Math.hypot(px, py);
    const d = Math.abs(r - LOOP_R);
    if (d < 1) {
      const a = Math.floor(((Math.atan2(py, px) + Math.PI) / (Math.PI * 2)) * 30);
      return a % 2 === 0 ? tn(SOIL, 4) : tn(ASPHALT, 3);
    }
    if (d < 2.5) return tn(ASPHALT, 2);
    if (d < 3.5) return tn(ASPHALT, 1);
    return null;
  });

// --- Ash Restoration ---------------------------------------------------------------------------------------------
/** A shoot: a stem and two leaves. */
function shoot(b: PixelBuffer, x: number, y: number, tall: boolean): void {
  b.set(x, y, tn(GREEN, 2));
  b.set(x, y - 1, tn(GREEN, 3));
  if (!tall) return;
  b.set(x - 1, y - 2, tn(GREEN, 4));
  b.set(x + 1, y - 2, tn(GREEN, 3));
}

export function restorableDecal(): PixelBuffer {
  const b = new PixelBuffer(D.w, D.h);
  // a dotted green survey line inside the rim
  for (let y = 0; y < D.h; y++)
    for (let x = 0; x < D.w; x++) {
      const px = x + 0.5 - D.ax;
      const py = (y + 0.5 - D.ay) / SQ;
      if (!inHexPlan(px, py, R_TOP)) continue;
      const e = edgeDist(px, py, R_TOP);
      if (e.d >= 3 && e.d < 4.3) {
        const n = edgeNormal(e.dir);
        const s = Math.floor(-px * n.y + py * n.x + 60);
        if (s % 6 < 3) b.set(x, y, tn(GREEN, 3));
      }
    }
  // stakes with green flags on three corners, and shoots coming up between them
  for (const [dx, dy] of [
    [0, -18],
    [-20, 8],
    [20, 8],
  ] as const) {
    const x = D.ax + dx;
    const y = D.ay + dy;
    b.vline(x, y - 6, y, tn(WOOD, 3));
    b.vline(x - 1, y - 6, y, OUTLINE);
    b.rect(x + 1, y - 6, 4, 3, tn(GREEN, 3));
    b.hline(x + 1, x + 4, y - 6, tn(GREEN, 4));
  }
  for (const [dx, dy] of [
    [-9, -12],
    [11, -13],
    [-18, -2],
    [17, -3],
    [-8, 14],
    [6, 15],
    [-1, 10],
  ] as const)
    shoot(b, D.ax + dx, D.ay + dy, true);
  return b;
}

export function restoringDecal(stage: number): PixelBuffer {
  const s = Math.max(0, Math.min(RESTORE_STAGES - 1, stage));
  const reach = [0.62, 0.76, 0.9][s] as number;
  const b = decal((x, y, px, py) => {
    const e = edgeDist(px, py, R_TOP).d;
    const edge = R_TOP * (1 - reach) + (noise(x, y, 5, 44) - 0.5) * 5;
    if (e < edge) return null;
    const row = ((Math.floor(py + px * 0.25) % 7) + 7) % 7;
    if (row === 0 || (s === 0 && row === 1)) return tn(SOIL, 2);
    if (s === 0) return tn(SOIL, row === 2 ? 5 : 4);
    const g = noise(x, y, 6, 45);
    if (s === 1) return row >= 4 && g > 0.3 ? tn(GRASS, 4) : tn(SOIL, 3);
    return g > 0.25 ? tn(GRASS, row < 3 ? 5 : 4) : tn(SOIL, 3);
  });
  if (s >= 1)
    for (let r = -2; r <= 2; r++)
      for (let k = -2; k <= 2; k++) {
        const px = k * 8 + (r & 1) * 4;
        const py = r * 10 - px * 0.25;
        if (edgeDist(px, py, R_TOP).d < 10) continue;
        shoot(b, Math.floor(D.ax + px), Math.floor(D.ay + py * SQ), s === 2);
      }
  // the irrigation line and its standpipe: work goes on here
  const y0 = D.ay + 9;
  for (let x = D.ax - 15; x <= D.ax + 15; x++) {
    b.set(x, y0, tn(ACCENT, 3));
    b.set(x, y0 + 1, tn(ACCENT, 1));
    if ((x - D.ax) % 6 === 0) {
      b.set(x, y0 - 2, tn(SCREEN, 3));
      b.set(x - 1, y0 - 1, tn(SCREEN, 3));
      b.set(x + 1, y0 - 1, tn(SCREEN, 3));
    }
  }
  b.rect(D.ax + 14, y0 - 6, 4, 8, OUTLINE);
  b.rect(D.ax + 15, y0 - 5, 2, 6, tn(HAZARD, 1));
  return b;
}

// --- the probe wreck ---------------------------------------------------------------------------------------------
export function probeWreck(): PixelBuffer {
  // the furrow it cut, its lips thrown up in molten glass
  const under = (b: PixelBuffer): void => {
    for (let i = 0; i <= 26; i++) {
      const x = M.ax + 15 - i;
      const y = M.ay - 6 + i * 0.36;
      const w = 2 + i * 0.13;
      for (let k = -Math.ceil(w) - 1; k <= w + 1; k++) {
        const c = k < -w ? tn(GLASS, 5) : k > w ? tn(GLASS, 1) : tn(GLASS, 0);
        b.set(x, y + k, c);
      }
    }
    planDisc(b, M.ax - 6, M.ay + 2, 19, 13, (x, y, k) =>
      k > 0.82 ? (hash(x, y, 5) < 0.7 ? tn(GLASS, 5) : null) : tn(GLASS, 0),
    );
  };
  // built along X, nose (left) in the ground, tail up
  const ps: Prim[] = [
    // the head: a long bone wedge with one dead lens
    ell([-12, 0, 3], [8, 4.6, 4], BONE, 'prb.head', { rim: true }),
    ell([-15, 3.6, 4], [2.6, 1.4, 2], SINEW, 'prb.socket', { rim: true }),
    ell([-15, 4.8, 4.2], [1.3, 0.7, 1.1], BILE, 'prb.lens', { glow: 1 }),
    // the spine, snapped behind the ribs and lifted
    strut([-6, 0, 6], [4, 0, 10], 1.6, BONE, 'prb.spine1', { rim: true }),
    strut([4, 0, 10], [12, -1, 16], 1.3, BONE, 'prb.spine2', { rim: true }),
    ell([0, 0, 5], [7, 3, 3], SINEW, 'prb.gut'),
    // the tail vane, standing like a gravestone
    box([14, -1, 20], [1.4, 0.8, 7], BONE, 'prb.tail', { rim: true, round: 0.5 }),
    box([13.4, -1, 24], [4, 0.7, 1.2], BONE, 'prb.cross', { rim: true, round: 0.4 }),
    // a vane torn off and lying clear
    strut([4, 11, 0.8], [15, 8, 2], 1.1, BONE, 'prb.torn', { rim: true }),
  ];
  // ribs arching over the open belly
  for (let i = 0; i < 4; i++) {
    const x = -5 + i * 3.6;
    const h = 9 + i * 0.8;
    ps.push(strut([x, 0, h], [x + 0.6, 4.6, h - 2.4], 0.7, BONE, `prb.ribA${i}`, { rim: true }));
    ps.push(strut([x + 0.6, 4.6, h - 2.4], [x, 6, 1], 0.7, BONE, `prb.ribB${i}`, { rim: true }));
  }
  return renderModel(ps, { shadow: [16, 9], under, yaw: 0.22 });
}

// --- a captured Uplink -------------------------------------------------------------------------------------------
export function uplinkSilent(): PixelBuffer {
  const dull = { rim: true, bias: -1 } as const;
  const ps: Prim[] = [
    ell([0, 0, 0.6], [9, 8, 2], PEARL, 'us.base', dull),
    box([0, 0, 6], [2.2, 2.2, 6], PEARL, 'us.foot', { ...dull, round: 1 }),
    strut([0, 0, 10], [0, 0, 29], 1.1, PEARL, 'us.spire', { rim: true }),
    // the tip gone dark
    ell([0, 0, 31], [2, 2, 2], VIOLET, 'us.tip', { rim: true, bias: -1 }),
    ...[0, 3.14].flatMap((a, i) =>
      place([box([4, 0, 15], [2.6, 0.4, 5], VIOLET, `us.vane${i}`, { ...dull, round: 0.4 })], a),
    ),
    // the UTSC's work: a clamp round the spire where the halo burned, cabled to a junction box
    box([0, 0, 22.5], [2.4, 2.4, 1.6], HAZARD, 'us.clamp', { rim: true, round: 0.3 }),
    box([-10, 9, 3], [3.4, 2, 3], ARMOR, 'us.box', { rim: true, bias: 1 }),
    ell([-9, 11.1, 4.2], [0.9, 0.5, 0.9], GREEN, 'us.lamp', { glow: 4 }),
  ];
  return renderModel(ps, {
    shadow: [13, 9],
    under: (b) => {
      // the halo lies where it fell: a dark ring round the foot, broken
      planRing(b, M.ax, M.ay, 14, 14, (a) => (Math.floor(a * 3) % 4 === 0 ? null : tn(PEARL, 1)));
      planRing(b, M.ax, M.ay, 15, 15, (a) => (Math.floor(a * 3) % 4 === 0 ? null : tn(PEARL, 3)));
    },
    over: (b) => {
      // the flag beside it: UTSC blue with a white bar
      const x = M.ax + 11;
      const y = M.ay - 26;
      b.rect(x - 1, y - 1, 3, 30, OUTLINE);
      b.vline(x, y, y + 27, tn(ARMOR, 4));
      b.rect(x + 1, y - 1, 11, 9, OUTLINE);
      b.rect(x + 1, y, 10, 7, tn(ACCENT, 3));
      b.hline(x + 1, x + 10, y, tn(ACCENT, 4));
      b.rect(x + 1, y + 3, 10, 2, tn(IVORY, 5));
    },
  });
}
