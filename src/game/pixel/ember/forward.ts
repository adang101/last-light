/**
 * What stands in the ship's forward half while it is not open (bible: "The rooms follow the ship"). Before the Fall the
 * wing's four hangars, new, among decks the yard has not finished (../shipbattle/yardDecks.ts); from the arrival what is
 * left of the hangars, among burned ones, until their section is cleared. Each is a picture with its place in ship px.
 * DOM-free and deterministic.
 */
import type { ForwardSectionId } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import {
  NUMBER,
  emptyWingHangar,
  hangarNumber,
  wingBoats,
  wingHangar,
  wreckedHangar,
} from '../ship/tallHangar';
import { WING_HANGARS } from './shipPlan';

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
/** One of the wing's hangars as it stood before the Fall, by its place in the ship. */
export const hangarBefore = (no: number): PixelBuffer => wingHangar(String(no), no * 4 - 3);
/** Whose wrecks lie in a hangar: K-01 and K-02, both in the first. */
export const wrecksIn = (no: number): readonly (1 | 2)[] => (no === 1 ? [1, 2] : []);
/** And as the arrival found it, with those of its Kindlings still `here` (all of them, unless said). */
export const hangarAfter = (no: number, here = wrecksIn(no)): PixelBuffer =>
  wreckedHangar(String(no), wrecksIn(no), here);

/**
 * The wrecks among a section's cells, from the arrival until it is opened: each hangar as it is without its Kindling, and
 * she, with the piece of the hangar round her, over it.
 */
export function* wrecks(section: ForwardSectionId): Generator<Cover, void> {
  for (const h of WING_HANGARS) {
    if (h.section !== section) continue;
    const empty = hangarAfter(h.no, []);
    yield { b: empty, x: h.x, y: h.y };
    for (const boat of wrecksIn(h.no)) {
      const full = hangarAfter(h.no, [boat]);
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
}

/** The wing's four hangars as the yard fitted them, among the cells where the rooms will be. */
export function* wingHangars(): Generator<Cover, void> {
  const empty = emptyWingHangar('');
  for (const q of WING_HANGARS) {
    // four alike but for the plate over the door
    yield { b: empty, x: q.x, y: q.y, again: q.no === 1 ? 'first' : 'more' };
    yield { b: hangarNumber(String(q.no)), x: q.x + NUMBER.x, y: q.y + NUMBER.y };
    for (const c of wingBoats(q.no * 4 - 3))
      yield { b: c.b, x: q.x + c.x, y: q.y + c.y, boat: c.n };
  }
}
