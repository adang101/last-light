/**
 * K3: an enemy ship's rooms (bible: M4k part 2). Every hostile ship has the same five systems, and each is told by the
 * shape of its opening before anything else, on every ship alike:
 *   screen  a half dome, flat side down        guns  a long level slot
 *   core    a full circle                      drive a wedge that widens aft
 *   bays    three hexagonal cells side by side
 * What stands in the opening is the ship's own (paleCutter.ts, vigil.ts, harrier.ts). A room has three looks: whole,
 * damaged (cracked, half its machine gone) and wrecked (caved in, crossed by fallen frames, dark), so its state is a
 * shape too. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { EMBER, FLASH, OUTLINE, SPACE, TRANSPARENT, type Ramp } from '../palette';
import { shiftTable } from '../remap';
import { hash } from '../tiles';
import { tn, vnoise, type Sculpt } from './sculpt';

export const ENEMY_ROOM_KINDS = ['screen', 'guns', 'core', 'drive', 'bays'] as const;
export type EnemyRoomKind = (typeof ENEMY_ROOM_KINDS)[number];
export const ROOM_LOOKS = ['whole', 'damaged', 'wrecked'] as const;
export type RoomLook = (typeof ROOM_LOOKS)[number];

/** A room on its ship: the opening's box in the ship's art px (bow to the left). */
export interface RoomSpot {
  kind: EnemyRoomKind;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Room art stands this far out of its box on every side (the lip round the opening). */
export const LIP = 4;

/** Is (x, y), in the box's own px, inside the opening? `grow` widens it (the lip). */
export function inOpening(r: RoomSpot, x: number, y: number, grow = 0): boolean {
  const px = x + 0.5;
  const py = y + 0.5;
  const { w, h } = r;
  const g = grow;
  switch (r.kind) {
    case 'screen': {
      if (py > h + g || py < -g) return false;
      const ux = (px - w / 2) / (w / 2 + g);
      const uy = (h - py) / (h + g);
      return ux * ux + (uy > 0 ? uy * uy : 0) <= 1;
    }
    case 'guns': {
      const cut = h * 0.42;
      if (px < -g || px > w + g || py < -g || py > h + g) return false;
      const dx = Math.min(px + g, w + g - px);
      const dy = Math.min(py + g, h + g - py);
      return dx + dy >= cut * 0.5 + g * 0.6;
    }
    case 'core':
      return Math.hypot((px - w / 2) / (w / 2 + g), (py - h / 2) / (h / 2 + g)) <= 1;
    case 'drive': {
      if (px < -g || px > w + g) return false;
      const half = (h / 2) * (0.42 + 0.58 * Math.max(0, Math.min(1, px / w))) + g;
      return Math.abs(py - h / 2) <= half;
    }
    case 'bays': {
      const c = w / 3;
      for (let i = 0; i < 3; i++) {
        const dx = Math.abs(px - c * (i + 0.5));
        const dy = Math.abs(py - h / 2);
        const rx = c / 2 - 1.5 + g;
        const ry = h / 2 + g;
        if (dx <= rx && dy <= ry && dx / rx + dy / ry <= 1.5) return true;
      }
      return false;
    }
  }
}

/** The colours a ship paints its openings with. */
export interface RoomStyle {
  /** The recess behind the machine, darkest first (4 tones). */
  back: Ramp;
  /** The lip round the opening. */
  lip: Ramp;
  /** The fallen frames of a wreck. */
  frame: Ramp;
  /** Paint the machine into the box (px of the box plus LIP). `look` whole or damaged; a wreck is made from damaged. */
  dress: (b: PixelBuffer, r: RoomSpot, look: RoomLook) => void;
}

const DARK2 = shiftTable(2, 0, false);

/** One room, (w + 2 LIP) x (h + 2 LIP), its opening's box at (LIP, LIP). */
export function roomArt(r: RoomSpot, style: RoomStyle, look: RoomLook): PixelBuffer {
  const W = r.w + LIP * 2;
  const H = r.h + LIP * 2;
  const b = new PixelBuffer(W, H);
  const open = (x: number, y: number, g = 0): boolean => inOpening(r, x - LIP, y - LIP, g);
  // the recess: lit from the front, dark under its upper left lip
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!open(x, y)) continue;
      let t = 2;
      if (!open(x - 5, y - 5)) t = 0;
      else if (!open(x - 9, y - 9)) t = 1;
      else if (!open(x + 6, y + 7)) t = 3;
      b.set(x, y, tn(style.back, t));
    }
  const inner = new PixelBuffer(W, H);
  style.dress(inner, r, look === 'wrecked' ? 'damaged' : look);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = inner.get(x, y);
      if (c !== TRANSPARENT && open(x, y)) b.set(x, y, c);
    }
  if (look === 'damaged') crack(b, r, open);
  if (look === 'wrecked') cave(b, r, style, open);
  // the lip: a bright lower right inner edge, dark upper left, then the outline
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (open(x, y) || !open(x, y, 2.4)) continue;
      const near = open(x + 1, y) || open(x, y + 1) || open(x - 1, y) || open(x, y - 1);
      if (near) {
        b.set(x, y, OUTLINE);
        continue;
      }
      const lit = open(x + 3, y + 3, 1) && !open(x - 2, y - 2, 2.4);
      const broken = look === 'wrecked' && hash(x >> 2, y >> 2, 17) < 0.4;
      if (broken) b.set(x, y, OUTLINE);
      else b.set(x, y, tn(style.lip, lit ? 5 : 3));
    }
  return b;
}

/** Cracks from one corner and a scorched bite out of the machine. */
function crack(b: PixelBuffer, r: RoomSpot, open: (x: number, y: number) => boolean): void {
  const cx = LIP + r.w * 0.68;
  const cy = LIP + r.h * 0.34;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (!open(x, y)) continue;
      const d = Math.hypot(x - cx, y - cy);
      const rr = r.h * 0.12 + r.h * 0.28 * vnoise(x, y, 6, 70);
      if (d < rr - 2) b.set(x, y, tn(SPACE, 0));
      else if (d < rr) b.set(x, y, OUTLINE);
    }
  for (let k = 0; k < 4; k++) {
    let x = cx;
    let y = cy;
    let a = (k / 4) * Math.PI * 2 + 0.6;
    for (let i = 0; i < r.h * 0.75; i++) {
      a += (hash(i >> 2, k, 71) - 0.5) * 0.9;
      x += Math.cos(a);
      y += Math.sin(a);
      if (open(Math.round(x), Math.round(y))) b.set(Math.round(x), Math.round(y), OUTLINE);
    }
  }
}

/** Caved in: the machine dark and slumped, frames fallen across it in a cross, embers in the ash. */
function cave(
  b: PixelBuffer,
  r: RoomSpot,
  style: RoomStyle,
  open: (x: number, y: number) => boolean,
): void {
  const src = b.px.slice();
  for (let x = 0; x < b.w; x++) {
    const slump = Math.round(r.h * (0.3 + 0.25 * hash(x >> 3, 1, 72)));
    for (let y = 0; y < b.h; y++) {
      if (!open(x, y)) continue;
      const from = y - slump >= 0 ? (src[(y - slump) * b.w + x] as number) : 0;
      const c = from === TRANSPARENT ? tn(SPACE, 0) : (DARK2[from] as number);
      b.set(x, y, y < LIP + slump ? tn(SPACE, hash(x >> 1, y >> 1, 73) < 0.12 ? 2 : 0) : c);
    }
  }
  const beam = (x0: number, y0: number, x1: number, y1: number): void => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let j = -2; j <= 3; j++) {
        if (!open(x, y + j)) continue;
        const c = j === -2 || j === 3 ? OUTLINE : tn(style.frame, j < 0 ? 4 : j < 2 ? 3 : 2);
        b.set(x, y + j, c);
      }
    }
  };
  beam(LIP + r.w * 0.12, LIP + r.h * 0.18, LIP + r.w * 0.84, LIP + r.h * 0.9);
  beam(LIP + r.w * 0.86, LIP + r.h * 0.12, LIP + r.w * 0.2, LIP + r.h * 0.94);
  for (let k = 0; k < 9; k++) {
    const x = LIP + Math.floor(hash(k, 1, 74) * r.w);
    const y = LIP + Math.floor(r.h * (0.7 + 0.28 * hash(k, 2, 74)));
    if (open(x, y)) b.set(x, y, tn(k % 3 ? EMBER : FLASH, 2));
  }
}

/** Lay a sculpted machine into a room's box. */
export function lay(b: PixelBuffer, s: Sculpt, x = 0, y = 0): void {
  b.blit(s.render({ seam: 1.4 }), x, y);
}
