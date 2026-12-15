/**
 * The M3c scouting gate (bible: "M3 plan", slice M3c): a scripted squad player across 50 seeds succeeds about 20
 * points more often with full intel than with none, and the odds the rules quote match what happens.
 */
import { describe, expect, it, vi } from 'vitest';
import { playGather } from './squadPlayer';
import type { Trial } from './squadPlayer';

vi.setConfig({ testTimeout: 300_000 });

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);
const PER_SEED = 12;
const rate = (list: Trial[]): number => (100 * list.filter((t) => t.success).length) / list.length;

describe('M3c gate: scouting is worth about 20 points of success', () => {
  const blind: Trial[] = [];
  const scouted: Trial[] = [];
  for (const seed of SEEDS) {
    for (let k = 0; k < PER_SEED; k++) {
      // The roll depends on the colony seed and the mission id only (not the launch minute), so each trial is its own colony.
      const colony = seed * 100 + k;
      const start = 1000 + 97 * k + 13 * seed;
      blind.push(playGather(colony, start, false));
      scouted.push(playGather(colony, start, true));
    }
  }

  it('the blind squad has no intel, the scouted one has full intel', () => {
    expect(new Set(blind.map((t) => t.intel))).toEqual(new Set(['none']));
    expect(new Set(scouted.map((t) => t.intel))).toEqual(new Set(['full']));
    expect(Math.max(...scouted.map((t) => t.scoutsFlown))).toBeLessThanOrEqual(3);
  });

  it('quotes P with intel 20 points above P without', () => {
    const none = blind[0]!.chance;
    const full = scouted[0]!.chance;
    expect(full - none).toBe(20);
    expect(none).toBeGreaterThan(5);
    expect(full).toBeLessThan(95); // neither side is clamped, so the whole 20 points show
    for (const t of blind) expect(t.chance).toBe(none);
    for (const t of scouted) expect(t.chance).toBe(full);
  });

  it('succeeds about 20 points more often with full intel than with none', () => {
    const gain = rate(scouted) - rate(blind);
    console.info(
      `blind ${rate(blind).toFixed(1)}% (P ${blind[0]!.chance}), scouted ${rate(scouted).toFixed(1)}% (P ${scouted[0]!.chance}), gain ${gain.toFixed(1)} points over ${blind.length} trials each`,
    );
    expect(gain).toBeGreaterThan(14);
    expect(gain).toBeLessThan(26);
  });

  it('each arm lands within 4 points of the odds the rules quote', () => {
    expect(Math.abs(rate(blind) - blind[0]!.chance)).toBeLessThan(4);
    expect(Math.abs(rate(scouted) - scouted[0]!.chance)).toBeLessThan(4);
  });

  it('the same seed and start give the same trial', () => {
    const again = playGather(SEEDS[3]! * 100, 1000 + 13 * SEEDS[3]!, true);
    expect(again).toEqual(scouted[3 * PER_SEED]);
  });
});
