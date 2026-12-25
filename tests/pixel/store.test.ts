import { describe, expect, it } from 'vitest';
import {
  PACK_CANISTERS,
  PACK_STEPS,
  STORE_HEADER,
  STORE_ICON,
  STORE_PACK,
  packStep,
  storeKeys,
  storeTextures,
} from '../../src/game/store/art';
import { releaseStoreArt } from '../../src/game/store/artSource';
import type { PixelBuffer } from '../../src/game/pixel/buffer';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import {
  ALERT,
  AMBER,
  FLASH,
  GOLD,
  OUTLINE,
  PALETTE,
  RED,
  STAR,
  TRANSPARENT,
  rgba,
} from '../../src/game/pixel/palette';
import { storeSections, storeSurfaces } from '../../src/game/pixel/storeSections';
import { CARD_ART_PX } from '../../src/game/story/art';

const art = (key: string): PixelBuffer => pixelArtFor(key)!;
const lit = (b: PixelBuffer): number => [...b.px].filter((c) => c !== TRANSPARENT).length;
const packs = PACK_STEPS.map((n) => art(storeKeys.pack(n)));

/** Relative luminance of a colour (WCAG). */
const lum = (rgb: readonly number[]): number => {
  const [r, g, b] = rgb.slice(0, 3).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

describe('M4i Store art', () => {
  it('draws every texture at its contract size, distinct, opaque and without a new colour', () => {
    expect(PALETTE.length).toBe(252);
    const hashes = new Set<number>();
    for (const t of storeTextures()) {
      const b = art(t.key);
      expect([b.w * CARD_ART_PX, b.h * CARD_ART_PX], t.key).toEqual([t.w, t.h]);
      expect(lit(b), t.key).toBeGreaterThan(80);
      for (const c of b.colours()) expect(rgba(c)[3], t.key).toBe(255);
      hashes.add(pixelHash(b));
    }
    expect(hashes.size).toBe(PACK_STEPS.length + 3);
    expect(STORE_PACK.w).toBe(STORE_PACK.h);
    expect(STORE_ICON).toBe(32);
    expect(lit(art(storeKeys.header))).toBe((STORE_HEADER.w * STORE_HEADER.h) / 4);
    for (const key of ['store.pack.0', 'store.pack.5', 'store.pack', 'store.nothing'])
      expect(pixelArtFor(key), key).toBeNull();
  });

  it('shows more Cryo-stock as more canisters of one size, and as nothing else', () => {
    const counts = PACK_STEPS.map((n) => PACK_CANISTERS[n]);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    // a canister's cap has one bright row of three: the only one of its kind in a pack
    const caps = (b: PixelBuffer): number => {
      const top = packs[0]!.bounds()!;
      const c = packs[0]!.get(top.x0 + 4, top.y0 + 1);
      let n = 0;
      for (let y = 1; y < b.h; y++)
        for (let x = 1; x < b.w - 4; x++)
          if (
            [0, 1, 2].every((i) => b.get(x + i, y) === c) &&
            b.get(x - 1, y) !== c &&
            b.get(x + 3, y) !== c
          )
            n++;
      return n;
    };
    expect(packs.map(caps)).toEqual(counts);
    packs.slice(1).forEach((b, i) => expect(lit(b)).toBeGreaterThan(lit(packs[i]!)));
    // no gold, sparkle, alarm or flash on anything for sale or on the offers
    const loud = new Set([...GOLD, ...STAR, ...FLASH, ...RED, ...ALERT, ...AMBER]);
    for (const b of [...packs, art(storeKeys.speed), art(storeKeys.ad)])
      expect([...b.colours()].filter((c) => loud.has(c))).toEqual([]);
  });

  it('stands out from every surface a sheet has, plain and in high contrast', () => {
    for (const high of [false, true])
      for (const { name, bg } of storeSurfaces(high)) {
        const under = lum([1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16)));
        for (const { key } of storeTextures()) {
          const b = art(key);
          const clear = [...b.px].filter(
            (c) => c !== TRANSPARENT && ratio(lum(rgba(c)), under) >= 3,
          ).length;
          if (key !== storeKeys.header)
            expect(clear / lit(b), `${key} ${name}`).toBeGreaterThan(0.2);
        }
      }
    // the dark outline closes every silhouette, so a light surface never eats an edge
    for (const b of [...packs, art(storeKeys.speed), art(storeKeys.ad)])
      for (let y = 0; y < b.h; y++) {
        const row = [...b.px.slice(y * b.w, (y + 1) * b.w)];
        const first = row.find((c) => c !== TRANSPARENT);
        if (first !== undefined) expect(first).toBe(OUTLINE);
      }
  });

  it('gives any number of packs a picture, in order', () => {
    const of = (n: number) => Array.from({ length: n }, (_, i) => packStep(i, n));
    expect(of(4)).toEqual([1, 2, 3, 4]);
    expect(of(3)).toEqual([1, 3, 4]);
    expect(of(2)).toEqual([1, 4]);
    expect(of(1)).toEqual([1]);
    expect(of(6).every((s, i, a) => i === 0 || s >= a[i - 1]!)).toBe(true);
  });

  it('gives back the large pictures and keeps the two icons timers use', () => {
    const held = new Set(storeTextures().map((t) => t.key));
    const textures = { exists: (k: string) => held.has(k), remove: (k: string) => held.delete(k) };
    releaseStoreArt({ textures } as unknown as Phaser.Scene);
    expect([...held].sort()).toEqual([storeKeys.ad, storeKeys.speed].sort());
  });

  it('paints every lab section', () => {
    for (const s of storeSections())
      for (const i of s.items) expect(lit(i.buf), `${s.sec} ${i.name}`).toBeGreaterThan(20);
  });
});
