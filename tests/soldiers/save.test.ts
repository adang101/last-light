/** Save version 6 (M4b): the v5 fixtures migrate, play on, and the new actions pass the sync's shape checks. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { MIGRATIONS, migrateColony } from '../../src/shared/colony/migrate';
import { serializeColony } from '../../src/shared/colony/state';
import { simulate } from '../../src/shared/colony/sim';
import { parseSyncRequest, processSync } from '../../src/shared/colony/sync';
import { act } from '../colony/helpers';

const fixture = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8')) as Record<string, unknown>;

const FIXTURES = ['v5-act2.json', 'v5-roster.json'];

describe('save version 6', () => {
  it('is version 6 and has a v5 -> v6 step', () => {
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(6);
    expect(MIGRATIONS[5]).toBeTypeOf('function');
  });

  for (const name of FIXTURES) {
    it(`migrates ${name}: everything is kept, the military state is new and empty`, () => {
      const old = fixture(name);
      expect(old.version).toBe(5);
      const out = migrateColony(JSON.stringify(old));
      expect(out.version).toBe(COLONY_VERSION);
      for (const key of ['resources', 'rooms', 'research']) {
        expect(out[key as keyof typeof out], key).toEqual(old[key]);
      }
      // Everyone is kept; v8 only adds K-03's officers, who came home with Hale.
      const oldPeople = old.colonists as unknown[];
      expect(out.colonists.slice(0, oldPeople.length)).toEqual(oldPeople);
      expect(out.colonists.slice(oldPeople.length).every((c) => c.kindling?.id === 'K-03')).toBe(
        true,
      );
      // v7 (M4c) names a region on every hex and opens Point Defense for a colony past chapter 4.
      // v11 (M4f) adds the Act II regions after them.
      const had = (old.eden as { hexes: unknown[] }).hexes.length;
      expect(
        out.eden.hexes.slice(0, had).map((h) => {
          const { region, ...rest } = h;
          void region;
          return rest;
        }),
      ).toEqual((old.eden as { hexes: unknown[] }).hexes);
      // v12 (M4g) gives a colony waiting in Act II its story: chapter 5 opens, with the act's sites added.
      const story = out.campaign;
      const was = old.campaign as typeof story;
      const waiting = was.act >= 2;
      if (waiting) {
        expect(story).toMatchObject({ phase: 'chapter', chapter: 5, done: [] });
        expect(story.sites).toMatchObject(was.sites);
        expect(story.act2).toEqual({ boarding: 'none', boardingId: null, convoy: null });
      }
      const rest = { ...story, unlocks: story.unlocks.filter((u) => u !== 'point_defense') };
      if (waiting) {
        delete rest.act2;
        Object.assign(rest, {
          phase: was.phase,
          sites: was.sites,
          chapterStartedAt: was.chapterStartedAt,
          events: was.events,
        });
      }
      expect(rest).toEqual(old.campaign);
      expect(out.military).toEqual({
        armory: {},
        queue: [],
        presets: [null, null, null],
        hull: { shuttle_bay: { tier: 1 }, cryo_bay: { tier: 1 } },
      });
      for (const c of out.colonists) {
        if (!c.soldier) continue;
        expect(c.soldier.fatigueUntil).toBeUndefined();
        expect(c.soldier.picks).toBeUndefined();
      }
      expect(migrateColony(serializeColony(out))).toEqual(out);
    });

    it(`${name} plays on: it simulates, takes the new actions, syncs and saves again`, () => {
      const row = { state: JSON.stringify(fixture(name)), minute: 0, seq: 0, version: 5 };
      const loaded = processSync(row, { slot: 0, op: 'load' }, 0, 9);
      let s = loaded.response.state;
      expect(s.version).toBe(COLONY_VERSION);
      s = simulate(s, s.minute + 120).state;
      const r = act(s, { type: 'setPreset', slot: 0, soldierIds: [] });
      expect(r.ok).toBe(true);
      expect(
        migrateColony(serializeColony(simulate(r.state, r.state.minute + 60).state)),
      ).toBeTruthy();
    });
  }

  it('the roster fixture keeps its ranks, kills and marks', () => {
    const out = migrateColony(JSON.stringify(fixture('v5-roster.json')));
    const soldiers = out.colonists.flatMap((c) => (c.soldier ? [c.soldier] : []));
    expect(soldiers.map((x) => x.classId).sort()).toEqual([
      'engineer',
      'heavy',
      'marksman',
      'medic',
      'rifleman',
      'scout',
    ]);
    expect(soldiers.some((x) => x.weaponMark === 2)).toBe(true);
  });

  it('the sync checks the shape of every new action', () => {
    const ok = (action: object) =>
      parseSyncRequest({
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: 0, action }],
      });
    const good: object[] = [
      { type: 'pickAbility', colonistId: 'c1', slot: 'private', id: 'deadeye' },
      { type: 'respec', colonistId: 'c1' },
      { type: 'trainSoldier', colonistId: 'c1', training: true },
      { type: 'setPreset', slot: 0, soldierIds: ['c1', 'c2'] },
      { type: 'craft', item: 'br9', mark: 2 },
      { type: 'cancelCraft', jobId: 'j1' },
      { type: 'equip', colonistId: 'c1', slot: 'weapon', item: 'br9', mark: 2 },
      { type: 'equip', colonistId: 'c1', slot: 'attachment', item: 'scope' },
      { type: 'unequip', colonistId: 'c1', slot: 'attachment', item: 'scope' },
      { type: 'convertSalvage', amount: 3 },
      { type: 'upgradeHull', room: 'shuttle_bay' },
    ];
    for (const a of good) expect(() => ok(a), JSON.stringify(a)).not.toThrow();
    const bad: object[] = [
      { type: 'pickAbility', colonistId: 'c1', slot: 'rank', id: 'x' },
      { type: 'pickAbility', colonistId: 'c1', slot: 'private' },
      { type: 'respec' },
      { type: 'trainSoldier', colonistId: 'c1', training: 'yes' },
      { type: 'setPreset', slot: 'a', soldierIds: [] },
      { type: 'setPreset', slot: 0, soldierIds: [1] },
      { type: 'craft', item: 'br9' },
      { type: 'craft', item: 4, mark: 1 },
      { type: 'cancelCraft' },
      { type: 'equip', colonistId: 'c1', slot: 'hat', item: 'x' },
      { type: 'unequip', colonistId: 'c1', slot: 'weapon', item: 3 },
      { type: 'convertSalvage', amount: 'many' },
      { type: 'upgradeHull', room: 'bridge' },
    ];
    for (const a of bad) expect(() => ok(a), JSON.stringify(a)).toThrow();
  });
});
