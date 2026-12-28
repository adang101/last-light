import { describe, expect, it } from 'vitest';
import {
  KINDLING_COUNT,
  KINDLING_NAMES,
  kindlingBeaconFix,
  kindlingCrashSite,
  kindlingLabel,
  kindlingWreckMarker,
} from '../../src/game/pixel/ember/kindling';
import { frigate, smallFrigate } from '../../src/game/pixel/ship/frigate';
import { MARK_GLYPHS } from '../../src/game/pixel/ember/marks';
import { emberSide } from '../../src/game/pixel/ember/side';
import { AF } from '../../src/game/pixel/eden/inks';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { OUTLINE, PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import type { PixelBuffer } from '../../src/game/pixel/buffer';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);

describe('P7 the Ember and the Kindlings', () => {
  it('paints the Ember side-on at every size on the ladder, outlined and deterministic', () => {
    for (const len of [24, 48, 96, 200, 300, 440]) {
      const e = emberSide(len);
      expect(inPalette(e.buf)).toBe(true);
      expect(e.buf.colours().has(OUTLINE)).toBe(true);
      const bd = e.buf.bounds()!;
      // the hull spans about `len` (plus the plume behind it)
      expect(bd.x1 - bd.x0).toBeGreaterThanOrEqual(len);
      expect(e.bow.x - e.stern.x).toBeGreaterThan(len * 0.95);
      expect(pixelHash(emberSide(len).buf)).toBe(pixelHash(e.buf));
    }
    // the wing in its hangars and the plate still to come in the slip can be seen
    for (const o of [{ docked: 16 }, { half: true }])
      expect(pixelHash(emberSide(200, o).buf)).not.toBe(pixelHash(emberSide(200).buf));
    // the Dawnbreaker's charge changes the bow
    expect(pixelHash(emberSide(200, { charge: 0 }).buf)).not.toBe(
      pixelHash(emberSide(200, { charge: 1 }).buf),
    );
  });

  it('has hand-authored glyphs with rows of one length', () => {
    for (const g of MARK_GLYPHS) {
      const w = g.rows[0]!.length;
      for (const r of g.rows) expect(r.length).toBe(w);
    }
  });

  it('names and numbers sixteen Kindlings and draws each one distinctly', () => {
    expect(KINDLING_NAMES).toHaveLength(KINDLING_COUNT);
    expect(kindlingLabel(3)).toBe('K-03');
    const hashes = new Set<number>();
    for (let n = 1; n <= KINDLING_COUNT; n++) {
      const m = kindlingWreckMarker(n);
      expect([m.w, m.h]).toEqual([AF.model.w, AF.model.h]);
      expect(inPalette(m)).toBe(true);
      hashes.add(pixelHash(m));
    }
    expect(hashes.size).toBe(KINDLING_COUNT);
    const fix = kindlingBeaconFix();
    expect([fix.w, fix.h]).toEqual([AF.decal.w, AF.decal.h]);
  });

  it('paints the Kindling small in the palette, in her own proportions, whole and burnt', () => {
    for (const w of [40, 60, 122, 220]) {
      const [whole, burnt] = [smallFrigate(w), smallFrigate(w, 'burnt')];
      expect(whole.w).toBe(w + 2);
      expect(whole.w / whole.h).toBeGreaterThan(3.4);
      expect(inPalette(whole) && inPalette(burnt)).toBe(true);
      expect(pixelHash(whole)).not.toBe(pixelHash(burnt));
      expect(whole.colours().has(OUTLINE)).toBe(true);
    }
    expect(pixelHash(frigate(3, 'whole'))).not.toBe(pixelHash(frigate(12, 'whole')));
  });

  it('builds the crash site as a landmark piece at 4 rotations', () => {
    for (let r = 0; r < 4; r++) {
      const p = kindlingCrashSite(3, r);
      expect(p.buf.w).toBeGreaterThan(90);
      expect(p.buf.get(0, 0) === TRANSPARENT || p.buf.get(0, 0) < PALETTE.length).toBe(true);
      expect(p.ax).toBeGreaterThan(0);
      expect(p.ay).toBeGreaterThan(0);
    }
  }, 60_000);
});
