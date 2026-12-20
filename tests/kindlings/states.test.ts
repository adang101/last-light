/** The Kindling states: Missing, Heard, Located by revealing the hex, the Aboard pair and the log read model. */
import { describe, expect, it } from 'vitest';
import { TOTAL_CREW, TOTAL_OFFICERS } from '../../src/data/kindlings/balance';
import { parseHexKey } from '../../src/shared/eden/hex';
import { hearKindlings, kindlingLog } from '../../src/shared/kindlings';
import type { ColonyEvent } from '../../src/shared/colony/types';
import { ashfall, kindling, reveal, simulate, storyColony } from './helpers';

describe('states', () => {
  it('start Ashfall Heard, the hangar pair Aboard and the rest Missing', () => {
    const s = storyColony(3);
    for (const k of s.kindlings.wing) {
      if (k.place === 'aboard') expect(k.status).toBe('aboard');
      else if (k.place === 'ashfall_canyon') expect(['heard', 'located']).toContain(k.status);
      else expect(k.status).toBe('missing');
    }
    expect(kindling(s, 1).status).toBe('aboard');
    expect(kindling(s, 2).status).toBe('aboard');
  });

  it('a Heard wreck becomes Located the minute its hex is revealed, with an event, and stays so', () => {
    const s = storyColony(3);
    const k = ashfall(s).find((x) => x.status === 'heard')!;
    const h = parseHexKey(k.hex!)!;
    expect(s.eden.hexes.find((x) => x.q === h.q && x.r === h.r)!.revealed).toBe(false);
    const t = reveal(s, k.hex!);
    expect(kindling(t, k.no).status).toBe('located');
    expect(kindling(t, k.no).locatedAt).toBe(t.minute);
    // Located is permanent without a recovery: running on changes nothing.
    const u = simulate(t, t.minute + 600).state;
    expect(kindling(u, k.no).status).toBe('located');
    expect(kindling(u, k.no).locatedAt).toBe(kindling(t, k.no).locatedAt);
  });

  it('emits kindling_located once and the beacon fix lies within 1 of the wreck', () => {
    const s = storyColony(5);
    for (const k of ashfall(s)) {
      const fix = parseHexKey(k.fix!)!;
      const at = parseHexKey(k.hex!)!;
      expect(
        Math.max(
          Math.abs(fix.q - at.q),
          Math.abs(fix.r - at.r),
          Math.abs(fix.q + fix.r - at.q - at.r),
        ),
      ).toBeLessThanOrEqual(1);
    }
    const k = ashfall(s).find((x) => x.status === 'heard')!;
    const h = s.eden.hexes.find((x) => `${x.q},${x.r}` === k.hex)!;
    h.revealed = true;
    const a = simulate(s, s.minute + 1);
    const b = simulate(a.state, a.state.minute + 1);
    const count = (ev: ColonyEvent[]) => ev.filter((e) => e.type === 'kindling_located').length;
    expect(count(a.events)).toBe(1);
    expect(count(b.events)).toBe(0);
  });

  it('hearing a region turns its Missing Kindlings Heard and leaves the rest', () => {
    const s = storyColony(2);
    const events: ColonyEvent[] = [];
    const n = hearKindlings(s, 'silverrun_basin', s.minute, events);
    expect(n).toBe(s.kindlings.wing.filter((k) => k.place === 'silverrun_basin').length);
    for (const k of s.kindlings.wing) {
      if (k.place === 'silverrun_basin') expect(k.status).toBe('heard');
      if (k.place === 'glass_flats') expect(k.status).toBe('missing');
    }
    expect(hearKindlings(s, 'silverrun_basin', s.minute)).toBe(0);
  });
});

describe('the Kindling log', () => {
  it('is hidden without a wing and otherwise reads 16 rows and the 4,800 / 64 counts', () => {
    const empty = kindlingLog({
      kindlings: { wing: [], emberPods: [], asleep: 0, wakesUsed: 0 } as never,
      minute: 0,
    });
    expect(empty.shown).toBe(false);
    const s = storyColony(3);
    const log = kindlingLog(s);
    expect(log.shown).toBe(true);
    expect(log.rows).toHaveLength(16);
    expect(log.of).toBe(TOTAL_CREW);
    expect(log.officersOf).toBe(TOTAL_OFFICERS);
    expect(log.home).toBe(0);
    expect(log.officersHome).toBe(8); // the hangar pair (2 x 4 officers) are already aboard
    expect(log.rows.map((r) => r.no)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });

  it('shows a load only once known, a fix only while Heard and days since located', () => {
    const s = storyColony(3);
    const heard = ashfall(s).find((x) => x.status === 'heard')!;
    let row = kindlingLog(s).rows[heard.no - 1]!;
    expect(row.load).toBeNull();
    expect(row.fix).toBe(heard.fix);
    expect(row.canLaunch).toBe(false);
    const t = reveal(s, heard.hex!);
    const later = simulate(t, t.minute + 2 * 1440 + 5).state;
    row = kindlingLog(later).rows[heard.no - 1]!;
    expect(row.status).toBe('located');
    expect(row.load).toBe(heard.load);
    expect(row.fix).toBeNull();
    expect(row.hex).toBe(heard.hex);
    expect(row.daysLocated).toBe(2);
    expect(row.canLaunch).toBe(true);
  });
});
