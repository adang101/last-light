/**
 * The Ember in a ship battle (bible: "The Ember in a ship battle"): where on her everything a battle needs stands, in the px
 * of a picture that has all of her, bow to the right, and the few pictures only a battle has: her drives, and the
 * Dawnbreaker's charge along its coils. Her hull, her gun and what covers her forward half are the everyday ship's
 * (../ember/everyday.ts), painted and shown by the same code. DOM-free and deterministic.
 */
import { FRIGATE } from '../ship/frigate';
import { SHIP_COLUMNS, SHIP_DECKS } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import { breechFire, coilLamp, mouthFire } from '../ember/dawnbreaker';
import {
  BACK,
  BELLS,
  BLOCK,
  BOX,
  BULKHEAD,
  CITADEL,
  FOOT,
  GUN,
  LIFT_WELL,
  MOUNTS,
  MUZZLE,
  TURRET,
  TURRETS,
  WING_HANGARS,
  colX,
  deckTop,
} from '../ember/shipPlan';
import { ACCENT, IVORY, STAR, VISOR } from '../palette';
import { WING_BERTHS } from '../ship/tallHangar';
import { hash } from '../tiles';
import { tn } from './sculpt';

/** Her decks' measures, as ../ember/shipPlan.ts has them; `lift` is the shaft and `well` where in the bulkhead it begins. */
export const DECK = {
  lift: LIFT_WELL.w,
  well: LIFT_WELL.x - BULKHEAD.x,
  bulkhead: BULKHEAD.w,
  cell: colX(1),
  room: BLOCK.h - deckTop(SHIP_DECKS - 1),
  pitch: deckTop(1),
} as const;

/** The part of her a battle is worked in, from the first column and the top deck. */
export interface EmberGrid {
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
  /** All her decks, gun and bulkhead with them. */
  inner: Box;
  /** The part of them she has rooms in: what the views are framed to. */
  work: Box;
  /** Muzzles, in the picture's px. */
  guns: readonly [Spot, Spot];
  missiles: Spot;
  /** The Dawnbreaker's mouth. */
  dawnbreaker: Spot;
  /** The drive bells' mouths, and half their width. */
  bells: readonly (Spot & { r: number })[];
  /** Where the wing's sixteen Kindlings stand, K-01 first, four to a hangar: each flies out from here. */
  berths: readonly Spot[];
  /** The middle of her decks, for the Flak's arcs. */
  centre: Spot;
  /** Her foremost point. */
  bow: Spot;
  /** The after face of the keel's armour, where a tug under her stern puts its nose. */
  push: Spot;
  /** Her upper edge over the rooms, and the citadel's steps on it, each to where it ends forward. Nothing may stand before them. */
  back: number;
  steps: readonly { to: number; y: number }[];
  /** The deepest point of the keel. */
  keel: number;
}

/** Where the corner of her decks lies in the picture: room for the drives aft of her and a little over the masts. */
const X0 = 150 - BOX.x;
const Y0 = 16 - BOX.y;
const at = (x: number, y: number): Spot => ({ x: X0 + x, y: Y0 + y });
const muzzleOf = (i: number): Spot => {
  const g = TURRETS[i]!;
  return at(g.x, g.y - Math.round(TURRET.axis * g.k));
};
const HER: Omit<EmberBattleLayout, 'work'> = {
  w: BOX.w + 150 + 36,
  h: BOX.h + 32,
  inner: { ...at(0, 0), w: BLOCK.w, h: BLOCK.h },
  // one over her engines, one right ahead of the citadel's foot
  guns: [muzzleOf(3), muzzleOf(0)],
  missiles: at(MOUNTS[0]![0], BACK - 20),
  dawnbreaker: at(MUZZLE, GUN.y),
  bells: BELLS.map((b) => ({ ...at(b.x, b.y), r: b.r })),
  berths: WING_HANGARS.flatMap((q) =>
    WING_BERTHS.map(({ x, y }) => at(q.x + x, q.y + y - FRIGATE.ay + (FRIGATE.h >> 1))),
  ),
  centre: at(BLOCK.w / 2, BLOCK.h / 2),
  bow: at(MUZZLE, GUN.y),
  push: at(120, 1392),
  back: Y0 + BACK,
  steps: CITADEL.map((q) => ({ to: X0 + q.b, y: Y0 + q.y1 })),
  keel: Y0 + FOOT,
};

const known = new Map<string, EmberBattleLayout>();
/** Where all of it lies, framed to the `cells` by `layers` she has rooms in (all of her decks when left out). */
export function emberBattleLayout(
  g: EmberGrid = { cells: SHIP_COLUMNS, layers: SHIP_DECKS },
): EmberBattleLayout {
  const key = `${g.cells}.${g.layers}`;
  const had = known.get(key);
  if (had) return had;
  const work = { ...at(0, 0), w: colX(g.cells - 1) + DECK.cell, h: deckTop(g.layers - 1) + DECK.room }; // prettier-ignore
  const out = { ...HER, work };
  known.set(key, out);
  return out;
}

/** How tall a layer of Flak is hung: over and under her at the root of the prow. */
export const FLAK_HEIGHT = BLOCK.h + 260;

// --- her drives -------------------------------------------------------------------------------------------------
/** The burning drive and the drive winding up, painted for a bell this wide and shown at each bell's own size. */
export const DRIVE_R = 131;
export const PLUME = { w: 330, h: 220, ax: 326, ay: 110, frames: 3, ms: 70, still: 0 } as const;
export function emberPlume(f: number): PixelBuffer {
  const b = new PixelBuffer(PLUME.w, PLUME.h);
  const L = [270, 316, 250][f] as number;
  for (let x = 0; x < PLUME.ax; x++) {
    const k = (PLUME.ax - 1 - x) / L;
    if (k > 1) continue;
    const half = 92 * (1 - k) ** 0.62 * (1 + 0.05 * Math.sin(k * 14 - f * 2));
    // knots of pressure along the middle
    const knot = 0.3 + 0.16 * Math.cos(k * 19 + f * 0.7);
    for (let y = Math.ceil(-half); y <= half; y++) {
      const a = Math.abs(y) / Math.max(1, half) + 0.1 * (hash((x + f * 13) >> 4, y >> 2, 71) - 0.5);
      const c =
        k < 0.72 && a < knot * (1.3 - k)
          ? tn(IVORY, 5)
          : k < 0.86 && a < 0.68
            ? tn(STAR, 2)
            : tn(ACCENT, k < 0.45 ? 4 : 3);
      // its ragged end thins out
      if (a > 0.86 && k > 0.35 && (x + y) % 2) continue;
      b.set(x, PLUME.ay + y, c);
    }
  }
  return b;
}
/** The jump drive winding up in a bell: rings that close in on a light, more and quicker by stage, 1 to 4. */
export const SPOOL = { w: 190, h: 300, ax: 120, ay: 150, frames: 4, still: 1 } as const;
export const spoolMs = (stage: number): number => 130 - stage * 20;
export function emberSpool(stage: number, f: number): PixelBuffer {
  const b = new PixelBuffer(SPOOL.w, SPOOL.h);
  for (let i = 0; i < stage; i++) {
    const k = 1 - ((i / stage + f / SPOOL.frames / stage) % 1);
    const [rx, ry] = [18 + 40 * k, 34 + 104 * k];
    const c = k > 0.7 ? tn(ACCENT, 3) : k > 0.35 ? tn(ACCENT, 4) : tn(VISOR, 4);
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        const d = Math.hypot(x / rx, y / ry);
        if (d <= 1 && d > 1 - 5 / rx) b.set(Math.round(SPOOL.ax + x - (1 - k) * 26), Math.round(SPOOL.ay + y), c); // prettier-ignore
      }
  }
  const r = 14 + stage * 11 + (f % 2) * 4;
  for (let y = -r * 1.6; y <= r * 1.6; y++)
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y / 1.6) / r + 0.2 * hash(Math.round(Math.atan2(y, x) * 3), stage * 4 + f, 7); // prettier-ignore
      if (d < 1) b.set(Math.round(SPOOL.ax - 30 + x), Math.round(SPOOL.ay + y), d < 0.55 ? tn(IVORY, 5) : d < 0.8 ? tn(VISOR, 4) : tn(ACCENT, 4)); // prettier-ignore
    }
  return b;
}

// --- by their keys -------------------------------------------------------------------------------------------------
export const emberKeys = {
  plume: (f: number) => `shipbattle.ember.plume.${f}`,
  spool: (stage: number, f: number) => `shipbattle.ember.spool.${stage}.${f}`,
  coil: (f: number) => `shipbattle.ember.coil.${f}`,
  breech: (heat: number, f: number) => `shipbattle.ember.breech.${heat}.${f}`,
  mouth: (heat: number, f: number) => `shipbattle.ember.mouth.${heat}.${f}`,
} as const;
const KINDS: Readonly<Record<string, { from: readonly number[]; to: readonly number[]; paint: (a: number, b: number) => PixelBuffer }>> = {
  plume: { from: [0], to: [PLUME.frames - 1], paint: emberPlume },
  spool: { from: [1, 0], to: [4, SPOOL.frames - 1], paint: emberSpool },
  coil: { from: [0], to: [1], paint: coilLamp },
  breech: { from: [1, 0], to: [3, 1], paint: breechFire },
  mouth: { from: [1, 0], to: [2, 1], paint: mouthFire },
}; // prettier-ignore
/** The picture of one key, without its `shipbattle.ember.`; null for one there is not. */
export function emberArt(rest: string): PixelBuffer | null {
  const [kind = '', ...n] = rest.split('.');
  const k = Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined;
  const v = n.map(Number);
  if (!k || v.length !== k.from.length) return null;
  if (!v.every((x, i) => Number.isInteger(x) && x >= k.from[i]! && x <= k.to[i]!)) return null;
  return k.paint(v[0]!, v[1] ?? 0);
}
/** Every key of hers a battle needs from the start; the spool is for its end. */
export const emberBattleKeys = (): string[] =>
  Object.keys(KINDS).flatMap((kind) => (kind === 'spool' ? [] : keysOf(kind)));
export const emberSpoolKeys = (): string[] => keysOf('spool');
function keysOf(kind: string): string[] {
  const { from, to } = KINDS[kind]!;
  let out = [`shipbattle.ember.${kind}`];
  from.forEach((a, i) => {
    out = out.flatMap((k) => Array.from({ length: to[i]! - a + 1 }, (_, q) => `${k}.${a + q}`));
  });
  return out;
}
