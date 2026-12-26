import { describe, expect, it } from 'vitest';
import {
  CELL_W,
  HULL_BAYS,
  HULL_BAY_SINK,
  REGION_ICON,
  REGION_ICONS,
  ROOM_H,
  VAULT_SURGE_FRAMES,
  CRYO_THAW_FRAMES,
  colonyKeys,
  regionTextures,
} from '../../src/game/colony/art';
import { planFx, planHullFx } from '../../src/game/colony/IncidentFx';
import { deckY } from '../../src/game/colony/shipHull';
import { pixelColonyKey, pixelColonyKeys } from '../../src/game/colony/pixelArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { regionPixelArt } from '../../src/game/colony/regionArt';
import { colonyJobs } from '../../src/game/art3d/colony/bake';
import { edenJobs } from '../../src/game/art3d/eden/bake';
import {
  FRAMES,
  LOOK_VARIANTS,
  RESTORE_STAGES,
  TERRAIN_LOOKS,
  edenKeys,
  edenTextures,
  lookVariant,
  restoreStage,
  terrainLook,
} from '../../src/game/eden/art';
import { planMap, restorableHexes, tileKey } from '../../src/game/eden/mapPlan';
import { pieceArt } from '../../src/game/pixel/eden/pieces';
import type { PixelBuffer } from '../../src/game/pixel/buffer';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { REGION_ICON_IDS, regionIcon } from '../../src/game/pixel/icons/regionIcons';
import { PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import { regionsSections } from '../../src/game/pixel/regionsSections';
import * as SR from '../../src/game/pixel/ship/regions';
import { shipRoom } from '../../src/game/pixel/ship/rooms';
import { REGIONS } from '../../src/data/eden/regions';
import { WAKE_COUNT } from '../../src/data/eden/cryo';
import { createColony } from '../../src/shared/colony';
import type { ColonyState, EdenHex, Room } from '../../src/shared/colony';
import { HEX_DIRECTIONS } from '../../src/shared/eden/hex';
import { startIncident } from '../../src/shared/vault/incidents';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);
const lit = (b: PixelBuffer): number => [...b.px].filter((c) => c !== TRANSPARENT).length;
const hash = (b: PixelBuffer): number => pixelHash(b);
const hex = (h: Partial<EdenHex>): EdenHex => ({
  q: 0,
  r: 0,
  region: 'silverrun_basin',
  terrain: 'flats',
  river: false,
  revealed: true,
  ...h,
});

/** The war-table keys this slice adds. */
const TABLE_KEYS: string[] = [
  ...TERRAIN_LOOKS.flatMap((l) => [
    ...Array.from({ length: LOOK_VARIANTS[l] }, (_, v) => edenKeys.look(l, v)),
    edenKeys.lookSite(l),
  ]),
  ...HEX_DIRECTIONS.map((_, d) => edenKeys.broadRiver(d)),
  ...Array.from({ length: RESTORE_STAGES }, (_, s) => edenKeys.restoring(s)),
  edenKeys.roadLoop,
  edenKeys.uplinkSilent,
  edenKeys.restorable,
  edenKeys.shuttleSecond,
  edenKeys.feature('probe'),
];

describe('M4f the regions: the war table', () => {
  it('keeps the palette within its 256 colours', () => {
    expect(PALETTE.length).toBeLessThanOrEqual(256);
  });

  it('draws every piece in every source, distinct, in palette and at its contract size', () => {
    const tex = new Map(edenTextures().map((t) => [t.key, t]));
    const jobs = new Set(edenJobs().map((j) => j.key));
    const hashes = new Set<number>();
    for (const k of TABLE_KEYS) {
      const t = tex.get(k);
      expect(t, k).toBeDefined();
      expect(jobs.has(k), k).toBe(true);
      const b = pieceArt(k);
      expect(b, k).not.toBeNull();
      if (!b || !t) continue;
      // art px are two world units
      expect([b.w * 2, b.h * 2], k).toEqual([FRAMES[t.frame].w, FRAMES[t.frame].h]);
      expect(inPalette(b), k).toBe(true);
      expect(lit(b), k).toBeGreaterThan(30);
      expect(hash(pieceArt(k)!)).toBe(hash(b));
      hashes.add(hash(b));
    }
    expect(hashes.size).toBe(TABLE_KEYS.length);
  }, 60_000);

  it('gives each region its own ground, and leaves Ashfall as it was', () => {
    expect(terrainLook(hex({}))).toBe('farmland');
    expect(terrainLook(hex({ river: true }))).toBe('meadow');
    expect(terrainLook(hex({ terrain: 'canyon' }))).toBe('rim');
    expect(terrainLook(hex({ region: 'glass_flats', terrain: 'glass' }))).toBe('fused');
    expect(terrainLook(hex({ region: 'glass_flats', terrain: 'flats' }))).toBe('restored');
    for (const terrain of ['flats', 'canyon', 'glass', 'ash'] as const)
      expect(terrainLook(hex({ region: 'ashfall_canyon', terrain }))).toBeNull();
    expect(tileKey(hex({}), true)).toBe(edenKeys.lookSite('farmland'));
  });

  it('never puts one variant on two neighbours, and uses them all', () => {
    for (const n of new Set(Object.values(LOOK_VARIANTS))) {
      const seen = new Set<number>();
      for (let q = -12; q <= 12; q++)
        for (let r = -12; r <= 12; r++) {
          const v = lookVariant(q, r, n);
          seen.add(v);
          for (const d of HEX_DIRECTIONS) expect(lookVariant(q + d.q, r + d.r, n)).not.toBe(v);
        }
      expect([...seen].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
    }
  });

  const keysAt = (hexes: EdenHex[], at: string, extra = {}) =>
    planMap({ hexes, settlements: [], ...extra })
      .find((p) => p.key === at)!
      .layers.map((l) => l.key);

  it('takes the road round a building and through an empty hex', () => {
    const farm = keysAt([hex({ improvement: 'farm', road: true })], '0,0');
    expect(farm).toContain(edenKeys.roadLoop);
    expect(farm).not.toContain(edenKeys.roadHub);
    expect(farm.at(-1)).toBe(edenKeys.improvement('farm'));
    const bare = keysAt([hex({ improvement: 'road' })], '0,0');
    expect(bare).toContain(edenKeys.roadHub);
    expect(bare).not.toContain(edenKeys.roadLoop);
  });

  it('puts out an Uplink once a settlement holds it', () => {
    const up = [hex({ feature: 'uplink' })];
    expect(keysAt(up, '0,0').at(-1)).toBe(edenKeys.feature('uplink'));
    const held = keysAt(up, '0,0', { settlements: [{ q: 1, r: 0, held: ['0,0', '1,0'] }] });
    expect(held.at(-1)).toBe(edenKeys.uplinkSilent);
  });

  it('stakes ash that can be restored and shows the work by stages', () => {
    const ash = [hex({ terrain: 'ash' })];
    expect(keysAt(ash, '0,0')).not.toContain(edenKeys.restorable);
    expect(keysAt(ash, '0,0', { restorable: new Set(['0,0']) })).toContain(edenKeys.restorable);
    expect([10, 6, 3, 0].map((left) => restoreStage(left, 10))).toEqual([0, 1, 2, 2]);
    const work = keysAt([hex({ terrain: 'ash', restoring: 1 })], '0,0', {
      restorable: new Set(['0,0']),
    });
    expect(work).toContain(edenKeys.restoring(RESTORE_STAGES - 1));
    expect(work).not.toContain(edenKeys.restorable);
    expect(restorableHexes(createColony(3, 0)).size).toBe(0); // not before Ash Restoration
  });

  it('draws the Silverrun broad and Ashfall’s stream as it was', () => {
    const run = [hex({ river: true }), hex({ q: 1, river: true })];
    expect(keysAt(run, '0,0')).toContain(edenKeys.broadRiver(0));
    const stream = run.map((h) => ({ ...h, region: 'ashfall_canyon' as const }));
    expect(keysAt(stream, '0,0')).toContain(edenKeys.river(0));
  });
});

describe('M4f the regions: the cutaway', () => {
  it('paints the Rec Deck and the Precursor Vault at every tier', () => {
    const hashes = new Set<number>();
    for (const type of ['rec_deck', 'precursor_vault'] as const)
      for (const tier of [1, 2, 3] as const) {
        const a = shipRoom(type, tier, 2);
        expect([a.base.w, a.base.h]).toEqual([2 * CELL_W, ROOM_H]);
        expect(inPalette(a.base) && inPalette(a.fg)).toBe(true);
        expect(hash(shipRoom(type, tier, 2).base)).toBe(hash(a.base));
        hashes.add(hash(a.base));
      }
    expect(hashes.size).toBe(6);
  }, 60_000);

  it('is in every colony art source, every frame its own picture', () => {
    expect(SR.VAULT_SURGE_FRAMES).toBe(VAULT_SURGE_FRAMES);
    expect(SR.CRYO_THAW_FRAMES).toBe(CRYO_THAW_FRAMES);
    const keys = new Set(pixelColonyKeys());
    const specs = new Set(placeholderSpecs().map((s) => s.key));
    const jobs = new Set(colonyJobs().map((j) => j.key));
    const hashes = new Set<number>();
    const tex = regionTextures();
    for (const t of tex) {
      const b = regionPixelArt(t.key);
      expect(b, t.key).not.toBeNull();
      if (!b) continue;
      hashes.add(hash(b));
      expect(inPalette(b), t.key).toBe(true);
      expect(specs.has(t.key), t.key).toBe(true);
      expect(jobs.has(t.key), t.key).toBe(true);
      if (t.key.startsWith('colony.icon.')) expect(pixelArtFor(t.key), t.key).not.toBeNull();
      else {
        expect([b.w, b.h], t.key).toEqual([t.w, t.h]);
        expect(keys.has(t.key), t.key).toBe(true);
        expect(pixelColonyKey(t.key)).not.toBeNull();
      }
    }
    expect(hashes.size).toBe(tex.length);
  }, 60_000);

  it('shows as many sleepers as a wake brings', () => {
    expect([1, 2, 3].map(SR.podsAtTier)).toEqual([...WAKE_COUNT]);
  });

  it('stands the bays on the hull, clear of the tower and of each other', () => {
    const items = planHullFx(createColony(3, 0));
    expect(items.map((i) => i.id)).toEqual(['hull:cryo', 'hull:shuttle']);
    for (const i of items) {
      expect(i.layer).toBe('hull');
      // flat plate under the whole of it
      for (const x of [i.x + 4, i.x + i.w / 2, i.x + i.w - 4])
        expect(i.y + i.h).toBe(deckY(x, 2) + HULL_BAY_SINK);
    }
    const [cryo, shuttle] = items;
    expect(cryo!.x).toBeGreaterThan(shuttle!.x + HULL_BAYS.shuttle.w);
  });

  it('follows the bays’ tiers, a thaw and a lost shuttle', () => {
    const s: ColonyState = createColony(3, 0);
    const [cryo, bay] = planHullFx(s);
    expect(cryo!.keys).toEqual([colonyKeys.cryoBay(1, 'idle', 0)]);
    expect(bay!.keys).toEqual([colonyKeys.shuttleBay(1, 'home')]);
    s.military.hull.cryo_bay.tier = 2;
    s.military.hull.cryo_bay.thawing = { count: 6, remaining: 30, startedAt: 0 };
    s.military.hull.shuttle_bay.tier = 3;
    s.eden.shuttle.destroyed = true;
    const [warm, lost] = planHullFx(s);
    expect(warm!.keys).toHaveLength(CRYO_THAW_FRAMES);
    expect(warm!.keys[0]).toBe(colonyKeys.cryoBay(2, 'thaw', 0));
    expect(warm!.ms).toBeGreaterThan(0);
    expect(lost!.keys).toEqual([colonyKeys.shuttleBay(3, 'lost')]);
  });

  it('wakes the whole Vault in a reactivation surge, and only the Vault', () => {
    const s = createColony(3, 0);
    s.vault.incidents = [];
    const other = s.rooms[0]!;
    const vault: Room = { ...other, id: 'v', type: 'precursor_vault', cells: 2 };
    s.rooms.push(vault);
    startIncident(s, 'surge', vault, 'reactivation', 0, []);
    startIncident(s, 'surge', other, 'reactivation', 0, []);
    const items = planFx(s).filter((i) => i.id.includes(':surge'));
    const mine = items.filter((i) => i.id.startsWith('v:'));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.keys).toHaveLength(VAULT_SURGE_FRAMES);
    expect(mine[0]!.keys[0]).toBe(colonyKeys.vaultSurge(0));
    expect(items.some((i) => i.keys.includes(colonyKeys.surge(0)))).toBe(true);
  });
});

describe('M4f the regions: icons and the lab', () => {
  it('draws every region icon, distinct, in palette', () => {
    expect([...REGION_ICON_IDS].sort()).toEqual([...REGION_ICONS].sort());
    for (const r of REGIONS) expect(REGION_ICON_IDS).toContain(`region.${r.id}`);
    const hashes = new Set<number>();
    for (const id of REGION_ICON_IDS) {
      const b = regionIcon(id);
      expect([b.w, b.h]).toEqual([16, 16]);
      expect(inPalette(b)).toBe(true);
      expect(lit(b), id).toBeGreaterThan(20);
      hashes.add(hash(b));
    }
    expect(hashes.size).toBe(REGION_ICON_IDS.length);
    expect(REGION_ICON).toBe(32);
  });

  it('paints every section of the lab', () => {
    const all = regionsSections();
    expect(all.length).toBeGreaterThan(8);
    for (const s of all) for (const i of s.items) expect(lit(i.buf), i.name).toBeGreaterThan(20);
    expect(regionsSections('icons')).toHaveLength(1);
  }, 60_000);
});
