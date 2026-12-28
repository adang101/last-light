import { describe, expect, it } from 'vitest';
import { HANGAR_CAPACITY } from '../../src/data/ground/balance';
import { BERTHS } from '../../src/data/hangar/balance';
import { TRANSPARENT } from '../../src/game/pixel/palette';
import {
  LOAD_BERTHS,
  TALL_HANGAR,
  berthsAt,
  craftOf,
  stow,
  type Load,
} from '../../src/game/pixel/ship/tallHangar';

const UNITS = ['drone', 'turret_kit', 'mule', 'bulldog'] as const;
const every: Load[] = [
  ...([1, 2] as const).flatMap((n) =>
    (['whole', 'repair'] as const).map((state) => ({ kind: 'kindling' as const, n, state })),
  ),
  ...[false, true].flatMap((repair) => [
    { kind: 'flint' as const, look: 0, repair },
    { kind: 'flint' as const, look: 1, repair },
    { kind: 'lantern' as const, repair },
    ...UNITS.map((kind) => ({ kind, repair })),
  ]),
];

describe('what stands in a Hangar', () => {
  it('takes the berths the rules say', () => {
    expect(HANGAR_CAPACITY).toEqual([1, 2, 3].map(berthsAt));
    expect(LOAD_BERTHS).toMatchObject(BERTHS);
  });

  it('has a picture of its own for every craft, ready and in repair', () => {
    const seen = every.map((l) => craftOf(l).buf.px.join());
    expect(new Set(seen).size).toBe(every.length);
  });

  it('never overlaps or leaves the room, however overfilled the Hangar is', () => {
    const crowds: Load[][] = [
      ...every.map((l) => Array.from({ length: 8 }, () => l)),
      every,
      [...every].reverse(),
      every.filter((l) => l.kind !== 'kindling'),
    ];
    for (const tier of [1, 2, 3])
      for (const loads of crowds) {
        const up = stow(tier, loads);
        expect(up.reduce((n, s) => n + LOAD_BERTHS[s.load.kind], 0)).toBeLessThanOrEqual(berthsAt(tier)); // prettier-ignore
        const room = new Uint8Array(TALL_HANGAR.w * TALL_HANGAR.h);
        let [out, twice] = [0, 0];
        for (const s of up) {
          const c = craftOf(s.load);
          c.buf.px.forEach((p, i) => {
            if (p === TRANSPARENT) return;
            const x = s.x - c.ax + (i % c.buf.w);
            const y = s.y - c.ay + Math.floor(i / c.buf.w);
            if (x < 0 || y < 0 || x >= TALL_HANGAR.w || y >= TALL_HANGAR.h) out++;
            else if (room[y * TALL_HANGAR.w + x]++) twice++;
          });
        }
        expect([out, twice], `tier ${tier}: ${up.map((s) => s.load.kind).join()}`).toEqual([0, 0]);
      }
  });

  it('leaves out only what does not fit', () => {
    const k: Load = { kind: 'kindling', n: 1, state: 'whole' };
    expect(stow(1, [k])).toEqual([]);
    expect(stow(1, [k, { kind: 'flint' }]).map((s) => s.load.kind)).toEqual(['flint']);
    expect(stow(3, [{ kind: 'flint' }, k, { ...k, n: 2 }, { kind: 'lantern' }]).map((s) => s.load.kind)).toEqual(['kindling', 'lantern']); // prettier-ignore
  });
});
