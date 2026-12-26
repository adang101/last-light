import { describe, expect, it } from 'vitest';
import {
  ORDER_ERRORS,
  cloneShipBattle,
  giveOrder,
  replayShipBattle,
} from '../../src/shared/shipbattle';
import type { ShipBattleState } from '../../src/shared/shipbattle';
import { MAX_ORDERS, MAX_TICKS } from '../../src/data/shipbattle/balance';
import { hasKey } from '../../src/i18n';
import { battle, room, setupFor, steps } from './helpers';

const seen = new Set<string>();
/** The order is refused with this reason and changes nothing. */
function refused(s: ShipBattleState, order: unknown, error: string): void {
  const before = cloneShipBattle(s);
  expect(giveOrder(s, order)).toEqual({ error: `shipbattle.error.${error}` });
  expect(s).toEqual(before);
  seen.add(error);
}

const accepted = (s: ShipBattleState, order: unknown): void => {
  expect(giveOrder(s, order)).toMatchObject({ ok: true });
};

describe('ship battle: orders', () => {
  it('unreadable orders', () => {
    const s = battle();
    for (const bad of [null, 5, 'wing', [], {}, { type: 'teleport' }, { type: 'move' }]) {
      refused(s, bad, 'bad_order');
    }
    refused(s, { type: 'move', personId: 'x'.repeat(33), roomId: 'r1' }, 'bad_order');
    refused(s, { type: 'hold', weapon: 'gun_port', held: 'yes' }, 'bad_order');
    refused(s, { type: 'aim', weapon: 'gun_port', room: '1' }, 'bad_order');
  });

  it('moving crew', () => {
    const s = battle();
    const p = s.crew[0]!;
    const bridge = room(s, 'command_bunker');
    refused(s, { type: 'move', personId: 'c999', roomId: bridge.id }, 'unknown_person');
    refused(s, { type: 'move', personId: p.id, roomId: 'r999' }, 'unknown_room');
    refused(s, { type: 'move', personId: p.id, roomId: p.roomId }, 'already_there');
    const lab = room(s, 'lab');
    for (const q of s.crew) {
      if (q.roomId !== lab.id && 'error' in giveOrder(s, { type: 'move', personId: q.id, roomId: lab.id })) break; // prettier-ignore
    }
    const other = s.crew.find((q) => q.roomId !== lab.id)!;
    refused(s, { type: 'move', personId: other.id, roomId: lab.id }, 'room_full');
    other.down = true;
    refused(s, { type: 'move', personId: other.id, roomId: bridge.id }, 'person_down');
  });

  it('Power', () => {
    const s = battle();
    refused(s, { type: 'power', system: '__proto__', pips: 1 }, 'bad_system');
    refused(s, { type: 'power', system: 'shields', pips: 1 }, 'bad_system');
    for (const pips of [-1, 1.5, NaN, Infinity, 9]) {
      refused(s, { type: 'power', system: 'flak', pips }, 'bad_pips');
    }
    refused(s, { type: 'power', system: 'flak', pips: s.power.flak }, 'no_change');
    refused(s, { type: 'power', system: 'dawnbreaker', pips: 3 }, 'no_pips');
    accepted(s, { type: 'power', system: 'flak', pips: 0 });
    accepted(s, { type: 'power', system: 'dawnbreaker', pips: 2 });
  });

  it('weapons', () => {
    const s = battle();
    refused(s, { type: 'aim', weapon: 'laser', room: 0 }, 'unknown_weapon');
    refused(s, { type: 'hold', weapon: 'laser', held: true }, 'unknown_weapon');
    for (const target of [-1, 5, 0.5, NaN]) {
      refused(s, { type: 'aim', weapon: 'gun_port', room: target }, 'unknown_target');
    }
    refused(s, { type: 'aim', weapon: 'gun_port', room: null }, 'no_change');
    accepted(s, { type: 'aim', weapon: 'gun_port', room: 0 });
    refused(s, { type: 'hold', weapon: 'gun_port', held: false }, 'no_change');
    accepted(s, { type: 'hold', weapon: 'gun_port', held: true });
  });

  it('the wing, venting, answering and breaking off', () => {
    const s = battle();
    refused(s, { type: 'wing' }, 'no_wing');
    const v = battle('aegis_vigil');
    accepted(v, { type: 'wing' });
    refused(v, { type: 'wing' }, 'wing_out');
    refused(v, { type: 'break_off' }, 'no_break_off');

    const lab = room(s, 'lab');
    refused(s, { type: 'vent', roomId: 'r999', open: true }, 'unknown_room');
    refused(s, { type: 'vent', roomId: lab.id, open: false }, 'no_change');
    accepted(s, { type: 'vent', roomId: lab.id, open: true });

    const bridge = room(s, 'command_bunker');
    refused(s, { type: 'answer', roomId: 'r999' }, 'unknown_room');
    refused(s, { type: 'answer', roomId: bridge.id }, 'nothing_to_answer');
    const hold = room(s, 'barracks'); // nobody in it
    hold.fire = 500;
    accepted(s, { type: 'answer', roomId: hold.id });
    refused(s, { type: 'answer', roomId: hold.id }, 'nobody_free');

    bridge.integrity = 0;
    bridge.wrecked = true;
    refused(s, { type: 'break_off' }, 'bridge_wrecked');
    bridge.integrity = 1000;
    bridge.wrecked = false;
    accepted(s, { type: 'break_off' });
    refused(s, { type: 'break_off' }, 'breaking_off');
    steps(s, 200);
    expect(s.result).toBe('broke_off');
    refused(s, { type: 'wing' }, 'over');
  });

  it('every refusal was tried, and each has its words', () => {
    expect([...seen].sort()).toEqual([...ORDER_ERRORS].sort());
    for (const e of [...ORDER_ERRORS, 'bad_log'])
      expect(hasKey(`shipbattle.error.${e}`)).toBe(true);
  });
});

describe('ship battle: a hostile log', () => {
  const setup = setupFor();
  const wing = { type: 'aim', weapon: 'gun_port', room: 1 };
  const replay = (log: unknown, seed: unknown = 1) => replayShipBattle(setup, seed, log);
  // `undefined` would take the default above, so it is tried on its own.
  it('refuses a missing seed', () => {
    expect(replayShipBattle(setup, undefined, [])).toMatchObject({ ok: false });
  });

  it('refuses a bad seed, shape or size', () => {
    for (const seed of ['1', 1.5, NaN, Infinity, null, {}, 2 ** 60]) {
      expect(replay([], seed)).toMatchObject({ ok: false, error: 'shipbattle.error.bad_log' });
    }
    for (const log of [null, 'log', {}, { length: 1 }]) {
      expect(replay(log)).toMatchObject({ ok: false, error: 'shipbattle.error.bad_log' });
    }
    const flood = Array.from({ length: MAX_ORDERS + 1 }, () => [0, wing]);
    expect(replay(flood)).toEqual({ ok: false, error: 'shipbattle.error.bad_log', index: -1 });
  });

  it('refuses bad entries, ticks out of order and ticks that are not ticks', () => {
    for (const entry of [null, 0, [0], [0, wing, 1], { 0: 0, 1: wing }]) {
      expect(replay([entry])).toEqual({ ok: false, error: 'shipbattle.error.bad_log', index: 0 });
    }
    for (const tick of ['0', -1, 1.5, NaN, Infinity, 1e9, null]) {
      expect(replay([[tick, wing]])).toMatchObject({ ok: false, index: 0 });
    }
    const later = { type: 'aim', weapon: 'gun_port', room: 2 };
    expect(replay([[10, wing], [9, later]])).toEqual({ ok: false, error: 'shipbattle.error.bad_log', index: 1 }); // prettier-ignore
  });

  it('refuses a log holding an order the live battle would have refused', () => {
    expect(replay([[0, { type: 'move', personId: '__proto__', roomId: 'r1' }]])).toEqual({
      ok: false,
      error: 'shipbattle.error.unknown_person',
      index: 0,
    });
    expect(replay([[0, wing], [0, wing]])).toMatchObject({ error: 'shipbattle.error.no_change', index: 1 }); // prettier-ignore
    expect(replay([[MAX_TICKS, wing]])).toMatchObject({ error: 'shipbattle.error.over' });
  });

  it('is cheap with the longest log it will take', () => {
    const log = Array.from({ length: MAX_ORDERS }, (_, i) => [
      Math.floor(i / 10),
      { type: 'hold', weapon: 'gun_port', held: i % 2 === 0 },
    ]);
    const started = performance.now();
    expect(replay(log).ok).toBe(true);
    expect(performance.now() - started).toBeLessThan(10_000);
  }, 60_000);
});
