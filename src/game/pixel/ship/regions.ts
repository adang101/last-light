/**
 * M4f: what Act II adds over the cutaway, transparent but for its pieces:
 *   vaultSurge(frame)           the Precursor Vault waking (two cells, over the room at `VAULT`): the relic opens and
 *                               burns teal, arcs jump to the pylons and the shelves answer, red alarm lamps turn. Loop
 *                               VAULT_SURGE_FRAMES; frame 0 stands alone under reduced motion.
 *   cryoModule(tier, st, frame) the Cryo Bay on the outer hull (CRYO_W x CRYO_H, its foot on the hull): a frosted
 *                               pressure hull with a row of sleeper pods behind glass, 5 / 6 / 7 by tier (a standard
 *                               wake). `idle` is ice blue and still; `thaw` runs warm, pods lit, vents steaming and
 *                               meltwater dripping, looping CRYO_THAW_FRAMES.
 *   shuttleBay(tier, home)      the Shuttle Bay beside it (BAY_W x BAY_H): one door a tier, the first standing open on the
 *                               shuttle (or bare under a red lamp while it is lost), the                               cargo racks growing with what a run carries. Tier 3 is the pearl and teal refit.
 * DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CRATE,
  FLASH,
  GREEN,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  PEARL,
  SCREEN,
  STAR,
  SUIT,
  TEAL,
  VIOLET,
  VISOR,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { stencil, stencilWidth } from '../ember/marks';
import { PLATE } from '../ember/side';
import { CELL_W, ROOM_H, tn } from './box';
import { VAULT, relic, relicOnShelf } from './regionRooms';

export const VAULT_SURGE_FRAMES = 4;
export const CRYO_STATES = ['idle', 'thaw'] as const;
export type CryoState = (typeof CRYO_STATES)[number];
export const CRYO_THAW_FRAMES = 3;
export const CRYO_W = 200;
export const CRYO_H = 78;
export const BAY_W = 264;
export const BAY_H = 86;
/** Sleeper pods in the window at a tier: a standard wake's colonists. */
export const podsAtTier = (tier: number): number => 4 + Math.max(1, Math.min(3, tier));

const wrap = (f: number, n: number): number => ((f % n) + n) % n;

/** A jagged arc from a to b: a white heart in a teal sheath. */
function arc(
  b: PixelBuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  seed: number,
  sheath: number,
): void {
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const j = i === 0 || i === n ? 0 : 1;
    pts.push([
      Math.round(x0 + (x1 - x0) * t + j * (hash(i, seed, 71) - 0.5) * 9),
      Math.round(y0 + (y1 - y0) * t + j * (hash(i, seed, 72) - 0.5) * 11),
    ]);
  }
  for (const [d, c] of [
    [1, sheath],
    [-1, sheath],
    [0, tn(TEAL, 4)],
  ] as const)
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i]!;
      const [bx, by] = pts[i + 1]!;
      b.line(ax, ay + d, bx, by + d, c);
    }
}

export function vaultSurge(frame: number): PixelBuffer {
  const f = wrap(frame, VAULT_SURGE_FRAMES);
  const b = new PixelBuffer(2 * CELL_W, ROOM_H);
  const { relic: R, cell: C, shelf, lamps } = VAULT;
  // the field gone wrong: broken rings round the relic, a step wider each frame
  for (let k = 0; k < 3; k++) {
    const r = 15 + ((k * 12 + f * 4) % 36);
    const n = Math.ceil(r * 7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      if (Math.floor(a * 3 + k + f) % 3 === 0) continue;
      const x = Math.round(R.cx + Math.cos(a) * r);
      const y = Math.round(R.cy + Math.sin(a) * r * 1.05);
      if (x <= C.x0 + 3 || x >= C.x1 - 3 || y <= C.y0 + 9 || y >= C.y1 - 9) continue;
      b.set(x, y, tn(r < 28 ? TEAL : VIOLET, r < 28 ? 2 : 4));
    }
  }
  // the relic open and awake
  relic(b, R.cx, R.cy, f % 2 === 0 ? 4 : 5, true);
  // arcs to the pylons, two of four a frame, and one that has found its way out of the cell
  const ends: readonly [number, number][] = [
    [C.x0 + 2, C.y0 + 16],
    [C.x1 - 2, C.y0 + 24],
    [C.x0 + 2, C.y1 - 16],
    [C.x1 - 2, C.y1 - 24],
  ];
  ends.forEach(([x, y], i) => {
    if ((i + f) % 4 > 1) return;
    arc(b, R.cx + (x < R.cx ? -12 : 12), R.cy + (i < 2 ? -8 : 8), x, y, i * 5 + f, tn(TEAL, 2));
    b.rect(x - 2, y - 2, 5, 5, tn(TEAL, 3));
    b.rect(x - 1, y - 1, 3, 3, tn(TEAL, 4));
  });
  const out = shelf[(f * 2) % shelf.length]!;
  arc(b, C.x1 + 6, C.y0 + 20, out.x - 5, out.y - 5, 40 + f, tn(VIOLET, 4));
  // the shelves answer: the first two are in every vault
  relicOnShelf(b, 0, f !== 1);
  relicOnShelf(b, 1, f !== 3);
  // the alarm lamps turning, their light on the wall in hard wedges
  lamps.forEach((l, i) => {
    const on = (f + i) % 2 === 0;
    b.rect(l.x - 2, l.y - 2, 4, 2, tn(ALERT, on ? 2 : 1));
    if (!on) return;
    const s = i === 0 ? -1 : 1;
    for (const j of [-7, 0, 7])
      b.line(l.x + s * 7, l.y + (j >> 2), l.x + s * 20, l.y + j, tn(ALERT, 1));
  });
  // sparks on the deck and in the air
  for (let k = 0; k < 16; k++) {
    const x = C.x0 - 20 + Math.round(hash(k, f, 81) * (C.x1 - C.x0 + 40));
    const y = C.y0 + Math.round(hash(k, f, 82) * 92);
    b.set(x, y, k % 3 ? tn(TEAL, 4) : tn(STAR, 2));
    if (k % 4 === 0) b.set(x + 1, y, tn(TEAL, 3));
  }
  return b;
}

// --- the hull modules ----------------------------------------------------------------------------------------------
const G = (t: number): number => tn(PLATE, t);

/** A slab of hull plating with a lit top edge, seams and an outline. */
function hullBlock(b: PixelBuffer, x: number, y: number, w: number, h: number, t = 3): void {
  b.rect(x - 1, y - 1, w + 2, h + 2, OUTLINE);
  b.rect(x, y, w, h, G(t));
  b.hline(x, x + w - 1, y, G(5));
  b.hline(x, x + w - 1, y + 1, G(4));
  b.vline(x, y + 1, y + h - 1, G(4));
  b.vline(x + w - 1, y + 1, y + h - 1, G(t - 1));
  b.hline(x, x + w - 1, y + h - 1, G(t - 2));
}

/** The Cryo Bay module. */
export function cryoModule(tier: number, state: CryoState, frame: number): PixelBuffer {
  const b = new PixelBuffer(CRYO_W, CRYO_H);
  const f = wrap(frame, CRYO_THAW_FRAMES);
  const thaw = state === 'thaw';
  const foot = CRYO_H - 6;
  // the coolant drums aft and the intake stack forward
  for (let i = 0; i < tier; i++) {
    const x = 6 + i * 3;
    b.rect(x, 34 + i * 2, 18, foot - 36 - i * 2, OUTLINE);
    b.rect(x + 1, 35 + i * 2, 16, foot - 38 - i * 2, tn(IVORY, 3));
    b.vline(x + 3, 36 + i * 2, foot - 5, tn(IVORY, 5));
    b.rect(x + 13, 36 + i * 2, 4, foot - 40 - i * 2, tn(IVORY, 2));
  }
  b.rect(4, 52, 24, 4, OUTLINE);
  b.rect(5, 53, 22, 2, tn(HAZARD, 1));
  // the pressure hull: a long low body with rounded shoulders
  const x0 = 28;
  const x1 = CRYO_W - 10;
  const y0 = 24;
  for (let y = y0; y < foot; y++) {
    const inset = Math.max(0, 7 - (y - y0));
    const a = x0 + Math.round((inset * inset) / 7);
    const z = x1 - Math.round((inset * inset) / 7);
    b.hline(a, z, y, y < y0 + 2 ? G(5) : y < y0 + 5 ? G(4) : y > foot - 6 ? G(2) : G(3));
    b.set(a - 1, y, OUTLINE);
    b.set(z + 1, y, OUTLINE);
    b.set(a, y, G(4));
    b.set(z, y, G(2));
  }
  b.hline(x0 + 7, x1 - 7, y0 - 1, OUTLINE);
  // the footing on the hull, bolted
  b.rect(0, foot, CRYO_W, 6, OUTLINE);
  b.rect(1, foot + 1, CRYO_W - 2, 4, G(2));
  b.hline(1, CRYO_W - 2, foot + 1, G(4));
  for (let x = 8; x < CRYO_W; x += 14) b.rect(x, foot + 3, 2, 2, G(0));
  // the pods behind their window
  const n = podsAtTier(tier);
  const pw = 16;
  const gap = 4;
  const span = n * pw + (n - 1) * gap;
  const px0 = x0 + Math.round((x1 - x0 - span) / 2);
  b.rect(px0 - 6, y0 + 9, span + 12, 32, OUTLINE);
  b.rect(px0 - 5, y0 + 10, span + 10, 30, tier >= 3 ? tn(PEARL, 3) : tn(HULL, 4));
  b.rect(px0 - 3, y0 + 12, span + 6, 26, thaw ? tn(AMBER, 0) : tn(ACCENT, 0));
  for (let i = 0; i < n; i++) {
    const x = px0 + i * (pw + gap);
    const y = y0 + 13;
    // the capsule glass
    const g: Ramp = thaw
      ? ([AMBER[0], AMBER[1], LAMP[1], LAMP[2], LAMP[3]] as Ramp)
      : ([ACCENT[1], ACCENT[2], SCREEN[2], VISOR[3], VISOR[4]] as Ramp);
    for (let j = 0; j < 24; j++) {
      const r = j < 4 ? 4 - j : j > 19 ? j - 19 : 0;
      b.hline(x + r, x + pw - 1 - r, y + j, tn(g, thaw ? 1 : 1));
      if (j > 2 && j < 21) b.hline(x + 3 + (r >> 1), x + pw - 4 - (r >> 1), y + j, tn(g, 2));
    }
    // the sleeper: a head and shoulders, dark against the light
    const lift = thaw && (i + f) % 3 === 0 ? 1 : 0;
    b.rect(x + 6, y + 6 - lift, 4, 5, tn(SUIT, 1));
    b.rect(x + 4, y + 12 - lift, 8, 9 + lift, tn(SUIT, 1));
    b.vline(x + 2, y + 4, y + 13, tn(g, 4)); // the glass's glint
    b.set(x + 3, y + 3, tn(g, 4));
    if (thaw) {
      // the frost line sinking down the glass
      b.rect(x + 1, y + 19 - (f > 0 ? 0 : 1), pw - 2, 3, tn(VISOR, 3));
    } else {
      // frost grown over the glass from the corners
      for (let k = 0; k < 22; k++) {
        const fx = Math.floor(hash(k, i, 31) * pw);
        const fy = 15 + Math.floor(hash(k, i, 32) * 8);
        if (fy - 14 > Math.abs(fx - pw / 2) * -0.6 + 4 || fy > 20)
          b.set(x + fx, y + fy, tn(IVORY, 5));
      }
    }
    // the pod's lamp
    b.rect(
      x + 6,
      y0 + 38,
      4,
      2,
      thaw ? ((i + f) % 3 === 2 ? tn(AMBER, 2) : tn(GREEN, 4)) : tn(SCREEN, 3),
    );
  }
  if (!thaw) {
    // snow lying along the top and icicles under the window's lip
    for (let x = x0 + 9; x < x1 - 9; x++) {
      const h = hash(x >> 2, 1, 33);
      if (h > 0.25) b.vline(x, y0 - (h > 0.6 ? 2 : 1), y0, tn(IVORY, h > 0.6 ? 5 : 4));
    }
    for (let x = px0 - 4; x < px0 + span + 4; x += 5) {
      const len = 1 + Math.floor(hash(x, 2, 34) * 5);
      b.vline(x, y0 + 41, y0 + 41 + len, tn(VISOR, 4));
    }
  }
  // vents on the top; steaming while it thaws
  for (const [i, vx] of [x0 + 26, x0 + 78, x1 - 30].entries()) {
    b.rect(vx - 6, y0 - 6, 13, 7, OUTLINE);
    b.rect(vx - 5, y0 - 5, 11, 5, G(3));
    b.hline(vx - 5, vx + 5, y0 - 5, G(5));
    if (!thaw) continue;
    for (let k = 0; k < 3; k++) {
      const up = ((f + k * 1 + i) % 3) * 5 + 3;
      const r = 2 + (up >> 2);
      const cx = vx + Math.round(Math.sin(up * 0.6 + i) * 2) + (up >> 3);
      for (let j = -r; j <= r; j++)
        for (let q = -r; q <= r; q++)
          if (q * q + j * j <= r * r && y0 - 7 - up + j >= 0)
            b.set(cx + q, y0 - 7 - up + j, tn(IVORY, j < 0 && q < 1 ? 5 : 4));
    }
  }
  if (thaw)
    for (let k = 0; k < 7; k++) {
      // meltwater
      const x = px0 + 4 + Math.floor(hash(k, 5, 35) * span);
      const y = y0 + 42 + ((f * 4 + k * 3) % 5);
      b.vline(x, y, y + 1, tn(VISOR, 3));
    }
  // the name plate and the refit
  stencil(b, 'CRYO', x0 + 8, y0 + 3, tn(IVORY, 5));
  if (tier >= 3) {
    b.hline(x0 + 9, x1 - 9, foot - 3, tn(TEAL, 3));
    b.vline(x1 - 4, y0 + 10, foot - 6, tn(TEAL, 3));
  }
  return b;
}

/** The Shuttle Bay. */
export function shuttleBay(tier: number, home = true): PixelBuffer {
  const t = Math.max(1, Math.min(3, tier));
  const b = new PixelBuffer(BAY_W, BAY_H);
  const foot = BAY_H - 6;
  const trim = t >= 3 ? PEARL : HULL;
  const doorW = 58;
  const w = 26 + t * (doorW + 10);
  const x0 = 4;
  const y0 = 20;
  // the bay's block and its overhanging roof
  hullBlock(b, x0, y0, w, foot - y0, 3);
  hullBlock(b, x0 - 3, y0 - 5, w + 6, 7, 4);
  // the control cab on the roof with its lit window and a wind of masts
  hullBlock(b, x0 + 8, y0 - 16, 34, 11, 3);
  b.rect(x0 + 12, y0 - 13, 26, 4, OUTLINE);
  for (let x = x0 + 13; x < x0 + 37; x++) if ((x - x0) % 6) b.rect(x, y0 - 12, 1, 2, tn(LAMP, 2));
  b.vline(x0 + 46, y0 - 19, y0 - 6, G(4));
  b.set(x0 + 46, y0 - 20, tn(ALERT, 2));
  // the doors: the first stands open on the lit bay with the shuttle's nose in it, the rest shut
  for (let i = 0; i < t; i++) {
    const dx = x0 + 16 + i * (doorW + 10);
    const dy = y0 + 12;
    const dh = foot - dy - 2;
    b.rect(dx - 4, dy - 4, doorW + 8, dh + 4, OUTLINE);
    for (let x = dx - 3; x < dx + doorW + 3; x++)
      for (let y = dy - 3; y < dy; y++)
        b.set(x, y, ((x + y) >> 2) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
    b.rect(dx - 3, dy, 3, dh, tn(trim, 3));
    b.rect(dx + doorW, dy, 3, dh, tn(trim, 2));
    if (i === 0) {
      b.rect(dx, dy, doorW, dh, tn(HULL, 1));
      b.rect(dx, dy, doorW, 5, tn(HULL, 3)); // the raised door's lip
      for (const lx of [dx + 14, dx + 42]) {
        b.rect(lx - 4, dy + 5, 8, 2, tn(LAMP, 3));
        for (let y = 7; y < dh; y++) {
          const hw = 4 + Math.round(y * 0.28);
          b.hline(Math.max(dx, lx - hw), Math.min(dx + doorW - 1, lx + hw), dy + y, tn(HULL, 2));
        }
      }
      b.rect(dx, foot - 6, doorW, 4, tn(HULL, 4));
      if (home) {
        // the shuttle head on: hull, wings, canopy, the orange stripe
        const cx = dx + (doorW >> 1);
        const cy = foot - 18;
        b.rect(cx - 25, cy + 2, 51, 5, OUTLINE);
        b.rect(cx - 24, cy + 3, 49, 3, G(2));
        for (let y = -10; y <= 9; y++) {
          const hw = Math.round(12 * Math.sqrt(Math.max(0, 1 - (y / 10.6) ** 2)));
          b.hline(cx - hw - 1, cx + hw + 1, cy + y, OUTLINE);
          b.hline(cx - hw, cx + hw, cy + y, y < -4 ? G(5) : y < 3 ? G(4) : G(2));
        }
        b.rect(cx - 6, cy - 6, 13, 5, OUTLINE);
        b.rect(cx - 5, cy - 5, 11, 3, tn(VISOR, 2));
        b.hline(cx - 5, cx, cy - 5, tn(VISOR, 4));
        b.rect(cx - 11, cy + 2, 23, 3, tn(ORANGE, 3));
        b.rect(cx - 23, cy + 3, 5, 2, tn(ORANGE, 3));
        b.rect(cx + 19, cy + 3, 5, 2, tn(ORANGE, 3));
        b.rect(cx - 7, cy + 10, 3, 3, tn(GUN, 3));
        b.rect(cx + 5, cy + 10, 3, 3, tn(GUN, 3));
      }
    } else {
      for (let y = dy; y < dy + dh; y++) {
        const k = (y - dy) % 7;
        b.hline(dx, dx + doorW - 1, y, tn(ARMOR, k === 0 ? 4 : k === 6 ? 1 : 2));
      }
      const label = `B${i + 1}`;
      const lw = stencilWidth(label, 2);
      stencil(b, label, dx + ((doorW - lw) >> 1), dy + 14, tn(IVORY, 4), 2);
    }
    // the door's signal lamp
    b.rect(dx + (doorW >> 1) - 3, dy - 9, 7, 4, OUTLINE);
    b.rect(
      dx + (doorW >> 1) - 2,
      dy - 8,
      5,
      2,
      i > 0 ? tn(AMBER, 1) : home ? tn(GREEN, 4) : tn(ALERT, 2),
    );
  }
  stencil(b, 'SHUTTLE BAY', x0 + 50, y0 - 3, tn(IVORY, 5));
  // the cargo beside the doors: racks of crates that grow with the carry
  const cx = x0 + w + 4;
  const stacks = Math.min(3, Math.floor((BAY_W - cx - 4) / 16));
  for (let i = 0; i < stacks; i++)
    for (let k = 0; k < Math.max(1, t - i); k++) {
      const y = foot - 12 * (k + 1);
      const ramp = (i + k) % 3 === 2 ? ORANGE : (i + k) % 2 ? ARMOR : CRATE;
      b.rect(cx + i * 16, y, 15, 12, OUTLINE);
      b.rect(cx + i * 16 + 1, y + 1, 13, 10, tn(ramp, 2));
      b.hline(cx + i * 16 + 1, cx + i * 16 + 13, y + 1, tn(ramp, 4));
      b.vline(cx + i * 16 + 7, y + 2, y + 10, tn(ramp, 1));
    }
  if (t >= 3) b.hline(x0 - 2, x0 + w + 1, y0 + 2, tn(TEAL, 3));
  // the footing
  b.rect(0, foot, BAY_W, 6, OUTLINE);
  b.rect(1, foot + 1, BAY_W - 2, 4, G(2));
  b.hline(1, BAY_W - 2, foot + 1, G(4));
  for (let x = 6; x < BAY_W - 4; x += 12) b.rect(x, foot + 3, 6, 1, tn(FLASH, 1));
  return b;
}
