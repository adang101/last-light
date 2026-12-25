/**
 * P3 portraits: head-and-shoulders busts in pixel art, 64 x 72 at 1x (bible: "Pixel art direction", P3), shown at
 * whole-number scales (the story card's 128 x 144 is 2x). One kit draws everyone: a comms-panel backdrop in the
 * speaker's colour, a bust (shoulders in their outfit, the neck, a head lit as a volume from the upper left), hair,
 * features per expression, and kit (a headset, glasses, goggles, a helmet). The recurring cast (bible: "The story")
 * are fixed specs; soldiers get a spec from a seed (skin, hair, eyes, scars, facial hair) and their class kit's plate
 * and accent ramps (P1), helmet off or on. Wren, the ship's AI, has no face: a lens in broken rings.
 * DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  BILE,
  CHARCOAL,
  DUSTER,
  EMBER,
  FABRIC,
  GOLD,
  GREEN,
  GUN,
  HULL,
  IVORY,
  KHAKI,
  OLIVE,
  OLIVE_PLATE,
  ORANGE,
  OUTLINE,
  POUCH,
  RED,
  ROCK,
  RUST,
  SKIN,
  SKIN_DEEP,
  SKIN_LIGHT,
  SOIL,
  SPACE,
  SUIT,
  TEAL,
  VISOR,
  WOOD,
  type Ramp,
} from '../palette';
import { Sketch, ink, type Legend } from './ink';

export const PORTRAIT_PX = { w: 64, h: 72 } as const;
export type Expression = 'neutral' | 'stern' | 'warm' | 'grave';
export const EXPRESSIONS: readonly Expression[] = ['neutral', 'stern', 'warm', 'grave'];

export type HairStyle =
  'buzz' | 'crop' | 'braid' | 'bob' | 'curly' | 'shaved' | 'bun' | 'swept' | 'mohawk' | 'long';
export type Jaw = 'soft' | 'square' | 'pointed';
export type Outfit =
  | { kind: 'carrier'; plate: Ramp; under: Ramp; band: Ramp }
  | { kind: 'jacket'; cloth: Ramp; trim: Ramp; shirt: Ramp }
  | { kind: 'labcoat'; coat: Ramp; sweater: Ramp }
  | { kind: 'bomber'; leather: Ramp; collar: Ramp; tee: Ramp }
  /** Act II: a long field coat, its collar turned up, a scarf at the throat. */
  | { kind: 'coat'; cloth: Ramp; scarf: Ramp; trim: Ramp }
  /** Act II: an ash-field parka with a deep hood lying back and a respirator hanging at the neck. */
  | { kind: 'parka'; shell: Ramp; lining: Ramp; mask: Ramp }
  /** Act II: a hazard harness over rolled work sleeves, tools at the chest. */
  | { kind: 'harness'; shirt: Ramp; webbing: Ramp; tools: Ramp }
  /** Act II: Cinder drop armour: a scorched ring collar, ablative shoulders, ember lines. */
  | { kind: 'cinder'; plate: Ramp; suit: Ramp; glow: Ramp }
  | {
      kind: 'armor';
      plate: Ramp;
      accent: Ramp;
      suit: Ramp;
      visor: Ramp;
      helmet: boolean;
      cls: string;
    };

export interface FaceSpec {
  skin: Ramp;
  hair: HairStyle;
  hairRamp: Ramp;
  jaw: Jaw;
  /** Iris colour (a palette index). */
  iris: number;
  brows?: 'thin' | 'thick';
  facialHair?: 'none' | 'stubble' | 'beard' | 'moustache';
  freckles?: boolean;
  /** A scar: across the left brow, down the right cheek, or over the nose. */
  scar?: 'none' | 'brow' | 'cheek' | 'nose';
  /** Older: lines under the eyes, at the mouth. */
  older?: boolean;
  /** Narrow eyes (a squint line), or round. */
  eyes?: 'round' | 'narrow';
  kit?: readonly ('headset' | 'glasses' | 'goggles' | 'earring')[];
  outfit: Outfit;
  /** The panel colour (a ramp: tone 0 the panel, the brightest the brackets). */
  panel: Ramp;
}

// --- geometry ------------------------------------------------------------------------------------------------
const CX = 32;
const CY = 30;
const RX = 13;
const RY = 15;
const EYE_Y = CY + 2;
const L = (() => {
  const v = [-0.38, -0.42, 0.82];
  const n = Math.hypot(v[0]!, v[1]!, v[2]!);
  return v.map((c) => c / n) as [number, number, number];
})();

/** Half-width of the head at row y (pixel centre), or -1 above or below it. */
function headHalf(y: number, jaw: Jaw): number {
  const dy = (y + 0.5 - CY) / RY;
  if (dy < -1 || dy > 1) return -1;
  const round = Math.sqrt(Math.max(0, 1 - dy * dy));
  if (dy < 0.25) return RX * round;
  const t = (dy - 0.25) / 0.75;
  const k =
    jaw === 'square'
      ? Math.min(round, 0.97 - 0.35 * t * t)
      : jaw === 'pointed'
        ? Math.min(round, 0.97 - 0.62 * t)
        : Math.min(round, 0.97 - 0.48 * t * t - 0.1 * t);
  return RX * Math.max(0.2, k);
}

function inHead(x: number, y: number, jaw: Jaw): boolean {
  const h = headHalf(y, jaw);
  return h > 0 && Math.abs(x + 0.5 - CX) <= h;
}

/** Lambert term of an ellipsoid centred (cx, cy) with radii (rx, ry) at pixel (x, y). */
function lit(x: number, y: number, cx: number, cy: number, rx: number, ry: number): number {
  const nx = (x + 0.5 - cx) / rx;
  const ny = (y + 0.5 - cy) / ry;
  const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny));
  const n = Math.hypot(nx, ny, nz);
  return (nx * L[0] + ny * L[1] + nz * L[2]) / n;
}

/** Cel bands for a 4-tone ramp (skin, hair). */
function band4(d: number): number {
  return d > 0.93 ? 3 : d > 0.6 ? 2 : d > 0.2 ? 1 : 0;
}

// --- materials -----------------------------------------------------------------------------------------------
// Portrait sketches use symbols for their own materials, mapped per spec:
//   @ skin   % hair   ^ hair (dark strands)   ~ lips   1 eye white   0 iris   ! brow / lash (hair's darkest)
//   = outfit main   : outfit second   ; outfit third (trim, accent)   & kit metal   * kit glow   $ visor
function legendFor(f: FaceSpec): Legend {
  const o = f.outfit;
  const [main, second, third] =
    o.kind === 'carrier'
      ? [o.plate, o.under, o.band]
      : o.kind === 'jacket'
        ? [o.cloth, o.shirt, o.trim]
        : o.kind === 'labcoat'
          ? [o.coat, o.sweater, o.sweater]
          : o.kind === 'bomber'
            ? [o.leather, o.tee, o.collar]
            : o.kind === 'coat'
              ? [o.cloth, o.scarf, o.trim]
              : o.kind === 'parka'
                ? [o.shell, o.lining, o.mask]
                : o.kind === 'harness'
                  ? [o.shirt, o.webbing, o.tools]
                  : o.kind === 'cinder'
                    ? [o.plate, o.suit, o.glow]
                    : [o.plate, o.suit, o.accent];
  return {
    '@': f.skin,
    '%': f.hairRamp,
    '^': f.hairRamp[0] as number,
    '-': f.skin[f.skin.length - 3] as number,
    '!': f.hairRamp[0] as number,
    '~': f.skin === SKIN_DEEP ? (WOOD[1] as number) : (WOOD[2] as number),
    '1': IVORY[4] as number,
    '0': f.iris,
    '=': main,
    ':': second,
    ';': third,
    '&': GUN,
    '*': VISOR[3] as number,
    $: o.kind === 'armor' ? o.visor : VISOR,
  };
}

// --- the panel -----------------------------------------------------------------------------------------------
function panel(p: Ramp, glow: boolean): PixelBuffer {
  const b = new PixelBuffer(PORTRAIT_PX.w, PORTRAIT_PX.h);
  const deep = SPACE[1] as number;
  const mid = HULL[1] as number;
  b.rect(0, 0, b.w, b.h, deep);
  // scan lines: every third row a step lighter
  for (let y = 1; y < b.h; y += 3) b.hline(0, b.w - 1, y, mid);
  // a halo behind the head in the speaker's darkest tone (two hard rings, no gradient)
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const d = Math.hypot((x + 0.5 - CX) / 1.0, (y + 0.5 - (CY - 1)) / 1.08);
      if (d < 23 && glow && y % 3 === 1) b.set(x, y, p[0] as number);
    }
  // corner brackets in the speaker's colour
  const c = p[p.length - 2] as number;
  const k = 6;
  for (const [x, y, sx, sy] of [
    [1, 1, 1, 1],
    [b.w - 2, 1, -1, 1],
    [1, b.h - 2, 1, -1],
    [b.w - 2, b.h - 2, -1, -1],
  ] as const) {
    b.hline(x, x + sx * (k - 1), y, c);
    b.vline(x, y, y + sy * (k - 1), c);
  }
  return b;
}

// --- the bust ------------------------------------------------------------------------------------------------
/** Half-width of the shoulders at row y. */
function torsoHalf(y: number): number {
  if (y < 51) return -1;
  const t = y - 51;
  return Math.min(30, 10 + t * 3.4 - Math.max(0, t - 3) * 2.3);
}

function body(sk: Sketch, f: FaceSpec): void {
  const o = f.outfit;
  // neck
  for (let y = CY + 9; y < 57; y++) for (let x = CX - 5; x < CX + 5; x++) sk.set(x, y, '@');
  for (let y = 52; y < PORTRAIT_PX.h; y++) {
    const h = torsoHalf(y);
    for (let x = Math.floor(CX - h); x < Math.ceil(CX + h); x++) sk.set(x, y, '=');
  }
  const open = (top: number, w0: number, grow: number, ch: string) => {
    for (let y = top; y < PORTRAIT_PX.h; y++) {
      const w = w0 + Math.floor((y - top) * grow);
      for (let x = CX - w; x < CX + w; x++) sk.set(x, y, ch);
    }
  };
  if (o.kind === 'jacket') {
    // a cream shirt collar in a V, gold trim along the lapels and shoulder boards
    open(53, 3, 0.45, ':');
    for (let y = 53; y < PORTRAIT_PX.h; y++) {
      const w = 3 + Math.floor((y - 53) * 0.45);
      sk.set(CX - w - 1, y, ';').set(CX + w, y, ';');
    }
    for (const s of [-1, 1])
      for (let i = 0; i < 7; i++) sk.set(CX + s * (17 + i), 58 + Math.floor(i / 3), ';');
    sk.set(CX - 1, 65, '&')
      .set(CX, 65, '&')
      .set(CX - 1, 70, '&')
      .set(CX, 70, '&');
  } else if (o.kind === 'labcoat') {
    open(53, 4, 0.5, ':');
    // the coat's lapels: a dark seam, then the coat
    for (let y = 53; y < PORTRAIT_PX.h; y++) {
      const w = 4 + Math.floor((y - 53) * 0.5);
      sk.set(CX - w - 1, y, '#').set(CX + w, y, '#');
    }
    // a lanyard card
    sk.rect(CX + 9, 65, 4, 5, '1')
      .set(CX + 10, 66, '0')
      .set(CX + 11, 66, '0');
  } else if (o.kind === 'bomber') {
    open(54, 3, 0.35, ':');
    // the fleece collar
    for (let x = CX - 13; x < CX + 13; x++) {
      const d = Math.abs(x + 0.5 - CX);
      if (d > 4) for (let y = 52; y < 56 + Math.floor((d - 4) / 4); y++) sk.set(x, y, ';');
    }
    sk.line(CX - 3, 59, CX - 3, PORTRAIT_PX.h - 1, '&');
  } else if (o.kind === 'carrier') {
    // olive tee at the neck, then the plate carrier with straps, a blue band on the left arm
    open(53, 4, 0.0, ':');
    for (let y = 56; y < PORTRAIT_PX.h; y++)
      for (let x = CX - 12; x < CX + 12; x++) sk.set(x, y, '=');
    for (const s of [-1, 1])
      for (let y = 52; y < 57; y++)
        for (let i = 7; i < 11; i++) sk.set(CX + s * i - (s < 0 ? 1 : 0), y, '=');
    sk.rect(CX - 10, 63, 5, 4, '&').rect(CX + 5, 63, 5, 4, '&');
    for (let y = 63; y < PORTRAIT_PX.h; y++)
      sk.set(CX - 27 + Math.floor((y - 63) / 3), y, ';').set(
        CX - 26 + Math.floor((y - 63) / 3),
        y,
        ';',
      );
  } else if (o.kind === 'coat') {
    open(53, 4, 0.2, ':');
    // the scarf wound twice, its end down the front
    for (let y = 50; y < 58; y++)
      for (let x = CX - 9; x < CX + 9; x++)
        if (y > 51 + Math.abs(x + 0.5 - CX) * 0.2) sk.set(x, y, ':');
    sk.line(CX - 8, 54, CX + 7, 56, '#');
    sk.rect(CX + 1, 58, 5, 9, ':');
    // the collar standing up on both sides, edged in the trim
    for (const s of [-1, 1])
      for (let y = 45; y < 62; y++) {
        const x0 = CX + s * (10 + Math.max(0, 50 - y) * 0.3);
        for (let i = 0; i < 7; i++) sk.set(Math.floor(x0 + s * i), y + Math.floor(i / 2), '=');
        sk.set(Math.floor(x0), y, ';');
      }
    // rank tabs and the double row of buttons
    for (const s of [-1, 1]) {
      sk.rect(CX + s * 19 - 2, 60, 5, 2, ';');
      sk.set(CX + s * 8, 65, ';').set(CX + s * 8, 70, ';');
    }
  } else if (o.kind === 'parka') {
    open(54, 4, 0.3, ':');
    // the hood, a thick roll behind the neck and over the shoulders, fleece inside
    for (let x = CX - 20; x < CX + 20; x++) {
      const d = Math.abs(x + 0.5 - CX);
      if (d < 7) continue;
      const top = 45 + Math.floor(((d - 7) / 13) ** 2 * 10);
      for (let y = top; y < 60 - Math.floor(d / 6); y++)
        sk.set(x, y, d < 11 || y < top + 2 ? ':' : '=');
    }
    // storm flap and zip
    sk.line(CX - 6, 60, CX - 6, PORTRAIT_PX.h - 1, '#');
    // the respirator on its straps: two filters and a grille
    sk.line(CX - 11, 56, CX - 6, 62, '#').line(CX + 10, 56, CX + 5, 62, '#');
    sk.disc(CX - 0.5, 63.5, 5, ';');
    sk.disc(CX - 7, 66, 3, '&').disc(CX + 6, 66, 3, '&');
    sk.set(CX - 8, 65, '1').set(CX + 5, 65, '1');
    for (const y of [62, 64, 66]) sk.rect(CX - 3, y, 5, 1, '#');
  } else if (o.kind === 'harness') {
    // an open collar, the webbing in a wide V with a cross strap and a buckle
    open(53, 4, 0.15, '@');
    for (const s of [-1, 1])
      for (let y = 53; y < PORTRAIT_PX.h; y++)
        for (let i = 0; i < 5; i++)
          sk.set(CX + s * Math.floor(17 - (y - 53) * 0.35 + i) - (s < 0 ? 1 : 0), y, ':');
    sk.rect(CX - 12, 64, 24, 3, ':');
    sk.rect(CX - 3, 63, 6, 5, '&').rect(CX - 1, 64, 2, 3, ';');
    // tools in the straps: a spanner's jaw, a driver's grip
    sk.rect(CX - 18, 60, 2, 9, '&')
      .set(CX - 19, 59, '&')
      .set(CX - 16, 59, '&');
    sk.rect(CX + 16, 58, 3, 6, ';').rect(CX + 17, 64, 1, 5, '&');
  } else if (o.kind === 'cinder') {
    // the drop suit's ring collar, its seal lit
    for (let y = 50; y < 57; y++)
      for (let x = CX - 13; x < CX + 13; x++) {
        const d = Math.abs(x + 0.5 - CX);
        if (y > 55 - Math.sqrt(Math.max(0, 169 - d * d)) * 0.45) sk.set(x, y, ':');
      }
    for (let x = CX - 10; x < CX + 10; x++) sk.set(x, 56, x % 3 ? ';' : '#');
    // the breastplate, split by a spine, an ember line down each side
    for (let y = 58; y < PORTRAIT_PX.h; y++)
      for (let x = CX - 14; x < CX + 14; x++) sk.set(x, y, '=');
    sk.line(CX - 13, 58, CX - 5, 64, '#').line(CX + 12, 58, CX + 4, 64, '#');
    sk.rect(CX - 1, 60, 2, 12, '#');
    for (const s of [-1, 1]) sk.line(CX + s * 8, 66, CX + s * 8, 71, ';');
    // ablative pauldrons: two stacked plates a side, scorched at the edge, a fin standing off each
    for (const s of [-1, 1]) {
      for (let y = 49; y < 68; y++)
        for (let x = 0; x < PORTRAIT_PX.w; x++) {
          const dx = (x + 0.5 - (CX + s * 23)) * s;
          const dy = y + 0.5 - 59;
          if ((dx / 9) ** 2 + (dy / 8) ** 2 <= 1 && dy < 6)
            sk.set(x, y, dy > 0 && dy < 1 ? '#' : '=');
        }
      sk.line(CX + s * 25, 43, CX + s * 20, 52, '&').line(CX + s * 26, 43, CX + s * 22, 52, '&');
      sk.line(CX + s * 17, 62, CX + s * 28, 62, ';');
    }
  } else {
    // armour: suit collar, a chest plate, and pauldrons in the class accent (as the battle figure wears them: the
    // Heavy's are plate under a red band, the Scout has one)
    const cls = f.outfit.kind === 'armor' ? f.outfit.cls : undefined;
    open(52, 5, 0.0, ':');
    for (let y = 57; y < PORTRAIT_PX.h; y++) {
      const w = Math.min(13, 9 + Math.floor((y - 57) * 0.6));
      for (let x = CX - w; x < CX + w; x++) sk.set(x, y, '=');
    }
    sk.line(CX - 9, 57, CX - 1, 61, '#').line(CX + 8, 57, CX, 61, '#');
    for (const s of [-1, 1])
      for (let y = 53; y < 67; y++)
        for (let x = 0; x < 67; x++) {
          const dx = x + 0.5 - (CX + s * 22);
          const dy = y + 0.5 - 60;
          if ((dx / 8) ** 2 + (dy / 5.5) ** 2 <= 1 && dy < 4)
            sk.set(x, y, (cls === 'heavy' && dy > -3) || (cls === 'scout' && s < 0) ? '=' : ';');
        }
    // a cord of the suit at the throat
    sk.rect(CX - 1, 52, 2, 5, ':');
  }
}

/** Tone of an outfit pixel: a cylinder lit from the upper left, plus the rule's edges. */
function bodyTone(x: number, y: number, rule: number, n: number): number {
  const h = Math.max(6, torsoHalf(y));
  const nx = (x + 0.5 - CX) / (h + 2);
  let t = rule;
  if (nx > 0.45) t -= 1;
  if (nx < -0.55 && y < 63) t += 1;
  return Math.max(1, Math.min(n - 1, t));
}

// --- the head ------------------------------------------------------------------------------------------------
function head(sk: Sketch, f: FaceSpec): void {
  for (let y = CY - RY - 1; y <= CY + RY + 1; y++)
    for (let x = CX - RX - 1; x <= CX + RX + 1; x++) if (inHead(x, y, f.jaw)) sk.set(x, y, '@');
  // ears
  for (const s of [-1, 1])
    for (let y = EYE_Y - 1; y < EYE_Y + 4; y++) {
      const x = s < 0 ? CX - RX - 1 : CX + RX;
      sk.set(x, y, '@');
      if (y > EYE_Y - 1 && y < EYE_Y + 3) sk.set(x + s, y, '@');
    }
}

/** Hair mask by style: true where hair covers the head or hangs beside it. */
function hairAt(x: number, y: number, f: FaceSpec): boolean {
  const dx = x + 0.5 - CX;
  const dy = y + 0.5 - CY;
  const shell = (dx / (RX + 1.6)) ** 2 + ((dy + 1) / (RY + 1.8)) ** 2 <= 1;
  const top = (cut: number) => shell && dy < cut;
  switch (f.hair) {
    case 'shaved':
      return false;
    case 'buzz':
      return (
        (dx / (RX + 0.7)) ** 2 + ((dy + 0.5) / (RY + 0.8)) ** 2 <= 1 &&
        dy < -7 + Math.abs(dx) * 0.25
      );
    case 'crop':
      return (
        top(-6 + Math.abs(dx) * 0.35) &&
        !(dy > -9 && Math.abs(dx) < 6 && dy > -8 + Math.abs(dx) * 0.2)
      );
    case 'mohawk':
      return shell && Math.abs(dx) < 3.2 && dy < -4;
    case 'swept': {
      // a side part swept to the viewer's right, short at the sides
      if (!shell) return false;
      const fringe = -7 + (dx + RX) * 0.12;
      return dy < fringe || (Math.abs(dx) > RX - 1.5 && dy < -2);
    }
    case 'bun':
      return (
        (shell && dy < -6 + Math.abs(dx) * 0.15) ||
        (Math.abs(dx) > RX - 1.2 && dy < 0 && shell) ||
        Math.hypot(dx - 1, dy + RY + 1.5) < 4.2
      );
    case 'bob': {
      const side = Math.abs(dx) > RX - 3.5 && dy < 9 && Math.abs(dx) < RX + 2.6;
      return (shell && dy < -6) || (side && (shell || (dy > -2 && Math.abs(dx) < RX + 2.6)));
    }
    case 'curly': {
      const r = RY + 3.2 + 1.2 * Math.sin(Math.atan2(dy, dx) * 9);
      return (
        Math.hypot(dx, (dy + 2) * 1.05) < r &&
        dy < -4 + Math.abs(dx) * 0.2 + (Math.abs(dx) > RX - 1 ? 7 : 0)
      );
    }
    case 'braid': {
      // hair drawn back tight, the braid falls over the viewer's left shoulder
      const back = shell && (dy < -5 + Math.abs(dx) * 0.18 || (Math.abs(dx) > RX - 1 && dy < 2));
      const bx = CX - RX - 1.5 + Math.max(0, dy - 4) * 0.16;
      const braid =
        dy > -2 && dy < 33 && Math.abs(x + 0.5 - bx) < 2.6 - (Math.floor(dy) % 4 === 0 ? 0.8 : 0);
      return back || braid;
    }
    case 'long': {
      const side = Math.abs(dx) > RX - 3 && Math.abs(dx) < RX + 3 && dy < 20 && dy > -RY;
      return (shell && dy < -6 + Math.abs(dx) * 0.1) || side;
    }
  }
}

function hair(sk: Sketch, f: FaceSpec, front: boolean): void {
  for (let y = 0; y < PORTRAIT_PX.h; y++)
    for (let x = 0; x < PORTRAIT_PX.w; x++) {
      if (!hairAt(x, y, f)) continue;
      const onFace = sk.get(x, y) === '@';
      // hair behind the head is drawn first; the front pass only covers skin
      if (front ? onFace : !onFace && sk.get(x, y) !== '=') sk.set(x, y, '%');
    }
}

/** Face features for an expression. */
function features(sk: Sketch, f: FaceSpec, e: Expression): void {
  const ey = EYE_Y;
  const narrow = f.eyes === 'narrow';
  const thick = f.brows !== 'thin';
  // eyes: viewer's left eye at x 25..27, right at 36..38
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? CX - 8 : CX + 5;
    const inner = s < 0 ? x0 + 2 : x0;
    const outer = s < 0 ? x0 : x0 + 2;
    if (e === 'warm') {
      // smiling eyes: a closed upward arc
      sk.set(outer, ey, '!')
        .set(x0 + 1, ey - 1, '!')
        .set(inner, ey, '!');
      sk.set(x0 + 1, ey, '0');
    } else {
      sk.set(x0, ey - 1, '!')
        .set(x0 + 1, ey - 1, '!')
        .set(x0 + 2, ey - 1, '!');
      if (!narrow || e === 'grave') sk.set(outer, ey, '1');
      sk.set(inner, ey, '0').set(x0 + 1, ey, '0');
      if (narrow) sk.set(outer, ey, '1');
      if (e === 'grave') sk.set(x0 + 1, ey + 1, '#');
    }
    // brows: a 4 px bar two rows over the eye, tilted by expression
    const bx0 = s < 0 ? CX - 9 : CX + 5;
    for (let i = 0; i < 4; i++) {
      const tInner = s < 0 ? i / 3 : 1 - i / 3; // 1 at the inner end
      let dy = 0;
      if (e === 'stern') dy = Math.round(tInner * 1.4);
      if (e === 'grave') dy = -Math.round(tInner * 1.4);
      if (e === 'warm') dy = i === 1 || i === 2 ? -1 : 0;
      const y = ey - 3 + dy - (e === 'warm' ? 1 : 0);
      sk.set(bx0 + i, y, '!');
      if (thick && i > 0 && i < 3) sk.set(bx0 + i, y - 1, '%');
    }
  }
  // nose: a shadow under and right of the bridge
  sk.set(CX, ey + 5, '#')
    .set(CX + 1, ey + 5, '#')
    .set(CX + 1, ey + 4, '-');
  // mouth
  const my = ey + 9;
  if (e === 'warm') {
    sk.set(CX - 3, my - 1, '#').set(CX + 2, my - 1, '#');
    for (let x = CX - 2; x < CX + 2; x++) sk.set(x, my, '#');
  } else if (e === 'grave') {
    for (let x = CX - 2; x < CX + 2; x++) sk.set(x, my, '#');
    sk.set(CX - 3, my + 1, '#').set(CX + 2, my + 1, '#');
  } else if (e === 'stern') {
    for (let x = CX - 3; x < CX + 3; x++) sk.set(x, my, '#');
  } else {
    for (let x = CX - 2; x < CX + 2; x++) sk.set(x, my, '#');
  }
  sk.set(CX - 1, my + 1, '~').set(CX, my + 1, '~');
  if (f.older)
    sk.set(CX - 6, ey + 2, '~')
      .set(CX + 5, ey + 2, '~')
      .set(CX - 4, my - 1, '~')
      .set(CX + 3, my - 1, '~');
  if (f.freckles)
    for (const [x, y] of [
      [-5, 3],
      [-4, 4],
      [-6, 4],
      [4, 3],
      [5, 4],
      [3, 4],
    ] as const)
      sk.set(CX + x, ey + y, '~');
  if (f.scar === 'brow') sk.line(CX - 7, ey - 5, CX - 5, ey + 2, '~').set(CX - 6, ey - 1, '~');
  if (f.scar === 'cheek') sk.line(CX + 6, ey + 2, CX + 4, ey + 7, '~');
  if (f.scar === 'nose') sk.line(CX - 3, ey + 2, CX + 3, ey + 4, '~');
  const fh = f.facialHair ?? 'none';
  if (fh === 'stubble' || fh === 'beard')
    for (let y = ey + 5; y <= CY + RY; y++)
      for (let x = CX - RX; x <= CX + RX; x++) {
        if (sk.get(x, y) !== '@') continue;
        const jaw = y > my - 3 || Math.abs(x + 0.5 - CX) > RX - 3;
        if (!jaw) continue;
        if (fh === 'beard') sk.set(x, y, '%');
        else sk.set(x, y, '-');
      }
  if (fh === 'moustache' || fh === 'beard')
    for (let x = CX - 3; x < CX + 3; x++) sk.set(x, my - 1, '%');
  if (fh === 'beard') for (let x = CX - 2; x < CX + 2; x++) sk.set(x, my, '#');
}

function kit(sk: Sketch, f: FaceSpec): void {
  const ey = EYE_Y;
  for (const k of f.kit ?? []) {
    if (k === 'glasses') {
      for (const x0 of [CX - 8, CX + 3]) {
        sk.rect(x0, ey - 1, 5, 1, '#').rect(x0, ey + 2, 5, 1, '#');
        sk.set(x0, ey, '#')
          .set(x0, ey + 1, '#')
          .set(x0 + 4, ey, '#')
          .set(x0 + 4, ey + 1, '#');
        if (sk.get(x0 + 3, ey + 1) === '@') sk.set(x0 + 3, ey + 1, '1');
      }
      sk.set(CX - 3, ey, '#')
        .set(CX - 2, ey, '#')
        .set(CX - 1, ey, '#')
        .set(CX + 1, ey, '#')
        .set(CX + 2, ey, '#');
    }
    if (k === 'goggles') {
      for (let x = CX - RX; x <= CX + RX; x++)
        if (sk.get(x, ey - 11) !== '.') sk.set(x, ey - 11, '&').set(x, ey - 10, '&');
      for (const cx of [CX - 4.5, CX + 4.5]) {
        sk.disc(cx, ey - 11.5, 2.6, '&');
        sk.disc(cx, ey - 11.5, 1.5, '$');
        sk.set(Math.floor(cx) - 1, ey - 13, '*');
      }
    }
    if (k === 'headset') {
      // a band over the crown, cups over both ears, a boom to the mouth on the viewer's right
      for (let x = CX - RX; x <= CX + RX; x++) {
        const dx = (x + 0.5 - CX) / (RX + 1);
        const y = Math.round(CY - (RY + 1) * Math.sqrt(Math.max(0, 1 - dx * dx)) * 0.92) + 1;
        sk.set(x, y, '&');
      }
      for (const s of [-1, 1]) {
        const x0 = s < 0 ? CX - RX - 3 : CX + RX - 1;
        sk.rect(x0, ey - 2, 4, 6, '&');
        sk.set(x0 + 1, ey - 1, '#');
      }
      sk.line(CX + RX - 2, ey + 4, CX + 4, ey + 8, '&').set(CX + 3, ey + 8, '*');
    }
    if (k === 'earring') sk.set(CX + RX + 1, ey + 4, ';');
  }
}

// --- helmets (soldiers, helmet on) ----------------------------------------------------------------------------
function helmet(sk: Sketch, cls: string): void {
  const ey = EYE_Y;
  const shellR = cls === 'scout' ? { rx: RX + 1, ry: RY + 2 } : { rx: RX + 2.5, ry: RY + 2 };
  for (let y = 0; y < 53; y++)
    for (let x = 0; x < 64; x++) {
      const dx = x + 0.5 - CX;
      const dy = y + 0.5 - (CY + (cls === 'scout' ? -1 : 0));
      if ((dx / shellR.rx) ** 2 + (dy / shellR.ry) ** 2 > 1) continue;
      const cheek = cls === 'medic' ? 9 : cls === 'heavy' ? 11 : 7;
      if (dy > cheek && Math.abs(dx) < 7) continue;
      sk.set(x, y, '=');
    }
  // the visor band across the eyes, shaped per class
  const vy = ey - 2;
  if (cls === 'heavy') {
    sk.rect(CX - 9, vy + 1, 18, 2, '$');
    sk.rect(CX - 1, vy + 3, 2, 6, '$');
  } else if (cls === 'scout') {
    for (let i = 0; i < 9; i++) {
      sk.set(CX - 9 + i, vy + Math.floor(i / 2), '$').set(CX + 8 - i, vy + Math.floor(i / 2), '$');
      sk.set(CX - 9 + i, vy + 1 + Math.floor(i / 2), '$').set(
        CX + 8 - i,
        vy + 1 + Math.floor(i / 2),
        '$',
      );
    }
  } else if (cls === 'marksman') {
    sk.disc(CX - 4.5, vy + 2, 2.6, '&').disc(CX + 4.5, vy + 2, 2.6, '&');
    sk.disc(CX - 4.5, vy + 2, 1.6, '$').disc(CX + 4.5, vy + 2, 1.6, '$');
    sk.rect(CX - 3, vy + 7, 6, 4, '&');
    // the brim
    for (let y = 0; y < 3; y++)
      for (let x = CX - RX - 3 - y * 2; x < CX + RX + 3 + y * 2; x++)
        sk.set(x, CY - 10 + y, y === 2 ? '#' : y ? '=' : ';');
  } else if (cls === 'medic') {
    sk.rect(CX - 8, vy - 1, 16, 8, '$');
    sk.rect(CX - 1, CY - 12, 2, 5, ';').rect(CX - 2.5 + 0.5, CY - 11, 5, 2, ';');
  } else if (cls === 'engineer') {
    sk.rect(CX - 10, vy + 1, 20, 3, '$');
    sk.disc(CX + 6, vy + 2.5, 2, '&');
    sk.set(CX + 6, vy + 2, '*');
    sk.rect(CX - 3, CY - 14, 4, 2, '*');
  } else {
    // rifleman: a faceted helmet, a wide T visor and a crest in the accent
    sk.rect(CX - 9, vy, 18, 3, '$');
    sk.rect(CX - 2, vy + 3, 4, 3, '$');
    for (let y = CY - RY - 1; y < CY - 5; y++) sk.set(CX, y, ';').set(CX - 1, y, ';');
  }
  // a seam across the brow
  for (let x = CX - RX; x < CX + RX; x++) if (sk.get(x, vy - 2) === '=') sk.set(x, vy - 2, '#');
}

// --- assembly ------------------------------------------------------------------------------------------------
export function portrait(f: FaceSpec, e: Expression): PixelBuffer {
  const sk = new Sketch(PORTRAIT_PX.w, PORTRAIT_PX.h);
  const helmetOn = f.outfit.kind === 'armor' && f.outfit.helmet;
  if (!helmetOn) hair(sk, f, false);
  body(sk, f);
  head(sk, f);
  if (helmetOn && f.outfit.kind === 'armor') {
    // only the lower face shows under the helmet: mouth and chin
    features(sk, { ...f, facialHair: f.facialHair }, e === 'warm' ? 'warm' : e);
    helmet(sk, f.outfit.cls);
  } else {
    hair(sk, f, true);
    features(sk, f, e);
    kit(sk, f);
  }
  const legend = legendFor(f);
  const fig = ink(sk, {
    base: 'mid',
    legend,
    outline: false,
    tone: (x, y, ch, rule, n) => {
      if (ch === '@') {
        // a face is lit nearly frontally: one base tone, a highlight on the lit forehead and cheekbone, the far
        // cheek and the jaw's underside in shadow (no light/dark split across the middle of the face)
        const hw = Math.max(1, headHalf(y, f.jaw));
        const nx = (x + 0.5 - CX) / hw;
        let t = 2;
        if (nx > 0.62 || y >= CY + RY - 2) t = 1;
        else if (y > EYE_Y + 6 && nx > 0.3) t = 1;
        if (nx < -0.15 && nx > -0.8 && y < EYE_Y - 4 && y > CY - RY + 2) t = 3;
        if (nx < -0.35 && nx > -0.75 && y >= EYE_Y + 2 && y <= EYE_Y + 3) t = 3;
        if (x === CX - 1 && y >= EYE_Y + 1 && y <= EYE_Y + 3) t = 3; // the bridge of the nose
        if (!inHead(x, y, f.jaw) && Math.abs(x + 0.5 - CX) > RX - 0.5) t = nx > 0 ? 1 : 2; // ears
        if (sk.get(x, y - 1) === '%' || sk.get(x, y - 1) === '=') t = Math.max(0, t - 1);
        if (x >= CX - 5 && x < CX + 5 && y >= CY + 9 && !inHead(x, y, f.jaw))
          t = y < CY + 17 ? 0 : 1; // the neck
        return Math.min(n - 1, t + n - 4);
      }
      if (ch === '%') {
        const t = band4(lit(x, y, CX, CY - 2, RX + 3, RY + 4) + 0.13 * Math.sin(x * 1.7 + y * 0.6));
        return Math.max(1, Math.min(n - 1, t + n - 4));
      }
      if (ch === '=' && helmetOn && y < 53) {
        const t = Math.round(lit(x, y, CX, CY, RX + 3, RY + 2) * (n - 1.2) + 0.6);
        return Math.max(1, Math.min(n - 1, t));
      }
      if (ch === '=' || ch === ':' || ch === ';') return bodyTone(x, y, rule, n);
      return rule;
    },
  });
  outline(fig, OUTLINE);
  const out = panel(f.panel, true);
  out.blit(fig, 0, 0);
  return out;
}

// --- the cast ------------------------------------------------------------------------------------------------
export type CastId = 'wren' | 'hale' | 'okafor_reyes' | 'takeda' | 'moreau';
export const CAST: readonly CastId[] = ['wren', 'hale', 'okafor_reyes', 'takeda', 'moreau'];

export const CAST_FACES: Readonly<Record<Exclude<CastId, 'wren'>, FaceSpec>> = {
  hale: {
    skin: SOIL,
    hair: 'buzz',
    hairRamp: DUSTER,
    jaw: 'square',
    iris: GREEN[1] as number,
    brows: 'thick',
    eyes: 'narrow',
    scar: 'brow',
    kit: ['headset'],
    outfit: { kind: 'carrier', plate: OLIVE_PLATE, under: OLIVE, band: ACCENT },
    panel: ACCENT,
  },
  okafor_reyes: {
    skin: SKIN_DEEP,
    hair: 'braid',
    hairRamp: ROCK,
    jaw: 'soft',
    iris: SUIT[0] as number,
    brows: 'thin',
    eyes: 'narrow',
    older: true,
    kit: ['earring'],
    outfit: { kind: 'jacket', cloth: FABRIC, trim: GOLD, shirt: IVORY },
    panel: GOLD,
  },
  takeda: {
    skin: SKIN,
    hair: 'bob',
    hairRamp: SUIT,
    jaw: 'pointed',
    iris: DUSTER[1] as number,
    brows: 'thin',
    kit: ['glasses'],
    outfit: { kind: 'labcoat', coat: IVORY, sweater: TEAL },
    panel: GREEN,
  },
  moreau: {
    skin: SKIN_LIGHT,
    hair: 'curly',
    hairRamp: RUST,
    jaw: 'soft',
    iris: ACCENT[2] as number,
    brows: 'thick',
    facialHair: 'stubble',
    freckles: true,
    kit: ['goggles'],
    outfit: { kind: 'bomber', leather: DUSTER, collar: IVORY, tee: CHARCOAL },
    panel: ORANGE,
  },
};

/** Act II's looks (M4g): the same faces, dressed for the frontier. Act I keeps `CAST_FACES`. */
export const CAST_FACES_ACT_TWO: Readonly<Record<Exclude<CastId, 'wren'>, FaceSpec>> = {
  // Hale, the first Cinder: out of the headset, into the drop suit; the fall left him another scar
  hale: {
    ...CAST_FACES.hale,
    kit: [],
    facialHair: 'stubble',
    outfit: { kind: 'cinder', plate: CHARCOAL, suit: GUN, glow: EMBER },
    panel: ORANGE,
  },
  okafor_reyes: {
    ...CAST_FACES.okafor_reyes,
    outfit: { kind: 'coat', cloth: FABRIC, scarf: RED, trim: GOLD },
  },
  takeda: {
    ...CAST_FACES.takeda,
    hair: 'bun',
    outfit: { kind: 'parka', shell: IVORY, lining: KHAKI, mask: TEAL },
  },
  moreau: {
    ...CAST_FACES.moreau,
    facialHair: 'beard',
    outfit: { kind: 'harness', shirt: CHARCOAL, webbing: DUSTER, tools: ORANGE },
  },
};

/**
 * Wren in Act II: the same lens, and round it what she now listens to, the sweep's arc in the Pale's bile (a longer
 * one when she is stern, only a trace when she is grave).
 */
function wrenActTwo(e: Expression): PixelBuffer {
  const b = wrenPortrait(e);
  const span = e === 'stern' ? 1.15 : e === 'grave' ? 0.4 : e === 'warm' ? 0.55 : 0.8;
  for (let i = 0; i < 2; i++)
    for (let y = 0; y < b.h; y++)
      for (let x = 0; x < b.w; x++) {
        const d = Math.hypot(x + 0.5 - CX, y + 0.5 - (CY + 1));
        const a = Math.atan2(y + 0.5 - (CY + 1), x + 0.5 - CX) + Math.PI / 4;
        if (Math.abs(d - (25 + i * 3)) > 0.6 || Math.abs(a) > span - i * 0.2) continue;
        b.set(x, y, BILE[i ? 2 : 4] ?? (BILE[BILE.length - 1] as number));
      }
  return b;
}

/** Wren: a lens in nested rings over a voice trace; her expressions are states of the rings. */
export function wrenPortrait(e: Expression): PixelBuffer {
  const ramp = e === 'stern' ? AMBER : VISOR;
  const b = panel(e === 'stern' ? AMBER : VISOR, e !== 'grave');
  const cx = CX;
  const cy = CY + 1;
  const hi = ramp[ramp.length - 1] as number;
  const mid = ramp[Math.max(1, ramp.length - 3)] as number;
  const lo = ramp[1] as number;
  const rings: [number, number, number][] =
    e === 'warm'
      ? [
          [21, mid, 7],
          [16, hi, 5],
          [11, mid, 3],
          [7, hi, 0],
        ]
      : e === 'grave'
        ? [
            [16, lo, 3],
            [11, lo, 2],
            [7, mid, 1],
          ]
        : [
            [19, mid, 5],
            [14, hi, 4],
            [9, mid, 2],
          ];
  rings.forEach(([r, c, gaps], i) => {
    for (let y = 0; y < b.h; y++)
      for (let x = 0; x < b.w; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (Math.abs(d - r) > 0.55) continue;
        const a = (Math.atan2(y + 0.5 - cy, x + 0.5 - cx) / (Math.PI * 2) + 1 + i * 0.13) % 1;
        if (gaps && Math.floor(a * gaps * 2) % 2 === 1 && (a * gaps * 2) % 1 < 0.35) continue;
        b.set(x, y, c);
      }
  });
  // the lens: a bright core with a hard glint
  const core = e === 'grave' ? 2 : e === 'warm' ? 4.5 : 3.5;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d < core + 1.2) b.set(x, y, mid);
      if (d < core) b.set(x, y, hi);
    }
  b.set(cx - 2, cy - 2, IVORY[5] as number);
  // the voice trace along the bottom
  const ty = 62;
  for (let x = 8; x < 56; x++) {
    const amp = e === 'stern' ? 3 : e === 'warm' ? 2 : e === 'grave' ? 0 : 1;
    const y =
      ty +
      Math.round(Math.sin(x * (e === 'stern' ? 1.3 : 0.6)) * amp * (1 - Math.abs(x - 32) / 26));
    b.set(x, y, e === 'stern' ? (ALERT[1] as number) : mid);
  }
  return b;
}

export function castPortrait(who: CastId, e: Expression, act: 1 | 2 = 1): PixelBuffer {
  if (who === 'wren') return act === 2 ? wrenActTwo(e) : wrenPortrait(e);
  return portrait((act === 2 ? CAST_FACES_ACT_TWO : CAST_FACES)[who], e);
}

// --- soldiers ------------------------------------------------------------------------------------------------
/** The P1 class kits: plates, accent, visor (bible: the class table). */
export const CLASS_KIT: Readonly<Record<string, { plate: Ramp; accent: Ramp; visor: Ramp }>> = {
  rifleman: { plate: ARMOR, accent: ACCENT, visor: VISOR },
  marksman: { plate: ARMOR, accent: DUSTER, visor: VISOR },
  heavy: { plate: OLIVE_PLATE, accent: RED, visor: RED },
  engineer: { plate: KHAKI, accent: ORANGE, visor: ORANGE },
  medic: { plate: IVORY, accent: GREEN, visor: GREEN },
  scout: { plate: CHARCOAL, accent: GOLD, visor: GOLD },
};

const SKINS: readonly Ramp[] = [SKIN_LIGHT, SKIN, SOIL, SKIN_DEEP];
const HAIRS: readonly Ramp[] = [SUIT, DUSTER, RUST, GOLD, ROCK, POUCH];
const STYLES: readonly HairStyle[] = [
  'buzz',
  'crop',
  'shaved',
  'bun',
  'swept',
  'mohawk',
  'curly',
  'long',
  'bob',
];
const IRIS: readonly number[] = [
  SUIT[0] as number,
  DUSTER[1] as number,
  ACCENT[2] as number,
  GREEN[1] as number,
  ROCK[2] as number,
];

/** A stable hash of a string (FNV-1a). */
export function seedOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193) >>> 0;
  return h >>> 0;
}

function pick<T>(xs: readonly T[], seed: number, salt: number): T {
  const h = Math.imul(seed ^ Math.imul(salt + 1, 0x9e3779b1), 0x85ebca6b) >>> 0;
  return xs[(h >>> 8) % xs.length] as T;
}

/** A soldier's face from a seed, in a class's kit. */
export function soldierFace(seed: number, cls: string, helmet: boolean): FaceSpec {
  const k = CLASS_KIT[cls] ?? (CLASS_KIT.rifleman as { plate: Ramp; accent: Ramp; visor: Ramp });
  const hairRamp = pick(HAIRS, seed, 2);
  const style = pick(STYLES, seed, 3);
  const r = (salt: number, n: number) =>
    (Math.imul(seed ^ (salt * 0x27d4eb2d), 0x165667b1) >>> 12) % n;
  return {
    skin: pick(SKINS, seed, 1),
    hair: style,
    hairRamp: hairRamp === ROCK && r(9, 3) !== 0 ? SUIT : hairRamp,
    jaw: pick(['soft', 'square', 'pointed'] as const, seed, 4),
    iris: pick(IRIS, seed, 5),
    brows: r(6, 2) ? 'thick' : 'thin',
    eyes: r(7, 3) === 0 ? 'narrow' : 'round',
    facialHair: pick(['none', 'none', 'none', 'stubble', 'beard', 'moustache'] as const, seed, 8),
    scar: pick(['none', 'none', 'none', 'brow', 'cheek', 'nose'] as const, seed, 10),
    freckles: r(11, 6) === 0,
    outfit: {
      kind: 'armor',
      plate: k.plate,
      accent: k.accent,
      suit: SUIT,
      visor: k.visor,
      helmet,
      cls,
    },
    panel: k.accent === DUSTER ? VISOR : k.accent,
  };
}

/** A soldier's bust: stable for an id, dressed in the class kit. */
export function soldierPortrait(
  id: string,
  cls: string,
  helmet = false,
  e: Expression = 'neutral',
): PixelBuffer {
  return portrait(soldierFace(seedOf(id), cls, helmet), e);
}
