import { describe, expect, it } from 'vitest';
import { HANGAR_DECK, HANGAR_SITES } from '../../src/data/maps/hangar_deck';
import { FACE_W, SKIRT_PX } from '../../src/game/pixel/ground';
import { SOIL, SPACE, STAR, TRANSPARENT } from '../../src/game/pixel/palette';
import {
  BACK_EDGES,
  WALL_H,
  deckEdge,
  roomSide,
  sideLength,
  slant,
  underDeck,
  type RoomPlan,
} from '../../src/game/pixel/shipbattle/hangarRoom';

const plan: RoomPlan = {
  w: HANGAR_DECK.rows[0]?.length ?? 0,
  h: HANGAR_DECK.rows.length,
  door: HANGAR_SITES.door,
  hole: HANGAR_SITES.hole,
};

describe('the room round the hangar deck', () => {
  it('has a side of the right length at each back edge, at every turn', () => {
    BACK_EDGES.forEach(([left, right], rot) => {
      const [w, h] = rot % 2 === 0 ? [plan.w, plan.h] : [plan.h, plan.w];
      expect(sideLength(right, plan)).toBe(w * 32);
      expect(sideLength(left, plan)).toBe(h * 32);
    });
    // each side is there twice: once on the left, once on the right
    expect(new Set(BACK_EDGES.map((e) => e[0])).size).toBe(4);
    expect(new Set(BACK_EDGES.map((e) => e[1])).size).toBe(4);
  });

  it('shows space through the hole and through nothing else', () => {
    const b = roomSide('door', plan)(1);
    expect(b.h).toBe(WALL_H);
    const out = new Set<number>([SPACE[0] as number, ...STAR]);
    const from = HANGAR_SITES.hole.x0 * 32 - 4;
    const to = (HANGAR_SITES.hole.x1 + 1) * 32 + 4;
    let inside = 0;
    b.px.forEach((c, k) => {
      if (!out.has(c)) return;
      const x = k % b.w;
      expect(x).toBeGreaterThanOrEqual(from);
      expect(x).toBeLessThan(to);
      inside++;
    });
    expect(inside).toBeGreaterThan(3000);
    for (const s of ['side', 'lift', 'racks'] as const)
      expect([...roomSide(s, plan)(1).px].some((c) => out.has(c))).toBe(false);
  });

  it('cuts the deck in steel, not in earth', () => {
    for (const left of [true, false]) {
      const b = deckEdge(left);
      expect([b.w, b.h]).toEqual([FACE_W, SKIRT_PX]);
      expect([...b.px].some((c) => c === TRANSPARENT || SOIL.includes(c))).toBe(false);
    }
  });

  it('is the same every time, and slants a pixel down for two along', () => {
    const a = underDeck(256, true);
    expect(underDeck(256, true).px).toEqual(a.px);
    const s = slant(a, false);
    expect(s.get(100, 50)).toBe(a.get(100, 0));
    expect(slant(a, true).get(155, 50)).toBe(a.get(155, 0));
  });
});
