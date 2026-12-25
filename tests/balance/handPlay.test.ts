/**
 * Fast guards on the battles played by hand (the full measure is `npm run balance:act2`): a small pooled sample of the
 * ordinary missions and of Kel-Vas, fought by the competent player.
 */
import { describe, expect, it } from 'vitest';
import { KEL_VAS, margin, PLAIN_HAND } from './bands';
import { kelVas, plain } from './measure';
import type { PlainKind, Rate } from './measure';
import type { Stage } from '../calls/helpers';

const EACH = 8;
const SAMPLE: readonly [Stage, PlainKind][] = [
  ['act1', 'gather'],
  ['act1', 'capture'],
  ['act1', 'defense'],
  ['act2', 'gather'],
  ['act2', 'sabotage'],
];

const percentOf = (rates: readonly Rate[]): [number, number] => {
  const won = rates.reduce((n, r) => n + r.won, 0);
  const fights = rates.reduce((n, r) => n + r.n, 0);
  return [Math.round((100 * won) / fights), fights];
};

describe('battles by hand can be won', () => {
  const rates: Rate[] = [];

  it.each(SAMPLE)(
    '%s %s is won at least once',
    (stage, kind) => {
      const r = plain(stage, kind, EACH);
      rates.push(r);
      expect(r.n).toBe(EACH);
      expect(r.won).toBeGreaterThan(0);
    },
    60_000,
  );

  it('ordinary missions stay in their band, taken together', () => {
    const [percent, fights] = percentOf(rates);
    console.info(`Hand-played missions drift sample: ${percent}% of ${fights}`);
    expect(fights).toBe(SAMPLE.length * EACH);
    expect(percent).toBeGreaterThanOrEqual(PLAIN_HAND.least - margin(PLAIN_HAND.least, fights));
    expect(percent).toBeLessThanOrEqual(PLAIN_HAND.most + margin(PLAIN_HAND.most, fights));
  });

  const boss: Rate[] = [];

  it.each([
    [1, 2, 3, 4],
    [5, 6, 7, 8],
  ])(
    'Kel-Vas is fought on seeds %i to %i and on',
    (...seeds) => {
      for (const seed of seeds) boss.push(kelVas(seed, 2));
      expect(boss.length).toBeGreaterThan(0);
    },
    60_000,
  );

  it('Kel-Vas stays in his band', () => {
    const [percent, fights] = percentOf(boss);
    console.info(`Kel-Vas drift sample: ${percent}% of ${fights}`);
    expect(fights).toBe(16);
    expect(percent).toBeGreaterThanOrEqual(KEL_VAS.least - margin(KEL_VAS.least, fights));
    expect(percent).toBeLessThanOrEqual(KEL_VAS.most + margin(KEL_VAS.most, fights));
  });
});
