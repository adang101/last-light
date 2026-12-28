import { describe, expect, it } from 'vitest';
import {
  CELL_W,
  CHARGE_FRAMES,
  CHARGE_LEVELS,
  DROP_TUBE_FRAMES,
  DROP_TUBE_STATES,
  DROP_TUBE_W,
  GROUND_ICON,
  GROUND_ICONS,
  HANGAR_UNIT_H,
  HANGAR_UNIT_W,
  HANGAR_NUMBERS,
  HANGAR_UNITS,
  ROOM_H,
  WEAPONS_FIRE_FRAMES,
  colonyKeys,
  groundTextures,
} from '../../src/game/colony/art';
import { groundPixelArt } from '../../src/game/colony/groundArt';
import { pixelColonyKey, pixelColonyKeys } from '../../src/game/colony/pixelArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { colonyJobs } from '../../src/game/art3d/colony/bake';
import {
  CINDER_DROP_FRAMES,
  ORBITAL_FRAMES,
  edenKeys,
  edenTextures,
} from '../../src/game/eden/art';
import { isGroundPiece } from '../../src/game/eden/groundDecals';
import { placeholderEdenSpecs } from '../../src/game/eden/placeholderArt';
import * as EG from '../../src/game/pixel/eden/ground';
import { pieceArt } from '../../src/game/pixel/eden/pieces';
import { AF } from '../../src/game/pixel/eden/inks';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { GROUND_ICON_IDS, groundIcon } from '../../src/game/pixel/icons/groundIcons';
import { PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import type { PixelBuffer } from '../../src/game/pixel/buffer';
import { tallHangarRoom } from '../../src/game/pixel/ship/tallHangar';
import { shipRoom } from '../../src/game/pixel/ship/rooms';
import { DROP_BAY, WEAPONS, capsAtTier } from '../../src/game/pixel/ship/groundRooms';
import * as SG from '../../src/game/pixel/ship/groundwar';
import { SOLDIER_CLASSES } from '../../src/game/pixel/soldier';
import {
  PIXEL_UNITS,
  PIXEL_UNIT_KINDS,
  UNIT_POSES,
  unitFrame,
  type PixelUnitKind,
} from '../../src/game/pixel/units';
import { FACINGS } from '../../src/game/pixel/soldier';
import { cinderKindOf, pixelKindOfUnit, supportKindOf } from '../../src/game/pixel/atlas';
import { PROP_ROTATIONS, propPiece } from '../../src/game/pixel/boardProps';
import { WAR_PROP_KINDS } from '../../src/game/pixel/boardWar';
import { setsForTheme, TILE_SETS } from '../../src/game/pixel/tileAtlas';
import { GROUND_WAR_FRAMES, groundWarSprite } from '../../src/game/pixel/boardThemes';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);
const lit = (b: PixelBuffer): number => [...b.px].filter((c) => c !== TRANSPARENT).length;
const hash = (b: PixelBuffer): number => pixelHash(b);

const SUPPORT: readonly PixelUnitKind[] = ['recon_drone', 'kit_turret', 'mule', 'bulldog'];

describe('M4e the ground war: battle units', () => {
  it('has Cinder drop armour for every soldier class, distinct from the class', () => {
    for (const cls of SOLDIER_CLASSES) {
      const kind = `cinder_${cls}` as PixelUnitKind;
      expect(PIXEL_UNIT_KINDS).toContain(kind);
      expect(cinderKindOf(cls as PixelUnitKind)).toBe(kind);
      const a = unitFrame(PIXEL_UNITS[kind], FACINGS[0], 'idle', 0);
      const b = unitFrame(PIXEL_UNITS[cls as PixelUnitKind], FACINGS[0], 'idle', 0);
      expect(inPalette(a)).toBe(true);
      expect(lit(a)).toBeGreaterThan(150);
      expect(hash(a)).not.toBe(hash(b));
    }
  }, 60_000);

  it('renders every support unit in every rotation and pose, in palette and deterministic', () => {
    for (const kind of SUPPORT) {
      const spec = PIXEL_UNITS[kind];
      const seen = new Set<number>();
      for (const f of FACINGS) {
        const b = unitFrame(spec, f, 'idle', 0);
        expect(b.w).toBe(spec.cell.w);
        expect(b.h).toBe(spec.cell.h);
        expect(inPalette(b)).toBe(true);
        expect(lit(b)).toBeGreaterThan(60);
        seen.add(hash(b));
      }
      expect(seen.size).toBeGreaterThanOrEqual(5);
      for (const p of UNIT_POSES)
        expect(lit(unitFrame(spec, FACINGS[2], p, 0))).toBeGreaterThan(30);
      expect(hash(unitFrame(spec, FACINGS[3], 'shoot', 1))).toBe(
        hash(unitFrame(spec, FACINGS[3], 'shoot', 1)),
      );
    }
  }, 60_000);

  it('maps the engine support units and Cinder soldiers onto their looks', () => {
    expect(supportKindOf({ defId: 'turret', nameKey: 'battle.unit.mule' })).toBe('mule');
    expect(supportKindOf({ defId: 'turret', nameKey: 'battle.unit.bulldog' })).toBe('bulldog');
    expect(supportKindOf({ defId: 'turret', id: 'k1' })).toBe('kit_turret');
    expect(supportKindOf({ defId: 'turret', id: 't3' })).toBeNull();
    expect(pixelKindOfUnit({ defId: 'rifleman', team: 'player', cinder: true })).toBe(
      'cinder_rifleman',
    );
  });
});

describe('M4e the ground war: board pieces', () => {
  it('bakes every war piece in every rotation, in palette and deterministic', () => {
    expect(TILE_SETS).toContain('war');
    expect(setsForTheme('farmland', 'ground_war')).toContain('war');
    for (const kind of WAR_PROP_KINDS)
      for (let r = 0; r < PROP_ROTATIONS; r++) {
        const p = propPiece(kind, r);
        expect(inPalette(p.buf)).toBe(true);
        expect(lit(p.buf)).toBeGreaterThan(20);
        expect(hash(propPiece(kind, r).buf)).toBe(hash(p.buf));
      }
  }, 60_000);

  it('names its frames by state', () => {
    expect(groundWarSprite('foundry_core', 1)).toBe('p:foundry_core:1');
    expect(groundWarSprite('foundry_core', 0, { spent: true })).toBe('p:foundry_core_spent:0');
    expect(GROUND_WAR_FRAMES).toBeDefined();
  });
});

describe('M4e the ground war: the cutaway', () => {
  it('paints the Drop Bay, the Weapons Deck and the three-deck Hangar at every tier, deterministic and distinct', () => {
    for (const type of ['drop_bay', 'weapons_deck'] as const) {
      const hashes = new Set<number>();
      for (const tier of [1, 2, 3] as const) {
        const a = shipRoom(type, tier, 2);
        expect(a.base.w).toBe(2 * CELL_W);
        expect(a.base.h).toBe(ROOM_H);
        expect(inPalette(a.base) && inPalette(a.fg)).toBe(true);
        expect(hash(shipRoom(type, tier, 2).base)).toBe(hash(a.base));
        hashes.add(hash(a.base));
      }
      expect(hashes.size).toBe(3);
    }
    const tall = [1, 2, 3].map((t) => tallHangarRoom(t).base);
    for (const b of tall) {
      expect(inPalette(b)).toBe(true);
      expect(b.h).toBeGreaterThan(2 * ROOM_H);
    }
    expect(new Set(tall.map(hash)).size).toBe(3);
    expect(DROP_BAY.tubes).toHaveLength(3);
    expect(WEAPONS.caps.map((_, i) => i)).toHaveLength(5);
    expect([1, 2, 3].map(capsAtTier)).toEqual([3, 4, 5]);
  }, 60_000);

  it('draws every overlay state and frame at its contract size', () => {
    expect(SG.TUBE_W).toBe(DROP_TUBE_W);
    expect(SG.TUBE_STATES).toEqual(DROP_TUBE_STATES);
    expect(SG.TUBE_FRAMES).toEqual(DROP_TUBE_FRAMES);
    expect(SG.CHARGE_LEVELS).toBe(CHARGE_LEVELS);
    expect(SG.CHARGE_FRAMES).toBe(CHARGE_FRAMES);
    expect(SG.FIRE_FRAMES).toBe(WEAPONS_FIRE_FRAMES);
    expect(SG.HANGAR_UNITS).toEqual(HANGAR_UNITS);
    expect([SG.HANGAR_UNIT_W, SG.HANGAR_UNIT_H]).toEqual([HANGAR_UNIT_W, HANGAR_UNIT_H]);
    const levels = new Set<number>();
    for (let lv = 0; lv < CHARGE_LEVELS; lv++) levels.add(lit(SG.weaponsCharge(lv, 0)));
    expect(levels.size).toBe(CHARGE_LEVELS);
    expect(lit(SG.weaponsCharge(0, 0))).toBe(0);
    for (const t of groundTextures()) {
      const b = groundPixelArt(t.key);
      expect(b, t.key).not.toBeNull();
      if (!b) continue;
      expect(inPalette(b)).toBe(true);
      if (!t.key.startsWith('colony.icon.')) {
        expect([b.w, b.h]).toEqual([t.w, t.h]);
        if (!t.key.startsWith('colony.ground.charge.0.')) expect(lit(b), t.key).toBeGreaterThan(0);
      }
      expect(hash(groundPixelArt(t.key)!)).toBe(hash(b));
    }
  }, 60_000);

  it('is in every colony art source', () => {
    const tex = groundTextures();
    let n = 0;
    for (const s of DROP_TUBE_STATES) n += DROP_TUBE_FRAMES[s];
    expect(tex).toHaveLength(
      n +
        CHARGE_LEVELS * CHARGE_FRAMES +
        WEAPONS_FIRE_FRAMES +
        HANGAR_UNITS.length +
        HANGAR_NUMBERS +
        GROUND_ICONS.length,
    );
    const keys = new Set(pixelColonyKeys());
    const specs = new Set(placeholderSpecs().map((s) => s.key));
    const jobs = new Set(colonyJobs().map((j) => j.key));
    for (const t of tex) {
      expect(specs.has(t.key), t.key).toBe(true);
      expect(jobs.has(t.key), t.key).toBe(true);
      if (t.key.startsWith('colony.icon.')) expect(pixelArtFor(t.key), t.key).not.toBeNull();
      else {
        expect(keys.has(t.key), t.key).toBe(true);
        expect(pixelColonyKey(t.key)).not.toBeNull();
      }
    }
    expect(colonyKeys.dropTube('launch', 2)).toBe('colony.ground.tube.launch.2');
  }, 60_000);
});

describe('M4e the ground war: icons', () => {
  it('draws every ground icon, distinct, in palette', () => {
    expect([...GROUND_ICON_IDS].sort()).toEqual([...GROUND_ICONS].sort());
    const hashes = new Set<number>();
    for (const id of GROUND_ICON_IDS) {
      const b = groundIcon(id);
      expect([b.w, b.h]).toEqual([16, 16]);
      expect(inPalette(b)).toBe(true);
      expect(lit(b)).toBeGreaterThan(20);
      hashes.add(hash(b));
      expect(pixelArtFor(`colony.icon.ground.${id}`)).not.toBeNull();
    }
    expect(hashes.size).toBe(GROUND_ICON_IDS.length);
    expect(GROUND_ICON).toBe(32);
  });
});

describe('M4e the ground war: the war table', () => {
  it('draws the pylon, the Foundry ruin and the strike and drop frames in every source', () => {
    const tex = edenTextures();
    const keys = [
      edenKeys.feature('pylon'),
      edenKeys.foundryRuin,
      ...Array.from({ length: ORBITAL_FRAMES }, (_, f) => edenKeys.orbitalStrike(f)),
      ...Array.from({ length: CINDER_DROP_FRAMES }, (_, f) => edenKeys.cinderDrop(f)),
    ];
    expect(EG.ORBITAL_FRAMES).toBe(ORBITAL_FRAMES);
    expect(EG.CINDER_DROP_FRAMES).toBe(CINDER_DROP_FRAMES);
    const specs = new Set(placeholderEdenSpecs().map((s) => s.key));
    const hashes = new Set<number>();
    for (const k of keys) {
      expect(
        tex.some((t) => t.key === k),
        k,
      ).toBe(true);
      expect(specs.has(k), k).toBe(true);
      expect(isGroundPiece(k)).toBe(true);
      const b = pieceArt(k);
      expect(b, k).not.toBeNull();
      if (!b) continue;
      expect([b.w, b.h]).toEqual([AF.model.w, AF.model.h]);
      expect(inPalette(b)).toBe(true);
      expect(lit(b)).toBeGreaterThan(30);
      hashes.add(hash(b));
    }
    expect(hashes.size).toBe(keys.length);
    expect(hash(pieceArt(edenKeys.feature('pylon'))!)).not.toBe(
      hash(pieceArt(edenKeys.feature('relay'))!),
    );
  }, 60_000);
});
