import { describe, expect, it } from 'vitest';
import { FEATURE_IDS, TERRAIN_IDS } from '../../src/data/eden/terrain';
import { IMPROVEMENT_IDS } from '../../src/data/eden/improvements';
import { HEX_DIRECTIONS } from '../../src/shared/eden/hex';
import {
  DECAL,
  FOG_VARIANTS,
  FRAMES,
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
