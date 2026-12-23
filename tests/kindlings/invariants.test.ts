/** Invariants: splitting time never changes the wing, the totals hold, and crews never die waiting. */
import { describe, expect, it } from 'vitest';
import { CREW_PER_KINDLING, TOTAL_CREW, TOTAL_OFFICERS } from '../../src/data/kindlings/balance';
import { simulate } from '../../src/shared/colony/sim';
import { allPods, kindlingLog } from '../../src/shared/kindlings';
import { stepTo } from '../missions/helpers';
import { ashfall, launch, missionColony, must, reveal, storyColony } from './helpers';

describe('split invariance', () => {
  it('locating a revealed hex is the same in one run or many', () => {
    const s = storyColony(3);
    const k = ashfall(s).find((x) => x.status === 'heard')!;
    s.eden.hexes.find((h) => `${h.q},${h.r}` === k.hex)!.revealed = true;
    const whole = simulate(s, s.minute + 3000).state;
    let parts = s;
    for (const cut of [1, 7, 90, 1000, 2999]) parts = simulate(parts, s.minute + cut).state;
    parts = simulate(parts, s.minute + 3000).state;
    expect(parts.kindlings).toEqual(whole.kindlings);
  });

  it('a recovery mission, its homecoming and the condition do not depend on how time is cut', () => {
    const base = missionColony(1);
    const k = ashfall(base.s).find((x) => x.fate === 'survived' && x.story === undefined)!;
    const s = reveal(base.s, k.hex!);
    const sent = must(s, launch('recovery', k.hex!, base.ids, 'auto'));
    const end = sent.minute + 4000;
    const whole = simulate(sent, end).state;
    let cut = sent;
    for (const step of [1, 13, 200, 700, 1999]) cut = simulate(cut, sent.minute + step).state;
    cut = simulate(cut, end).state;
    const minute = stepTo(sent, end).state;
    expect(cut.kindlings).toEqual(whole.kindlings);
    expect(minute.kindlings).toEqual(whole.kindlings);
    expect(cut.colonists.map((c) => c.kindling)).toEqual(whole.colonists.map((c) => c.kindling));
  }, 60_000);
});

describe('totals', () => {
  it('the wing is 4,800 people and 64 officers, and nobody is home at the start', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = storyColony(seed);
      const log = kindlingLog(s);
      expect(s.kindlings.wing.length * CREW_PER_KINDLING).toBe(TOTAL_CREW);
      expect(s.kindlings.wing.reduce((n, k) => n + k.officers.length, 0)).toBe(TOTAL_OFFICERS);
      expect(log.home).toBe(0);
      expect(s.kindlings.emberPods).toHaveLength(4);
    }
  });

  it('time alone moves nobody: no pod comes home, no Kindling is recovered, lost or taken', () => {
    for (const seed of [1, 2, 3]) {
      const s = storyColony(seed);
      for (const k of ashfall(s))
        s.eden.hexes.find((h) => `${h.q},${h.r}` === k.hex)!.revealed = true;
      const later = simulate(s, s.minute + 6 * 1440).state;
      for (const k of later.kindlings.wing) {
        expect(['recovered', 'lost', 'taken'].includes(k.status), k.id).toBe(false);
      }
      expect(allPods(later.kindlings).every((c) => !c.home)).toBe(true);
      expect(later.kindlings.asleep).toBe(s.kindlings.asleep);
    }
  }, 60_000);
});
