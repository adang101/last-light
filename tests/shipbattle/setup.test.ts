import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createColony } from '../../src/shared/colony/state';
import { migrateColony } from '../../src/shared/colony/migrate';
import { isAboard } from '../../src/shared/colony/colonists';
import {
  applyShipBattleOutcome,
  autoShipBattle,
  createShipBattle,
  giveOrder,
  replayShipBattle,
  shipBattleOutcome,
  shipBattleSetup,
  stepShipBattle,
} from '../../src/shared/shipbattle';
import type { ShipBattleSetup, ShipBattleState } from '../../src/shared/shipbattle';
import { MAX_CREW } from '../../src/data/shipbattle/balance';
import type { ColonyState } from '../../src/shared/colony/types';
import { ENEMY_IDS, setupFor } from './helpers';
import { shipColony } from './ships';

/** Every colony saved in the tests' fixtures, as the game would load it. */
const saved: [string, ColonyState][] = readdirSync('tests').flatMap((area) => {
  const dir = join('tests', area, 'fixtures');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .flatMap((f): [string, ColonyState][] => {
      const raw = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>;
      const state = (raw.state ?? raw) as Record<string, unknown>;
      return Array.isArray(state.rooms) && Array.isArray(state.colonists)
        ? [[`${area}/${f}`, migrateColony(state)]]
        : [];
    });
});

const unique = (ids: string[]): boolean => new Set(ids).size === ids.length;

/** The same people and rooms as the setup, each once, each in a room that exists. */
function intact(s: ShipBattleState, setup: ShipBattleSetup): void {
  expect(s.crew.map((p) => p.id)).toEqual(setup.crew.map((p) => p.id));
  expect(s.rooms.map((r) => r.id)).toEqual(setup.rooms.map((r) => r.id));
  for (const p of s.crew) {
    expect(s.rooms.some((r) => r.id === p.roomId)).toBe(true);
    expect(p.health).toBeGreaterThanOrEqual(0);
    expect(p.health).toBeLessThanOrEqual(1000);
    expect(Number.isFinite(p.px) && Number.isFinite(p.py)).toBe(true);
  }
  for (const r of s.rooms) {
    expect(r.integrity).toBeGreaterThanOrEqual(0);
    expect(r.integrity).toBeLessThanOrEqual(1000);
  }
  expect(s.hull).toBeGreaterThanOrEqual(0);
  expect(s.hull).toBeLessThanOrEqual(s.hullMax);
}

/** Watch a whole captained battle tick by tick. */
function watch(setup: ShipBattleSetup, seed: number): ShipBattleState {
  const { log, state } = autoShipBattle(setup, seed);
  const s = createShipBattle(setup, seed);
  let next = 0;
  while (s.result === null) {
    while (next < log.length && log[next]![0] === s.tick) giveOrder(s, log[next++]![1]);
    stepShipBattle(s);
    if (s.tick % 25 === 0 || s.result !== null) intact(s, setup);
  }
  expect(s).toEqual(state);
  return s;
}

describe('ship battle: setups', () => {
  it('there are saved colonies to set up from', () => {
    expect(saved.length).toBeGreaterThan(20);
  });

  it.each(saved)(
    '%s fights each enemy, and the colony is untouched',
    (_name, colony) => {
      const before = structuredClone(colony);
      for (const enemy of ENEMY_IDS) {
        const setup = shipBattleSetup(colony, enemy);
        expect(unique(setup.crew.map((p) => p.id))).toBe(true);
        expect(unique(setup.rooms.map((r) => r.id))).toBe(true);
        expect(setup.rooms.length).toBe(colony.rooms.length);
        expect(setup.crew.length).toBeLessThanOrEqual(MAX_CREW);
        for (const p of setup.crew) {
          const c = colony.colonists.find((x) => x.id === p.id)!;
          expect(isAboard(colony, c)).toBe(true);
          expect(c.injuredUntil ?? 0).toBeLessThanOrEqual(colony.minute);
        }
        const { state, log } = autoShipBattle(setup, 3);
        intact(state, setup);
        expect(replayShipBattle(setup, 3, log)).toEqual({ ok: true, state });
        const after = applyShipBattleOutcome(colony, shipBattleOutcome(state)!);
        expect(after.colonists.map((c) => c.id)).toEqual(colony.colonists.map((c) => c.id));
        expect(after.rooms.map((r) => r.id)).toEqual(colony.rooms.map((r) => r.id));
      }
      expect(colony).toEqual(before);
    },
    60_000,
  );

  it('nobody and nothing is lost or doubled through a whole fight', () => {
    for (const enemy of ENEMY_IDS) {
      for (const seed of [1, 2, 3]) watch(setupFor(enemy, 'normal'), seed);
      watch(setupFor(enemy, 'weak'), 4);
    }
  }, 60_000);

  it('odd colonies: two people, no one at all, no Reactor, every room wrecked', () => {
    const two = createColony(5, 0);
    two.colonists = two.colonists.slice(0, 2);
    const empty = createColony(5, 0);
    empty.colonists = [];
    const dark = createColony(5, 0);
    dark.rooms = dark.rooms.filter((r) => r.type === 'quarters');
    const wrecked = shipColony('strong');
    for (const r of wrecked.rooms) r.integrity = 0;
    const bare = createColony(5, 0);
    bare.rooms = [];
    const crowd = shipColony('weak');
    crowd.colonists = Array.from({ length: 90 }, (_, i) => ({
      ...crowd.colonists[i % 20]!,
      id: `c${500 + i}`,
    }));
    for (const colony of [two, empty, dark, wrecked, bare, crowd]) {
      for (const enemy of ENEMY_IDS) {
        const setup = shipBattleSetup(colony, enemy);
        const s = watch(setup, 9);
        expect(shipBattleOutcome(s)).not.toBeNull();
      }
    }
    expect(shipBattleSetup(two, 'aegis_harrier').crew).toHaveLength(2);
  }, 60_000);

  it('takes rooms, tiers, sizes and hull from the colony', () => {
    const colony = shipColony('strong');
    const setup = shipBattleSetup(colony, 'aegis_harrier');
    const pd = setup.rooms.find((r) => r.type === 'point_defense')!;
    expect(pd).toMatchObject({ role: 'point_defense', tier: 2, cells: 2, integrity: 1000 });
    expect(setup.rooms.find((r) => r.type === 'mine_shaft')!.role).toBe('salvage');
    expect(setup.hull).toBe(setup.hullMax);
    expect(shipBattleSetup(colony, 'pale_cutter').hull).toBe(Math.round(setup.hullMax / 2));
    expect(shipBattleSetup(colony, 'aegis_vigil').wing).toBe(16);
    expect(setup.wing).toBe(0);
  });
});
