/**
 * What stands in the ship's forward half while it is not open (bible: "The rooms follow the ship"). Before the Fall the
 * wing's four hangars, new, among decks the yard has not finished (../shipbattle/yardDecks.ts); from the arrival what is
 * left of the hangars, among burned ones, until their section is cleared. Each is a picture with its place in ship px.
 * DOM-free and deterministic.
 */
import type { ForwardSectionId } from '../../../data/colony/shipGrid';
import { PixelBuffer } from '../buffer';
import { FRIGATE, bareFrigate, frigateNumber } from '../ship/frigate';
import { parkedKindling } from '../ship/hangarCraft';
import { WING_NUMBER, WRECK_BERTHS, dimmed, emptyWingHangar, hangarNumber, wingBoats, wingHangar, wreckedHangar } from '../ship/tallHangar'; // prettier-ignore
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
  /** Covers of one sheet with the same word here are the same picture in different places: it need not be kept twice. */
  like?: string;
}
/** One of the wing's hangars as it stood before the Fall, by its place in the ship. */
export const hangarBefore = (no: number): PixelBuffer => wingHangar(String(no), no * 4 - 3);
/** Whose wrecks lie in a hangar: K-01 and K-02, both in the first. */
export const wrecksIn = (no: number): readonly (1 | 2)[] => (no === 1 ? [1, 2] : []);
/** A wreck's picture and its corner in the hangar. */
function wreckOf(n: 1 | 2): Cover {
  const c = parkedKindling(n, 'burnt');
  return { b: c.buf, x: WRECK_BERTHS[n].x - c.ax, y: WRECK_BERTHS[n].y - c.ay, boat: n };
}
/** And as the arrival found it, with those of its Kindlings still `here` (all of them, unless said). */
export function hangarAfter(no: number, here = wrecksIn(no)): PixelBuffer {
  const b = wreckedHangar(String(no), wrecksIn(no).length > 0);
  for (const c of here.map(wreckOf)) b.blit(c.b, c.x, c.y);
  return b;
}

/** The wrecks among a section's cells, from the arrival until it is opened: each hangar, and over it who lies there. */
export function* wrecks(section: ForwardSectionId): Generator<Cover, void> {
  for (const h of WING_HANGARS) {
    if (h.section !== section) continue;
    yield { b: hangarAfter(h.no, []), x: h.x, y: h.y };
    for (const c of wrecksIn(h.no).map(wreckOf)) yield { ...c, x: h.x + c.x, y: h.y + c.y };
  }
}

/** The wing's four hangars as the yard fitted them, among the cells where the rooms will be. */
export function* wingHangars(): Generator<Cover, void> {
  // four alike but for the plates, and sixteen ships alike but for the numbers, the far ones dimmer
  const empty = emptyWingHangar('');
  const near = bareFrigate('whole');
  const far = dimmed(near);
  for (const q of WING_HANGARS) {
    yield { b: empty, x: q.x, y: q.y, like: 'hangar' };
    yield { b: hangarNumber(String(q.no), false, WING_NUMBER), x: q.x + WING_NUMBER.x, y: q.y + WING_NUMBER.y }; // prettier-ignore
    for (const c of wingBoats(q.no * 4 - 3)) {
      const [x, y] = [q.x + c.x, q.y + c.y];
      yield { b: c.far ? far : near, x, y, boat: c.n, like: c.far ? 'far' : 'near' };
      const no = frigateNumber(c.n);
      yield { b: c.far ? dimmed(no) : no, x: x + FRIGATE.no.x, y: y + FRIGATE.no.y, boat: c.n };
    }
  }
}
