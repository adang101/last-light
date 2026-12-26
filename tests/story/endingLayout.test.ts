import { describe, expect, it } from 'vitest';
import {
  PULSE_R,
  actOneClosingKey,
  actOneEndingLayout,
  pulsePixels,
} from '../../src/game/story/endingLayout';
import { t } from '../../src/i18n';
import { CARD_ART_PX, ENDING, ENDING_CORE } from '../../src/game/story/art';

describe("Act I's ending on this screen", () => {
  it('covers a phone screen exactly and keeps the core where the art puts it', () => {
    const L = actOneEndingLayout(390, 844, 1);
    expect(L.k).toBeCloseTo(1);
    expect(L.core).toEqual({ x: ENDING_CORE.x, y: ENDING_CORE.y });
  });

  it('shows whole device px of the pixel art on every screen, and covers the tall ones', () => {
    for (const [w, h, dpr] of [
      [390, 844, 3],
      [412, 915, 2.625],
      [360, 640, 2],
      [800, 1200, 1],
      [1440, 900, 1],
      [844, 390, 3],
    ] as const) {
      const L = actOneEndingLayout(w, h, dpr);
      const px = L.k * CARD_ART_PX * dpr;
      expect(px, `${w}x${h}`).toBeCloseTo(Math.round(px), 6);
      expect(L.y + ENDING.h * L.k).toBeCloseTo(h);
      if (h <= w) continue;
      expect(L.x, `${w}x${h}`).toBeLessThanOrEqual(0.01);
      expect(L.y, `${w}x${h}`).toBeLessThanOrEqual(0.01);
    }
  });

  it('shows the whole picture and its words on a desktop', () => {
    const L = actOneEndingLayout(1440, 900, 1);
    expect(L.y).toBeGreaterThanOrEqual(0);
    expect(L.text.w).toBeLessThanOrEqual(420);
    expect(L.core.y).toBeGreaterThan(L.text.y);
    expect(L.core.y).toBeLessThan(900);
  });

  it('never starts the words over the top edge', () => {
    expect(actOneEndingLayout(800, 1200, 1).text.y).toBeGreaterThanOrEqual(24);
  });
});

describe('the pulse', () => {
  it('spreads over the ground from the core in whole px, thins out, and never climbs into the sky', () => {
    let was = 0;
    for (const u of [0, 0.3, 0.6, 1]) {
      const ring = pulsePixels(u);
      expect(ring.every(([x, y]) => Number.isInteger(x) && Number.isInteger(y))).toBe(true);
      const far = Math.max(...ring.map(([x]) => x));
      expect(far).toBeGreaterThan(was);
      was = far;
      // the land ends 278 art px down the picture
      expect(Math.min(...ring.map(([, y]) => y)) + ENDING_CORE.y / CARD_ART_PX).toBeGreaterThan(
        278,
      );
    }
    expect(was).toBeLessThanOrEqual(PULSE_R);
    const share = (u: number): number =>
      pulsePixels(u).filter(([, y]) => y > 0).length / Math.max(...pulsePixels(u).map(([x]) => x));
    expect(share(1)).toBeLessThan(share(0.2) / 2);
  });
});

describe("Act I's closing line", () => {
  it('does not say "to be continued" above a button that begins Act II', () => {
    expect(t(actOneClosingKey(true))).not.toContain(t('campaign.ending.tbc'));
    expect(t(actOneClosingKey(false))).toBe(t('campaign.ending.tbc'));
  });
});
