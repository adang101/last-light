import { newTrust } from '../../src/shared/campaign';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import {
  createColony,
  migrateColony,
  processSync,
  serializeColony,
  simulate,
} from '../../src/shared/colony';
import type { ColonyRow } from '../../src/shared/colony';
import { baseWithSquad, launch, mission, must, soldier, stepTo, target } from './helpers';

/** What a v3 save looked like: the current state without the M3c fields. */
function asV3(state: ReturnType<typeof createColony>): Record<string, unknown> {
  const old: Record<string, unknown> = structuredClone(state) as unknown as Record<string, unknown>;
  delete old.missions;
  delete old.intel;
  delete old.research;
  delete (old.resources as Record<string, unknown>).salvage;
  for (const k of Object.keys((old.campaign as { trust: object }).trust)) {
    (old.campaign as { trust: Record<string, number> }).trust[k] = 0;
  }
  return { ...old, version: 3 };
}

describe('save v3 to v4, now at v5 (soldiers and missions)', () => {
  it('is version 5', () => {
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(5);
    expect(createColony(1, 0)).toMatchObject({ version: COLONY_VERSION, missions: [], intel: {} });
  });

  it('adds no squads and no intel, and loses nothing else', () => {
    const { s } = baseWithSquad(3, 500);
    const old = asV3(createColony(3, 500));
    const out = migrateColony(JSON.stringify(old));
    expect(out.version).toBe(COLONY_VERSION);
    expect(out.missions).toEqual([]);
    expect(out.intel).toEqual({});
    for (const [k, v] of Object.entries(old)) {
      if (k === 'version') continue;
      // v5 adds salvage to the stores and the research state; the rest is as it was.
      if (k === 'resources') expect(out.resources, k).toEqual({ ...(v as object), salvage: 0 });
      else if (k === 'campaign')
        expect(out.campaign, k).toEqual({ ...(v as object), trust: newTrust() });
      else if (k !== 'research') expect(out[k as keyof typeof out], k).toEqual(v);
    }
    expect(out.colonists.every((c) => c.soldier === undefined)).toBe(true);
    expect(s.version).toBe(COLONY_VERSION);
  });

  it('a migrated save plays on: enlist, launch, fly, sync and save again', () => {
    const old = asV3(createColony(5, 200));
    const row: ColonyRow = { state: JSON.stringify(old), minute: 200, seq: 0, version: 3 };
    const loaded = processSync(row, { slot: 0, op: 'load' }, 200 * 60_000, 5);
    expect(loaded.response.state.version).toBe(COLONY_VERSION);
    let s = loaded.response.state;
    for (let i = 1; i <= 4; i++)
      s = must(s, { type: 'enlist', colonistId: `c${i}`, classId: 'scout' });
    s = must(s, { type: 'found', q: 0, r: 0 });
    for (const h of s.eden.hexes) h.revealed = true;
    s = must(s, launch('scout', '2,0', ['c1', 'c2', 'c3', 'c4']));
    const end = stepTo(
      s,
      mission(s).returnAt ?? mission(s).completeAt! + mission(s).travelBack + 5,
    ).state;
    expect(end.missions).toHaveLength(0);
    expect(migrateColony(serializeColony(end))).toEqual(end);
    expect(simulate(end, end.minute + 100).state.missions).toEqual([]);
  });

  it('a save from a squad in the field round-trips through JSON', () => {
    const { s, ids } = baseWithSquad(6);
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
    const mid = stepTo(out, mission(out).arriveAt + 3).state;
    expect(migrateColony(serializeColony(mid))).toEqual(mid);
    expect(soldier(mid, ids[0]!).missionId).toBe(mission(mid).id);
  });

  it('every committed v2 and v3 fixture migrates to v5', () => {
    for (const name of ['v2-busy.json', 'v2-founded.json', 'v2-grown.json']) {
      const raw = JSON.parse(readFileSync(join(__dirname, '../eden/fixtures', name), 'utf8'));
      const out = migrateColony(raw);
      expect(out.version, name).toBe(COLONY_VERSION);
      expect(out.missions, name).toEqual([]);
    }
  });
});
