/** Save v8: the v7 fixtures migrate with nothing lost, and a story colony gains its wing. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { migrateColony } from '../../src/shared/colony/migrate';
import { cloneState } from '../../src/shared/colony/state';
import { simulate } from '../../src/shared/colony/sim';
import {
  generateKindlings,
  kindlingLog,
  officersHome,
  placeKindlings,
} from '../../src/shared/kindlings';
import { kindling } from './helpers';

const load = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(`./fixtures/v7-${name}.json`, import.meta.url), 'utf8'));

describe('save v8', () => {
  it('is the current version', () => {
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(8);
  });

  for (const name of ['act1-early', 'act1-hale', 'act2']) {
    it(`migrates the v7 ${name} fixture and loses nothing`, () => {
      const raw = load(name);
      const s = migrateColony(raw);
      expect(s.version).toBe(COLONY_VERSION);
      // Everyone the save had is still there, in order; the only new people are K-03's officers (Hale's crew home).
      const rawIds = (raw.colonists as { id: string }[]).map((c) => c.id);
      expect(s.colonists.slice(0, rawIds.length).map((c) => c.id)).toEqual(rawIds);
      const k3 = kindling(s, 3);
      const extra = s.colonists.slice(rawIds.length);
      if (k3.status === 'recovered') {
        // K-03's living officers came aboard, unwounded and recorded on the wing, and the pods are untouched.
        const alive = k3.officers.filter((o) => o.alive);
        expect(alive.length).toBeGreaterThan(0);
        expect(extra.map((c) => c.id)).toEqual(alive.map((o) => o.colonistId));
        for (const o of alive) {
          const c = s.colonists.find((x) => x.id === o.colonistId)!;
          expect(c.kindling?.id).toBe('K-03');
          expect(c.kindling?.role).toBe(o.role);
          expect(c.injuredUntil).toBeUndefined();
        }
        expect(k3.officers.filter((o) => !o.alive).every((o) => o.colonistId === undefined)).toBe(
          true,
        );
        // v8 placed them on the Act I board; the regions v11 adds came later and move nothing.
        const oldKeys = new Set(
          (raw.eden as { hexes: { q: number; r: number }[] }).hexes.map((h) => `${h.q},${h.r}`),
        );
        const oldBoard = {
          ...s.eden,
          hexes: s.eden.hexes.filter((h) => oldKeys.has(`${h.q},${h.r}`)),
        };
        expect(k3.pods).toEqual(generateKindlings(s.seed, oldBoard, s.minute).wing[2]!.pods);
        expect(officersHome(k3)).toBe(alive.length);
      } else {
        expect(extra).toEqual([]);
      }
      expect(s.resources).toEqual(raw.resources);
      expect(s.minute).toBe(raw.minute);
      expect(s.eden.shuttle.pilot).toBeNull();
      expect(s.kindlings.wing).toHaveLength(16);
      expect(kindlingLog(s).shown).toBe(true);
      // The wing is the one the seed makes, whatever the save's age: made on the Act I board, with the Act II regions'
      // wrecks placed when those regions joined it.
      const had = new Set(
        (raw.eden as { hexes: { q: number; r: number }[] }).hexes.map((h) => `${h.q},${h.r}`),
      );
      const fresh = generateKindlings(
        s.seed,
        { ...s.eden, hexes: s.eden.hexes.filter((h) => had.has(`${h.q},${h.r}`)) },
        s.minute,
      );
      placeKindlings(fresh, s.seed, s.eden);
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

  it('hears the Act II beacons a v7 chapter-5 save has already passed, and no others', () => {
    const act2 = migrateColony(load('act2'));
    expect(act2.campaign.act).toBe(2);
    const at = (s: typeof act2, place: string) => s.kindlings.wing.filter((k) => k.place === place);
    for (const place of ['silverrun_basin', 'glass_flats']) {
      expect(at(act2, place).length).toBeGreaterThan(0);
      for (const k of at(act2, place)) {
        expect(k.status, k.id).toBe('heard');
        expect(k.heardAt, k.id).toBe(act2.minute);
      }
    }
    for (const k of at(act2, 'shardspine_mountains')) expect(k.status).toBe('missing');
    const hale = migrateColony(load('act1-hale'));
    for (const k of hale.kindlings.wing.filter((x) => x.place === 'silverrun_basin')) {
      expect(k.status).toBe('missing');
    }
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
