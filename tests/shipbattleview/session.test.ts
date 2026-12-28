import { describe, expect, it } from 'vitest';
import {
  replayShipBattle,
  shipBattleSetup,
  type EnemyId,
  type ShipBattleState,
} from '../../src/shared/shipbattle';
import { BattleSession } from '../../src/game/shipbattle/session';
import { devColony } from '../../src/game/shipbattle/devShips';

const setup = (enemy: EnemyId) => shipBattleSetup(devColony('normal'), enemy);
const bare = (s: ShipBattleState) => JSON.stringify({ ...s, events: [] });

/** Run the clock in frames of `ms` until the tick is reached (or the battle ends). */
function run(s: BattleSession, to: number, ms: number): void {
  s.paused = false;
  while (s.state.tick < to && s.state.result === null)
    s.advance(Math.min(ms, (to - s.state.tick) * 100 - s.frac * 100), () => {});
  s.paused = true;
}

/** A few orders by hand, then the captain to the end. */
function fight(s: BattleSession, frame: number): void {
  s.order({ type: 'aim', weapon: 'gun_port', room: 1 });
  run(s, 37, frame);
  s.order({ type: 'move', personId: s.state.crew[0]!.id, roomId: s.state.rooms[1]!.id });
  s.order({ type: 'power', system: 'guns', pips: 1 });
  run(s, 120, frame);
  s.setAuto(true);
  run(s, 300, frame);
  s.setAuto(false);
  s.order({ type: 'hold', weapon: 'gun_port', held: true });
  run(s, 340, frame);
  s.setAuto(true);
  run(s, 100_000, frame);
}

describe('the battle the screen plays', () => {
  it('hands over a log that replays to the very same end', () => {
    for (const enemy of ['pale_cutter', 'aegis_vigil', 'aegis_harrier'] as const) {
      const s = new BattleSession(setup(enemy), 5);
      fight(s, 100);
      const out = s.handover()!;
      expect(out.result).toBe(s.state.result);
      const replay = replayShipBattle(s.setup, out.seed, out.log);
      expect(replay.ok).toBe(true);
      if (replay.ok) expect(bare(replay.state)).toBe(bare(s.state));
    }
  }, 60_000);

  it('gives the same battle however the frames fall', () => {
    const a = new BattleSession(setup('aegis_harrier'), 9);
    const b = new BattleSession(setup('aegis_harrier'), 9);
    fight(a, 100);
    fight(b, 37);
    expect(b.log).toEqual(a.log);
    expect(bare(b.state)).toBe(bare(a.state));
  }, 60_000);

  it('does nothing at all while paused', () => {
    const s = new BattleSession(setup('aegis_harrier'), 3);
    run(s, 50, 100);
    const before = bare(s.state);
    for (let i = 0; i < 50; i++) s.advance(100, () => {});
    expect(bare(s.state)).toBe(before);
  });

  it('runs twice the ticks at 2x', () => {
    const s = new BattleSession(setup('pale_cutter'), 3);
    s.paused = false;
    s.speed = 2;
    for (let i = 0; i < 10; i++) s.advance(100, () => {});
    expect(s.state.tick).toBe(20);
  });

  it('is left and resumed paused in the same state, and goes on the same way', () => {
    const whole = new BattleSession(setup('aegis_harrier'), 4);
    const left = new BattleSession(setup('aegis_harrier'), 4);
    for (const s of [whole, left]) {
      s.order({ type: 'aim', weapon: 'gun_port', room: 0 });
      s.setAuto(true);
      run(s, 263, 100);
      // an order given while paused, after the last tick
      s.order({ type: 'vent', roomId: s.state.rooms[0]!.id, open: true });
    }
    const back = BattleSession.resume(JSON.parse(JSON.stringify(left.record())))!;
    expect(back.paused).toBe(true);
    expect(back.auto).toBe(true);
    expect(back.log).toEqual(left.log);
    expect(bare(back.state)).toBe(bare(left.state));
    run(whole, 700, 100);
    run(back, 700, 100);
    expect(bare(back.state)).toBe(bare(whole.state));
  }, 60_000);

  it('resumes at the tick it was left, not at its last order', () => {
    const left = new BattleSession(setup('aegis_harrier'), 4);
    left.order({ type: 'aim', weapon: 'gun_port', room: 0 });
    run(left, 180, 100);
    const back = BattleSession.resume(left.record())!;
    expect(back.state.tick).toBe(180);
    expect(bare(back.state)).toBe(bare(left.state));
  });

  it('refuses a record it cannot play', () => {
    expect(BattleSession.resume(null)).toBeNull();
    expect(BattleSession.resume({ v: 2 })).toBeNull();
    const s = new BattleSession(setup('pale_cutter'), 1);
    const record = s.record();
    record.log.push([0, { type: 'move', personId: 'nobody', roomId: 'nowhere' }]);
    expect(BattleSession.resume(record)).toBeNull();
  });

  it('pauses by itself on a hit when asked, and not otherwise', () => {
    const play = (autoPause: boolean) => {
      const s = new BattleSession(setup('aegis_harrier'), 2);
      s.autoPause = autoPause;
      s.paused = false;
      let stopped = false;
      for (let i = 0; i < 600 && !stopped; i++) stopped = s.advance(100, () => {});
      return { stopped, paused: s.paused };
    };
    expect(play(true)).toEqual({ stopped: true, paused: true });
    expect(play(false)).toEqual({ stopped: false, paused: false });
  });

  it('does not fight the whole battle in one frame after the tab was away', () => {
    const s = new BattleSession(setup('pale_cutter'), 1);
    s.paused = false;
    s.advance(60_000, () => {});
    expect(s.state.tick).toBeLessThanOrEqual(4);
  });
});
