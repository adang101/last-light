/**
 * What covers the ship's forward half while it is not open (bible: "The rooms follow the ship"). Before the Fall she is
 * whole: plate over every cell, the gun in an open cut along her, and the wing's four hangars standing open. From the
 * arrival the cells lie open and dark, and what is left of the hangars stands among them until their section is
 * cleared. Each is a picture with its place in ship px. DOM-free and deterministic.
 */
import type { ForwardSectionId } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import { HULL, ORANGE, RUST } from '../palette';
import {
  NUMBER,
  TALL_HANGAR,
  emptyWingHangar,
  hangarNumber,
  wingBoats,
  wingHangar,
  wreckedHangar,
} from '../ship/tallHangar';
import type { Pt } from '../shipbattle/sculpt';
import { Plater, tone, Z } from './plater';
import { BLOCK, BULKHEAD, CUT_X, GUN, LIP, WING_HANGARS, deckTop } from './shipPlan';
import { Yard } from './yard';

export interface Cover {
  b: PixelBuffer;
  x: number;
  y: number;
  /**
   * One of the wing's Kindlings in its hangar, 1 to 16: she leaves it when the wing launches; or K-01 or K-02 lying burnt in
   * hers, until her repair begins.
   */
  boat?: number;
  /** The same picture as the last one so marked, in another place: it need not be kept twice. */
  again?: 'first' | 'more';
}
const X0 = BULKHEAD.x + BULKHEAD.w;
/** The plate's own box: from the bulkhead to the lip at the bow. */
const FLANK = { x: X0, y: -4, w: BLOCK.w + 6 - X0, h: BLOCK.h + 8 } as const;

/** One of the wing's hangars as it stood before the Fall, by its place in the ship. */
export const hangarBefore = (no: number): PixelBuffer => wingHangar(String(no), no * 4 - 3);
/** Whose wreck lies in a hangar: K-01 in the first, K-02 in the second. */
const wreckIn = (no: number): 1 | 2 | undefined => (no === 1 || no === 2 ? no : undefined);
/** And as the arrival found it, or with its Kindling `taken` out of it since. */
export const hangarAfter = (no: number, taken = false): PixelBuffer =>
  wreckedHangar(String(no), wreckIn(no), taken);

/**
 * The wrecks among a section's cells, from the arrival until it is opened: each hangar as it is without its Kindling, and
 * she, with the piece of the hangar round her, over it.
 */
export function* wrecks(section: ForwardSectionId): Generator<Cover, void> {
  for (const h of WING_HANGARS) {
    if (h.section !== section) continue;
    const boat = wreckIn(h.no);
    const empty = hangarAfter(h.no, true);
    yield { b: empty, x: h.x, y: h.y };
    if (!boat) continue;
    const full = hangarAfter(h.no);
    // on even px, so that she may be shown at half size
    let [x0, y0, x1, y1] = [full.w, full.h, 0, 0];
    full.px.forEach((c, i) => {
      if (c === empty.px[i]) return;
      const [x, y] = [i % full.w, Math.floor(i / full.w)];
      x0 = Math.min(x0, x & ~1);
      y0 = Math.min(y0, y & ~1);
      x1 = Math.max(x1, (x | 1) + 1);
      y1 = Math.max(y1, (y | 1) + 1);
    });
    const b = new PixelBuffer(Math.min(x1, full.w) - x0, Math.min(y1, full.h) - y0);
    b.blit(full, -x0, -y0);
    yield { b, x: h.x + x0, y: h.y + y0, boat };
  }
}

/** Her flank, whole: belts over and under the gun's cut, holes for the hangars. */
export function* flankSteps(): Generator<Cover | null, void> {
  const p = new Plater(FLANK.w, FLANK.h, -FLANK.x, -FLANK.y);
  const y = new Yard(p);
  const { bay, breechBay } = GUN;
  const belt = (y0: number, y1: number, seed: number, t: number): void => {
    p.slab([[X0 - 12, y0], [BLOCK.w + 12, y0], [BLOCK.w + 12, y1], [X0 - 12, y1]], { tone: t, c: 8 }); // prettier-ignore
    y.skin(X0 + 4, y0 + 10, BLOCK.w, y1 - 8, seed, 7, 56);
  };
  belt(-20, bay.y0 + 10, 311, 3);
  belt(bay.y1 - 10, BLOCK.h + 20, 313, 2);
  p.rect(X0, breechBay.y0, 528, breechBay.y1 - breechBay.y0, tone(HULL, 0), Z.recess);
  yield null;
  // the cut's edges, thick, stepping out round the breech
  const [b0, b1] = [GUN.barrel.x, BLOCK.w + 12];
  p.slab([[X0, breechBay.y0 - 24], [b0 - 8, breechBay.y0 - 24], [b0 + 46, bay.y0 - 24], [b1, bay.y0 - 24], [b1, bay.y0 + 2], [b0 + 26, bay.y0 + 2], [b0 - 28, breechBay.y0 + 2], [X0, breechBay.y0 + 2]], { tone: 3, c: 6, drop: 6 }); // prettier-ignore
  p.slab([[X0, breechBay.y1 - 2], [b0 - 28, breechBay.y1 - 2], [b0 + 26, bay.y1 - 2], [b1, bay.y1 - 2], [b1, bay.y1 + 24], [b0 + 46, bay.y1 + 24], [b0 - 8, breechBay.y1 + 24], [X0, breechBay.y1 + 24]], { tone: 3, c: 6, drop: 4 }); // prettier-ignore
  yield null;
  // plates bolted on in steps, close work between them
  y.arm(1980, 10, 2430, 180, 1, 3, 0.5);
  y.arm(3220, 20, 3860, 240, 1, 3, 0.5);
  y.arm(3500, 290, 4140, 440, -1, 3, 0.5);
  y.arm(4160, 210, 4380, 420, 1, 3, 0.4);
  y.arm(3220, 790, 3860, 1000, 1, 3, 0.5);
  y.arm(3700, 1040, 4030, 1190, -1, 3, 0.4, RUST);
  y.arm(3950, 780, 4370, 960, -1, 3, 0.5);
  y.arm(1980, 920, 2420, 1190, -1, 3, 0.5);
  (
    [
      [1980, 200, 2420, 310],
      [3220, 270, 3480, 440],
      [3880, 20, 4030, 250],
      [3230, 1030, 3680, 1190],
      [4060, 980, 4370, 1024],
    ] as const
  ).forEach(([a, b, c, d], i) => y.fill(a, b, c, d, 340 + i));
  y.ports(3240, 4030, 258, 1, 5, 0.55);
  y.ports(3240, 4030, 1016, 1, 7, 0.55);
  y.ports(1990, 2420, 196, 1, 9, 0.5);
  yield null;
  // the hangars' mouths: a frame standing proud, a stripe over each
  const { w, h } = TALL_HANGAR;
  for (const q of WING_HANGARS) {
    const e = 12;
    const ring: Pt[] = [[q.x - e, q.y - 4], [q.x + w + e, q.y - 4], [q.x + w + e, q.y + h + 4], [q.x - e, q.y + h + 4]]; // prettier-ignore
    p.slab(ring, { tone: 4, c: 4, drop: 4 });
    p.rect(q.x, q.y, w, h, tone(ORANGE, 1), Z.recess);
  }
  // the bow's cut corners and the gun's bay belong to others
  p.rect(CUT_X, -4, 400, deckTop(1) + 4 - LIP + 23, 0);
  p.rect(CUT_X, deckTop(6) - 44 + 4, 400, 300, 0);
  p.rect(X0, breechBay.y0 + 2, 528, breechBay.y1 - breechBay.y0 - 4, 0);
  p.rect(b0, bay.y0 + 2, 2000, bay.y1 - bay.y0 - 4, 0);
  for (const q of WING_HANGARS) p.rect(q.x, q.y, w, h, 0);
  yield { b: p.b, x: FLANK.x, y: FLANK.y };
  const empty = emptyWingHangar('');
  for (const q of WING_HANGARS) {
    // four alike but for the plate over the door
    yield { b: empty, x: q.x, y: q.y, again: q.no === 1 ? 'first' : 'more' };
    yield { b: hangarNumber(String(q.no)), x: q.x + NUMBER.x, y: q.y + NUMBER.y };
    for (const c of wingBoats(q.no * 4 - 3))
      yield { b: c.b, x: q.x + c.x, y: q.y + c.y, boat: c.n };
  }
}
