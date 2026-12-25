import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { MIGRATIONS, migrateColony } from '../../src/shared/colony/migrate';
import { serializeColony } from '../../src/shared/colony/state';
import { parseSyncRequest, processSync } from '../../src/shared/colony/sync';
import { simulate } from '../../src/shared/colony/sim';
import { act } from '../colony/helpers';
import { researchColony } from './helpers';

/** A real v4 save from main: a story colony in chapter 2, its officers' trust still the old +/- counters. */
const v4 = (): Record<string, unknown> =>
  JSON.parse(readFileSync(join(__dirname, 'fixtures', 'v4-story.json'), 'utf8')) as Record<
    string,
    unknown
  >;

describe('save version 5', () => {
  it('is version 5 or later and has a v4 -> v5 step', () => {
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(5);
    expect(MIGRATIONS[4]).toBeTypeOf('function');
  });

  it('migrates the v4 fixture: stock, rooms and the story are kept, trust is 50 + 5 per old point', () => {
    const old = v4();
    expect(old.version).toBe(4);
    const out = migrateColony(JSON.stringify(old));
    expect(out.version).toBe(COLONY_VERSION);
    const oldRes = old.resources as Record<string, number>;
    expect(out.resources).toEqual({ ...oldRes, salvage: 0 });
    expect(out.rooms).toEqual(old.rooms);
    // Everyone is kept; v8 only adds K-03's officers, who came home with Hale.
    const oldPeople = old.colonists as unknown[];
    expect(out.colonists.slice(0, oldPeople.length)).toEqual(oldPeople);
    expect(out.colonists.slice(oldPeople.length).every((c) => c.kindling?.id === 'K-03')).toBe(
      true,
    );
    expect(out.eden).toMatchObject({ hexes: (old.eden as { hexes: unknown }).hexes });
    expect(out.research).toEqual({ done: [], active: [], queue: [], breakthroughs: [] });
    const oldTrust = (old.campaign as { trust: Record<string, number> }).trust;
    const want: Record<string, number> = { okafor: 50, takeda: 50, moreau: 50, wren: 50, hale: 50 };
    for (const [who, n] of Object.entries(oldTrust)) want[who] = 50 + 5 * n;
    expect(out.campaign.trust).toEqual(want);
    expect(Object.keys(out.campaign.trust).sort()).toEqual([
      'hale',
      'moreau',
      'okafor',
      'takeda',
      'wren',
    ]);
    expect(out.campaign.mode).toBe('story');
    expect(out.campaign.chapter).toBe((old.campaign as { chapter: number }).chapter);
  });

  it('clamps trust, tolerates a missing counter, and a sandbox save has no story to move', () => {
    const old = v4();
    (old.campaign as { trust: Record<string, number> }).trust = { okafor: 40, wren: -40 };
    const out = migrateColony(old);
    expect(out.campaign.trust).toMatchObject({ okafor: 100, wren: 0, takeda: 50, hale: 50 });
    const bare = v4();
    delete bare.campaign;
    expect(migrateColony(bare).campaign.mode).toBe('sandbox');
  });

  it('a migrated save plays on: it simulates, takes research actions, syncs and saves again', () => {
    const row = { state: JSON.stringify(v4()), minute: 20769, seq: 0, version: 4 };
    const loaded = processSync(row, { slot: 0, op: 'load' }, 20800 * 60_000, 9);
    let s = loaded.response.state;
    expect(s.version).toBe(COLONY_VERSION);
    s.campaign.unlocks.push('research');
    s.resources.data = 500;
    const r = act(s, { type: 'queueResearch', nodeId: 'fireteam_doctrine' });
    expect(r.ok).toBe(true);
    s = simulate(r.state, r.state.minute + 60).state;
    expect(s.research.done).toContain('fireteam_doctrine');
    const back = migrateColony(serializeColony(s));
    expect(back).toEqual(s);
  });

  it('a current save round-trips with research and salvage in it', () => {
    const s = researchColony(2);
    s.research.done.push('hydroponics_ii');
    s.research.breakthroughs.push({ id: 'shield_theory', minute: 4, act: 1 });
    s.vault.unlocks.push('point_defense'); // a colony in chapter 4 or later has it
    s.campaign.unlocks.push('point_defense');
    expect(migrateColony(serializeColony(s))).toEqual(s);
    expect(migrateColony(s)).toEqual(s);
  });

  it('the sync checks the shape of the research actions', () => {
    const ok = (action: object) =>
      parseSyncRequest({
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: 0, action }],
      });
    expect(() => ok({ type: 'queueResearch', nodeId: 'ballistics_i' })).not.toThrow();
    expect(() => ok({ type: 'unqueueResearch', nodeId: 'ballistics_i' })).not.toThrow();
    expect(() => ok({ type: 'queueResearch' })).toThrow();
    expect(() => ok({ type: 'queueResearch', nodeId: 7 })).toThrow();
    expect(() => ok({ type: 'unqueueResearch', nodeId: null })).toThrow();
  });

  it('a research action goes through the sync like any other', () => {
    const s = researchColony();
    const row = { state: serializeColony(s), minute: s.minute, seq: 0, version: 5 };
    const out = processSync(
      row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: 0, action: { type: 'queueResearch', nodeId: 'ballistics_i' } }],
      },
      0,
      1,
    );
    expect(out.response.rejected).toEqual([]);
    expect(out.response.state.research.active).toHaveLength(1);
  });
});
