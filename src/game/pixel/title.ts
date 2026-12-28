/**
 * P5: the title's key art as pixel art. An original dusk scene on Eden, composed for any viewport in art pixels
 * (portrait: the UI's panel over the sky, the scene in the lower third; landscape: the scene on the right), painted
 * back to front in parallax layers:
 *   sky     hard dusk bands (no gradients), stars, the small moon;
 *   ship    the UTSC Ember in orbit (P7: the naval-carrier redesign, ember/side.ts), its belly edged by the dusk;
 *   far     the mountains on the horizon, rim-lit by the dusk;
 *   aegis   the Precursor spires the Aegis holds, pearl shells backlit, teal seams and a beam into the sky;
 *   plain   the dusk plain with glass glints;
 *   front   a dark ridge with the squad on it (four P1 Marines: heavy, rifleman, medic, marksman), facing the viewer.
 * `titleLayers` returns the layers separately (each a full-size buffer) so a scene can offset them for parallax;
 * `titleScene` flattens them. DOM-free and deterministic.
 */
import { PixelBuffer } from './buffer';
import {
  AMBER,
  GLASS,
  IVORY,
  OUTLINE,
  PEARL,
  ROCK,
  SOIL,
  SPACE,
  STAR,
  TEAL,
  VIOLET,
  WARM,
  type Ramp,
} from './palette';
import { emberSide } from './ember/side';
import { marineFrame, UNIT_ANCHOR, type SoldierClass } from './soldier';

const tn = (r: Ramp, t: number): number =>
  r[Math.max(0, Math.min(r.length - 1, Math.round(t)))] as number;

function hash(x: number, y: number, s = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A smooth 1D ridge noise in [0, 1). */
function ridge(x: number, cell: number, s: number): number {
  const g = x / cell;
  const i = Math.floor(g);
  const f = g - i;
  const u = f * f * (3 - 2 * f);
  return hash(i, 0, s) * (1 - u) + hash(i + 1, 0, s) * u;
}

export interface TitleLayout {
  w: number;
  h: number;
  portrait: boolean;
  /** Horizon row. */
  horizon: number;
  /** Where the scene's subject sits (x of the spires and the squad). */
  focus: number;
}

export function titleLayout(w: number, h: number): TitleLayout {
  const portrait = h > w;
  return {
    w,
    h,
    portrait,
    horizon: Math.round(h * (portrait ? 0.8 : 0.7)),
    focus: Math.round(portrait ? w * 0.5 : w * 0.7),
  };
}

export type TitleLayerName = 'sky' | 'ship' | 'far' | 'aegis' | 'plain' | 'front';
export const TITLE_LAYERS: readonly TitleLayerName[] = [
  'sky',
  'ship',
  'far',
  'aegis',
  'plain',
  'front',
];
/** How far each layer moves for a unit of parallax (the sky stays, the ridge moves most). */
export const TITLE_DEPTH: Readonly<Record<TitleLayerName, number>> = {
  sky: 0,
  ship: 0.15,
  far: 0.3,
  aegis: 0.45,
  plain: 0.6,
  front: 1,
};

// --- sky ------------------------------------------------------------------------------------------------------------
const DUSK: readonly number[] = [
  tn(SPACE, 0),
  tn(SPACE, 1),
  tn(SPACE, 2),
  tn(SPACE, 3),
  tn(VIOLET, 1),
  tn(WARM, 1),
  tn(WARM, 2),
  tn(WARM, 3),
  tn(AMBER, 0),
  tn(WARM, 4),
];

function sky(L: TitleLayout): PixelBuffer {
  const b = new PixelBuffer(L.w, L.h);
  // band boundaries as fractions of the horizon (the last bands crowd toward it)
  const stops = [0, 0.3, 0.48, 0.6, 0.7, 0.78, 0.85, 0.9, 0.95, 0.98];
  for (let y = 0; y < L.h; y++)
    for (let x = 0; x < L.w; x++) {
      const wave = Math.sin(x * 0.045 + y * 0.01) * 2 + Math.sin(x * 0.11) * 1;
      const k = (y + wave) / L.horizon;
      let i = 0;
      for (let j = 0; j < stops.length; j++) if (k >= (stops[j] as number)) i = j;
      b.set(x, y, DUSK[i] as number);
    }
  // stars in the dark half
  for (let i = 0; i < (L.w * L.h) / 260; i++) {
    const x = Math.floor(hash(i, 1, 7) * L.w);
    const y = Math.floor(hash(i, 2, 7) * L.horizon * 0.55);
    const t = hash(i, 3, 7);
    b.set(x, y, tn(STAR, t < 0.08 ? 2 : t < 0.4 ? 1 : 0));
    if (t < 0.03) {
      b.set(x - 1, y, tn(STAR, 0));
      b.set(x + 1, y, tn(STAR, 0));
      b.set(x, y - 1, tn(STAR, 0));
      b.set(x, y + 1, tn(STAR, 0));
    }
  }
  // the small moon, lit from the sunset side
  const { x: mx, y: my, r: mr } = moonAt(L);
  for (let y = -mr; y <= mr; y++)
    for (let x = -mr; x <= mr; x++) {
      if (x * x + y * y > mr * mr) continue;
      const lit = x + y * 0.6 > mr * 0.2;
      b.set(mx + x, my + y, lit ? tn(IVORY, hash(x, y, 3) < 0.15 ? 3 : 4) : tn(SPACE, 3));
    }
  return b;
}

// --- the Ember ----------------------------------------------------------------------------------------------------
/**
 * The UTSC Ember in the Dark (P7, ember/side.ts) in high orbit, bow to the right, its plume short and blue-white and
 * its belly edged warm by the dusk below. Landscape: a big hero silhouette across the upper right, the moon
 * just aft of her citadel. Portrait (the menu covers the sky): smaller, low over the left of the spires.
 */
/** On a phone the sky over the wordmark, a share of the height: the Ember flies there, clear of every button. */
export const TITLE_SHIP_STRIP = 0.07;

function ship(L: TitleLayout): PixelBuffer {
  const b = new PixelBuffer(L.w, L.h);
  let len = shipLen(L);
  let e = emberSide(len, { charge: 0.35, underlight: true });
  if (L.portrait) {
    // The whole ship, plume and all, in the open sky over the wordmark: the buttons under it grow downwards.
    const top = Math.round(L.h * 0.01);
    const room = Math.floor(L.h * TITLE_SHIP_STRIP) - top;
    while ((e.buf.w > L.w - 8 || e.buf.h > room) && len > 48) {
      len -= 2;
      e = emberSide(len, { charge: 0.35, underlight: true });
    }
    b.blit(e.buf, Math.round((L.w - e.buf.w) / 2), top + Math.round((room - e.buf.h) / 2));
    return b;
  }
  const bowX = L.w - Math.max(8, Math.round(L.w * 0.03));
  b.blit(e.buf, bowX - e.bow.x, shipBowY(L, len) - e.bow.y);
  return b;
}

/** The Ember's length on the title (hull px, stern face to bow). */
function shipLen(L: TitleLayout): number {
  return L.portrait
    ? Math.round(Math.max(64, Math.min(L.w * 0.66, 200)))
    : Math.round(Math.max(120, Math.min(L.w * 0.52, 300)));
}

/** The landscape Ember's bow line (its keel is ~0.14 of its length below it, clear of the spires). */
function shipBowY(L: TitleLayout, len: number): number {
  return Math.round(L.h * 0.15 + len * 0.06);
}

/** Where the title's moon sits: just aft of and above the Ember's citadel on landscape. */
function moonAt(L: TitleLayout): { x: number; y: number; r: number } {
  const r = Math.max(4, Math.round(Math.min(L.w, L.h) * (L.portrait ? 0.035 : 0.05)));
  if (L.portrait) return { x: Math.round(L.w * 0.86), y: Math.round(L.horizon * 0.25), r };
  const len = shipLen(L);
  const bowX = L.w - Math.max(8, Math.round(L.w * 0.03));
  // the citadel's roof is ~0.75 of the hull's length aft of the muzzle, ~0.14 of it above the bow line
  return {
    x: Math.round(bowX - len * 0.92),
    y: Math.max(r + 2, Math.round(shipBowY(L, len) - len * 0.2)),
    r,
  };
}

function outlineInto(b: PixelBuffer, c: number): void {
  const add: number[] = [];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (b.get(x, y) !== 0) continue;
      if (b.get(x - 1, y) || b.get(x + 1, y) || b.get(x, y - 1) || b.get(x, y + 1))
        add.push(y * b.w + x);
    }
  for (const i of add) b.px[i] = c;
}

// --- far mountains, the Aegis spires, the plain ---------------------------------------------------------------------
function far(L: TitleLayout): PixelBuffer {
  const b = new PixelBuffer(L.w, L.h);
  const amp = L.h * 0.07;
  for (let x = 0; x < L.w; x++) {
    const top = Math.round(
      L.horizon - amp * (0.35 + ridge(x, 37, 2) * 0.8 + ridge(x, 11, 3) * 0.25),
    );
    for (let y = top; y <= L.horizon; y++) {
      let c = y === top ? tn(WARM, 2) : y === top + 1 ? tn(WARM, 1) : tn(ROCK, y < top + 6 ? 1 : 0);
      if (y > top + 1 && hash(x, y, 4) < 0.05) c = tn(ROCK, 1);
      b.set(x, y, c);
    }
  }
  return b;
}

/** A Precursor spire: a tapering pearl shell, backlit, with teal seams. */
function spire(
  b: PixelBuffer,
  cx: number,
  base: number,
  h: number,
  w: number,
  beam: boolean,
  beamTop = 0,
): void {
  for (let y = 0; y < h; y++) {
    const k = y / h;
    const half = Math.max(0, Math.round(w * (1 - k) ** 0.8));
    for (let x = -half; x <= half; x++) {
      const lit = x > half * 0.3;
      let c = lit ? tn(PEARL, 2) : tn(PEARL, 1);
      if (x === half && half > 0) c = tn(WARM, 3);
      if (x === Math.round(half * 0.3) && y % 5 !== 0) c = tn(TEAL, y % 3 === 0 ? 3 : 2);
      b.set(cx + x, base - y, c);
    }
  }
  b.set(cx, base - h, tn(TEAL, 4));
  if (beam)
    for (let y = base - h - 1; y >= Math.max(beamTop, Math.round((base - h) * 0.45)); y--) {
      if ((base - h - y) % 3 === 2) continue;
      b.set(cx, y, tn(TEAL, y > base - h - 20 ? 3 : 1));
    }
}

function aegis(L: TitleLayout): PixelBuffer {
  const b = new PixelBuffer(L.w, L.h);
  const s = Math.min(L.w, L.h);
  const base = L.horizon + 1;
  const spires: [number, number, number][] = [
    [-0.24, 0.16, 0.022],
    [-0.13, 0.24, 0.03],
    [0.0, 0.36, 0.04],
    [0.12, 0.22, 0.028],
    [0.21, 0.13, 0.02],
  ];
  const span = L.portrait ? L.w * 0.95 : L.w * 0.5;
  spires.forEach(([dx, hk, wk], i) =>
    spire(
      b,
      Math.round(L.focus + dx * span),
      base,
      Math.round(s * hk),
      Math.max(2, Math.round(s * wk)),
      i === 2,
      // on landscape the beam stops under the Ember's keel rather than crossing the ship
      L.portrait ? 0 : shipBowY(L, shipLen(L)) + Math.round(shipLen(L) * 0.13),
    ),
  );
  // the arch joining the two inner spires
  const a0 = Math.round(L.focus - 0.13 * span);
  const a1 = Math.round(L.focus + 0.12 * span);
  const ay = base - Math.round(s * 0.14);
  for (let x = a0; x <= a1; x++) {
    const k = (x - a0) / Math.max(1, a1 - a0);
    const y = Math.round(ay - Math.sin(k * Math.PI) * s * 0.05);
    b.set(x, y, tn(PEARL, 2));
    b.set(x, y + 1, tn(PEARL, 1));
    if (x % 4 === 0) b.set(x, y + 1, tn(TEAL, 2));
  }
  outlineInto(b, OUTLINE);
  return b;
}

function plain(L: TitleLayout): PixelBuffer {
  const b = new PixelBuffer(L.w, L.h);
  for (let y = L.horizon + 1; y < L.h; y++) {
    const k = (y - L.horizon) / Math.max(1, L.h - L.horizon);
    for (let x = 0; x < L.w; x++) {
      // strata bands that widen toward the viewer
      const band = Math.floor(Math.sqrt(k) * 9 + ridge(x, 23, 9) * 1.5);
      let c = band % 2 ? tn(SOIL, 1) : tn(SOIL, 0);
      if (band === 0) c = tn(WARM, 1);
      if (hash(x, y, 6) < 0.012) c = tn(GLASS, 5);
      b.set(x, y, c);
    }
  }
  return b;
}

// --- the ridge and the squad -----------------------------------------------------------------------------------------
const SQUAD: readonly SoldierClass[] = ['heavy', 'rifleman', 'medic', 'marksman'];

function front(L: TitleLayout): PixelBuffer {
  const b = new PixelBuffer(L.w, L.h);
  const feet = L.h - Math.max(6, Math.round(L.h * 0.035));
  const gap = 30;
  const span = gap * (SQUAD.length - 1);
  const x0 = Math.round(L.focus - span / 2);
  // the ridge: a dark outcrop under the squad, rim-lit along its top
  const rw = span / 2 + 34;
  for (let x = 0; x < L.w; x++) {
    const d = Math.abs(x - L.focus) / rw;
    const lift = d < 1 ? (1 - d * d) * 10 : 0;
    const top = Math.round(feet + 4 - lift - ridge(x, 7, 11) * 3);
    for (let y = Math.max(0, top); y < L.h; y++) {
      let c = y === top ? tn(WARM, 2) : y === top + 1 ? tn(ROCK, 1) : tn(ROCK, 0);
      if (y > top + 2 && hash(x, y, 12) < 0.04) c = tn(ROCK, 1);
      if (y > top + 3) c = OUTLINE;
      b.set(x, y, c);
    }
  }
  // the squad, facing the viewer; the outer two turned a little toward the centre
  const facings = ['SE', 'S', 'S', 'SW'] as const;
  SQUAD.forEach((cls, i) => {
    const f = marineFrame(cls, facings[i] as 'S', 'idle', 0);
    const x = x0 + i * gap - UNIT_ANCHOR.x;
    const y = Math.round(feet - (i === 1 || i === 2 ? 3 : 0) - UNIT_ANCHOR.y);
    b.blit(f, x, y);
  });
  return b;
}

const PAINTERS: Readonly<Record<TitleLayerName, (L: TitleLayout) => PixelBuffer>> = {
  sky,
  ship,
  far,
  aegis,
  plain,
  front,
};

/** Each layer of the scene as a full-size buffer (transparent where the layer is empty). */
export function titleLayers(w: number, h: number): Map<TitleLayerName, PixelBuffer> {
  const L = titleLayout(w, h);
  const out = new Map<TitleLayerName, PixelBuffer>();
  for (const n of TITLE_LAYERS) out.set(n, PAINTERS[n](L));
  return out;
}

/** The whole scene flattened, `shift` art px of parallax applied (layers move by their depth). */
export function titleScene(w: number, h: number, shift = 0): PixelBuffer {
  const b = new PixelBuffer(w, h);
  for (const [n, layer] of titleLayers(w, h)) b.blit(layer, Math.round(shift * TITLE_DEPTH[n]), 0);
  return b;
}

/** The whole-number art pixel size for a viewport (device px), aiming at about 400 art px on the long side. */
export function titleArtScale(wDev: number, hDev: number): number {
  return Math.max(2, Math.round(Math.max(wDev, hDev) / 400));
}
