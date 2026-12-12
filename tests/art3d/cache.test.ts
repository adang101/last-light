import { describe, expect, it } from 'vitest';
import {
  ART_VERSION,
  artKey,
  bakeScale,
  dprTier,
  gridSignature,
  viewportClass,
} from '../../src/game/art3d/cache';
import { facingIndex } from '../../src/game/art/provider';

describe('art cache keys', () => {
  it('include version, map and quality tier', () => {
    const k = artKey({ map: 'm1_skirmish', dpr: 2, what: 'unit:rifleman' });
    expect(k).toBe(`v${ART_VERSION}|m1_skirmish|t2|unit:rifleman`);
  });

  it('quantises dpr into tiers, so 2.0 and 3.0 share a bake', () => {
    expect(dprTier(1)).toBe(1);
    expect(dprTier(1.25)).toBe(1);
    expect(dprTier(1.5)).toBe(1.5);
    expect(dprTier(1.9)).toBe(1.5);
    expect(dprTier(2)).toBe(2);
    expect(dprTier(3)).toBe(2);
    expect(artKey({ map: 'a', dpr: 3, what: 'x' })).toBe(artKey({ map: 'a', dpr: 2, what: 'x' }));
    expect(artKey({ map: 'a', dpr: 1, what: 'x' })).not.toBe(
      artKey({ map: 'a', dpr: 2, what: 'x' }),
    );
  });

  it('differs per map and per image', () => {
    const a = artKey({ map: 'a', dpr: 2, what: 'unit:heavy' });
    expect(a).not.toBe(artKey({ map: 'b', dpr: 2, what: 'unit:heavy' }));
    expect(a).not.toBe(artKey({ map: 'a', dpr: 2, what: 'unit:medic' }));
  });

  it('bakes bigger sprites on denser screens', () => {
    expect(bakeScale(1)).toBeLessThan(bakeScale(1.5));
    expect(bakeScale(1.5)).toBeLessThan(bakeScale(2));
  });

  it('signs a grid so destroying cover changes the key', () => {
    const before = gridSignature([
      ['open', 'full'],
      ['half', 'destructible'],
    ]);
    const after = gridSignature([
      ['open', 'full'],
      ['half', 'open'],
    ]);
    expect(before).not.toBe(after);
    expect(before).toBe('.F/hD');
  });

  it('buckets viewports by class, not exact size', () => {
    expect(viewportClass(1440, 900)).toBe('landscape-M');
    expect(viewportClass(1450, 905)).toBe('landscape-M');
    expect(viewportClass(390, 844)).toBe('portrait-S');
    expect(viewportClass(1920, 1080)).toBe('landscape-L');
  });
});

describe('facing index', () => {
  it('maps the eight grid directions to eight distinct frames at every rotation', () => {
    const dirs = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ] as const;
    for (const rot of [0, 1, 2, 3] as const) {
      const seen = new Set(dirs.map(([x, y]) => facingIndex(x, y, rot)));
      expect(seen.size).toBe(8);
    }
  });

  it('faces the camera (index 0) when looking along +x+y at rotation 0', () => {
    expect(facingIndex(1, 1, 0)).toBe(0);
    expect(facingIndex(-1, -1, 0)).toBe(4);
    // A quarter turn of the camera changes which grid direction faces it.
    expect(facingIndex(1, -1, 1)).toBe(0);
  });
});
