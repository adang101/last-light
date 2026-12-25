/**
 * M4i: the Store's icons (contract src/game/store/art.ts). DOM-free.
 *
 *   packs  48 x 48: the top bar's Cryo-stock canister (steel cap, frosted collars, a lit cyan core) drawn large, always
 *          at one size, so a bigger pack is only ever more canisters: one, three on a tray, six in a carry frame, twelve
 *          in a ship's case. Plain steel throughout: no shine, sparkle, ribbon or gold on any of them.
 *   speed  16 x 16: a dial with two chevrons pointing on. Timers in the calls wear an hourglass, so the two never mix.
 *   ad     16 x 16: a ship's screen on its foot with a film ready to play. It waits; it does not flash or point.
 */
import { PixelBuffer, outline } from '../buffer';
import { ARMOR, CHARCOAL, GUN, HAZARD, IVORY, OUTLINE, VISOR } from '../palette';
import type { PackStep } from '../../store/art';
import { Sketch, ink, type Rows } from './ink';

export const PACK_PX = 48;
/** A canister's size with its outline. */
export const CAN = { w: 11, h: 23 } as const;

const A = (t: number): number => ARMOR[t] as number;
const I = (t: number): number => IVORY[t] as number;
const V = (t: number): number => VISOR[t] as number;
const G = (t: number): number => GUN[t] as number;

/** One canister, its outline's top-left at (x, y); `behind`: in a row at the back, its glass in shadow. */
export function canister(b: PixelBuffer, x: number, y: number, behind = false): void {
  const t = new PixelBuffer(CAN.w, CAN.h);
  // the valve and the steel cap
  t.rect(4, 1, 3, 1, A(5));
  t.rect(3, 2, 5, 2, A(3));
  t.hline(3, 6, 2, A(4));
  t.set(3, 3, A(4));
  // frosted collars, over and under
  for (const y0 of [4, 19]) {
    t.rect(1, y0, 9, 3, I(3));
    t.hline(2, 8, y0, I(5));
    t.vline(1, y0, y0 + 2, I(4));
    t.vline(9, y0, y0 + 2, I(2));
    t.hline(2, 9, y0 + 2, I(2));
  }
  // the glass between them, lit from inside, the light at the left as on the small icon
  t.rect(1, 7, 9, 12, V(1));
  t.rect(2, 7, 6, 12, V(2));
  t.rect(3, 8, 2, 9, V(3));
  t.vline(3, 9, 13, V(4));
  t.vline(9, 7, 18, V(0));
  // only its cap and collar catch the light: the rows then count at a glance
  if (behind) t.rect(1, 7, 9, 12, V(0));
  // frost creeping up from the lower collar
  for (const [fx, h] of [
    [2, 1],
    [4, 2],
    [5, 1],
    [7, 2],
    [8, 1],
  ] as const)
    t.vline(fx, 19 - h, 18, I(4));
  outline(t, OUTLINE);
  b.blit(t, x, y);
}

/** A steel bar, lit along the top, with its own outline. */
function bar(b: PixelBuffer, x: number, y: number, w: number, h: number, tone = 3): void {
  b.rect(x - 1, y - 1, w + 2, h + 2, OUTLINE);
  b.rect(x, y, w, h, A(tone));
  b.hline(x, x + w - 1, y, A(tone + 1));
  if (h > 2) b.hline(x, x + w - 1, y + h - 1, A(tone - 1));
}

/** Everything stands on one floor line, so the packs sit level side by side. */
const FLOOR = 45;

export function packIcon(step: PackStep): PixelBuffer {
  const b = new PixelBuffer(PACK_PX, PACK_PX);
  if (step === 1) {
    canister(b, 18, FLOOR - CAN.h + 1);
    return b;
  }
  if (step === 2) {
    // three on a shallow tray
    for (const x of [6, 18, 30]) canister(b, x, FLOOR - CAN.h - 1);
    bar(b, 4, FLOOR - 4, 40, 4);
    for (const x of [8, 39]) b.set(x, FLOOR - 2, A(1));
    return b;
  }
  if (step === 3) {
    // six, two rows deep, in a carry frame with a handle over them
    bar(b, 3, 8, 42, 3);
    bar(b, 17, 4, 14, 2, 2);
    b.rect(19, 5, 10, 1, G(1));
    for (const x of [3, 43]) {
      b.rect(x - 1, 11, 4, FLOOR - 11, OUTLINE);
      b.rect(x, 10, 2, FLOOR - 12, A(3));
      b.vline(x, 10, FLOOR - 3, A(4));
    }
    b.rect(5, 12, 38, FLOOR - 14, G(1));
    for (const x of [6, 18, 30]) canister(b, x, 13, true);
    for (const x of [6, 18, 30]) canister(b, x, FLOOR - CAN.h - 2);
    bar(b, 3, FLOOR - 5, 42, 5);
    for (const x of [6, 41]) b.set(x, FLOOR - 3, A(1));
    return b;
  }
  // twelve in a ship's case: three rows of four, the front let down
  b.rect(0, 1, 48, FLOOR + 1, OUTLINE);
  b.rect(1, 2, 46, FLOOR - 1, A(2));
  b.hline(1, 46, 2, A(4));
  b.vline(1, 3, FLOOR - 1, A(3));
  b.vline(46, 3, FLOOR - 1, A(1));
  b.rect(3, 4, 42, FLOOR - 6, CHARCOAL[0] as number);
  for (const y of [5, 12, 19]) for (let i = 0; i < 4; i++) canister(b, 2 + i * 11, y, y < 19);
  bar(b, 1, FLOOR - 5, 46, 6, 2);
  // two latches and the stores' ochre band, as on the crates in the hold
  for (const x of [8, 35]) {
    b.rect(x, FLOOR - 5, 5, 4, OUTLINE);
    b.rect(x + 1, FLOOR - 5, 3, 3, A(4));
  }
  b.rect(18, FLOOR - 3, 12, 2, HAZARD[1] as number);
  return b;
}

const SPEED: Rows = [
  '...sssss......', //
  '..swwwwws.....',
  '.swwwkwwws....',
  'swwwwkwwwws...',
  'swwwwkwwwws...',
  'swwwwkkkwws...',
  'swwwwwwww.....',
  'swwwwww.......',
  '.swwwww.C..C..',
  '..swwww.CC.CC.',
  '...ssss.CCCCCC',
  '........CC.CC.',
  '........C..C..',
];

const AD: Rows = [
  'ssssssssssssss', //
  'skkkkkkkkkkkks',
  'skkkkWkkkkkkks',
  'skkkkWWWkkkkks',
  'skkkkWWWWWkkks',
  'skkkkWWWkkkkks',
  'skkkkWkkkkkkks',
  'skkkkkkkkkkkks',
  'skccccckkkkkks',
  'ssssssssssssss',
  '......gg......',
  '....gggggg....',
];

const icon = (rows: Rows): PixelBuffer => ink(new Sketch(16, 16).centre(rows));

/** The pixel art for a `store.<kind>` key's tail (never the header: see ../story/storeCard). */
export function storeIcon(kind: string, step?: string): PixelBuffer | null {
  if (kind === 'speed') return icon(SPEED);
  if (kind === 'ad') return icon(AD);
  const n = Number(step);
  return kind === 'pack' && (n === 1 || n === 2 || n === 3 || n === 4) ? packIcon(n) : null;
}
