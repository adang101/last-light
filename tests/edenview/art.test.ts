import { describe, expect, it } from 'vitest';
import { ARCHETYPES } from '../../src/data/calls';
import { FEATURE_IDS, TERRAIN_IDS } from '../../src/data/eden/terrain';
import { IMPROVEMENT_IDS } from '../../src/data/eden/improvements';
import { HEX_DIRECTIONS } from '../../src/shared/eden/hex';
import { MISSION_KINDS } from '../../src/shared/missions/actions';
import { RUN_ORDERS, SHUTTLE_UPGRADE_IDS } from '../../src/data/eden/shuttle';
import { TIER_NAME_KEYS } from '../../src/data/aegis/balance';
import type { RunOrder } from '../../src/shared/colony/types';
import {
  CONTESTED_FRAMES,
  DECAL,
  FOG_VARIANTS,
  FRAMES,
  GLYPH,
  MARKER,
  HEX_DIRS,
  HEX_R,
  MODEL,
  ROW_H,
  SETTLEMENT_TIERS,
  TERRAIN_VARIANTS,
  TILE,
  edenKeys,
  edenTextures,
  hexToScreen,
  screenToHex,
  terrainVariant,
  type AlertTierGlyph,
  type TerrainLook,
} from '../../src/game/eden/art';
import { placeholderEdenSpecs } from '../../src/game/eden/placeholderArt';

/** The keys the contract promises, enumerated from the rules' data (not from edenTextures). */
function contractKeys(): string[] {
  const keys: string[] = [];
  for (const t of TERRAIN_IDS) {
    for (let v = 0; v < TERRAIN_VARIANTS; v++) keys.push(edenKeys.terrain(t, v));
    keys.push(edenKeys.site(t));
  }
  for (let v = 0; v < FOG_VARIANTS; v++) keys.push(edenKeys.fog(v));
  for (const f of FEATURE_IDS) keys.push(edenKeys.feature(f));
  for (const i of IMPROVEMENT_IDS) if (i !== 'road') keys.push(edenKeys.improvement(i));
  keys.push(edenKeys.construction, edenKeys.shuttle, edenKeys.roadHub, edenKeys.backdrop);
  for (const s of SETTLEMENT_TIERS) keys.push(edenKeys.settlement(s));
  for (let d = 0; d < HEX_DIRS; d++)
    keys.push(edenKeys.river(d), edenKeys.road(d), edenKeys.border(d), edenKeys.zone(d));
  keys.push(
    edenKeys.borderFill,
    edenKeys.zoneFill,
    edenKeys.select,
    edenKeys.hover,
    edenKeys.pulse,
  );
  // Missions on the war table.
  keys.push(edenKeys.squad, edenKeys.dropship, edenKeys.battleBeacon);
  // M4c: Covering fire over the shuttle.
  keys.push(edenKeys.covering(0), edenKeys.covering(1));
  for (const k of MISSION_KINDS) keys.push(edenKeys.target(k));
  keys.push(edenKeys.intel('partial'), edenKeys.intel('full'));
  for (let d = 0; d < HEX_DIRS; d++) keys.push(edenKeys.route(d));
  for (let d = 0; d < HEX_DIRS; d++) keys.push(edenKeys.strikeRoute(d)); // M4h
  keys.push(edenKeys.pod('unknown'), edenKeys.pod('known'));
  // The Aegis answers (M3d).
  for (let d = 0; d < HEX_DIRS; d++) keys.push(edenKeys.wallSegment(d));
  keys.push(edenKeys.wallCore, edenKeys.attackWarning, edenKeys.aegisInbound);
  keys.push(edenKeys.aegisForce, edenKeys.aegisLaunch, edenKeys.lock);
  for (let f = 0; f < CONTESTED_FRAMES; f++) keys.push(edenKeys.contested(f));
  for (const o of ['evaded', 'damaged', 'shot_down'] as const) keys.push(edenKeys.intercept(o));
  for (const o of Object.keys(RUN_ORDERS) as RunOrder[]) keys.push(edenKeys.runOrder(o));
  for (const u of SHUTTLE_UPGRADE_IDS) keys.push(edenKeys.upgrade(u));
  for (let t = 1; t <= TIER_NAME_KEYS.length; t++)
    keys.push(edenKeys.alertTier(t as AlertTierGlyph));
  // Act I story (M3e): the story missions' sites and the story-mission beacon.
  for (const id of ['escape_pod', 'lander_wreck', 'sentinel_line'] as const)
    keys.push(edenKeys.storySite(id));
  keys.push(edenKeys.storyBeacon);
  // M4g: Act II's sites, the probe wreck's states, the Long Convoy and its two routes.
  for (const id of ['survey_team', 'plough', 'plough_down'] as const)
    keys.push(edenKeys.actTwoSite(id));
  for (const p of ['skiff', 'stripped', 'buried'] as const) keys.push(edenKeys.probe(p));
  for (const l of ['ready', 'halted', 'ambushed', 'arrived'] as const)
    keys.push(edenKeys.convoy(l));
  for (const f of [0, 1]) for (const w of [false, true]) keys.push(edenKeys.convoy('moving', f, w));
  for (const r of ['river', 'highway'] as const)
    for (let d = 0; d < HEX_DIRECTIONS.length; d++) keys.push(edenKeys.convoyRoute(r, d));
  // M4a: Precursor salvage on Dig Sites and vault hexes.
  keys.push(edenKeys.salvageSite, edenKeys.salvagePickup);
  // M4j: the Kindlings' wreck markers (sixteen numbers, two pulse frames) and the beacon fix.
  for (let n = 1; n <= 16; n++) for (let f = 0; f < 2; f++) keys.push(edenKeys.kindlingWreck(n, f));
  keys.push(edenKeys.kindlingFix);
  // M4d: the Signal: pulses by level, quiet washes and edges, the Pylon's field, the sweep and the recon craft.
  for (let l = 1; l <= 4; l++) for (let f = 0; f < 3; f++) keys.push(edenKeys.signalPulse(l, f));
  for (let l = 1; l <= 3; l++) keys.push(edenKeys.signalQuiet(l));
  for (let d = 0; d < HEX_DIRS; d++) keys.push(edenKeys.signalEdge(d));
  for (let f = 0; f < 2; f++) keys.push(edenKeys.pylonField(f));
  for (let f = 0; f < 4; f++) keys.push(edenKeys.sweep(f));
  for (let f = 0; f < 2; f++) keys.push(edenKeys.recon(f));
  // M4e: the ground war: the orbital strike, the Cinder drop, the destroyed Foundry.
  for (let f = 0; f < 4; f++) keys.push(edenKeys.orbitalStrike(f));
  for (let f = 0; f < 4; f++) keys.push(edenKeys.cinderDrop(f));
  keys.push(edenKeys.foundryRuin);
  // M4f: the Act II regions: regional looks, the Silverrun, a road past a building, restoration, the second shuttle.
  for (const [look, n] of Object.entries({ farmland: 6, meadow: 3, fused: 6, rim: 3, restored: 3 }))
    for (let v = 0; v <= n; v++)
      keys.push(
        v < n ? edenKeys.look(look as TerrainLook, v) : edenKeys.lookSite(look as TerrainLook),
      );
  for (let d = 0; d < HEX_DIRS; d++) keys.push(edenKeys.broadRiver(d));
  for (let st = 0; st < 3; st++) keys.push(edenKeys.restoring(st));
  keys.push(edenKeys.roadLoop, edenKeys.uplinkSilent, edenKeys.restorable, edenKeys.shuttleSecond);
  // M4k: the calls from Eden: ten markers (two pulse frames, and spent), the time ring and its last hours, two marks.
  for (const { id } of ARCHETYPES)
    keys.push(edenKeys.callMarker(id, 0), edenKeys.callMarker(id, 1), edenKeys.callSpent(id));
  for (let n = 0; n <= 12; n++) keys.push(edenKeys.callRing(n));
  for (let n = 1; n <= 4; n++) keys.push(edenKeys.callRingLast(n, 0), edenKeys.callRingLast(n, 1));
  keys.push(edenKeys.callLink, edenKeys.callLead);
  return keys;
}

describe('Eden art contract', () => {
  it('lists every texture the rules can need, exactly once', () => {
    const keys = edenTextures().map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual([...contractKeys()].sort());
    expect(HEX_DIRS).toBe(HEX_DIRECTIONS.length);
  });

  it('the placeholder covers every key at the contract sizes', () => {
    const specs = placeholderEdenSpecs();
    expect(specs.map((s) => s.key).sort()).toEqual([...contractKeys()].sort());
    for (const s of specs) {
      expect([s.w, s.h]).toEqual([FRAMES[s.frame].w, FRAMES[s.frame].h]);
    }
    const frame = new Map(specs.map((s) => [s.key, s.frame]));
    expect(frame.get(edenKeys.terrain('flats', 0))).toBe('tile');
    expect(frame.get(edenKeys.fog(0))).toBe('tile');
    expect(frame.get(edenKeys.settlement(1))).toBe('model');
    expect(frame.get(edenKeys.river(0))).toBe('decal');
    expect(frame.get(edenKeys.squad)).toBe('marker');
    expect(frame.get(edenKeys.dropship)).toBe('shuttle');
    expect(frame.get(edenKeys.battleBeacon)).toBe('model');
    expect(frame.get(edenKeys.target('assault'))).toBe('decal');
    expect(frame.get(edenKeys.intel('full'))).toBe('decal');
    expect(frame.get(edenKeys.route(5))).toBe('decal');
    expect(frame.get(edenKeys.pod('known'))).toBe('glyph');
  });

  it('mission keys are distinct per kind, level, direction and mark', () => {
    const keys = [
      ...MISSION_KINDS.map((k) => edenKeys.target(k)),
      edenKeys.intel('partial'),
      edenKeys.intel('full'),
      ...Array.from({ length: HEX_DIRS }, (_, d) => edenKeys.route(d)),
      edenKeys.pod('unknown'),
      edenKeys.pod('known'),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    // Routes never collide with roads (same arm geometry, different key family).
    expect(edenKeys.route(0)).not.toBe(edenKeys.road(0));
    // The squad marker is smaller than a model; glyphs are square icons centred on their anchor.
    expect(MARKER.w).toBeLessThan(MODEL.w);
    expect(GLYPH.w).toBe(GLYPH.h);
    expect(GLYPH.anchor).toEqual({ x: GLYPH.w / 2, y: GLYPH.h / 2 });
  });

  it('anchors sit inside their frames, and the hex top fits the tile and decal', () => {
    for (const f of Object.values(FRAMES)) {
      expect(f.anchor.x).toBeGreaterThan(0);
      expect(f.anchor.x).toBeLessThan(f.w);
      expect(f.anchor.y).toBeGreaterThan(0);
      expect(f.anchor.y).toBeLessThan(f.h);
    }
    const halfW = (HEX_R * Math.sqrt(3)) / 2;
    for (const f of [TILE, DECAL, MODEL]) {
      expect(f.anchor.x - halfW).toBeGreaterThanOrEqual(0);
      expect(f.anchor.x + halfW).toBeLessThanOrEqual(f.w);
    }
    expect(TILE.anchor.y + (2 * ROW_H) / 3).toBeLessThanOrEqual(TILE.h);
  });

  it('hexToScreen and screenToHex round-trip, and neighbours are one pitch apart', () => {
    for (let q = -4; q <= 4; q++) {
      for (let r = -4; r <= 4; r++) {
        const p = hexToScreen(q, r);
        expect(screenToHex(p.x, p.y)).toEqual({ q, r });
        expect(screenToHex(p.x + 20, p.y - 15)).toEqual({ q, r });
      }
    }
    const a = hexToScreen(0, 0);
    const e = hexToScreen(1, 0);
    expect(e.x - a.x).toBeCloseTo(HEX_R * Math.sqrt(3));
    expect(hexToScreen(0, 1).y - a.y).toBeCloseTo(ROW_H);
    // Direction 1 (north-east) is up and to the right on screen.
    const ne = hexToScreen(HEX_DIRECTIONS[1]!.q, HEX_DIRECTIONS[1]!.r);
    expect(ne.x).toBeGreaterThan(0);
    expect(ne.y).toBeLessThan(0);
  });

  it('terrain variants are stable and in range', () => {
    const seen = new Set<number>();
    for (let q = -5; q <= 5; q++)
      for (let r = -5; r <= 5; r++) {
        const v = terrainVariant(q, r);
        expect(v).toBe(terrainVariant(q, r));
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(TERRAIN_VARIANTS);
        seen.add(v);
      }
    expect(seen.size).toBe(TERRAIN_VARIANTS);
  });
});
