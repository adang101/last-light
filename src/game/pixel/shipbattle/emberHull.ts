/**
 * K3: the Ember in a ship battle (bible: M4k parts 2 and 3; "The Ember, in section"): her hull (../ember/cutaway.ts) round
 * the player's own rooms, bow to the right, for any grid of `cells` by `layers`, and where on it everything a battle needs
 * stands. The rooms, the lift and the crew are the colony's. In the opening she is half built.
 *
 * She is too long for one picture on a phone, and most of its middle would be the hole the rooms stand in: a battle draws
 * her in `emberPieces`, round the hole, with her wounds as small pictures over them (`emberWounds`), so a hull that is hurt
 * costs no second hull. `emberBattleHull` is all of it in one, for cards and checks. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import { EMBER, FLASH, HULL, TRANSPARENT } from '../palette';
import { PLATE } from '../ember/side';
import { dawnMuzzle, hullSteps, pictureSize } from '../ember/cutaway';
import { hullScale, hullShape, KEEL } from '../ember/cutawayShape';
import { tn } from './sculpt';
import { holes, type Wound } from './wounds';

/** The colony cutaway's measures (src/game/colony/art.ts), repeated so this module stays free of the scene. */
export const DECK = { lift: 112, cell: 176, room: 136, pitch: 180, padTop: 12 } as const;

export interface EmberGrid {
  /** Columns the battle shows (the lift is always drawn left of them). */
  cells: number;
  layers: number;
}

export interface Spot {
  x: number;
  y: number;
}
export interface Box extends Spot {
  w: number;
  h: number;
}

export interface EmberBattleLayout {
  w: number;
  h: number;
  /** Where the cutaway's corner goes: the lift column's left edge, the top of the first deck's rooms. */
  inner: Box;
  /** Muzzles, in the picture's px. */
  guns: readonly [Spot, Spot];
  missiles: Spot;
  /** The Dawnbreaker's mouth, in its housing. */
  dawnbreaker: Spot;
  /** The drive bells' mouths (the spool and the plume are drawn there), and half their width. */
  bells: readonly (Spot & { r: number })[];
  /** The doors a Kindling leaves by, on her flank ahead of the rooms. */
  doors: readonly Spot[];
  /** The middle of the ship, for the Flak's arcs. */
  centre: Spot;
  /** The end of her prow. */
  bow: Spot;
  /** The aft end of the keel's armour, where a tug under her stern puts its nose. */
  push: Spot;
  /** The bridge's roof, under the masts: the highest of her that nothing may stand before. */
  roof: number;
  /** The deepest point of the keel. */
  keel: number;
}

const known = new Map<string, EmberBattleLayout>();
export function emberBattleLayout(g: EmberGrid): EmberBattleLayout {
  const key = `${g.cells}.${g.layers}`;
  const had = known.get(key);
  if (had) return had;
  const iw = DECK.lift + g.cells * DECK.cell;
  const ih = (g.layers - 1) * DECK.pitch + DECK.room;
  const s = hullShape(iw, ih);
  const { w, h, x, y } = pictureSize(s);
  const at = (px: number, py: number): Spot => ({ x: x + px, y: y + py });
  const out: EmberBattleLayout = {
    w,
    h,
    inner: { x, y, w: iw, h: ih },
    guns: [at(s.guns[0]!.x, s.guns[0]!.y), at(s.guns[1]!.x, s.guns[1]!.y)],
    missiles: at(s.hatches.x + (s.hatches.w >> 1), s.hatches.y),
    dawnbreaker: at(dawnMuzzle(s), s.slot.y),
    bells: s.bells.map((b) => ({ ...at(b.x, b.y), r: b.r })),
    doors: s.doors.map((d) => at(d.x + (d.w >> 1), d.y + Math.round(d.h * 0.62))),
    centre: at(iw >> 1, ih >> 1),
    bow: at(s.tip, s.slot.y),
    push: at(s.X(0.185), s.Y(1.03)),
    roof: y + s.steps[2]!.y1,
    keel: y + s.Y(KEEL.foot),
  };
  known.set(key, out);
  return out;
}

export interface EmberHullOpt extends EmberGrid {
  /** 0 fresh .. 3 coming apart. */
  stage?: number;
  /** Half built, as in the opening (default true). False: every plate on, the prow closed. */
  half?: boolean;
}

/** The last hull painted, kept while its pieces are cut from it (one byte a px). */
let last: { key: string; b: PixelBuffer } | null = null;
const hullKey = (g: EmberGrid, half: boolean): string => `${g.cells}.${g.layers}.${half}`;
/** Paint the hull the pieces are cut from in steps, for a loading screen: draw a frame between two. */
export function* paintEmberHull(g: EmberGrid, half: boolean): Generator<void, void> {
  const key = hullKey(g, half);
  if (last?.key === key) return;
  const { w: iw, h: ih } = emberBattleLayout(g).inner;
  const { b } = yield* hullSteps({ iw, ih, half });
  last = { key, b };
}
function fresh(g: EmberGrid, half: boolean): PixelBuffer {
  if (last?.key !== hullKey(g, half)) for (const _ of paintEmberHull(g, half)) void _;
  return (last as { b: PixelBuffer }).b;
}
/** Let the kept hull go: its pieces are textures now. */
export const dropEmberHull = (): void => void (last = null);

/** The hull, `emberBattleLayout(o)` large, the cutaway's own box left empty. */
export function emberBattleHull(o: EmberHullOpt): PixelBuffer {
  const half = o.half ?? true;
  const from = fresh(o, half);
  const b = new PixelBuffer(from.w, from.h);
  b.px.set(from.px);
  const stage = o.stage ?? 0;
  emberWounds(o).forEach((w, i) => {
    if (stage >= w.stage) b.blit(emberWound(o, half, i, stage) as PixelBuffer, w.x, w.y);
  });
  return b;
}

/** No texture is wider or higher than this: phones take 4096 and are happier well under it. */
export const PIECE_MAX = 1536;
/** The hull in rectangles round the cutaway's box, in the picture's px. */
export function emberPieces(g: EmberGrid): Box[] {
  const { w, h, inner } = emberBattleLayout(g);
  const strips: Box[] = [
    { x: 0, y: 0, w, h: inner.y },
    { x: 0, y: inner.y, w: inner.x, h: inner.h },
    { x: inner.x + inner.w, y: inner.y, w: w - inner.x - inner.w, h: inner.h },
    { x: 0, y: inner.y + inner.h, w, h: h - inner.y - inner.h },
  ];
  return strips.flatMap((s) => {
    const nx = Math.ceil(s.w / PIECE_MAX);
    const ny = Math.ceil(s.h / PIECE_MAX);
    const pw = Math.ceil(s.w / nx);
    const ph = Math.ceil(s.h / ny);
    return Array.from({ length: nx * ny }, (_, i) => {
      const dx = (i % nx) * pw;
      const dy = Math.floor(i / nx) * ph;
      return {
        x: s.x + dx,
        y: s.y + dy,
        w: Math.min(pw, s.w - dx),
        h: Math.min(ph, s.h - dy),
      };
    });
  });
}
function crop(from: PixelBuffer, r: Box): PixelBuffer {
  const b = new PixelBuffer(r.w, r.h);
  for (let y = 0; y < r.h; y++) {
    const at = (r.y + y) * from.w + r.x;
    b.px.set(from.px.subarray(at, at + r.w), y * r.w);
  }
  return b;
}
export function emberPiece(g: EmberGrid, half: boolean, i: number): PixelBuffer | null {
  const r = emberPieces(g)[i];
  return r ? crop(fresh(g, half), r) : null;
}

/** Where she opens as she is hurt, and from which stage on; the box is that of its picture. */
export function emberWounds(g: EmberGrid): (Box & { stage: number; r: number })[] {
  const L = emberBattleLayout(g);
  const { x, y, w, h } = L.inner;
  const k = hullScale(h);
  const s = hullShape(w, h);
  const spot = (px: number, py: number, r0: number, stage: number) => {
    const r = Math.round(r0 * k);
    const m = r * 3 + 12;
    const x0 = Math.max(0, Math.round(px) - m);
    const y0 = Math.max(0, Math.round(py) - m);
    return { x: x0, y: y0, w: Math.min(L.w, Math.round(px) + m) - x0, h: Math.min(L.h, Math.round(py) + m) - y0, stage, r }; // prettier-ignore
  };
  const at = (fx: number, fy: number, r: number, stage: number) =>
    spot(x + s.X(fx), y + s.Y(fy), r, stage);
  // clear of the badge, the name and the number
  return [
    at(0.755, 0.18, 15, 1),
    at(0.075, 0.25, 14, 1),
    at(0.36, 0.05, 9, 1),
    at(0.87, 0.52, 12, 2),
    at(0.63, 0.86, 13, 2),
    at(0.34, -0.09, 11, 2),
    at(0.83, 0.88, 17, 3),
    at(0.075, 0.74, 17, 3),
    at(0.4, 1.05, 14, 3),
  ];
}
/** One wound as it looks at a stage: only what it changes, or null before its time. */
export function emberWound(
  g: EmberGrid,
  half: boolean,
  i: number,
  stage: number,
): PixelBuffer | null {
  const w = emberWounds(g)[i];
  if (!w || stage < w.stage) return null;
  const was = crop(fresh(g, half), w);
  const now = new PixelBuffer(w.w, w.h);
  now.px.set(was.px);
  const at: Wound = [w.w >> 1, w.h >> 1, w.r, w.stage];
  holes(now, [at], stage, { shell: PLATE, inside: HULL });
  for (let j = 0; j < now.px.length; j++) if (now.px[j] === was.px[j]) now.px[j] = TRANSPARENT;
  return now;
}

/** How tall a layer of Flak is hung: over and under the hull at the root of the bow. */
export const flakHeight = (g: EmberGrid): number => emberBattleLayout(g).inner.h + 240;

/** The Dawnbreaker's charge along the barrel, 0 (cold) .. 4 (ready), over `dawnbreaker`: its right middle is the muzzle. */
export const DAWN_CHARGE_STEPS = 5;
export const DAWN_CHARGE = { w: 128, h: 40 } as const;
export function dawnCharge(step: number, frame = 0): PixelBuffer {
  const { w, h } = DAWN_CHARGE;
  const b = new PixelBuffer(w, h);
  const cy = h >> 1;
  // windows at the hull's barrel, breech first (the muzzle is at x = w - 4)
  const at = [12, 38, 64, 90].map((dx) => w - 130 + dx);
  for (let i = 0; i < 4; i++) {
    if (step <= i) break;
    const x0 = at[i] as number;
    const ww = i === 3 ? 10 : 14;
    const hot = step === 4;
    b.rect(x0 + 1, cy - 2, ww - 2, 4, tn(EMBER, hot ? 4 : 3));
    b.rect(x0 + 2, cy - 1, ww - 4, 2, tn(FLASH, hot ? 3 : 2));
    if ((frame + i) % 2 === 0) b.hline(x0 + 1, x0 + ww - 2, cy - 4, tn(EMBER, 2));
  }
  if (step >= 3)
    for (let y = -12; y <= 12; y++)
      for (let x = 0; x < 9; x++) {
        const d = Math.hypot(x * 1.8, y);
        if (d < (step === 4 ? 9 + frame : 5))
          b.set(w - 6 + x - 3, cy + y, d < 4 ? tn(FLASH, 3) : tn(EMBER, 3));
      }
  return b;
}
