/** Save v8: the v7 fixtures migrate with nothing lost, and a story colony gains its wing. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { migrateColony } from '../../src/shared/colony/migrate';
import { cloneState } from '../../src/shared/colony/state';
import { simulate } from '../../src/shared/colony/sim';
import { generateKindlings, kindlingLog } from '../../src/shared/kindlings';
import { kindling } from './helpers';

const load = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(`./fixtures/v7-${name}.json`, import.meta.url), 'utf8'));

describe('save v8', () => {
  it('is the current version', () => {
    expect(COLONY_VERSION).toBe(8);
  });

  for (const name of ['act1-early', 'act1-hale', 'act2']) {
    it(`migrates the v7 ${name} fixture and loses nothing`, () => {
      const raw = load(name);
      const s = migrateColony(raw);
      expect(s.version).toBe(8);
      expect(s.colonists.map((c) => c.id)).toEqual(
        (raw.colonists as { id: string }[]).map((c) => c.id),
      );
      expect(s.resources).toEqual(raw.resources);
      expect(s.minute).toBe(raw.minute);
      expect(s.eden.shuttle.pilot).toBeNull();
      expect(s.kindlings.wing).toHaveLength(16);
      expect(kindlingLog(s).shown).toBe(true);
      // The wing is the one the seed makes, whatever the save's age.
      const fresh = generateKindlings(s.seed, s.eden, s.minute);
      expect(s.kindlings.wing.map((k) => [k.id, k.place, k.fate, k.hex])).toEqual(
        fresh.wing.map((k) => [k.id, k.place, k.fate, k.hex]),
      );
      // It runs on and survives a clone.
      expect(simulate(s, s.minute + 120).state.kindlings.wing).toHaveLength(16);
      expect(cloneState(s).kindlings).toEqual(s.kindlings);
    });
  }

  it('marks K-03 Recovered when Hale had joined, and not otherwise', () => {
    const hale = migrateColony(load('act1-hale'));
    expect(kindling(hale, 3).status).toBe('recovered');
    const early = migrateColony(load('act1-early'));
    expect(kindling(early, 3).status).not.toBe('recovered');
  });

  it('gives a sandbox colony no wing and a Located wreck only where the fog is already cleared', () => {
    const sb = migrateColony(load('sandbox'));
    expect(sb.kindlings.wing).toEqual([]);
    expect(kindlingLog(sb).shown).toBe(false);
    for (const name of ['act1-early', 'act2']) {
      const s = migrateColony(load(name));
      for (const k of s.kindlings.wing) {
        if (k.hex === null) continue;
        const h = s.eden.hexes.find((x) => `${x.q},${x.r}` === k.hex)!;
        expect(k.status === 'located' || k.status === 'recovered').toBe(h.revealed);
      }
    }
  });

  it('migrating twice (a save round-trips through JSON) changes nothing', () => {
    const s = migrateColony(load('act1-early'));
    const again = migrateColony(JSON.stringify(s));
    expect(again.kindlings).toEqual(s.kindlings);
    expect(again).toEqual(s);
  });
});
