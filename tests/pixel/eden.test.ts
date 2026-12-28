import { describe, expect, it } from 'vitest';
import { FRAMES, edenKeys, edenTextures } from '../../src/game/eden/art';
import { chooseEdenArt } from '../../src/game/eden/artSource';
import { placeholderEdenArt } from '../../src/game/eden/placeholderArt';
import { pixelEdenArt, pixelZoomStep } from '../../src/game/eden/pixelArt';
import { snapLimits, snapZoom, stepZoom } from '../../src/game/eden/mapView';
import { edenPixelArt } from '../../src/game/pixel/eden/index';
import { AF } from '../../src/game/pixel/eden/inks';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { GHOST, OUTLINE, PALETTE, SHADOW, TRANSPARENT, WASH } from '../../src/game/pixel/palette';
import {
  TITLE_LAYERS,
  TITLE_SHIP_STRIP,
  titleArtScale,
  titleLayers,
  titleScene,
} from '../../src/game/pixel/title';

/** Palette entries with alpha: the board may use only these translucent ones. */
const TRANSLUCENT = new Set<number>([...WASH, SHADOW, ...GHOST]);

describe('P4 war table pixel art', () => {
  const art = edenPixelArt();

  it('draws every key of the Eden contract at half its nominal frame (1 art px = 2 nominal px)', () => {
    for (const t of edenTextures()) {
      const b = art.get(t.key);
      expect(b, t.key).toBeDefined();
      const f = FRAMES[t.frame];
      expect([b!.w * 2, b!.h * 2], t.key).toEqual([f.w, f.h]);
      expect(AF[t.frame].ax * 2, t.key).toBe(f.anchor.x);
      expect(AF[t.frame].ay * 2, t.key).toBe(f.anchor.y);
      expect(b!.colours().size, t.key).toBeGreaterThan(0);
      expect(
        b!.px.every((c) => c < PALETTE.length),
        t.key,
      ).toBe(true);
    }
  }, 60_000);

  it('is deterministic and keeps distinct pieces distinct', () => {
    const again = edenPixelArt();
    for (const [k, b] of art) expect(pixelHash(again.get(k)!), k).toBe(pixelHash(b));
    const distinct = (keys: string[]) =>
      expect(new Set(keys.map((k) => pixelHash(art.get(k)!))).size).toBe(keys.length);
    distinct(
      ['flats', 'forest', 'canyon', 'mountains', 'glass', 'ash', 'coast'].map((t) =>
        edenKeys.terrain(t as 'flats', 0),
      ),
    );
    distinct([0, 1, 2, 3, 4, 5].map(edenKeys.route));
    distinct(['scout', 'gather', 'capture', 'assault'].map((k) => edenKeys.target(k as 'scout')));
    distinct([1, 2, 3, 4, 5].map((t) => edenKeys.alertTier(t as 1)));
  }, 60_000);

  it('keeps the table opaque except the washes and contact shadows, and outlines hex plinths', () => {
    for (const t of edenTextures()) {
      if (t.frame === 'card' || t.frame === 'icon' || t.frame === 'backdrop') continue;
      for (const c of art.get(t.key)!.colours()) {
        if (!PALETTE[c]!.endsWith('ff') && PALETTE[c]!.length > 7)
          expect(TRANSLUCENT.has(c), `${t.key} uses translucent ${PALETTE[c]}`).toBe(true);
      }
    }
    const tile = art.get(edenKeys.terrain('flats', 0))!;
    // the plinth's leftmost opaque pixel on the hex's middle row is the outline
    const y = AF.tile.ay;
    let x = 0;
    while (tile.get(x, y) === TRANSPARENT) x++;
    expect(tile.get(x, y)).toBe(OUTLINE);
  }, 60_000);

  it('is the default war table; ?art=3d and ?art=2d keep the legacy art', async () => {
    expect(await chooseEdenArt({ webgl: true, search: '', loaders: [] })).toBe(pixelEdenArt);
    expect(await chooseEdenArt({ webgl: false, search: '' })).toBe(pixelEdenArt);
    expect(await chooseEdenArt({ webgl: true, search: '?art=2d' })).toBe(placeholderEdenArt);
    const legacy = { baked: true, load: async () => undefined };
    expect(
      await chooseEdenArt({
        webgl: true,
        search: '?art=3d',
        loaders: [async () => ({ eden3dArt: legacy })],
      }),
    ).toBe(legacy);
  });

  it('snaps the zoom to whole device px per art px', () => {
    const step = pixelZoomStep(2);
    expect(step).toBe(0.25);
    const l = snapLimits({ min: 0.34, max: 1.35 }, step);
    expect(l).toEqual({ min: 0.25, max: 1.25 });
    expect(snapZoom(0.42, step, l)).toBe(0.5);
    expect(snapZoom(3, step, l)).toBe(1.25);
    expect(stepZoom(0.5, step, 1, l)).toBe(0.75);
    expect(stepZoom(0.25, step, -1, l)).toBe(0.25);
    // dpr 1.5: thirds
    const s15 = pixelZoomStep(1.5);
    expect(snapZoom(0.7, s15, snapLimits({ min: 0.3, max: 1.4 }, s15)) * 2 * 1.5).toBeCloseTo(2);
  });
});

describe('P5 title key art', () => {
  it('paints every layer at the viewport size, deterministically, in portrait and landscape', () => {
    for (const [w, h] of [
      [195, 422],
      [366, 206],
    ]) {
      const layers = titleLayers(w, h);
      expect([...layers.keys()]).toEqual([...TITLE_LAYERS]);
      for (const b of layers.values()) expect([b.w, b.h]).toEqual([w, h]);
      const a = titleScene(w, h);
      // the sky layer covers everything: no hole in the flattened scene
      expect(a.px.every((c) => c !== TRANSPARENT)).toBe(true);
      expect(pixelHash(titleScene(w, h))).toBe(pixelHash(a));
      expect(pixelHash(titleScene(w, h, 3))).not.toBe(pixelHash(a));
    }
  }, 60_000);

  it('flies the whole ship over the wordmark on a phone, clear of every button', () => {
    for (const [w, h] of [
      [195, 422],
      [180, 370],
      [206, 458],
    ] as const) {
      // prettier-ignore
      const b = titleLayers(w, h).get('ship')!;
      let x0: number = w;
      let [x1, y1, n] = [0, 0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (b.get(x, y)) [x0, x1, y1, n] = [Math.min(x0, x), Math.max(x1, x), y, n + 1];
      expect(n).toBeGreaterThan(800);
      expect(x1 - x0).toBeGreaterThan(w * 0.35);
      expect(x0).toBeGreaterThan(0);
      expect(x1).toBeLessThan(w - 1);
      expect(y1).toBeLessThan(h * TITLE_SHIP_STRIP);
    }
  });
  it('picks a whole art pixel size of about 400 art px on the long side', () => {
    expect(titleArtScale(780, 1688)).toBe(4);
    expect(titleArtScale(2560, 1440)).toBe(6);
    expect(titleArtScale(300, 200)).toBe(2);
  });
});
