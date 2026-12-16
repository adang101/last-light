import { describe, expect, it } from 'vitest';
import { endingLayout } from '../../src/game/story/endingLayout';
import { ENDING, ENDING_CORE } from '../../src/game/story/art';

describe('the ending layout', () => {
  it('covers a phone screen exactly and keeps the core where the art puts it', () => {
    const L = endingLayout(390, 844);
    expect(L.k).toBeCloseTo(1);
    expect(L.core).toEqual({ x: ENDING_CORE.x, y: ENDING_CORE.y });
  });

  it('covers a wide screen and anchors the picture at the bottom', () => {
    const L = endingLayout(1200, 800);
    expect(L.k).toBeGreaterThanOrEqual(1200 / ENDING.w);
    expect(L.y + ENDING.h * L.k).toBeCloseTo(800);
    expect(L.x).toBeLessThanOrEqual(0);
  });
});
