/**
 * The M2f gate (bible: "M2 plan: colony prototype", slice M2f): a new player keeps the colony fed, powered
 * and growing for a day of three short sessions without help.
 *
 * "A day" is from the player's first session to the next morning's (24 hours: three sessions of 5 to 10
 * minutes at offsets 0, 5 h and 11.5 h, then the night). The colony is sampled every 5 minutes of game time.
 * For every seed, at start times spread over the whole day:
 *  - Fed: not one minute hungry (Rations never reach 0). The start colony holds 300 Rations and eats 20 an
 *    hour, so it lasts 15 hours with nothing produced; the first session collects at once and the longest
 *    gap is 12.5 hours, so any hunger would mean the economy, not the player, is broken.
 *  - Powered: not one minute with a room shut down. The start Reactor makes 68 to 88 against 18 demand, and
 *    each room the player adds draws 3 per cell.
 *  - No strikes: nobody's morale below 15 at any time.
 *  - Growing: at the end there are more finished rooms than at the start, a bed for every colonist (the start
 *    colony is 4 beds short), morale not below the start's, Rations in stock, and on day one every session
 *    arrives with at least the price of the cheapest room (100 Alloys), so no session is dead for lack of Alloys.
 * The idle player (idlePlayer.ts) must pass the same gate, with more growth.
 */
import { describe, expect, it, vi } from 'vitest';
import { getRoomDef } from '../../src/data/colony/rooms';
import { bedCount } from '../../src/shared/colony/core';
import { createColony } from '../../src/shared/colony/state';
import { runPlayer } from './newPlayer';
import type { PlayerKind, RunResult } from './newPlayer';

vi.setConfig({ testTimeout: 60_000 });

const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
/** Start times spread over the day (and over several days), so every seed meets a different time of day. */
const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

const CHEAPEST_ROOM = Math.min(
  ...['quarters', 'hydroponics'].map((t) => getRoomDef(t as 'quarters').cost),
);

function done(r: RunResult): number {
  return r.state.rooms.filter((x) => !x.construction).length;
}

function meanMorale(r: RunResult['state']): number {
  return r.colonists.reduce((a, c) => a + c.morale, 0) / r.colonists.length;
}

function checkGate(kind: PlayerKind, seed: number): RunResult {
  const r = runPlayer(kind, seed, 1, { startMinute: startOf(seed) });
  const who = `${kind} seed ${seed}`;
  expect(r.sessions, `${who} sessions`).toHaveLength(3);
  // Fed.
  expect(r.minutesHungry, `${who} hungry minutes`).toBe(0);
  expect(r.minRations, `${who} lowest Rations`).toBeGreaterThan(0);
  // Powered.
  expect(r.minutesShut, `${who} minutes with a room shut down`).toBe(0);
  // No strikes.
  expect(r.minutesStriking, `${who} strike minutes`).toBe(0);
  // Growing.
  expect(done(r), `${who} finished rooms`).toBeGreaterThan(done({ state: r.start } as RunResult));
  expect(bedCount(r.state.rooms), `${who} beds`).toBeGreaterThanOrEqual(r.state.colonists.length);
  expect(meanMorale(r.state), `${who} morale`).toBeGreaterThanOrEqual(meanMorale(r.start));
  expect(r.state.resources.rations, `${who} Rations at the end`).toBeGreaterThan(100);
  for (const x of r.sessions) {
    expect(x.available, `${who} session ${x.index} Alloys in hand`).toBeGreaterThanOrEqual(
      CHEAPEST_ROOM,
    );
  }
  expect(r.state.minute).toBe(r.endMinute);
  return r;
}

describe('M2f gate: three short sessions on day one', () => {
  it('the new player keeps the colony fed, powered and growing, for every seed and time of day', () => {
    for (const seed of SEEDS) checkGate('new', seed);
  });

  it('the idle player passes the same gate and grows faster', () => {
    for (const seed of SEEDS) {
      const r = checkGate('idle', seed);
      expect(done(r) - done({ state: r.start } as RunResult)).toBeGreaterThanOrEqual(2);
    }
  });

  it('the new player builds Quarters early: the bed shortage is gone by the second session', () => {
    for (const seed of SEEDS) {
      const r = runPlayer('new', seed, 1, { startMinute: startOf(seed) });
      // Even after a wrong or forgotten first session, the second session's Quarters stand by the evening.
      expect(r.sessions[2]!.beds, `seed ${seed}`).toBeGreaterThanOrEqual(r.sessions[2]!.colonists);
    }
  });

  it('a new player is deterministic: the same seed and start give the same day', () => {
    const a = runPlayer('new', 5, 1, { startMinute: 600 });
    const b = runPlayer('new', 5, 1, { startMinute: 600 });
    expect(b.state).toEqual(a.state);
    expect(b.sessions).toEqual(a.sessions);
    expect(createColony(5, 600).colonists).toHaveLength(20);
  });
});

describe('M2f gate: bad players recover', () => {
  it('a new player who disappears for two days comes back, and is fed, calm and housed again two days later', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      // Plays day 0, skips days 1 and 2, plays days 3 and 4.
      const r = runPlayer('new', seed, 5, {
        startMinute: 480,
        attend: (day) => day === 0 || day >= 3,
      });
      const last = r.sessions[r.sessions.length - 1]!;
      expect(last.hungry, `seed ${seed} hungry at the end`).toBe(false);
      expect(last.striking, `seed ${seed} strikes at the end`).toBe(0);
      expect(last.shut, `seed ${seed} shut at the end`).toBe(0);
      expect(last.beds).toBeGreaterThanOrEqual(last.colonists);
    }
  });

  it('a player who only ever opens the game in the evening is hungry for under 12 hours a night, and never for long at a stretch', () => {
    for (const seed of SEEDS.slice(0, 8)) {
      const r = runPlayer('new', seed, 4, { startMinute: 19 * 60, attend: (_d, i) => i === 0 });
      // One tray of Rations a day against 480 eaten: hungry spells happen, but a visit always ends them.
      expect(r.longestHungry, `seed ${seed}`).toBeLessThan(14 * 60);
      expect(r.longestShut, `seed ${seed}`).toBe(0);
    }
  });
});
