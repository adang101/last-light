import { describe, expect, it } from 'vitest';
import {
  autoShipBattle,
  createShipBattle,
  giveOrder,
  shipBattleSetup,
  shipBattleView,
  stepShipBattle,
  type BattleEvent,
} from '../../src/shared/shipbattle';
import { enemyRate } from '../../src/shared/shipbattle/ship';
import { shipColony } from './ships';

const battle = (enemy: 'pale_cutter' | 'aegis_harrier' = 'aegis_harrier') =>
  createShipBattle(shipBattleSetup(shipColony('normal'), enemy), 5);

describe('what the screen is told', () => {
  it('names the weapon and target of every shot that lands or is stopped', () => {
    const s = battle();
    const fired = new Map<number, { weapon: string; target: string }>();
    const seen: BattleEvent[] = [];
    giveOrder(s, { type: 'aim', weapon: 'gun_port', room: 1 });
    for (let i = 0; i < 600 && s.result === null; i++) {
      stepShipBattle(s);
      for (const x of s.shots) fired.set(x.id, { weapon: x.weapon, target: x.target });
      seen.push(...s.events);
    }
    const landed = seen.filter((e) => e.type === 'shot_hit' || e.type === 'shot_stopped');
    expect(landed.length).toBeGreaterThan(10);
    for (const e of landed) {
      expect({ weapon: e.weapon, target: e.target }).toEqual(fired.get(e.shot));
    }
  });

  it('says when the Reactor can no longer feed the systems', () => {
    const s = battle();
    const reactor = s.rooms.find((r) => r.role === 'reactor')!;
    const given = giveOrder(s, { type: 'vent', roomId: reactor.id, open: true });
    expect('ok' in given && given.events.map((e) => e.type)).toContain('power_lost');
    // taking pips away oneself is no loss
    const t = battle();
    const taken = giveOrder(t, { type: 'power', system: 'flak', pips: 0 });
    expect('ok' in taken && taken.events).toEqual([]);
  });

  it('says when the drive slows, and why', () => {
    const s = battle('pale_cutter');
    const bridge = s.rooms.find((r) => r.role === 'bridge')!;
    const other = s.rooms.find((r) => r.type === 'quarters')!;
    const causes: string[] = [];
    for (const p of s.crew.filter((c) => c.roomId === bridge.id)) {
      const given = giveOrder(s, { type: 'move', personId: p.id, roomId: other.id });
      if ('ok' in given)
        for (const e of given.events) if (e.type === 'drive_slowed') causes.push(e.cause);
    }
    for (let i = 0; i < 40; i++) {
      stepShipBattle(s);
      for (const e of s.events) if (e.type === 'drive_slowed') causes.push(e.cause);
    }
    expect(causes).toContain('bridge');
  });

  it('carries a cast name through to the view', () => {
    const colony = shipColony('normal');
    colony.colonists[0]!.named = 'hale';
    const view = shipBattleView(createShipBattle(shipBattleSetup(colony, 'aegis_vigil'), 1));
    expect(view.ember.crew.filter((p) => p.named === 'hale')).toHaveLength(1);
  });

  it('gives shot flight times, the wing launch, the lances and the hurt', () => {
    const { state } = autoShipBattle(shipBattleSetup(shipColony('normal'), 'aegis_vigil'), 3);
    const view = shipBattleView(state);
    expect(view.ember.wing.launchedAt).toBe(state.wingAt);
    expect(view.ember.lanceRooms).toEqual(state.lanceRooms);
    expect(view.ember.lanceRooms.length).toBeGreaterThan(0);
    expect(view.ember.crew.filter((p) => p.injured).map((p) => p.id)).toEqual(
      state.crew.filter((p) => p.hurt || p.health < 500).map((p) => p.id),
    );
    const s = battle();
    for (let i = 0; i < 300 && s.shots.length === 0; i++) stepShipBattle(s);
    expect(shipBattleView(s).shots[0]!.flight).toBe(s.shots[0]!.lands - s.shots[0]!.fired);
  });

  it('reports the speed the enemy weapons really charge at', () => {
    const s = battle();
    const charged = () => s.enemy.weapons[0]!.charge;
    s.enemy.rooms.find((r) => r.kind === 'core')!.integrity = 400;
    s.enemy.repairRoom = -1;
    const before = charged();
    stepShipBattle(s);
    expect(enemyRate(s, 'guns')).toBe(75);
    // ten points a tick at full speed
    expect(charged() - before).toBe(Math.round(10 * 0.75));
  });
});
