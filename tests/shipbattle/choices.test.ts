/** What makes a choice felt: who takes part, the jump drive, the story openings, and relief from a wreck. */
import { describe, expect, it } from 'vitest';
import {
  advanceShipBattle,
  giveOrder,
  shipBattleSetup,
  shipBattleView,
  stepShipBattle,
} from '../../src/shared/shipbattle';
import type { ShipBattleState } from '../../src/shared/shipbattle';
import { SPARE_HANDS } from '../../src/data/shipbattle/balance';
import { battle, room, steps } from './helpers';
import { shipColony } from './ships';

function quiet(s: ShipBattleState): ShipBattleState {
  for (const w of s.enemy.weapons) w.charge = -1e9;
  s.enemy.boardersAt = null;
  return s;
}

describe('ship battle: choices', () => {
  it('everyone at a post takes part, and only a damage party of the idle', () => {
    const colony = shipColony('weak'); // twenty people and very few posts
    const setup = shipBattleSetup(colony, 'aegis_harrier');
    const posted = colony.colonists.filter((c) => c.roomId !== null).length;
    expect(colony.colonists.length).toBeGreaterThan(posted + SPARE_HANDS);
    expect(setup.crew).toHaveLength(posted + SPARE_HANDS);
  });

  it('the jump drive follows the Bridge, the Engines and the Reactor', () => {
    const rate = (change: (s: ShipBattleState) => void): number => {
      const s = quiet(battle('pale_cutter'));
      change(s);
      return shipBattleView(s).ember.jump.rate;
    };
    const base = rate(() => {});
    expect(rate((s) => giveOrder(s, { type: 'power', system: 'engines', pips: 2 }))).toBeGreaterThan(base); // prettier-ignore
    expect(rate((s) => (s.crew = s.crew.filter((p) => p.roomId !== room(s, 'command_bunker').id)))).toBeLessThan(base); // prettier-ignore
    expect(rate((s) => (room(s, 'reactor').integrity = 100))).toBeLessThan(base);
    expect(rate((s) => Object.assign(room(s, 'command_bunker'), { wrecked: true }))).toBe(0);
    const s = quiet(battle('pale_cutter'));
    stepShipBattle(s);
    const view = shipBattleView(s).ember.jump;
    expect(s.jump).toBe(view.rate);
    expect(view.secondsLeft).toBeGreaterThan(60);
  });

  it('the story fights open with something to do', () => {
    const s = battle('pale_cutter');
    const bridge = room(s, 'command_bunker');
    expect(s.crew.filter((p) => p.roomId === bridge.id)).toHaveLength(1);
    expect(room(s, 'reactor').integrity).toBeLessThan(1000);
    expect(shipBattleView(s).ember.power.free).toBeGreaterThan(0);
    expect(s.enemy.weapons.every((w) => w.charge > 0)).toBe(true);
    const v = battle('aegis_vigil');
    expect(shipBattleView(v).ember.weapons.find((w) => w.id === 'dawnbreaker')!.charge).toBe(0.5);
    const ordinary = battle('aegis_harrier');
    expect(shipBattleView(ordinary).ember.power.free).toBe(0);
  });

  it('a wrecked enemy room stays out until it is mended part of the way', () => {
    const s = battle('pale_cutter');
    const guns = s.enemy.rooms.findIndex((r) => r.kind === 'guns');
    s.shots.push({ id: 99, side: 'ember', kind: 'dawnbreaker', weapon: 'dawnbreaker', target: String(guns), fired: 0, lands: 1 }); // prettier-ignore
    const shards = (): number[] => s.enemy.weapons.slice(0, 2).map((w) => w.charge);
    stepShipBattle(s);
    expect(s.enemy.rooms[guns]!.wrecked).toBe(true);
    const held = shards();
    let ticks = 0;
    while (s.enemy.rooms[guns]!.wrecked && ticks < 1000) {
      expect(shards()).toEqual(held);
      stepShipBattle(s);
      ticks++;
    }
    // Ten seconds of relief at the least.
    expect(ticks).toBeGreaterThan(100);
    expect(s.events).toContainEqual({ type: 'enemy_room_mended', room: guns });
  });

  it('a wrecked drive slows everything the enemy does', () => {
    const whole = battle('pale_cutter');
    const lame = battle('pale_cutter');
    Object.assign(lame.enemy.rooms.find((r) => r.kind === 'drive')!, { integrity: 0, wrecked: true }); // prettier-ignore
    steps(whole, 10);
    steps(lame, 10);
    expect(lame.enemy.weapons[0]!.charge).toBeLessThan(whole.enemy.weapons[0]!.charge);
  });

  it('against the Vigil, wrecking the bays silences the swarm, and the wing lasts longer for it', () => {
    const run = (wrecked: boolean): { fired: number; craft: number } => {
      const s = battle('aegis_vigil');
      giveOrder(s, { type: 'wing' });
      let fired = 0;
      for (let i = 0; i < 400; i++) {
        const bays = s.enemy.rooms.find((r) => r.kind === 'bays')!;
        if (wrecked) Object.assign(bays, { integrity: 0, wrecked: true });
        stepShipBattle(s);
        fired += s.events.filter((e) => e.type === 'shot_fired' && e.side === 'enemy').length;
      }
      return { fired, craft: s.wing };
    };
    expect(run(true).fired).toBeLessThan(run(false).fired / 2);
    expect(run(true).craft).toBeGreaterThan(run(false).craft);
  });

  it('the wing breaks within 200 s even with the bays wrecked for good', () => {
    const s = battle('aegis_vigil');
    while (s.result === null) {
      Object.assign(
        s.enemy.rooms.find((r) => r.kind === 'bays')!,
        { integrity: 0, wrecked: true },
      );
      advanceShipBattle(s, 1);
    }
    expect(s.result).toBe('ambush');
    expect(s.tick).toBeLessThanOrEqual(2000);
  });

  it('a slow escape is still an escape at the time limit', () => {
    const s = quiet(battle('pale_cutter'));
    Object.assign(room(s, 'command_bunker'), { integrity: 0, wrecked: true });
    for (const p of s.crew) p.worth.engineering = 0;
    advanceShipBattle(s, 9999);
    expect(s.result).toBe('escaped');
    expect(s.tick).toBe(3000);
  });
});
