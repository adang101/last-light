import { describe, expect, it } from 'vitest';
import { Rng, seedFromString } from '../src/shared/rng';

describe('Rng', () => {
  it('produces the same sequence for the same seed', () => {
    const a = new Rng(12345);
    const b = new Rng(12345);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(
      Array.from({ length: 20 }, () => b.next()),
    );
  });

  it('matches known mulberry32 output (guards against accidental changes)', () => {
    const r = new Rng(1);
    expect([r.next(), r.next(), r.next()].map((n) => n.toFixed(6))).toEqual([
      '0.627074',
      '0.002736',
      '0.527447',
    ]);
  });

  it('differs between seeds and stays in [0, 1)', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    expect(a.next()).not.toBe(b.next());
    const r = new Rng(99);
    for (let i = 0; i < 1000; i++) {
      const n = r.next();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it('int() is inclusive and bounded', () => {
    const r = new Rng(7);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(3, 5));
    expect([...seen].sort()).toEqual([3, 4, 5]);
  });

  it('can save and restore state mid-sequence', () => {
    const r = new Rng(42);
    r.next();
    const state = r.getState();
    const expected = [r.next(), r.next()];
    r.setState(state);
    expect([r.next(), r.next()]).toEqual(expected);
  });

  it('shuffle is deterministic and a permutation', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const s1 = new Rng(5).shuffle(items);
    expect(s1).toEqual(new Rng(5).shuffle(items));
    expect([...s1].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('seedFromString is stable', () => {
    expect(seedFromString('mission-1')).toBe(seedFromString('mission-1'));
    expect(seedFromString('mission-1')).not.toBe(seedFromString('mission-2'));
  });
});
