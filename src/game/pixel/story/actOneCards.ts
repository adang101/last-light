/**
 * Act I's story pictures in pixel art, on the card and ending sizes of ./actTwoCards (whose kit they use): cards are
 * 180 x 240 art px with the bottom third dark for the words, the ending 195 x 422 with a quiet sky. Each shows what its
 * card says and nothing the player cannot meet: the board's figures, the wreck of K-03, the shuttle.
 *
 *   1       First Light: the shelf in Ashfall at dawn, the shuttle coming down on it, something watching
 *   2       Eyes Out: K-03 in the canyon at night with her beacon lit, and what walks past it
 *   3       Scrap and Steel: the lander on its side in the ash, half a painted star on it, drones carrying its hold away
 *   4       The Canyon Mouth: the Sentinels in a line from wall to wall, standing still, seen from the shuttle's way home
 *   5       Hold the Landfall: every landing lamp on, and what comes up the canyon to them
 *   boss    0540: Kel-Vas at the canyon mouth with its guard, against the sun
 *   ending  Kel-Vas down, its core still lit, the squad's lamps at the far end
 *
 * DOM-free and deterministic. No picture carries words. Loaded when a story screen first needs it (src/game/story/artSource.ts).
 */
import {
  bakeFrame,
  PIXEL_UNITS,
  SCREEN_FACING_GRID,
  type PixelUnitKind,
  type UnitPose,
} from '../atlas';
import { PixelBuffer } from '../buffer';
import { kindlingCrashSite } from '../ember/kindling';
import {
  ALERT,
  AMBER,
  ARMOR,
  FLASH,
  GRASS,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  SOIL,
  SPACE,
  STAR,
  TEAL,
  VIOLET,
  VISOR,
  WARM,
  type Ramp,
} from '../palette';
import { shiftTable } from '../remap';
import { renderPrims } from '../rig';
import { Sculpt, type Finish } from '../shipbattle/sculpt';
import { unitModel } from '../units';
import {
  CARD_PX,
  ENDING_PX,
  NIGHT,
  Sheet,
  cone,
  disc,
  foot,
  hash,
  noise,
  ridge,
  sky,
  starSea,
  stars,
  tn,
} from './actTwoCards';

const card = (): Sheet => new Sheet(CARD_PX.w, CARD_PX.h);

// --- the kit ----------------------------------------------------------------------------------------------------------
/** Every colour of `src` some tones down its ramp; what glows keeps its tone. */
function shaded(src: PixelBuffer, by: number, floor = 0): PixelBuffer {
  const t = shiftTable(by, floor);
  const b = new PixelBuffer(src.w, src.h);
  for (let i = 0; i < b.px.length; i++) b.px[i] = t[src.px[i] as number] as number;
  return b;
}

/** A light from one side: the outermost lit pixel on that side of a picture takes `c`. */
function rimmed(src: PixelBuffer, dx: number, dy: number, c: number): PixelBuffer {
  const b = new PixelBuffer(src.w, src.h);
  const bare = (x: number, y: number): boolean => src.get(x, y) === 0;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const p = src.get(x, y);
      const edge = p && p !== OUTLINE && src.get(x + dx, y + dy) === OUTLINE && bare(x + dx * 2, y + dy * 2); // prettier-ignore
      b.set(x, y, edge ? c : p);
    }
  return b;
}

interface Figure {
  pose?: UnitPose;
  facing?: number;
  frame?: number;
  /** Times its battle size (constructs only: they are cast again, never stretched). */
  k?: number;
  /** Tones down. */
  dark?: number;
  rim?: readonly [dx: number, dy: number, c: number];
}
/** One of the battle's figures, its feet on (x, y), in the scene's light. */
function figure(b: PixelBuffer, kind: PixelUnitKind, x: number, y: number, o: Figure = {}): void {
  const spec = PIXEL_UNITS[kind];
  const k = o.k ?? 1;
  const pose = o.pose ?? 'idle';
  const facing = o.facing ?? 0;
  const frame = o.frame ?? 0;
  let f: PixelBuffer;
  if (k === 1) f = bakeFrame(kind, pose, facing, frame);
  else {
    const m = unitModel(spec, SCREEN_FACING_GRID[facing % 8] ?? 'SE', pose, frame);
    f = renderPrims(m.prims, {
      w: Math.ceil(spec.cell.w * k),
      h: Math.ceil(spec.cell.h * k),
      ox: Math.round(spec.anchor.x * k),
      oy: Math.round((spec.anchor.y - (pose === 'downed' ? spec.downedLift : 0)) * k),
      scale: spec.scale * k,
      decals: k > 0.8 ? m.decals : [],
      ...(spec.plate ? { plate: spec.plate } : {}),
      ...(spec.bands ? { bands: spec.bands } : {}),
    });
  }
  if (o.dark) f = shaded(f, o.dark);
  if (o.rim) f = rimmed(f, ...o.rim);
  b.blit(f, Math.round(x - spec.anchor.x * k), Math.round(y - spec.anchor.y * k));
}

/** A canyon wall: layered rock from `top(x)` down, its ledges and joints lit from the side `lit` (1: the right). */
function cliff(
  b: PixelBuffer,
  o: {
    top: (x: number) => number;
    foot: (x: number) => number;
    ramp: Ramp;
    t: number;
    rim: number;
    lit: 1 | -1;
    s: number;
    band?: number;
  },
): void {
  const h = o.band ?? 7;
  for (let x = 0; x < b.w; x++) {
    const top = Math.round(o.top(x));
    const end = Math.min(b.h - 1, Math.round(o.foot(x)));
    if (top > end) continue;
    const open = o.top(x + o.lit * 2) > top + 3;
    for (let y = top; y <= end; y++) {
      const v = y + noise(x, 27, o.s) * h * 1.3 + noise(x, 6, o.s + 1) * 1.6;
      const row = Math.floor(v / h);
      const at = v - row * h;
      const col = Math.floor(
        (x + hash(row, 1, o.s) * 40) / (5 + Math.floor(hash(row, 2, o.s) * 8)),
      );
      const block = hash(col, row, o.s + 3);
      let t = o.t + (hash(row, 3, o.s) < 0.34 ? 1 : 0) - (block < 0.3 ? 1 : 0);
      if (at < 1) t = o.t - 1;
      else if (at < 2.1 && block > 0.25) t = o.t + 1;
      if (block > 0.72 && hash(x, y, o.s) < 0.07) t -= 1;
      if (y < top + 9 && open) t += 1;
      b.set(x, y, y === top ? o.rim : y === top + 1 && open ? o.rim : tn(o.ramp, Math.max(0, t)));
    }
  }
}
/** A skyline of steps, from `y0` at the picture's edge down to `y1` at `reach` px from it. */
const steps =
  (side: 'left' | 'right', w: number, y0: number, y1: number, reach: number, s: number, n = 5) =>
  (x: number): number => {
    const d = side === 'left' ? x : w - 1 - x;
    if (d > reach) return 999;
    const u = d / reach + (noise(x, 9, s) - 0.5) * 0.1;
    const k = Math.max(0, Math.min(1, Math.floor(u * n) / (n - 1) || 0));
    return y0 + (y1 - y0) * k ** 1.25 + noise(x, 5, s + 2) * 3;
  };

/** Broken ground from `y0` down: stones that grow toward the viewer over long dashes of light. */
function floorOf(b: PixelBuffer, y0: number, y1: number, r: Ramp, t: number, s: number): void {
  for (let y = y0; y < y1; y++) {
    const z = (y - y0) / 60;
    const len = 3 + Math.floor(z * 18);
    for (let x = 0; x < b.w; x++) {
      const k = hash(Math.floor((x + y * 7) / len), y >> (z > 0.4 ? 1 : 0), s);
      b.set(x, y, tn(r, t + (k < 0.16 ? 1 : k > 0.82 ? -1 : 0)));
    }
  }
  for (let i = 0; i < 34; i++) {
    const v = hash(i, 1, s + 7);
    const y = y0 + 3 + v * v * (y1 - y0 - 3);
    const q = 0.7 + ((y - y0) / 60) * 2.6;
    const x = hash(i, 2, s + 7) * b.w;
    disc(b, x, y, q * 1.5, q, (px, py) =>
      tn(r, py < y - q * 0.2 ? t + 2 : px > x + q * 0.6 ? t - 1 : t),
    );
    for (let j = -q * 1.4; j < q * 1.6; j++) b.set(x + j, y + q, tn(r, t - 1));
  }
}

/** Rows of light lying on the ground round (x, y), broken at the edge. */
const pool = (b: PixelBuffer, x: number, y: number, rx: number, ry: number, inner: number, outer: number): void => // prettier-ignore
  disc(b, x, y, rx, ry, (px, py, k) => (k < 0.5 ? inner : k < 0.78 ? ((px + py) % 2 ? outer : inner) : (px + 2 * (py % 2)) % 4 ? null : outer)); // prettier-ignore

/** The Ember's shuttle from the side, nose right, skids down: gunmetal, the orange band, the cyan glass. */
function shuttle(): PixelBuffer {
  const s = new Sculpt(92, 46);
  const G: Finish = { ramp: ROCK };
  const D: Finish = { ramp: HULL, bias: 1 };
  s.plate([[16, 2], [26, 2], [33, 17], [18, 17]], G, 2, 0); // prettier-ignore
  s.plate([[12, 15], [58, 13], [76, 19], [85, 26], [80, 31], [14, 32], [9, 25]], G, 5, 4, 0.5); // prettier-ignore
  s.plate([[14, 25], [78, 27], [74, 33], [16, 33]], D, 2, 7); // prettier-ignore
  s.limb([[8, 21, 5, 6], [30, 21, 5.6, 6]], D); // prettier-ignore
  s.plate([[24, 24], [54, 24], [44, 31], [18, 31]], G, 2, 12); // prettier-ignore
  for (const x of [24, 62]) s.limb([[x, 32, 1.6, 2], [x - 1, 39, 1.4, 2]], D); // prettier-ignore
  for (const x of [23, 61]) s.limb([[x - 6, 40, 1.4, 2], [x + 6, 40, 1.4, 2]], G); // prettier-ignore
  const b = s.render();
  // glass, band, door, a lamp at each end
  for (let y = 16; y < 24; y++)
    for (let x = 64; x < 80; x++)
      if (b.get(x, y) && x > 62 + (24 - y) * 0.4 && x < 61 + (y - 13) * 2.2)
        b.set(x, y, tn(VISOR, y < 18 ? 3 : x > 72 ? 2 : 1));
  for (let x = 32; x < 62; x++) for (const y of [19, 20]) if (b.get(x, y)) b.set(x, y, tn(ORANGE, y === 19 ? 4 : 3)); // prettier-ignore
  b.rect(46, 15, 9, 9, OUTLINE);
  b.rect(47, 16, 7, 8, tn(ROCK, 3));
  b.rect(49, 17, 3, 2, tn(LAMP, 2));
  for (const x of [36, 40, 58]) b.rect(x, 16, 2, 2, tn(LAMP, 2));
  b.rect(1, 18, 3, 6, tn(HULL, 1));
  b.set(17, 1, tn(ALERT, 2));
  b.set(18, 1, tn(ALERT, 2));
  return b;
}

/** A burn from a thruster: white, then the ship's blue, thinning out. */
function burn(
  b: PixelBuffer,
  x: number,
  y: number,
  len: number,
  dx: number,
  dy: number,
  w = 3,
): void {
  for (let i = 0; i < len; i++) {
    const k = i / len;
    const half = w * (1 - k * 0.6);
    for (let j = -half; j <= half; j++) {
      if (k > 0.5 && (i + Math.round(j)) % 2) continue;
      const c = k < 0.18 ? tn(IVORY, 5) : k < 0.45 ? tn(VISOR, 4) : k < 0.75 ? tn(VISOR, 3) : tn(VISOR, 2); // prettier-ignore
      b.set(x + dx * i + j * dy, y + dy * i + j * dx, c);
    }
  }
}

/** The one star that never moves: the Vigil, keeping its place over the canyon. */
function vigilStar(b: PixelBuffer, x: number, y: number): void {
  for (let i = -3; i <= 3; i++) {
    b.set(x + i, y, tn(TEAL, Math.abs(i) > 1 ? 1 : 3));
    b.set(x, y + i, tn(TEAL, Math.abs(i) > 1 ? 1 : 3));
  }
  b.set(x, y, tn(TEAL, 4));
}

const DAWN = [
  tn(SPACE, 1),
  tn(SPACE, 2),
  tn(SPACE, 3),
  tn(VIOLET, 1),
  tn(WARM, 1),
  tn(WARM, 2),
  tn(WARM, 3),
  tn(WARM, 4),
  tn(AMBER, 1),
  tn(AMBER, 2),
];
const DAWN_STOPS = [0, 0.18, 0.34, 0.48, 0.58, 0.67, 0.76, 0.84, 0.92, 0.98];

// --- the cards ----------------------------------------------------------------------------------------------------------
function firstLight(): PixelBuffer {
  const b = card();
  const w = b.w;
  sky(b, DAWN, DAWN_STOPS, 100);
  stars(b, 46, 36, 201);
  vigilStar(b, 40, 17);
  // the sun just over the rim, down the length of the canyon
  disc(b, 112, 97, 13, 13, (_x, _y, k) => tn(k > 0.8 ? AMBER : FLASH, k > 0.8 ? 2 : 3));
  for (let i = 0; i < 9; i++)
    for (let x = 60 + i * 4; x < 168 - i * 3; x++)
      if (hash(x >> 3, i, 203) < 0.5)
        b.set(x, 90 - i * 3, tn(i < 3 ? FLASH : AMBER, i < 3 ? 2 : 1));
  ridge(b, { y: 108, amp: 8, cell: 26, s: 205, rim: tn(AMBER, 2), body: tn(WARM, 2), foot: 126 });
  cliff(b, { top: steps('left', w, 50, 104, 96, 207), foot: () => 128, ramp: SOIL, t: 2, rim: tn(SOIL, 5), lit: 1, s: 209, band: 6 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 62, 106, 54, 211), foot: () => 128, ramp: SOIL, t: 1, rim: tn(WARM, 4), lit: -1, s: 213, band: 6 }); // prettier-ignore
  cliff(b, { top: steps('left', w, 18, 110, 48, 215, 4), foot: () => 136, ramp: SOIL, t: 1, rim: tn(AMBER, 1), lit: 1, s: 217, band: 9 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 28, 116, 26, 219, 3), foot: () => 136, ramp: SOIL, t: 1, rim: tn(SOIL, 3), lit: -1, s: 221, band: 9 }); // prettier-ignore
  // the shelf: a table of grey rock, the light lying along it
  floorOf(b, 124, 158, ROCK, 3, 223);
  for (let x = 0; x < w; x++) {
    const lip = 124 + Math.round(noise(x, 14, 225) * 3);
    for (let y = 118; y < lip; y++) if (y > lip - 2) b.set(x, y, tn(SOIL, 5));
  }
  // where the sun comes over it
  for (let y = 126; y < 156; y++)
    for (let x = 0; x < w; x++) {
      const mid = 112 - (y - 126) * 0.9;
      const d = Math.abs(x - mid) / (8 + (y - 126) * 1.5);
      if (d < 1 && hash(x >> 2, y, 227) < 0.62 - d * 0.5)
        b.set(x, y, tn(d < 0.4 ? AMBER : KHAKI_LIT, d < 0.4 ? 2 : 1));
    }
  // its edge, and the drop under it
  cliff(b, { top: (x) => 156 + noise(x, 11, 229) * 4, foot: () => b.h - 1, ramp: ROCK, t: 1, rim: tn(ROCK, 5), lit: 1, s: 231, band: 6 }); // prettier-ignore
  // the shuttle, on its landing burn, its shadow running away from the sun
  disc(b, 60, 143, 34, 4, (x, y, k) => (k > 0.8 && (x + y) % 2 ? null : tn(ROCK, 1)));
  for (const x of [58, 96]) burn(b, x, 103, 36, 0, 1, 3);
  for (let i = 0; i < 150; i++) {
    const a = hash(i, 1, 233) * Math.PI;
    const r = 12 + hash(i, 2, 233) * 44;
    const s = Math.cos(a) * r;
    const up = Math.sin(a) * r * 0.24;
    disc(b, 77 + s, 141 - up, 2.4, 1.6, (x, y) =>
      (x + y) % 2 ? tn(ROCK, 5) : s > 0 ? tn(WARM, 4) : tn(ROCK, 4),
    );
  }
  b.blit(rimmed(shuttle(), 1, 0, tn(AMBER, 2)), 32, 66);
  // it is not alone up here
  figure(b, 'mote', 156, 164, { facing: 1, dark: 1, rim: [-1, 0, tn(AMBER, 2)] });
  return foot(b);
}
const KHAKI_LIT: Ramp = [tn(SOIL, 5), tn(WARM, 4)];

function eyesOut(): PixelBuffer {
  const b = card();
  const w = b.w;
  sky(b, [...NIGHT, tn(VIOLET, 1)], [0, 0.26, 0.54, 0.78, 0.94], 92);
  starSea(b, 96, 241, (x) => 26 + x * 0.12, 0.008);
  vigilStar(b, 150, 14);
  ridge(b, { y: 90, amp: 12, cell: 24, s: 243, rim: tn(SPACE, 3), body: tn(VIOLET, 0) });
  cliff(b, { top: steps('left', w, 30, 88, 84, 245), foot: () => 118, ramp: SOIL, t: 1, rim: tn(FABRIC_NIGHT, 1), lit: 1, s: 247 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 22, 92, 74, 249), foot: () => 118, ramp: SOIL, t: 1, rim: tn(FABRIC_NIGHT, 0), lit: -1, s: 251 }); // prettier-ignore
  floorOf(b, 112, 176, ROCK, 1, 253);
  // the wreck, and round it the light of its own beacon
  const site = kindlingCrashSite(3, 1);
  const ox = 104;
  const oy = 136;
  pool(b, 96, 134, 66, 20, tn(ROCK, 3), tn(ROCK, 2));
  b.blit(site.buf, ox - site.ax, oy - site.ay);
  // her aerial, the beacon on it, the call going out
  b.vline(90, 78, 122, OUTLINE);
  b.vline(91, 78, 122, tn(ROCK, 4));
  b.vline(92, 78, 122, OUTLINE);
  for (const [dx, dy] of [[-9, 0], [10, 0]] as const) b.line(91, 92, 91 + dx, 122 + dy, tn(ROCK, 2)); // prettier-ignore
  for (let i = 1; i < 5; i++)
    for (let a = 0; a < 120; a++) {
      const q = (a / 120) * Math.PI * 2;
      const r = i * 10;
      if (Math.abs(Math.sin(q)) < 0.75 && a % (2 + (i >> 1)))
        b.set(91 + Math.cos(q) * r, 75 + Math.sin(q) * r * 0.8, tn(ORANGE, 4 - i));
    }
  disc(b, 91, 75, 4, 4, (_x, _y, k) => (k > 0.7 ? tn(ORANGE, 3) : tn(FLASH, 3)));
  // what walks past it every forty minutes: close, dark, lit only along the side the beacon is
  figure(b, 'warden', 148, 164, { pose: 'walk', facing: 2, frame: 1, k: 1.25, dark: 3, rim: [-1, 0, tn(ORANGE, 4)] }); // prettier-ignore
  figure(b, 'mote', 24, 128, { facing: 7, dark: 2, rim: [1, 0, tn(ORANGE, 3)] });
  return foot(b);
}
const FABRIC_NIGHT: Ramp = [tn(SPACE, 3), tn(STAR, 0)];

/** The lander on its side: a fat cargo ship, legs in the air, its hold open to the ash. (0, 0) is its box's corner. */
function lander(): PixelBuffer {
  const s = new Sculpt(150, 96);
  const G: Finish = { ramp: ROCK };
  const D: Finish = { ramp: HULL, bias: 1 };
  // the legs it came down on, sticking out of what is now its side
  for (const [x, y] of [
    [22, 6],
    [8, 78],
  ] as const) {
    s.limb([[40, y < 40 ? 30 : 62, 3, 0], [x + 4, y, 2.6, 0]], G); // prettier-ignore
    s.limb([[x + 1, y - 7, 2.6, 2], [x + 6, y + 7, 2.6, 2]], D); // prettier-ignore
  }
  // engine bells under it (now behind)
  for (const y of [38, 56]) s.plate([[20, y - 9], [36, y - 5], [36, y + 5], [20, y + 9]], { ramp: HULL }, 4, 0, 0.8); // prettier-ignore
  // the barrel of the hull, the shoulder, the nose with the flight deck
  s.plate([[34, 20], [92, 16], [92, 80], [34, 78]], G, 14, 4, 0.9); // prettier-ignore
  s.plate([[90, 18], [118, 28], [118, 70], [90, 79]], { ramp: ROCK, bias: -1 }, 9, 3, 0.9); // prettier-ignore
  s.plate([[116, 34], [134, 44], [134, 58], [116, 65]], G, 6, 3, 0.8); // prettier-ignore
  for (const x of [42, 88]) s.plate([[x, 17], [x + 4, 17], [x + 4, 80], [x, 80]], D, 2, 18, 0.9); // prettier-ignore
  const b = s.render();
  // the hold: its door torn off, black inside
  for (let y = 38; y < 78; y++)
    for (let x = 48; x < 76; x++) {
      const e = Math.min(x - 48, 75 - x, y - 38);
      if (e < 1 + hash(x >> 1, y >> 1, 261) * 1.4) b.set(x, y, tn(RUST, 3));
      else b.set(x, y, x > 71 ? tn(HULL, 2) : (y - 38) % 11 === 9 ? tn(HULL, 2) : tn(HULL, 0));
    }
  // a painted star: half of it, and of the other half only the ghost the weather has left
  const [sx, sy, R] = [104, 47, 17];
  for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++) {
      const a = Math.atan2(x, -y);
      const p = Math.abs((((a / (Math.PI * 2)) * 5 + 7.5) % 1) - 0.5) * 2; // 0 at a point, 1 between two
      const d = Math.hypot(x, y);
      const edge = R / (1 + p * 1.5);
      if (d >= edge || !b.get(sx + x, sy + y)) continue;
      const gone = x > 1.5 + (noise(y + 40, 3, 263) - 0.5) * 5;
      if (!gone) b.set(sx + x, sy + y, tn(IVORY, hash(x, y, 265) < 0.1 ? 3 : y < 0 ? 5 : 4));
      else if (d > edge - 1.6 || (x + y) % 2) b.set(sx + x, sy + y, tn(IVORY, 2));
    }
  // glass, long broken
  b.rect(121, 45, 9, 5, OUTLINE);
  b.rect(122, 46, 3, 3, tn(HULL, 1));
  b.rect(127, 46, 2, 3, tn(VISOR, 0));
  // rust down from every seam
  for (let i = 0; i < 26; i++) {
    const x = 38 + Math.floor(hash(i, 1, 267) * 90);
    const y0 = 22 + Math.floor(hash(i, 2, 267) * 40);
    for (let j = 0; j < 5 + hash(i, 3, 267) * 18; j++) {
      const c = b.get(x, y0 + j);
      if (ROCK.includes(c)) b.set(x, y0 + j, tn(RUST, j < 3 ? 3 : 2));
    }
  }
  return b;
}

function scrapAndSteel(): PixelBuffer {
  const b = card();
  const w = b.w;
  sky(b, [tn(ROCK, 1), tn(ROCK, 2), tn(WARM, 1), tn(WARM, 2), tn(WARM, 3), tn(WARM, 4)], [0, 0.24, 0.48, 0.68, 0.84, 0.95], 92); // prettier-ignore
  // ash hanging in long shelves
  for (let i = 0; i < 13; i++) {
    const y = 6 + i * 6 + hash(i, 1, 271) * 4;
    const x0 = hash(i, 2, 271) * w - 40;
    const n = 50 + hash(i, 3, 271) * 80;
    for (let x = x0; x < x0 + n; x++) {
      const half = 2.4 * Math.sin(((x - x0) / n) * Math.PI) * noise(x, 11, 273 + i) * 2;
      for (let j = -half; j <= half * 0.5; j++) b.set(x, y + j, i < 6 ? tn(ROCK, j < -half + 1 ? 3 : 2) : tn(WARM, j < -half + 1 ? 3 : 1)); // prettier-ignore
    }
  }
  disc(b, 38, 62, 9, 9, (_x, y, k) =>
    Math.round(y) % 4 === 0 ? null : k > 0.75 ? tn(WARM, 4) : tn(AMBER, 2),
  );
  cliff(b, { top: steps('right', w, 34, 92, 70, 275), foot: () => 110, ramp: SOIL, t: 2, rim: tn(SOIL, 5), lit: -1, s: 277 }); // prettier-ignore
  cliff(b, { top: steps('left', w, 78, 98, 60, 279, 4), foot: () => 110, ramp: SOIL, t: 2, rim: tn(SOIL, 4), lit: 1, s: 281 }); // prettier-ignore
  floorOf(b, 104, 176, ROCK, 3, 283);
  // the slope it lies on
  for (let x = 0; x < w; x++) {
    const top = 112 - 6 * Math.sin((x / w) * Math.PI) + noise(x, 13, 285) * 3;
    b.set(x, top, tn(ROCK, 5));
    b.set(x, top + 1, tn(ROCK, 4));
  }
  disc(b, 92, 137, 74, 9, (x, y, k) => (k > 0.85 && (x + y) % 2 ? null : tn(ROCK, 1)));
  b.blit(lander(), 14, 50);
  // the ash has buried its lower side: drift over drift against it
  const drift = (x0: number, x1: number, y: number, h: number, s: number, t: number): void => {
    for (let x = x0; x < x1; x++) {
      const u = (x - x0) / (x1 - x0);
      const top = y - h * Math.sin(u * Math.PI) ** 0.8 + noise(x, 7, s) * 3;
      for (let j = top; j < y + 5; j++) b.set(x, j, tn(ROCK, j < top + 1 ? 5 : hash(x >> 1, Math.round(j), s) < 0.12 ? t + 1 : j > y ? t - 1 : t)); // prettier-ignore
    }
  };
  drift(20, 66, 137, 16, 287, 4);
  drift(98, 158, 139, 23, 289, 4);
  drift(56, 116, 141, 9, 291, 4);
  // ash along whatever faces up
  for (let x = 48; x < 132; x++)
    for (let y = 60; y < 96; y++)
      if (ROCK.includes(b.get(x, y)) && b.get(x, y - 1) === OUTLINE && b.get(x, y - 2) !== OUTLINE) { b.set(x, y, tn(IVORY, 3)); b.set(x, y - 1, tn(IVORY, 2)); break; } // prettier-ignore
  // the drones, in and out of the hold with what it carried
  const crate = (x: number, y: number): void => {
    b.rect(x - 5, y, 10, 8, OUTLINE);
    b.rect(x - 4, y + 1, 8, 6, tn(HAZARD, 0));
    b.hline(x - 4, x + 3, y + 1, tn(HAZARD, 1));
    b.vline(x, y + 1, y + 6, tn(RUST, 1));
  };
  for (const [x, y, load, facing] of [
    [76, 112, 1, 7],
    [36, 60, 1, 1],
    [8, 38, 0, 1],
    [150, 66, 0, 7],
  ] as const) {
    if (load) crate(x, y - 10);
    figure(b, 'mote', x, y + 6, { facing, k: 1 });
  }
  figure(b, 'skitter', 130, 158, { facing: 1, pose: 'walk', frame: 1 });
  crate(127, 128);
  crate(134, 131);
  figure(b, 'skitter', 44, 161, { facing: 7, pose: 'walk', frame: 2 });
  return foot(b);
}

function canyonMouth(): PixelBuffer {
  const b = card();
  const w = b.w;
  sky(b, [tn(SPACE, 2), tn(SPACE, 3), tn(VIOLET, 1), tn(RUST, 1), tn(RUST, 2), tn(WARM, 3), tn(WARM, 4), tn(AMBER, 1), tn(AMBER, 2)], [0, 0.2, 0.38, 0.54, 0.66, 0.77, 0.86, 0.93, 0.98], 96); // prettier-ignore
  stars(b, 26, 26, 301);
  // beyond it: open country, the road running out over it
  ridge(b, { y: 98, amp: 6, cell: 40, s: 303, rim: tn(AMBER, 1), body: tn(WARM, 2), foot: 104 });
  for (let y = 100; y < 118; y++) for (let x = 0; x < w; x++) b.set(x, y, tn(GRASS, hash(x >> 3, y, 305) < 0.25 ? 4 : y < 104 ? 3 : 2)); // prettier-ignore
  cliff(b, { top: steps('left', w, 6, 92, 74, 307, 6), foot: () => 122, ramp: SOIL, t: 2, rim: tn(AMBER, 1), lit: 1, s: 309, band: 8 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 16, 94, 56, 311, 5), foot: () => 122, ramp: SOIL, t: 1, rim: tn(SOIL, 5), lit: -1, s: 313, band: 8 }); // prettier-ignore
  floorOf(b, 114, 176, ROCK, 2, 315);
  for (let y = 100; y < 170; y++) {
    const z = (y - 100) / 70;
    const cx = 104 - z * 26 + Math.sin(z * 5) * 6;
    const half = 1.5 + z * z * 26 + z * 4;
    for (let x = Math.round(cx - half); x <= cx + half; x++) {
      const u = Math.abs(x - cx) / half;
      b.set(
        x,
        y,
        tn(
          SOIL,
          u > 0.86 ? 1 : Math.abs(u - 0.45) < 0.09 ? 2 : hash(x >> 1, y, 317) < 0.12 ? 5 : 4,
        ),
      );
    }
  }
  // the line, wall to wall: every one the same, every one standing still, their shadows all one way
  const line = [
    [131, 113, 0.32],
    [117, 118, 0.42],
    [101, 124, 0.55],
    [82, 132, 0.72],
    [58, 144, 0.95],
    [26, 163, 1.3],
  ] as const;
  for (const [x, y, k] of line)
    for (let i = 0; i < 44 * k; i++)
      for (let j = -3 * k; j <= 3 * k; j++)
        b.set(x - i * 0.9 + j, y + i * 0.34 + j * 0.3, tn(ROCK, 0));
  for (const [x, y, k] of line)
    figure(b, 'warden', x, y, { facing: 0, k, dark: 1, rim: [1, 0, tn(AMBER, 2)] });
  // the shuttle, going wide on its way home
  const s = shuttle();
  const bank = new Sheet(s.w, s.h + 16);
  for (let y = 0; y < 36; y++) for (let x = 0; x < s.w; x++) if (s.get(x, y)) bank.set(x, y + 14 - (x - 40) * 0.16, s.get(x, y)); // prettier-ignore
  burn(b, 82, 47, 22, -1, 0.16, 3);
  b.blit(shaded(rimmed(bank, 0, 1, tn(AMBER, 2)), 0), 84, 14);
  return foot(b);
}

function holdTheLandfall(): PixelBuffer {
  const b = card();
  const w = b.w;
  sky(b, NIGHT, [0, 0.3, 0.62, 0.86], 88);
  stars(b, 110, 78, 321);
  vigilStar(b, 92, 12);
  cliff(b, { top: steps('left', w, 14, 86, 72, 323), foot: () => 118, ramp: SOIL, t: 1, rim: tn(SPACE, 3), lit: 1, s: 325, band: 8 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 20, 86, 72, 327), foot: () => 118, ramp: SOIL, t: 1, rim: tn(SPACE, 3), lit: -1, s: 329, band: 8 }); // prettier-ignore
  // the dark between the walls, and what is in it: rank behind rank of eyes, all at the one height
  for (let y = 84; y < 108; y++) for (let x = 40; x < 142; x++) if (y > 84 + noise(x, 9, 331) * 5) b.set(x, y, tn(VIOLET, 0)); // prettier-ignore
  floorOf(b, 104, 176, ROCK, 1, 333);
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 9 - r; i++) {
      const x = 90 + (i - (8 - r) / 2) * (7 + r * 4) + (hash(i, r, 335) - 0.5) * 3;
      const y = 90 + r * 4;
      b.set(x, y, tn(TEAL, 2 + (r > 1 ? 1 : 0)));
      b.set(x + 1, y, tn(TEAL, 2));
      if (r > 1) b.vline(Math.round(x), y + 2, y + 5 + r, tn(VIOLET, 1));
    }
  // the ground in front of the wall, white with every lamp they have
  pool(b, 90, 130, 86, 24, tn(ROCK, 4), tn(ROCK, 3));
  disc(b, 90, 132, 56, 14, (x, y, k) => (k < 0.7 || (x + y) % 2 ? tn(ROCK, 5) : null));
  // the lamps, on their masts, thrown down the canyon
  const mast = (x: number, top: number, to: number): void => {
    cone(b, x, top + 3, to, 134, 46, tn(LAMP, 1));
    b.rect(x - 1, top, 3, 170 - top, OUTLINE);
    b.vline(x, top, 170, tn(ROCK, 4));
    b.rect(x - 8, top - 4, 17, 8, OUTLINE);
    b.rect(x - 7, top - 3, 15, 5, tn(ROCK, 2));
    for (const i of [-6, -1, 4]) b.rect(x + i, top - 2, 3, 4, tn(LAMP, 3));
    for (const i of [-11, 11]) b.set(x + i, top, tn(LAMP, 2));
  };
  mast(20, 66, 62);
  mast(160, 66, 118);
  mast(48, 54, 82);
  mast(132, 54, 98);
  // the first of them have walked into it, and there is no end to the rest
  for (let i = 0; i < 9; i++) figure(b, 'warden', 34 + i * 14, 105 + (i % 2) * 2, { facing: i < 4 ? 0 : 7, k: 0.36, pose: 'walk', frame: i % 4, dark: 2 }); // prettier-ignore
  for (const [x, y, k, f] of [
    [44, 116, 0.5, 0],
    [90, 114, 0.5, 0],
    [136, 115, 0.5, 7],
    [66, 122, 0.64, 0],
    [114, 121, 0.62, 7],
  ] as const) {
    for (let i = 0; i < 24 * k; i++) for (let j = -4 * k; j < 4 * k; j++) b.set(x + (x - 90) * 0.02 * i + j, y - i * 0.4, tn(ROCK, 0)); // prettier-ignore
    figure(b, 'warden', x, y, { facing: f, k, pose: 'walk', frame: Math.round(k * 10) % 4, dark: k > 0.55 ? 0 : 1 }); // prettier-ignore
  }
  for (const [x, y] of [[82, 130], [103, 133]] as const) figure(b, 'skitter', x, y, { facing: x < 90 ? 0 : 7, k: 0.8, pose: 'walk', frame: 1 }); // prettier-ignore
  // tracers out to meet them
  for (const [x0, y0, x1, y1] of [
    [58, 142, 66, 104],
    [130, 140, 114, 102],
    [92, 142, 91, 98],
  ] as const)
    for (let i = 0; i < 5; i++) {
      const k = 0.15 + i * 0.18;
      const at = (q: number): [number, number] => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q];
      b.line(...at(k), ...at(k + 0.07), tn(FLASH, i % 2 ? 2 : 3));
    }
  // the wall, and who is on it
  for (let x = -20; x < w + 30; x += 25) {
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 3; i++) {
        const bx = x + i * 9 + (r % 2) * 4;
        const by = 146 + r * 7;
        disc(b, bx, by, 5.4, 3.6, (_x, y, k) =>
          k > 0.86 ? OUTLINE : tn(BAG, y < by - 1 ? 4 : y < by + 1 ? 3 : 2),
        );
      }
  }
  figure(b, 'rifleman', 50, 164, { facing: 4, pose: 'aim', rim: [0, -1, tn(LAMP, 2)] });
  figure(b, 'heavy', 134, 165, { facing: 4, pose: 'aim', rim: [0, -1, tn(LAMP, 2)] });
  figure(b, 'marksman', 92, 165, { facing: 4, rim: [0, -1, tn(LAMP, 2)] });
  return foot(b);
}
const BAG: Ramp = [tn(WARM, 0), tn(WARM, 1), tn(WARM, 2), tn(WARM, 3), tn(WARM, 4)];

function boss(): PixelBuffer {
  const b = card();
  const w = b.w;
  sky(b, DAWN, [0, 0.12, 0.24, 0.36, 0.46, 0.56, 0.66, 0.76, 0.86, 0.95], 116);
  // the sun straight behind it
  disc(b, 92, 78, 46, 46, (x, y, k) => (k < 0.72 ? tn(AMBER, 2) : k < 0.86 ? ((x + y) % 2 ? tn(AMBER, 2) : tn(AMBER, 1)) : (x + 2 * (y % 2)) % 4 ? null : tn(AMBER, 1))); // prettier-ignore
  disc(b, 92, 78, 27, 27, () => tn(FLASH, 3));
  ridge(b, { y: 116, amp: 7, cell: 30, s: 341, rim: tn(AMBER, 2), body: tn(WARM, 2), foot: 124 });
  cliff(b, { top: steps('left', w, 0, 106, 60, 343, 5), foot: () => 128, ramp: SOIL, t: 1, rim: tn(AMBER, 2), lit: 1, s: 345, band: 9 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 8, 106, 54, 347, 5), foot: () => 128, ramp: SOIL, t: 1, rim: tn(AMBER, 2), lit: -1, s: 349, band: 9 }); // prettier-ignore
  floorOf(b, 120, 176, ROCK, 2, 351);
  for (let y = 121; y < 168; y++)
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - 92) / (20 + (y - 121) * 1.2); // the light on the ground, the way it stands to us
      if (d < 1 && hash(x >> 2, y, 353) < 0.7 - d * 0.55) b.set(x, y, tn(d < 0.45 ? AMBER : WARM, d < 0.45 ? 1 : 4)); // prettier-ignore
    }
  for (let y = 0; y < 26; y++) for (let x = -16 - y * 0.5; x < 16 + y * 0.5; x++) if (y < 20 || (x + y) % 2) b.set(92 + x, 150 + y, tn(ROCK, 0)); // prettier-ignore
  // its guard, that never moves off
  const rim = tn(AMBER, 2);
  for (const [x, y, k] of [
    [64, 130, 0.62],
    [122, 130, 0.62],
    [48, 138, 0.82],
    [138, 138, 0.82],
  ] as const)
    figure(b, 'warden', x, y, { facing: 0, k, dark: 2, rim: [x < 92 ? 1 : -1, 0, rim] });
  figure(b, 'kel_vas', 92, 154, { facing: 0, k: 1.36, dark: 1, rim: [0, -1, tn(FLASH, 3)] });
  figure(b, 'warden', 22, 158, { facing: 0, k: 1.28, dark: 2, rim: [1, 0, rim] });
  figure(b, 'warden', 164, 158, { facing: 0, k: 1.28, dark: 2, rim: [-1, 0, rim] });
  return foot(b);
}

// --- the ending ---------------------------------------------------------------------------------------------------------
/** Where the core lies on the ending (art px): `ENDING_CORE` of src/game/story/art.ts, at 2 nominal px each. */
export const CORE_PX = { x: 98, y: 320 } as const;

function ending(): PixelBuffer {
  const b = new Sheet(ENDING_PX.w, ENDING_PX.h);
  const { w } = b;
  const hz = 268;
  sky(b, [tn(SPACE, 0), tn(SPACE, 1), tn(SPACE, 2), tn(SPACE, 3)], [0, 0.42, 0.76, 0.94], hz);
  // the sky is left to the words: a few faint stars where they stand, the rest over the canyon's walls and mouth
  stars(b, 150, 84, 361);
  for (let i = 0; i < 60; i++) {
    const [x, y] = [hash(i, 1, 362) * w, 88 + hash(i, 2, 362) * (hz - 92)];
    const words = x > 14 && x < w - 14 && y < 206;
    b.set(x, y, tn(STAR, words ? 0 : hash(i, 3, 362) < 0.2 ? 3 : 1));
  }
  vigilStar(b, 158, 36);
  ridge(b, { y: hz + 6, amp: 10, cell: 34, s: 363, rim: tn(SPACE, 3), body: tn(VIOLET, 0) });
  cliff(b, { top: steps('left', w, 150, 258, 74, 365, 7), foot: () => 292, ramp: SOIL, t: 1, rim: tn(SPACE, 3), lit: 1, s: 367, band: 10 }); // prettier-ignore
  cliff(b, { top: steps('right', w, 166, 260, 66, 369, 6), foot: () => 292, ramp: SOIL, t: 1, rim: tn(SPACE, 3), lit: -1, s: 371, band: 10 }); // prettier-ignore
  floorOf(b, 276, b.h, ROCK, 1, 373);
  // the squad at the far end: four lamps moving about in the dark
  for (const [x, y, to] of [
    [84, 281, -9],
    [97, 279, 7],
    [112, 282, 10],
    [122, 280, -6],
  ] as const) {
    b.vline(x, y - 5, y, OUTLINE);
    b.vline(x + 1, y - 5, y, tn(ARMOR, 1));
    for (let i = 1; i < Math.abs(to) + 5; i++) if (i % 2) b.set(x + Math.sign(to) * i, y - 4 + i * 0.4, tn(LAMP, 1)); // prettier-ignore
    disc(b, x + to * 1.5, y + 2, 5, 1.6, (px, py) => ((px + py) % 2 ? tn(LAMP, 1) : null));
    b.rect(x, y - 5, 2, 2, tn(LAMP, 3));
  }
  // what the core still lights
  const { x: cx, y: cy } = CORE_PX;
  disc(b, cx, cy + 8, 92, 34, (x, y, k) => {
    const c = b.get(x, y);
    const at = ROCK.indexOf(c);
    if (at < 0) return null;
    if (k < 0.45) return tn(TEAL, at > 1 ? 1 : 0);
    if (k < 0.72) return (x + y) % 2 ? tn(TEAL, 0) : tn(ROCK, at + 1);
    return (x + 2 * (y % 2)) % 4 ? null : tn(TEAL, 0);
  });
  // its guard, where it fell
  figure(b, 'warden', 22, 302, {
    pose: 'downed',
    facing: 1,
    k: 0.62,
    dark: 2,
    rim: [1, 0, tn(TEAL, 1)],
  });
  figure(b, 'warden', 176, 306, { pose: 'downed', facing: 6, frame: 1, k: 0.7, dark: 2, rim: [-1, 0, tn(TEAL, 1)] }); // prettier-ignore
  figure(b, 'warden', 28, 376, {
    pose: 'downed',
    facing: 2,
    k: 1.15,
    dark: 2,
    rim: [0, -1, tn(TEAL, 1)],
  });
  // Kel-Vas
  figure(b, 'kel_vas', cx, cy + 32, {
    pose: 'downed',
    facing: 0,
    k: 1.2,
    dark: 1,
    rim: [0, -1, tn(TEAL, 2)],
  });
  disc(b, cx, cy, 13, 11, (x, y, k) => (k < 0.3 ? tn(TEAL, 4) : k < 0.5 ? tn(TEAL, 3) : k < 0.72 ? ((x + y) % 2 ? tn(TEAL, 2) : null) : (x + 2 * (y % 2)) % 4 ? null : tn(TEAL, 2))); // prettier-ignore
  // dust going up through the light
  for (let i = 0; i < 46; i++) {
    const r = hash(i, 1, 375) * 70;
    const q = hash(i, 2, 375) * Math.PI * 2;
    b.set(cx + Math.cos(q) * r, cy - 6 + Math.sin(q) * r * 0.4 - hash(i, 3, 375) * 46, tn(TEAL, hash(i, 4, 375) < 0.3 ? 2 : 1)); // prettier-ignore
  }
  return foot(b, 418);
}

export const ACT_ONE_PICTURES = {
  1: firstLight,
  2: eyesOut,
  3: scrapAndSteel,
  4: canyonMouth,
  5: holdTheLandfall,
  boss,
  ending,
} as const;
export type ActOnePicture = keyof typeof ACT_ONE_PICTURES;

/** A story picture by id, or null. */
export const actOnePicture = (id: string): PixelBuffer | null =>
  id in ACT_ONE_PICTURES ? ACT_ONE_PICTURES[id as unknown as ActOnePicture]() : null;
