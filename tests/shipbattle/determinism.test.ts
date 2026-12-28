import { describe, expect, it } from 'vitest';
import {
  advanceShipBattle,
  autoShipBattle,
  cloneShipBattle,
  createShipBattle,
  giveOrder,
  orderError,
  replayShipBattle,
  shipBattleOutcome,
  shipBattleView,
  stepShipBattle,
} from '../../src/shared/shipbattle';
import type { LoggedOrder, Order, ShipBattleState } from '../../src/shared/shipbattle';
import { ENEMY_IDS, battle, setupFor, steps } from './helpers';

/** A player's battle with every kind of order in it, recorded as a screen would. */
function played(seed: number): { live: ShipBattleState; log: LoggedOrder[] } {
  const live = createShipBattle(setupFor('aegis_harrier', 'strong'), seed);
  const log: LoggedOrder[] = [];
  const give = (o: Order): void => {
    if (!('error' in giveOrder(live, o))) log.push([live.tick, o]);
  };
  const mover = live.crew[0]!.id;
  const [a, b] = live.rooms;
  while (live.result === null) {
    const t = live.tick;
    if (t === 0) {
      give({ type: 'aim', weapon: 'gun_port', room: 1 });
      give({ type: 'aim', weapon: 'gun_star', room: 1 });
      give({ type: 'power', system: 'engines', pips: 0 });
      give({ type: 'power', system: 'guns', pips: 3 });
    }
    if (t === 100) give({ type: 'move', personId: mover, roomId: b!.id });
    if (t === 105) give({ type: 'move', personId: mover, roomId: a!.id });
    if (t === 200) give({ type: 'aim', weapon: 'missiles', room: 4 });
    if (t === 300) give({ type: 'hold', weapon: 'gun_port', held: true });
    if (t === 400) give({ type: 'hold', weapon: 'gun_port', held: false });
    if (t === 500) give({ type: 'vent', roomId: a!.id, open: true });
    if (t === 520) give({ type: 'vent', roomId: a!.id, open: false });
    if (t > 0 && t % 40 === 0) {
      for (const r of live.rooms) give({ type: 'answer', roomId: r.id });
    }
    stepShipBattle(live);
  }
  return { live, log };
}

describe('ship battle: determinism', () => {
  it('the same setup, seed and orders give the same state; another seed does not', () => {
    expect(played(3)).toEqual(played(3));
    expect(played(3).live).not.toEqual(played(4).live);
  });

  it('one jump and many steps give the same state', () => {
    for (const enemy of ENEMY_IDS) {
      const one = battle(enemy);
      const many = battle(enemy);
      const uneven = battle(enemy);
      const oneEvents = advanceShipBattle(one, 900);
      const manyEvents = [];
      for (let i = 0; i < 900; i++) manyEvents.push(...advanceShipBattle(many, 1));
      for (const n of [1, 7, 92, 300, 500]) advanceShipBattle(uneven, n);
      expect(many).toEqual(one);
      expect(uneven).toEqual(one);
      expect(manyEvents).toEqual(oneEvents);
    }
  });

  it('live equals replay, for a player and for the captain against each enemy', () => {
    const { live, log } = played(11);
    expect(log.length).toBeGreaterThan(8);
    const again = replayShipBattle(setupFor('aegis_harrier', 'strong'), 11, log);
    expect(again).toEqual({ ok: true, state: live });
    for (const enemy of ENEMY_IDS) {
      const setup = setupFor(enemy);
      const auto = autoShipBattle(setup, 5);
      // As the server receives it: through JSON.
      const sent = JSON.parse(JSON.stringify({ setup, log: auto.log }));
      const replay = replayShipBattle(sent.setup, 5, sent.log);
      if (!replay.ok) throw new Error(`${enemy}: ${replay.error} at ${replay.index}`);
      expect(replay.state).toEqual(auto.state);
      expect(shipBattleOutcome(replay.state)).toEqual(shipBattleOutcome(auto.state));
    }
  });

  it('pausing changes nothing: looking and refused orders leave the state as it was', () => {
    const paused = battle();
    const steady = battle();
    steps(paused, 400);
    steps(steady, 400);
    const before = cloneShipBattle(paused);
    for (let i = 0; i < 20; i++) {
      shipBattleView(paused);
      orderError(paused, { type: 'answer', roomId: paused.rooms[0]!.id });
      orderError(paused, { type: 'wing' });
      giveOrder(paused, { type: 'move', personId: 'nobody', roomId: paused.rooms[0]!.id });
    }
    expect(paused).toEqual(before);
    steps(paused, 400);
    steps(steady, 400);
    expect(paused).toEqual(steady);
  });

  it('a state survives being stored as JSON', () => {
    const s = battle('pale_cutter');
    steps(s, 500);
    const stored = JSON.parse(JSON.stringify(s)) as ShipBattleState;
    steps(s, 500);
    steps(stored, 500);
    expect(stored).toEqual(s);
  });

  it('nothing happens after the end', () => {
    const s = battle('pale_cutter');
    advanceShipBattle(s, 5000);
    expect(s.result).not.toBeNull();
    const done = cloneShipBattle(s);
    stepShipBattle(s);
    expect(advanceShipBattle(s, 100)).toEqual([]);
    expect(s).toEqual(done);
  });
});
