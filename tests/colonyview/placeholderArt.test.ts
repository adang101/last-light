import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROOMS } from '../../src/data/colony/rooms';
import { RESOURCE_IDS, STOCK_IDS } from '../../src/shared/colony/types';
import {
  BACKDROP_H,
  CELL_H,
  CELL_W,
  COLONIST_FRAMES,
  COLONIST_H,
  COLONIST_VARIANTS,
  COLONIST_W,
  BREACH_FRAMES,
  FIRE_FRAMES,
  INCIDENT_ICONS,
  LAB_ACTIVE_FRAMES,
  LANCE_FRAMES,
  SHIELD_CHARGE_STATES,
  SURGE_FRAMES,
  VIGIL_FRAMES,
  WARN_FRAMES,
  LIFT_CAR_H,
  LIFT_CAR_W,
  LIFT_HEAD_H,
  LIFT_W,
  ROCK_VARIANTS,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  SIDE_MARGIN_R,
  SLAB_H,
  BOARDER_FRAMES,
  DEFENSE_ICONS,
  FLAK_FRAMES,
  KILL_FRAMES,
  MEMORIAL_STEPS,
  SKIFF_FRAMES,
  CORE_FRAMES,
  COMMS_FRAMES,
  SIGNAL_ICONS,
  CHARGE_FRAMES,
  CHARGE_LEVELS,
  DROP_TUBE_FRAMES,
  DROP_TUBE_STATES,
  GROUND_ICONS,
  HANGAR_NUMBERS,
  HANGAR_UNITS,
  WEAPONS_FIRE_FRAMES,
  CRYO_THAW_FRAMES,
  REGION_ICONS,
  VAULT_SURGE_FRAMES,
  colonyKeys,
} from '../../src/game/colony/art';
import {
  colonistFrameNames,
  drawSpec,
  placeholderColonyArt,
  placeholderSpecs,
} from '../../src/game/colony/placeholderArt';

/** The keys the art contract defines, enumerated from the data (not from the implementation). */
function contractKeys(): string[] {
  const keys: string[] = [];
  for (const def of ROOMS) {
    // Every room reaches tier 3 (M4a; the Bridge by its fixed upgrade in M4b).
    for (const tier of [1, 2, 3] as const) {
      for (let cells = def.minCells; cells <= def.maxCells; cells++) {
        keys.push(colonyKeys.room(def.id, tier, cells));
      }
    }
  }
  for (const cells of [1, 2, 3]) keys.push(colonyKeys.construction(cells));
  for (let v = 0; v < ROCK_VARIANTS; v++) keys.push(colonyKeys.rock(v));
  keys.push(colonyKeys.empty, colonyKeys.surface, colonyKeys.slab, colonyKeys.backdrop);
  keys.push(colonyKeys.liftShaft, colonyKeys.liftPit, colonyKeys.liftCar, colonyKeys.liftHead);
  for (const r of RESOURCE_IDS) keys.push(colonyKeys.tray(r));
  for (let v = 0; v < COLONIST_VARIANTS; v++) keys.push(colonyKeys.colonist(v));
  // Vault incidents (M3e).
  for (let f = 0; f < FIRE_FRAMES; f++) keys.push(colonyKeys.fire(f));
  for (let f = 0; f < BREACH_FRAMES; f++) keys.push(colonyKeys.breach(f));
  for (let f = 0; f < SURGE_FRAMES; f++) keys.push(colonyKeys.surge(f));
  for (let f = 0; f < LANCE_FRAMES; f++) keys.push(colonyKeys.lance(f));
  for (const cells of [1, 2, 3]) keys.push(colonyKeys.wrecked(cells), colonyKeys.repair(cells));
  for (const c of SHIELD_CHARGE_STATES) keys.push(colonyKeys.shieldCharge(c));
  for (let f = 0; f < WARN_FRAMES; f++) keys.push(colonyKeys.warning(f));
  keys.push(colonyKeys.responders, colonyKeys.injured);
  for (const k of INCIDENT_ICONS) keys.push(colonyKeys.incident(k));
  for (let f = 0; f < VIGIL_FRAMES; f++) keys.push(colonyKeys.vigil(f));
  // Research and salvage (M4a).
  for (const cells of [1, 2, 3])
    for (let f = 0; f < LAB_ACTIVE_FRAMES; f++) keys.push(colonyKeys.labActive(cells, f));
  for (const id of STOCK_IDS)
    for (const size of ['bar', 'inline'] as const) keys.push(colonyKeys.stock(id, size));
  // Ship defense (M4c).
  for (let s = 0; s < MEMORIAL_STEPS; s++) keys.push(colonyKeys.memorial(s));
  for (let f = 0; f < BOARDER_FRAMES; f++) keys.push(colonyKeys.boarders(f));
  for (let f = 0; f < SKIFF_FRAMES; f++) keys.push(colonyKeys.skiff(f));
  for (let f = 0; f < FLAK_FRAMES; f++) keys.push(colonyKeys.flak(f));
  for (let f = 0; f < KILL_FRAMES; f++) keys.push(colonyKeys.skiffDown(f));
  for (const id of DEFENSE_ICONS) keys.push(colonyKeys.defenseIcon(id));
  // The Signal (M4d).
  for (let f = 0; f < CORE_FRAMES; f++) keys.push(colonyKeys.coreActive(f));
  for (const m of ['broadcast', 'tight'] as const)
    for (let f = 0; f < COMMS_FRAMES; f++) keys.push(colonyKeys.commsActive(m, f));
  for (const id of SIGNAL_ICONS) keys.push(colonyKeys.signalIcon(id));
  // The ground war (M4e).
  for (const st of DROP_TUBE_STATES)
    for (let f = 0; f < DROP_TUBE_FRAMES[st]; f++) keys.push(colonyKeys.dropTube(st, f));
  for (let lv = 0; lv < CHARGE_LEVELS; lv++)
    for (let f = 0; f < CHARGE_FRAMES; f++) keys.push(colonyKeys.weaponsCharge(lv, f));
  for (let f = 0; f < WEAPONS_FIRE_FRAMES; f++) keys.push(colonyKeys.weaponsFire(f));
  for (const u of HANGAR_UNITS) keys.push(colonyKeys.hangarUnit(u));
  for (let n = 1; n <= HANGAR_NUMBERS; n++) keys.push(colonyKeys.hangarNo(n));
  for (const id of GROUND_ICONS) keys.push(colonyKeys.groundIcon(id));
  // The Act II regions (M4f).
  for (let f = 0; f < VAULT_SURGE_FRAMES; f++) keys.push(colonyKeys.vaultSurge(f));
  for (const tier of [1, 2, 3] as const) {
    keys.push(colonyKeys.cryoBay(tier, 'idle', 0));
    for (let f = 0; f < CRYO_THAW_FRAMES; f++) keys.push(colonyKeys.cryoBay(tier, 'thaw', f));
    keys.push(colonyKeys.shuttleBay(tier, 'home'), colonyKeys.shuttleBay(tier, 'lost'));
  }
  for (const id of REGION_ICONS) keys.push(colonyKeys.regionIcon(id));
  return keys;
}

/** A 2D context that accepts every call and gradient, and counts the drawing it was asked for. */
function recordingContext() {
  let calls = 0;
  const target: Record<string, unknown> = {};
  const ctx: CanvasRenderingContext2D = new Proxy(target, {
    get(t, prop: string) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient')
        return () => ({ addColorStop: () => undefined });
      if (prop in t) return t[prop];
      return () => {
        calls++;
      };
    },
    set(t, prop: string, value) {
      t[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls: () => calls };
}

describe('placeholder colony art', () => {
  it('covers every texture key of the contract exactly once', () => {
    const keys = placeholderSpecs().map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual([...contractKeys()].sort());
  });

  it('draws at the contract sizes', () => {
    const byKey = new Map(placeholderSpecs().map((s) => [s.key, s]));
    for (const def of ROOMS) {
      for (let cells = def.minCells; cells <= def.maxCells; cells++) {
        const s = byKey.get(colonyKeys.room(def.id, 1, cells))!;
        const decks = def.decks ?? 1;
        expect([s.w, s.h]).toEqual([
          cells * CELL_W + 2 * ROOM_PAD_X,
          decks * CELL_H + (decks - 1) * SLAB_H + ROOM_PAD_TOP,
        ]);
      }
    }
    for (let v = 0; v < ROCK_VARIANTS; v++) {
      expect(byKey.get(colonyKeys.rock(v))).toMatchObject({ w: CELL_W, h: CELL_H });
    }
    expect(byKey.get(colonyKeys.liftShaft)).toMatchObject({ w: LIFT_W, h: CELL_H + SLAB_H });
    expect(byKey.get(colonyKeys.liftPit)).toMatchObject({ w: LIFT_W, h: SLAB_H });
    expect(byKey.get(colonyKeys.liftCar)).toMatchObject({ w: LIFT_CAR_W, h: LIFT_CAR_H });
    expect(byKey.get(colonyKeys.liftHead)).toMatchObject({
      w: LIFT_W,
      h: LIFT_HEAD_H,
    });
    expect(byKey.get(colonyKeys.empty)).toMatchObject({ w: CELL_W, h: CELL_H });
    expect(byKey.get(colonyKeys.surface)).toMatchObject({ w: CELL_W, h: CELL_H });
    expect(byKey.get(colonyKeys.slab)).toMatchObject({ w: CELL_W, h: SLAB_H });
    expect(byKey.get(colonyKeys.backdrop)).toMatchObject({
      // 24 columns and the bulkhead, which is as wide as one
      w: 25 * CELL_W + SIDE_MARGIN_R,
      h: BACKDROP_H + CELL_H,
    });
    const sheet = byKey.get(colonyKeys.colonist(0))!;
    expect(sheet.h).toBe(COLONIST_H);
    expect(sheet.w).toBe(COLONIST_W * colonistFrameNames().length);
  });

  it('names colonist frames pose + index for every pose', () => {
    const names = colonistFrameNames();
    for (const pose of ['idle', 'walk', 'work'] as const) {
      for (let i = 0; i < COLONIST_FRAMES[pose]; i++) expect(names).toContain(`${pose}${i}`);
    }
    expect(names).toHaveLength(COLONIST_FRAMES.idle + COLONIST_FRAMES.walk + COLONIST_FRAMES.work);
  });

  it('draws every texture without error', () => {
    for (const spec of placeholderSpecs()) {
      const { ctx, calls } = recordingContext();
      drawSpec(ctx, spec);
      expect(calls(), spec.key).toBeGreaterThan(0);
    }
  });

  describe('load', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('registers every key, and the colonist frames, on the scene', async () => {
      const { ctx } = recordingContext();
      vi.stubGlobal('document', {
        createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
      });
      const added = new Map<string, { frames: Map<string, number[]> }>();
      const scene = {
        textures: {
          exists: (key: string) => added.has(key),
          remove: (key: string) => added.delete(key),
          addCanvas: (key: string) => {
            const tex = {
              frames: new Map<string, number[]>(),
              add(name: string, _src: number, x: number, y: number, w: number, h: number) {
                tex.frames.set(name, [x, y, w, h]);
              },
            };
            added.set(key, tex);
            return tex;
          },
        },
      };
      expect(placeholderColonyArt.baked).toBe(false);
      await placeholderColonyArt.load(scene as never, 2);
      for (const key of contractKeys()) expect(added.has(key), key).toBe(true);
      const sheet = added.get(colonyKeys.colonist(3))!;
      expect([...sheet.frames.keys()].sort()).toEqual([...colonistFrameNames()].sort());
      expect(sheet.frames.get('idle0')).toEqual([0, 0, COLONIST_W * 2, COLONIST_H * 2]);
      expect(sheet.frames.get('walk2')![0]).toBe((COLONIST_FRAMES.idle + 2) * COLONIST_W * 2);
      // loading twice replaces rather than duplicates
      await placeholderColonyArt.load(scene as never, 2);
      expect(added.size).toBe(contractKeys().length);
    });
  });
});
