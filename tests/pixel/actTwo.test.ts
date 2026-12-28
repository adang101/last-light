import { describe, expect, it } from 'vitest';
import { REGION_ICONS, colonyKeys, regionTextures } from '../../src/game/colony/art';
import {
  ACT_TWO_SITE_ART,
  CONVOY_FRAMES,
  CONVOY_LOOKS,
  CONVOY_ROUTE_ART,
  FRAMES,
  PROBE_STATES,
  edenKeys,
  edenTextures,
  hexToScreen,
} from '../../src/game/eden/art';
import { planMap } from '../../src/game/eden/mapPlan';
import { edenJobs } from '../../src/game/art3d/eden/bake';
import { actTwoSections } from '../../src/game/pixel/actTwoSections';
import type { PixelBuffer } from '../../src/game/pixel/buffer';
import { pieceArt } from '../../src/game/pixel/eden/pieces';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { ACT_TWO_DEFS } from '../../src/game/pixel/icons/actTwoIcons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { REGION_ICON_IDS } from '../../src/game/pixel/icons/regionIcons';
import { signalIcon } from '../../src/game/pixel/icons/signalIcons';
import { PALETTE, TRANSPARENT, rgba } from '../../src/game/pixel/palette';
import { ACT_TWO_PICTURES } from '../../src/game/pixel/story/actTwoCards';
import {
  CONVOY_FRAME_MS,
  actTwoModels,
  convoyLanes,
  convoyLook,
  convoyMarkers,
} from '../../src/game/squads/convoyLayers';
import {
  CARD_ART_PX,
  ENDING_TEXT,
  PORTRAIT_EXPRESSIONS,
  STORY_CAST,
  TITLE_BAND,
  actTwoStoryTextures,
  pixelCardScale,
  portraitKey,
  storyKeys,
} from '../../src/game/story/art';
import { EVENT_SPEAKER, chapterCardKey, nextCard } from '../../src/game/story/storyModel';
import { ACT_TWO_EVENTS } from '../../src/data/campaign/actTwo';
import { createColony } from '../../src/shared/colony';
import type { ColonyState, ConvoyState } from '../../src/shared/colony';
import { newConvoy } from '../../src/shared/campaign/convoy';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);
const lit = (b: PixelBuffer): number => [...b.px].filter((c) => c !== TRANSPARENT).length;

const isCard = (key: string): boolean => key.startsWith('story.act2.card.');

/** The war-table keys of the story. */
const TABLE_KEYS: string[] = [
  ...ACT_TWO_SITE_ART.map((id) => edenKeys.actTwoSite(id)),
  ...PROBE_STATES.map((p) => edenKeys.probe(p)),
  ...CONVOY_LOOKS.map((l) => edenKeys.convoy(l)),
  ...Array.from({ length: CONVOY_FRAMES }, (_, f) => edenKeys.convoy('moving', f, true)),
  edenKeys.convoy('moving', 1),
  ...CONVOY_ROUTE_ART.flatMap((r) => [0, 1, 2, 3, 4, 5].map((d) => edenKeys.convoyRoute(r, d))),
];

function actTwo(edit: (s: ColonyState) => void = () => undefined): ColonyState {
  const s = createColony(5, 0);
  s.campaign.mode = 'story';
  s.campaign.act = 2;
  s.campaign.phase = 'chapter';
  s.campaign.chapter = 6;
  s.campaign.sites = { probe_wreck: '2,2', survey_team: '3,1', plough: '4,0' };
  edit(s);
  return s;
}

const onRoad = (more: Partial<ConvoyState>): ColonyState =>
  actTwo((s) => {
    s.campaign.phase = 'convoy';
    s.campaign.act2 = {
      boarding: 'repelled',
      boardingId: null,
      convoy: {
        ...newConvoy(),
        status: 'moving',
        route: 'highway',
        path: ['0,0', '1,0', '2,0'],
        costs: [10, 20],
        total: 30,
        ambushAt: [15],
        ...more,
      },
    };
  });

describe('M4g the war table', () => {
  it('draws every story piece in every source, distinct, in palette and at its contract size', () => {
    const tex = new Map(edenTextures().map((t) => [t.key, t]));
    const jobs = new Set(edenJobs().map((j) => j.key));
    const hashes = new Set<number>();
    expect([...tex.keys()].filter((k) => k.startsWith('eden.act2.')).sort()).toEqual(
      [...TABLE_KEYS].sort(),
    );
    for (const k of TABLE_KEYS) {
      expect(jobs.has(k), k).toBe(true);
      const b = pieceArt(k)!;
      const f = FRAMES[tex.get(k)!.frame];
      expect([b.w * 2, b.h * 2], k).toEqual([f.w, f.h]);
      expect(inPalette(b), k).toBe(true);
      expect(lit(b), k).toBeGreaterThan(30);
      expect(pixelHash(pieceArt(k)!)).toBe(pixelHash(b));
      hashes.add(pixelHash(b));
    }
    expect(hashes.size).toBe(TABLE_KEYS.length);
  }, 60_000);

  it('keeps the two lanes apart, so one hex can show both', () => {
    for (let d = 0; d < 6; d++) {
      const a = pieceArt(edenKeys.convoyRoute('river', d))!;
      const b = pieceArt(edenKeys.convoyRoute('highway', d))!;
      const both = [...a.px].filter((c, i) => c !== TRANSPARENT && b.px[i] !== TRANSPARENT).length;
      expect(both / lit(a), `dir ${d}`).toBeLessThan(0.25);
    }
  });

  it('shows what the story has done to the probe wreck, and leaves Act I alone', () => {
    const wreck = (edit: (s: ColonyState) => void) => actTwoModels(actTwo(edit)).get('2,2');
    expect(wreck(() => undefined)).toBeUndefined();
    expect(wreck((s) => s.campaign.flags.push('wreck_skiff'))).toBe(edenKeys.probe('skiff'));
    expect(wreck((s) => s.campaign.flags.push('wreck_skiff', 'wreck_reached'))).toBeUndefined();
    expect(wreck((s) => (s.campaign.choices.wreck = 'strip'))).toBe(edenKeys.probe('stripped'));
    expect(wreck((s) => (s.campaign.choices.wreck = 'bury'))).toBe(edenKeys.probe('buried'));
    expect(actTwoModels(actTwo((s) => (s.campaign.act = 1))).size).toBe(0);
  });

  it('puts the Plough on the table for the finale, and its wreck after', () => {
    const plough = (edit: (s: ColonyState) => void) => actTwoModels(actTwo(edit)).get('4,0');
    expect(plough(() => undefined)).toBeUndefined();
    expect(plough((s) => (s.campaign.phase = 'plough'))).toBe(edenKeys.actTwoSite('plough'));
    expect(plough((s) => s.campaign.won.push('plough'))).toBe(edenKeys.actTwoSite('plough_down'));
  });

  it('draws the changed probe in place of the feature, and both lanes under it', () => {
    const plan = planMap({
      hexes: [
        {
          q: 0,
          r: 0,
          region: 'glass_flats',
          terrain: 'glass',
          river: false,
          revealed: true,
          feature: 'probe',
        },
      ],
      settlements: [],
      actTwo: new Map([['0,0', edenKeys.probe('buried')]]),
      convoy: new Map([['0,0', { river: [0], highway: [0, 3] }]]),
    })[0]!.layers.map((l) => l.key);
    expect(plan).not.toContain(edenKeys.feature('probe'));
    expect(plan.at(-1)).toBe(edenKeys.probe('buried'));
    expect(plan.filter((k) => k.startsWith('eden.act2.route.'))).toEqual([
      edenKeys.convoyRoute('river', 0),
      edenKeys.convoyRoute('highway', 0),
      edenKeys.convoyRoute('highway', 3),
    ]);
  });

  it('moves the column along its road and says when it is stopped or under fire', () => {
    expect(convoyLook(actTwo())).toBeNull();
    const at = (s: ColonyState, t = 0, still = false) => convoyMarkers(s, t, still)[0]!;
    const rolling = onRoad({ progress: 5 });
    const [a, b] = [hexToScreen(0, 0), hexToScreen(1, 0)];
    expect(at(rolling)).toMatchObject({ kind: 'convoy', hex: '0,0', x: (a.x + b.x) / 2 });
    expect(at(rolling, CONVOY_FRAME_MS).key).toBe(edenKeys.convoy('moving', 1));
    expect(at(rolling, CONVOY_FRAME_MS, true).key).toBe(edenKeys.convoy('moving', 0));
    expect(at(onRoad({ progress: 5, path: ['1,0', '0,0'], costs: [10] })).key).toBe(
      edenKeys.convoy('moving', 0, true),
    );
    expect(at(onRoad({ progress: 15 })).key).toBe(edenKeys.convoy('halted'));
    expect(at(onRoad({ progress: 15, attackId: 'x' })).key).toBe(edenKeys.convoy('ambushed'));
    const lanes = convoyLanes(rolling);
    expect([...lanes.keys()]).toEqual(['0,0', '1,0', '2,0']);
    expect(lanes.get('1,0')!.highway).toHaveLength(2);
    expect(lanes.get('1,0')!.river).toBeUndefined();
    const home = onRoad({ status: 'arrived', progress: 30 });
    home.campaign.phase = 'plough';
    expect(at(home)).toMatchObject({ hex: '2,0', key: edenKeys.convoy('arrived') });
    home.campaign.phase = 'complete';
    expect(convoyMarkers(home)).toEqual([]);
  });
});

describe('M4g icons', () => {
  it('serves every story icon, distinct and in palette', () => {
    const ids = Object.keys(ACT_TWO_DEFS);
    expect([...REGION_ICON_IDS].sort()).toEqual([...REGION_ICONS].sort());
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
    // the Signal's convoy line wears the same crawler
    expect(lit(signalIcon('source.convoy'))).toBeGreaterThan(40);
  });
});

describe('M4g story pictures and portraits', () => {
  it('draws every card and ending at its size, distinct, with room for the words', () => {
    const hashes = new Set<number>();
    const keys = actTwoStoryTextures().filter((t) => !t.key.includes('.portrait.'));
    expect(keys.map((t) => t.key.split('.').at(-1)).sort()).toEqual(
      Object.keys(ACT_TWO_PICTURES).sort(),
    );
    for (const t of keys) {
      const b = pixelArtFor(t.key)!;
      expect([b.w * CARD_ART_PX, b.h * CARD_ART_PX], t.key).toEqual([t.w, t.h]);
      expect(lit(b), t.key).toBe(b.px.length);
      expect(inPalette(b)).toBe(true);
      hashes.add(pixelHash(b));
      const words = isCard(t.key) ? TITLE_BAND : ENDING_TEXT;
      let bright = 0;
      for (let y = words.y / 2; y < (words.y + words.h) / 2; y++)
        for (let x = words.x / 2; x < (words.x + words.w) / 2; x++) {
          const [r, g, bl] = rgba(b.get(x, y));
          if (r * 0.3 + g * 0.59 + bl * 0.11 > 60) bright++;
        }
      // a card's band is dark; an ending's sky has a few stars
      expect(bright, t.key).toBeLessThan(isCard(t.key) ? 1 : 120);
    }
    expect(hashes.size).toBe(keys.length);
  }, 60_000);

  it('dresses every officer for Act II and leaves Act I as it was', () => {
    for (const who of STORY_CAST)
      for (const e of PORTRAIT_EXPRESSIONS) {
        const one = pixelArtFor(portraitKey(who, e, 1))!;
        const two = pixelArtFor(portraitKey(who, e, 2))!;
        expect(portraitKey(who, e)).toBe(storyKeys.portrait(who, e));
        expect([two.w, two.h]).toEqual([one.w, one.h]);
        expect(pixelHash(two), `${who} ${e}`).not.toBe(pixelHash(one));
      }
  });

  it('shows Act II its own cards and faces', () => {
    const s = actTwo((c) => (c.campaign.chapter = 5));
    // Act I's finale card has been read; Act II's fifth chapter still shows
    const card = nextCard(s, (id) => id === 'chapter:5' || id === 'act2:opening')!;
    expect(card).toMatchObject({ art: storyKeys.actTwoCard('chapter5'), act: 2 });
    expect(chapterCardKey(5)).toBe(storyKeys.chapter(5));
    expect(chapterCardKey(0)).toBe(storyKeys.chapter(1));
    expect(chapterCardKey(9, 2)).toBe(storyKeys.actTwoCard('chapter9'));
    for (const e of ACT_TWO_EVENTS) expect(EVENT_SPEAKER[e.id], e.id).toBeDefined();
  });

  it('shows pixel cards at whole device pixels', () => {
    for (const dpr of [1, 2, 3])
      for (const k of [0.6, 1.02, 1.4]) {
        const s = pixelCardScale(k, dpr) * CARD_ART_PX * dpr;
        expect(s).toBeCloseTo(Math.round(s), 6);
        expect(s).toBeGreaterThanOrEqual(1);
      }
  });
});

describe('the Act II lab', () => {
  it('paints every section', () => {
    for (const s of actTwoSections())
      for (const i of s.items) expect(lit(i.buf), `${s.sec} ${i.name}`).toBeGreaterThan(20);
  }, 60_000);
});
