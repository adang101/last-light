/** Detection: the noise floor, the rates, the grace day and the act's cap (bible: "Detection"). */
import { describe, expect, it } from 'vitest';
import { ACT_DETECTION_CAP, NOISE_FLOOR } from '../../src/data/signal/balance';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { detectionRatePerHour, inGrace, noiseFloorOf } from '../../src/shared/signal/step';
import { signatureOf } from '../../src/shared/signal/signature';
import { signalSheet } from '../../src/shared/signal/view';
import { addRoom } from '../colony/helpers';
import { founded } from '../eden/helpers';
import { DAY, act2, dampened, improve, loud } from './helpers';

/** A colony in Act II whose Signature is held at exactly `target` by Mines on the board (each 2) and a half-point hand. */
function atSignature(target: number): ColonyState {
  const { s } = loud();
  const base = signatureOf(s); // Ember 3, a Reactor cell 1, the settlement 2
  const keys = s.eden.hexes.map((h) => `${h.q},${h.r}`).filter((k) => k !== '0,0');
  s.eden.shuttle.destroyed = true; // no runs: their hour of noise would blur the rates
  let need = target - base;
  for (const k of keys) {
    if (need <= 0) break;
    improve(s, k, 'mine');
    need -= 2;
  }
  return s;
}

describe('the noise floor and the rates', () => {
  it('is 8, and 2 more with the Ghost Refit', () => {
    const { s } = loud();
    expect(noiseFloorOf(s)).toBe(NOISE_FLOOR);
    s.research.done.push('ghost_refit');
    expect(noiseFloorOf(s)).toBe(10);
  });

  it('rises 0.1 an hour for each point above the floor, and half that on the grace day', () => {
    expect(detectionRatePerHour(18, 8, false)).toBeCloseTo(1, 9);
    expect(detectionRatePerHour(18, 8, true)).toBeCloseTo(0.5, 9);
    expect(detectionRatePerHour(8.5, 8, false)).toBeCloseTo(0.05, 9);
  });

  it('falls 0.25 an hour at or below the floor, grace or not', () => {
    for (const grace of [false, true]) {
      expect(detectionRatePerHour(8, 8, grace)).toBe(-0.25);
      expect(detectionRatePerHour(0, 8, grace)).toBe(-0.25);
    }
  });

  it('is what the simulation does, an hour at a time', () => {
    const s = atSignature(18);
    const sig = signatureOf(s);
    expect(sig).toBeGreaterThan(NOISE_FLOOR);
    // past the grace day
    s.signal!.since = s.minute - DAY;
    const r = simulate(s, s.minute + 60);
    expect(r.state.signal!.detection).toBeCloseTo(detectionRatePerHour(sig, NOISE_FLOOR, false), 6);
    // quiet again, it drains
    const loudOne = structuredClone(r.state);
    loudOne.signal!.detection = 10;
    const quiet = atSignature(6);
    quiet.signal = { ...loudOne.signal!, since: quiet.minute - DAY };
    const down = simulate(quiet, quiet.minute + 120).state.signal!.detection;
    expect(down).toBeCloseTo(9.5, 6);
    const floor = atSignature(6);
    floor.signal = { ...floor.signal!, detection: 0, since: floor.minute - DAY };
    expect(simulate(floor, floor.minute + 600).state.signal!.detection).toBe(0);
  });
});

describe('the grace day', () => {
  it('lasts the first 24 hours of the Signal', () => {
    const { s } = loud();
    expect(inGrace(s.signal!, s.minute + DAY - 1)).toBe(true);
    expect(inGrace(s.signal!, s.minute + DAY)).toBe(false);
  });

  it('halves the rise, then the full rate follows', () => {
    const s = atSignature(18); // 10 over the floor: 1 an hour
    const sig = signatureOf(s) - NOISE_FLOOR;
    const day1 = simulate(s, s.minute + DAY).state;
    expect(day1.signal!.detection).toBeCloseTo(sig * 0.1 * 24 * 0.5, 1);
    const day2 = simulate(day1, day1.minute + DAY).state;
    expect(day2.signal!.detection - day1.signal!.detection).toBeCloseTo(sig * 0.1 * 24, 1);
  });

  it('does not start before Act II: a colony that is in Act I gains nothing, and the clock starts with the act', () => {
    const { s } = founded(1, 0);
    s.minute = 3 * DAY;
    expect(simulate(s, s.minute + DAY).state.signal).toBeUndefined();
    s.aegis.act = 2;
    const later = simulate(s, s.minute + 10).state;
    expect(later.signal!.since).toBeGreaterThanOrEqual(3 * DAY);
  });
});

describe('the act cap', () => {
  it('is 50 in Act II and rises by act', () => {
    expect(ACT_DETECTION_CAP).toEqual([0, 50, 75, 90, 100]);
  });

  it('is never passed in thirty days, at any Signature, in any act', () => {
    for (const act of [2, 4]) {
      for (const cells of [0, 600]) {
        // 600 more Reactor cells: a Signature no colony could build, to push at the cap as hard as it can be pushed
        const s = atSignature(18);
        if (cells > 0) addRoom(s, 'reactor', 1, 0, cells);
        s.aegis.act = act;
        const cap = ACT_DETECTION_CAP[act - 1]!;
        let state = s;
        let top = 0;
        for (let d = 0; d < 30; d++) {
          state = simulate(state, state.minute + DAY).state;
          top = Math.max(top, state.signal!.detection);
          expect(state.signal!.detection).toBeLessThanOrEqual(cap);
        }
        if (cells > 0) expect(top, `act ${act}`).toBe(cap);
      }
    }
  }, 120_000);

  it('holds a lower act cap on a colony that already stood higher (a save from a later act, read back)', () => {
    const s = atSignature(30);
    s.signal!.detection = 70;
    const r = simulate(s, s.minute + 1).state;
    expect(r.signal!.detection).toBe(50);
  });
});

describe('the Act II start', () => {
  it('left alone, meets the cap within five days, for every seed', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = act2(seed);
      const end = simulate(s, s.minute + 5 * DAY).state;
      expect(end.signal!.detection, `seed ${seed}`).toBe(50);
    }
  }, 60_000);

  it('with a Dampener Core, a Pylon and the dampener node, gains less than half as much in seven days', () => {
    for (const seed of [1, 2, 4, 5, 6, 7, 8]) {
      const s = act2(seed);
      const calm = dampened(s, 1);
      const left = simulate(s, s.minute + 7 * DAY).state.signal!.detection;
      const held = simulate(calm, calm.minute + 7 * DAY).state.signal!.detection;
      expect(held, `seed ${seed}`).toBeLessThan(left / 2);
    }
  }, 60_000);

  it('needs a second Pylon on the loudest colony (seed 3), and then does the same', () => {
    const s = act2(3);
    const left = simulate(s, s.minute + 7 * DAY).state.signal!.detection;
    const calm = dampened(s, 2);
    const held = simulate(calm, calm.minute + 7 * DAY).state.signal!.detection;
    expect(held).toBeLessThan(left / 2);
  }, 60_000);

  it('shows its rate and the cap on the Signal sheet', () => {
    const s = act2(1);
    const sheet = signalSheet(s)!;
    expect(sheet.cap).toBe(50);
    expect(sheet.perDay).toBeCloseTo(
      detectionRatePerHour(signatureOf(s), NOISE_FLOOR, inGrace(s.signal!, s.minute)) * 24,
      6,
    );
    expect(sheet.perDay).toBeGreaterThan(0);
  }, 60_000);
});
