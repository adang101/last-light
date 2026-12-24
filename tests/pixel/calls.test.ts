import { describe, expect, it } from 'vitest';
import { ARCHETYPES, CALL_OPEN, TWISTS } from '../../src/data/calls';
import type { TileType } from '../../src/shared/battle';
import { edenJobs } from '../../src/game/art3d/eden/bake';
import { STATUS_IDS } from '../../src/game/battle/fxArt';
import {
  CALL_CARD,
  CALL_REGIONS,
  CALL_TIMES,
  callCardKey,
  callCardTextures,
  callTime,
} from '../../src/game/calls/art';
import { REGION_ICONS, colonyKeys, regionTextures } from '../../src/game/colony/art';
import {
  CALL_ARCHETYPES,
  CALL_FRAMES,
  CALL_LAST_HOURS,
  CALL_RING_LAST,
  CALL_RING_STEPS,
  FRAMES,
  callRingKey,
  callRingLeft,
  edenKeys,
  edenTextures,
} from '../../src/game/eden/art';
import { setsForTheme, setFrameNames, bakeTileSet } from '../../src/game/pixel/tileAtlas';
import {
  CALL_SPRITE_FRAMES,
  callSiteTheme,
  callSprite,
  type CallSprite,
} from '../../src/game/pixel/boardThemes';
import type { PixelBuffer } from '../../src/game/pixel/buffer';
import { callSections } from '../../src/game/pixel/callSections';
import { pieceArt } from '../../src/game/pixel/eden/pieces';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { CALL_DEFS } from '../../src/game/pixel/icons/callIcons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import {
  ALERT,
  AMBER,
  BILE,
  PALETTE,
  SHADOW,
  SINEW,
  TEAL,
  TRANSPARENT,
  rgba,
} from '../../src/game/pixel/palette';
import { CARD_ART_PX, isLargeStoryArt, isPixelCard } from '../../src/game/story/art';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);
const lit = (b: PixelBuffer): number => [...b.px].filter((c) => c !== TRANSPARENT).length;
const has = (b: PixelBuffer, ramp: readonly number[]): number =>
  [...b.px].filter((c) => ramp.includes(c)).length;
const art = (key: string): PixelBuffer => pieceArt(key)!;
const callKeys = edenTextures().filter((t) => t.key.startsWith('eden.call.'));

describe('M4k markers on the war table', () => {
  it('draws every piece in every source, distinct, in palette and at its contract size', () => {
    const jobs = new Set(edenJobs().map((j) => j.key));
    const hashes = new Set<number>();
    expect(callKeys.length).toBe(10 * (CALL_FRAMES + 1) + 13 + CALL_RING_LAST * CALL_FRAMES + 2);
    for (const { key, frame } of callKeys) {
      expect(jobs.has(key), key).toBe(true);
      const b = art(key);
      expect([b.w * 2, b.h * 2], key).toEqual([FRAMES[frame].w, FRAMES[frame].h]);
      expect(inPalette(b), key).toBe(true);
      expect(lit(b), key).toBeGreaterThan(30);
      // only the shadows are translucent
      for (const c of b.colours())
        if (c !== TRANSPARENT && c !== SHADOW) expect(rgba(c)[3], key).toBe(255);
      hashes.add(pixelHash(b));
    }
    expect(hashes.size).toBe(callKeys.length);
  }, 60_000);

  it('has a marker for every archetype, told apart by its outline alone', () => {
    expect(CALL_ARCHETYPES).toEqual(ARCHETYPES.map((a) => a.id));
    const solid = CALL_ARCHETYPES.map((id) =>
      [...art(edenKeys.callMarker(id)).px].map((c) => c !== TRANSPARENT && c !== SHADOW),
    );
    solid.forEach((a, i) =>
      solid.slice(i + 1).forEach((b, k) => {
        const both = a.filter((v, n) => v && b[n]).length;
        const any = a.filter((v, n) => v || b[n]).length;
        const pair = `${CALL_ARCHETYPES[i]} / ${CALL_ARCHETYPES[i + 1 + k]}`;
        expect(both / any, pair).toBeLessThan(0.72);
      }),
    );
  });

  it('keeps a pulse gentle, and puts a spent call out', () => {
    for (const id of CALL_ARCHETYPES) {
      const [still, pulse, spent] = [
        art(edenKeys.callMarker(id)),
        art(edenKeys.callMarker(id, 1)),
        art(edenKeys.callSpent(id)),
      ];
      const moved = still.px.filter((c, i) => c !== pulse.px[i]).length;
      expect(moved, id).toBeGreaterThan(0);
      expect(moved / lit(still), id).toBeLessThan(0.4);
      expect(has(spent, [...TEAL, ...AMBER, ...ALERT]), id).toBe(0);
    }
  });

  it('empties the ring a block at a time and never shows an open call empty', () => {
    const full = Array.from({ length: CALL_RING_STEPS + 1 }, (_, n) =>
      has(art(edenKeys.callRing(n)), AMBER),
    );
    expect(full[0]).toBe(0);
    for (let n = 1; n < full.length; n++) expect(full[n]!, `${n}`).toBeGreaterThan(full[n - 1]!);
    expect(callRingLeft(0, 1200)).toBe(0);
    expect(callRingLeft(1, 1200)).toBe(1);
    expect(callRingLeft(1200, 1200)).toBe(CALL_RING_STEPS);
  });

  it('changes shape as well as colour in the last hours, whatever the call was open for', () => {
    const keys = new Set(callKeys.map((t) => t.key));
    for (const open of [CALL_OPEN[0], 28 * 60, CALL_OPEN[1]])
      for (let left = open; left >= 0; left -= 20)
        for (const f of [0, 1]) {
          const key = callRingKey(left, open, f);
          expect(keys.has(key), key).toBe(true);
          expect(key.startsWith('eden.call.last.')).toBe(left > 0 && left <= CALL_LAST_HOURS * 60);
        }
    const shape = (b: PixelBuffer): string => [...b.px].map((c) => (c ? 1 : 0)).join('');
    for (let n = 1; n <= CALL_RING_LAST; n++) {
      const last = art(edenKeys.callRingLast(n));
      expect(has(last, AMBER)).toBe(0);
      expect(shape(last)).not.toBe(shape(art(edenKeys.callRing(n))));
    }
  });

  it('stays small in memory', () => {
    const bytes = (dpr: number) =>
      callKeys.reduce((n, t) => n + FRAMES[t.frame].w * FRAMES[t.frame].h * 4 * (dpr / 2) ** 2, 0);
    // the whole set at half size (what the table loads), in RGBA
    expect(bytes(1)).toBeLessThan(1.1 * 1024 * 1024);
  });
});

describe('the probe wreck', () => {
  it('is smooth and grey: no gut showing until it is cut open', () => {
    const whole = art(edenKeys.feature('probe'));
    const cut = art(edenKeys.probe('stripped'));
    expect(has(whole, SINEW)).toBeLessThan(20);
    expect(has(cut, SINEW)).toBeGreaterThan(has(whole, SINEW) * 2);
    // one lens, and it is gone from the cut shell
    expect(has(whole, BILE)).toBeGreaterThan(0);
    expect(has(cut, BILE)).toBe(0);
  });
});

describe('M4k cards', () => {
  const list = callCardTextures();

  it('has a picture for every archetype in its regions at every hour, full and distinct', () => {
    expect(list.length).toBe(9 * CALL_REGIONS.length * CALL_TIMES.length + CALL_TIMES.length);
    const hashes = new Set<number>();
    for (const t of list) {
      const b = pixelArtFor(t.key)!;
      expect([b.w * CARD_ART_PX, b.h * CARD_ART_PX], t.key).toEqual([CALL_CARD.w, CALL_CARD.h]);
      expect(lit(b), t.key).toBe(b.px.length);
      expect(inPalette(b), t.key).toBe(true);
      hashes.add(pixelHash(b));
    }
    expect(hashes.size).toBe(list.length);
  }, 60_000);

  it('is made when shown and let go after, never loaded up front', () => {
    for (const t of list) expect(isPixelCard(t.key) && isLargeStoryArt(t.key), t.key).toBe(true);
    // one card at a phone's pixel ratio of 3
    expect(CALL_CARD.w * 3 * CALL_CARD.h * 3 * 4).toBeLessThan(1.6 * 1024 * 1024);
    // the next call of a kind is shown at another hour
    expect(new Set([1, 2, 3].map(callTime)).size).toBe(3);
    expect(callCardKey('pod_beacon', 'glass_flats', callTime(7))).toBe(
      callCardKey('pod_beacon', 'glass_flats', callTime(4)),
    );
  });
});

describe('M4k icons', () => {
  it('has one for every twist and every cost, distinct and in palette', () => {
    const ids = Object.keys(CALL_DEFS);
    for (const t of TWISTS) expect(ids).toContain(`call.twist.${t.id}`);
    for (const a of ARCHETYPES) expect(ids).toContain(`call.cost.${a.cost.id}`);
    const keys = new Set(regionTextures().map((t) => t.key));
    const hashes = new Set<number>();
    for (const id of ids) {
      const key = colonyKeys.regionIcon(id as (typeof REGION_ICONS)[number]);
      expect(keys.has(key), key).toBe(true);
      const b = pixelArtFor(key)!;
      expect([b.w, b.h]).toEqual([16, 16]);
      expect(inPalette(b)).toBe(true);
      expect(lit(b), id).toBeGreaterThan(40);
      hashes.add(pixelHash(b));
    }
    expect(hashes.size).toBe(ids.length);
    for (const id of ['guest', 'courier'] as const) expect(STATUS_IDS).toContain(id);
  });
});

describe('M4k battle dressing', () => {
  it('names a baked frame for every piece, frame, state and rotation', () => {
    const names = new Set(setFrameNames('calls'));
    const all: CallSprite[] = [
      'hard_light',
      'call_pod',
      'call_drone',
      'call_cache',
      'listening_core',
      'call_carrier',
      'call_console',
      'walk_out',
    ];
    for (const s of all)
      for (const rot of [0, 1, 2, 3] as const) {
        const n = CALL_SPRITE_FRAMES[s] ?? 1;
        for (let frame = 0; frame < n; frame++)
          expect(names.has(callSprite(s, rot, { frame })), `${s} ${frame}`).toBe(true);
        expect(names.has(callSprite(s, rot, { spent: true })), `${s} spent`).toBe(true);
      }
    expect(setsForTheme('canyon', 'call')).toEqual(expect.arrayContaining(['war', 'calls']));
    expect(setsForTheme('canyon', 'call_pod')).toEqual(expect.arrayContaining(['wreck', 'calls']));
    expect(setsForTheme('canyon', 'ground_war')).not.toContain('calls');
  });

  it('bakes its set in the palette and within its budget', () => {
    const { sheet } = bakeTileSet('calls');
    expect(inPalette(sheet)).toBe(true);
    // one byte a pixel: the battle keeps sheets indexed
    expect(sheet.w * sheet.h).toBeLessThan(400 * 1024);
  }, 60_000);

  it('turns the cover a call is about into what it is, and only that', () => {
    const rows = ['..........', '.FFFF..h..', '..h....h..', '..........', '.h.....F.h'];
    const tiles: TileType[][] = rows.map((r) =>
      [...r].map((c) => (c === 'F' ? 'full' : c === 'h' ? 'half' : 'open')),
    );
    const names = new Set(setFrameNames('calls'));
    const drawn = (id: (typeof CALL_ARCHETYPES)[number], x: number, y: number) => {
      const t = callSiteTheme(id, tiles, { x, y });
      return tiles.flatMap((row, v) =>
        row.flatMap((type, u) => {
          const f = type === 'open' ? null : (t?.piece?.(type, u, v, 1)?.frame ?? null);
          if (f) expect(names.has(f), f).toBe(true);
          return f ? [`${u},${v} ${f.split(':')[1]}`] : [];
        }),
      );
    };
    const pod = drawn('pod_beacon', 5, 1);
    expect(pod.filter((p) => p.endsWith('call_berm'))).toHaveLength(4);
    expect(pod).toContain('2,2 call_berm_low');
    expect(pod.some((p) => p.startsWith('7,4'))).toBe(false);
    expect(callSiteTheme('pod_beacon', tiles, { x: 5, y: 1 })!.surface!(5, 1)).toBe('scorch');
    expect(drawn('supply_column', 7, 0)).toEqual([
      '7,1 call_carrier',
      '7,2 call_carrier',
      '9,4 call_carrier_spent',
    ]);
    expect(drawn('downed_drone', 1, 3)).toEqual(['1,4 call_drone0']);
    expect(drawn('storm_salvage', 7, 3)).toHaveLength(4);
    expect(callSiteTheme('courier_hunt', tiles, { x: 1, y: 1 })).toBeNull();
  });
});

describe('the calls lab', () => {
  it('paints every section', () => {
    for (const s of callSections())
      for (const i of s.items) expect(lit(i.buf), `${s.sec} ${i.name}`).toBeGreaterThan(20);
  }, 60_000);
});
