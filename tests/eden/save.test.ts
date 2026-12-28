import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION, EDEN_ACT_TWO_ROOMS } from '../../src/data/colony/balance';
import { startActTwo } from '../../src/shared/campaign';
import { FEATURE_IDS, TERRAIN_IDS, TERRAINS, featureNameKey } from '../../src/data/eden/terrain';
import { IMPROVEMENTS } from '../../src/data/eden/improvements';
import {
  SyncError,
  applyAction,
  dropUnknownActions,
  buildColonyReport,
  createColony,
  markSeen,
  migrateColony,
  parseSyncRequest,
  processSync,
  reconcile,
  serializeColony,
  simulate,
} from '../../src/shared/colony';
import type { ColonyAction, ColonyEvent, ColonyRow, SyncAction } from '../../src/shared/colony';
import { generateEden } from '../../src/shared/eden/generate';
import { hexDistance, hexKey, neighbours, parseHexKey } from '../../src/shared/eden/hex';
import { crewPriority, ownerOf } from '../../src/shared/eden/rules';
import { tables } from '../../src/i18n';
import { entryText, lookupFrom, reportModel } from '../../src/game/colony/reportText';
import { eventText } from '../../src/game/colony/colonyText';
import {
  RING1,
  busyEden,
  errorOf,
  founded,
  hexOf,
  must,
  openRing,
  setTerrain,
  settle,
} from './helpers';

/** Make a current save look like one written before v5: no salvage, no research, trust counters at zero. */
function asBeforeV5(raw: Record<string, unknown>): Record<string, unknown> {
  delete raw.research;
  delete (raw.resources as Record<string, unknown>).salvage;
  const campaign = raw.campaign as { trust: Record<string, number> };
  for (const k of Object.keys(campaign.trust)) campaign.trust[k] = 0;
  return raw;
}

const T0 = 20_000_000;
const ms = (minute: number) => minute * 60_000 + 17_000;

describe('save migration v1 to v2 (and on to v3)', () => {
  it('the version is 5', () => {
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(6);
    expect(createColony(1, 0).version).toBe(COLONY_VERSION);
  });

  it('adds Eden (generated from the seed, the shuttle scheduled from the save minute) and settlementId', () => {
    const now = createColony(12, 5000);
    const v1: Record<string, unknown> = asBeforeV5(JSON.parse(serializeColony(now)));
    delete v1.eden;
    v1.version = 1;
    v1.colonists = (v1.colonists as Record<string, unknown>[]).map((c) => {
      const rest = { ...c };
      delete rest.settlementId;
      return rest;
    });
    const migrated = migrateColony(JSON.stringify(v1));
    expect(migrated.version).toBe(COLONY_VERSION);
    expect(migrated.eden).toEqual(generateEden(12, 5000));
    expect(migrated.eden.shuttle.nextRun).toBe(5040);
    for (const c of migrated.colonists) expect(c.settlementId).toBeNull();
    expect(migrated).toEqual(now);
    // A migrated save is playable at once.
    const played = must(migrated, { type: 'found', q: 0, r: 0 });
    expect(simulate(played, 6000).state.eden.settlements).toHaveLength(1);
  });

  it('a v1 save leaves the ship exactly as it was (the rng and the colonists are untouched)', () => {
    const now = createColony(3, 0);
    const v1: Record<string, unknown> = asBeforeV5(JSON.parse(serializeColony(now)));
    v1.version = 1;
    delete v1.eden;
    const migrated = migrateColony(v1);
    expect(migrated.rngState).toBe(now.rngState);
    expect(migrated.resources).toEqual(now.resources);
  });

  it('round trips a busy current save through JSON', () => {
    const s = busyEden(3);
    expect(migrateColony(serializeColony(s))).toEqual(s);
  });
});

describe('sync: validating the new actions', () => {
  const wrap = (action: unknown) => ({
    slot: 0,
    op: 'actions',
    baseSeq: 0,
    actions: [{ seq: 1, minute: 5, action }],
  });
  const good: ColonyAction[] = [
    { type: 'found', q: 0, r: 0 },
    { type: 'crewOrder', settlementId: 's5', order: ['mine', 'farm', 'dig_site'] },
    { type: 'improve', settlementId: 's5', hex: '1,0', improvement: 'farm' },
    { type: 'sendDown', colonistIds: ['c1', 'c2'], settlementId: 's5' },
    { type: 'recall', colonistIds: ['c1'] },
    { type: 'cancelShuttle', colonistId: 'c1' },
  ];

  it('accepts each new action', () => {
    for (const action of good) {
      const parsed = parseSyncRequest(wrap(action));
      expect(parsed.op === 'actions' && parsed.actions[0]?.action).toEqual(action);
    }
  });

  it('rejects bad shapes with a 400', () => {
    const bad: unknown[] = [
      { type: 'found', q: 1.5, r: 0 },
      { type: 'found', q: '0', r: 0 },
      { type: 'found' },
      { type: 'crewOrder', settlementId: 's5' },
      { type: 'crewOrder', settlementId: 's5', order: [] },
      { type: 'crewOrder', settlementId: 's5', order: 'farm' },
      { type: 'crewOrder', settlementId: 's5', order: ['farm', 'nuke'] },
      { type: 'crewOrder', settlementId: 5, order: ['farm'] },
      { type: 'crewOrder', settlementId: '', order: ['farm'] },
      { type: 'crewOrder', settlementId: 's5', order: Array(9).fill('farm') },
      { type: 'improve', settlementId: 's5', hex: '1,0', improvement: 'nuke' },
      { type: 'improve', settlementId: 's5', hex: '1,0' },
      { type: 'sendDown', colonistIds: [], settlementId: 's5' },
      { type: 'sendDown', colonistIds: 'c1', settlementId: 's5' },
      { type: 'sendDown', colonistIds: [1, 2], settlementId: 's5' },
      { type: 'sendDown', colonistIds: ['c1'] },
      {
        type: 'sendDown',
        colonistIds: Array.from({ length: 101 }, (_, i) => `c${i}`),
        settlementId: 's5',
      },
      { type: 'recall', colonistIds: [null] },
      { type: 'recall' },
      { type: 'cancelShuttle', colonistId: 7 },
      { type: 'cancelShuttle', colonistId: 'x'.repeat(200) },
    ];
    for (const action of bad) {
      expect(() => parseSyncRequest(wrap(action)), JSON.stringify(action)).toThrow(SyncError);
    }
  });

  it('skips an unknown action type on its own instead of failing the batch', () => {
    const req = parseSyncRequest({
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [
        { seq: 1, minute: 5, action: { type: 'teleport' } },
        { seq: 2, minute: 5, action: { type: 'autoAssign' } },
      ],
    });
    expect(req.op === 'actions' && req.actions).toHaveLength(2);
    // A malformed action of a known type still fails the request.
    expect(() => parseSyncRequest(wrap({ type: 'found', q: 'x', r: 0 }))).toThrow(SyncError);
  });
});

describe('sync: the server replays the new actions', () => {
  /** A scripted Eden session: found, send down, land, reorder the crew, improve, recall, cancel. */
  function script(start: ReturnType<typeof createColony>): SyncAction[] {
    const ids = start.colonists.map((c) => c.id);
    const sid = `s${start.nextId}`; // the id the first settlement gets
    const at = (minute: number, action: ColonyAction): SyncAction => ({ seq: 0, minute, action });
    const list: SyncAction[] = [
      at(T0 + 1, { type: 'found', q: 0, r: 0 }),
      at(T0 + 2, { type: 'sendDown', colonistIds: ids.slice(0, 6), settlementId: sid }),
      at(T0 + 3, { type: 'cancelShuttle', colonistId: ids[5] as string }),
      at(T0 + 4, { type: 'sendDown', colonistIds: [ids[6] as string], settlementId: sid }),
      // after the first run (the next multiple of 180 after T0): work and improve
      at(T0 + 400, { type: 'crewOrder', settlementId: sid, order: ['dig_site', 'mine', 'farm'] }),
      at(T0 + 401, { type: 'crewOrder', settlementId: sid, order: ['farm', 'dig_site', 'mine'] }),
      at(T0 + 402, {
        type: 'improve',
        settlementId: sid,
        hex: RING1[2] as string,
        improvement: 'road',
      }),
      at(T0 + 403, { type: 'recall', colonistIds: [ids[0] as string] }),
      at(T0 + 404, { type: 'crewOrder', settlementId: sid, order: ['farm', 'mine', 'dig_site'] }),
    ];
    return list.map((a, i) => ({ ...a, seq: i + 1 }));
  }

  it('the server replay equals the client prediction, with nothing rejected', () => {
    const start = createColony(34, T0);
    const log = script(start);
    let client = start;
    for (const a of log)
      client = applyAction(client, a.action, Math.max(client.minute, a.minute)).state;
    client = markSeen(simulate(client, T0 + 1000).state, T0 + 1000); // a client that is open is here

    const row: ColonyRow = {
      state: serializeColony(start),
      minute: T0,
      seq: 0,
      version: COLONY_VERSION,
    };
    const { response } = processSync(
      row,
      { slot: 0, op: 'actions', baseSeq: 0, actions: log },
      ms(T0 + 1000),
      1,
    );
    expect(response.rejected).toEqual([]);
    expect(serializeColony(response.state)).toBe(serializeColony(client));
    const eden = response.state.eden;
    expect(eden.settlements).toHaveLength(1);
    expect(eden.settlements[0]?.job).toBeUndefined(); // the road is finished
    expect(hexOf(response.state, RING1[2] as string).improvement).toBe('road');
    expect(response.state.colonists.filter((c) => c.settlementId !== null).length).toBeGreaterThan(
      0,
    );
  });

  it('reconcile: the server state plus the unacknowledged outbox equals the client prediction', () => {
    const start = createColony(31, T0);
    const log = script(start);
    let client = start;
    for (const a of log)
      client = applyAction(client, a.action, Math.max(client.minute, a.minute)).state;
    client = simulate(client, T0 + 1000).state;
    const acked = processSync(
      { state: serializeColony(start), minute: T0, seq: 0, version: COLONY_VERSION },
      { slot: 0, op: 'actions', baseSeq: 0, actions: log.slice(0, 5) },
      ms(T0 + 401),
      1,
    );
    const rebuilt = reconcile(acked.response.state, log.slice(5), T0 + 1000);
    expect(serializeColony(rebuilt)).toBe(serializeColony(client));
  });

  it('rejects an illegal Eden action with its error key and carries on', () => {
    const start = createColony(31, T0);
    const log: SyncAction[] = [
      { seq: 1, minute: T0 + 1, action: { type: 'found', q: 1, r: 0 } },
      { seq: 2, minute: T0 + 2, action: { type: 'found', q: 0, r: 0 } },
      { seq: 3, minute: T0 + 3, action: { type: 'recall', colonistIds: ['c1'] } },
    ];
    const { response } = processSync(
      { state: serializeColony(start), minute: T0, seq: 0, version: COLONY_VERSION },
      { slot: 0, op: 'actions', baseSeq: 0, actions: log },
      ms(T0 + 10),
      1,
    );
    expect(response.rejected).toEqual([
      { seq: 1, error: 'colony.error.eden_first_landing' },
      { seq: 3, error: 'colony.error.eden_not_on_eden' },
    ]);
    expect(response.state.eden.settlements).toHaveLength(1);
  });
});

describe('the colony report', () => {
  const eventsOf = (events: ColonyEvent[], type: ColonyEvent['type']) =>
    events.filter((e) => e.type === type);

  it('counts shuttle runs, what they delivered and who travelled; eaten adds back the Rations sent up', () => {
    const { s, id } = founded(2);
    const ids = s.colonists.map((c) => c.id);
    const start = must(s, { type: 'sendDown', colonistIds: ids.slice(0, 3), settlementId: id });
    const r = simulate(start, start.minute + 600);
    const report = buildColonyReport(start, r.state, r.events);
    expect(report.shuttle.runs).toBe(3);
    expect(report.shuttle.down).toBe(3);
    expect(report.shuttle.up).toBe(0);
    const delivered = eventsOf(r.events, 'shuttle_run').reduce(
      (n, e) => n + (e.type === 'shuttle_run' ? e.delivered.rations : 0),
      0,
    );
    expect(delivered).toBeGreaterThan(0);
    expect(report.shuttle.delivered.rations).toBe(delivered);
    expect(report.eaten).toBe(start.resources.rations - r.state.resources.rations + delivered);
    expect(report.eaten).toBeGreaterThan(0);
  });

  it('a quiet colony reports no shuttle runs', () => {
    const s = createColony(1, 0);
    const r = simulate(s, 600);
    const report = buildColonyReport(s, r.state, r.events);
    expect(report.shuttle).toEqual({ runs: 0, delivered: {}, down: 0, up: 0 });
    expect(reportModel(report, lookupFrom(s, r.state)).shuttle).toBeNull();
  });

  it('lists finished improvements and settlement hunger with when it ended', () => {
    const { s, id } = founded(2);
    settle(s, id, 4);
    const ring0 = openRing(s)[0] as string;
    setTerrain(s, '0,0', 'ash');
    s.eden.settlements[0]!.stockpile.rations = 0;
    setTerrain(s, ring0, 'canyon');
    const start = must(s, {
      type: 'improve',
      settlementId: id,
      hex: ring0,
      improvement: 'road',
    });
    const mid = simulate(start, start.minute + 30);
    mid.state.eden.settlements[0]!.stockpile.rations = 500; // fed again
    const end = simulate(mid.state, mid.state.minute + 60);
    const events = [...mid.events, ...end.events];
    const report = buildColonyReport(start, end.state, events);
    const kinds = report.entries.map((e) => e.kind).filter((k) => k !== 'power_shortage');
    expect(kinds).toEqual(['eden_hungry', 'improve_done']);
    const hunger = report.entries.find((e) => e.kind === 'eden_hungry');
    expect(hunger).toMatchObject({ kind: 'eden_hungry', settlementId: id, minute: 1 });
    expect(hunger && 'until' in hunger ? hunger.until : null).toBe(31);
    expect(report.entries.find((e) => e.kind === 'improve_done')).toMatchObject({
      kind: 'improve_done',
      minute: 20,
      improvement: 'road',
    });
    // Still hungry at the end of the report.
    const hungryEnd = simulate(start, start.minute + 30);
    const still = buildColonyReport(start, hungryEnd.state, hungryEnd.events);
    expect(still.entries.find((e) => e.kind === 'eden_hungry')).toMatchObject({
      kind: 'eden_hungry',
      until: null,
    });
  });

  it('has text for every new entry and event, and a shuttle summary in the report model', () => {
    const { s, id } = founded(2);
    settle(s, id, 4);
    const start = must(s, { type: 'recall', colonistIds: [s.colonists[0]!.id] });
    const r = simulate(start, start.minute + 400);
    const report = buildColonyReport(start, r.state, r.events);
    const lookup = lookupFrom(start, r.state);
    const model = reportModel(report, lookup);
    expect(model.shuttle?.runs).toBe('2 shuttle runs');
    expect(model.shuttle?.people).toBe('0 colonists down, 1 colonist up');
    expect(model.shuttle?.delivered.map((d) => d.id)).toContain('rations');
    for (const e of r.events) expect(eventText(e, r.state)).not.toMatch(/colony\.event|\?/);
    const text = entryText(
      { kind: 'improve_done', minute: 5, settlementId: id, hex: '1,0', improvement: 'farm' },
      lookup,
    );
    expect(text.text).toBe('Farm finished at Landfall Base.');
    expect(
      entryText({ kind: 'eden_hungry', minute: 5, settlementId: id, until: null }, lookup).warn,
    ).toBe(true);
  });
});

describe('Eden data and strings', () => {
  it('every terrain, feature and improvement has its strings', () => {
    for (const t of TERRAINS) expect(tables.en[t.nameKey], t.nameKey).toBeTypeOf('string');
    expect(TERRAIN_IDS).toHaveLength(7);
    for (const f of FEATURE_IDS) expect(tables.en[featureNameKey(f)], f).toBeTypeOf('string');
    for (const i of IMPROVEMENTS) {
      expect(tables.en[i.nameKey], i.nameKey).toBeTypeOf('string');
      expect(tables.en[i.descKey], i.descKey).toBeTypeOf('string');
    }
    expect(tables.en['eden.settlement.landfall']).toBe('Landfall Base');
  });
});

/** Saves written by the v2 game (the border-and-worked-hexes rules), kept as they were on disk. */
/** An Aegis site: held only once captured, so a v2 border never carried it into v3. */
const isSite = (h: { q?: number; feature?: string }) =>
  h.feature !== undefined && h.feature !== 'ruin';

const FIXTURES = ['founded', 'busy', 'grown'] as const;
interface V2Settlement {
  id: string;
  q: number;
  r: number;
  radius: number;
  worked: string[];
  foundedAt: number;
  stockpile: Record<string, number>;
  job?: unknown;
  held?: unknown;
  hungry: boolean;
}
interface V2Save {
  version: number;
  minute: number;
  rngState: number;
  resources: Record<string, number>;
  colonists: unknown[];
  rooms: unknown[];
  eden: {
    landing: string;
    hexes: { q: number; r: number }[];
    settlements: V2Settlement[];
    shuttle: unknown;
  };
}
const fixture = (name: string): V2Save =>
  JSON.parse(readFileSync(join(__dirname, 'fixtures', `v2-${name}.json`), 'utf8'));

/** The v2 rule: the nearest settlement whose border (radius) covers the hex, ties to the older. */
function oldOwner(settlements: { q: number; r: number; radius: number }[], q: number, r: number) {
  let best = -1;
  let bestDistance = Infinity;
  settlements.forEach((x, i) => {
    const d = hexDistance(x, { q, r });
    if (d <= x.radius && d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
}

describe('save migration v2 to v3', () => {
  it('the fixtures are real v2 saves', () => {
    for (const name of FIXTURES) {
      const old = fixture(name);
      expect(old.version, name).toBe(2);
      for (const x of old.eden.settlements) {
        expect(x.radius).toBeGreaterThanOrEqual(1);
        expect(x.held).toBeUndefined();
      }
    }
    // The grown fixture has wide borders, worked hexes and two settlements.
    const grown = fixture('grown');
    expect(grown.eden.settlements.map((x: { radius: number }) => x.radius)).toEqual([3, 2]);
    expect(grown.eden.settlements[0].worked.length).toBeGreaterThan(0);
    expect(fixture('busy').eden.settlements[0].worked).toHaveLength(4);
  });

  it('keeps every worked hex and every hex inside the old border as held land', () => {
    for (const name of FIXTURES) {
      const old = fixture(name);
      const out = migrateColony(JSON.stringify(old));
      expect(out.version, name).toBe(COLONY_VERSION);
      const settlements: { q: number; r: number; radius: number; worked: string[] }[] =
        old.eden.settlements;
      out.eden.settlements.forEach((x, i) => {
        const was = settlements[i]!;
        expect('radius' in x, name).toBe(false);
        expect('worked' in x, name).toBe(false);
        expect(x.crewOrder, name).toEqual(['farm', 'mine', 'dig_site', 'turret_nest']);
        expect(x.held[0], 'the centre comes first').toBe(hexKey(was.q, was.r));
        for (const key of was.worked) expect(x.held, `${name} worked ${key}`).toContain(key);
        // Every hex this settlement's border covered (by the old ownership rule) is held by it, bar Aegis sites.
        for (const h of old.eden.hexes) {
          if (isSite(h) && hexKey(h.q, h.r) !== hexKey(was.q, was.r)) continue;
          if (oldOwner(settlements, h.q, h.r) === i) {
            expect(x.held, `${name} ${hexKey(h.q, h.r)}`).toContain(hexKey(h.q, h.r));
          }
        }
        expect(new Set(x.held).size).toBe(x.held.length);
      });
      // One owner per hex, and nothing outside the old borders became held.
      const all = out.eden.settlements.flatMap((x) => x.held);
      expect(new Set(all).size).toBe(all.length);
      for (const key of all) {
        const a = parseHexKey(key)!;
        const owned = oldOwner(settlements, a.q, a.r) >= 0;
        const worked = settlements.some((x) => x.worked.includes(key));
        expect(owned || worked, `${name} ${key}`).toBe(true);
      }
    }
  });

  it('loses no hex, colonist, stockpile, job, queue or resource', () => {
    for (const name of FIXTURES) {
      const old = fixture(name);
      const out = migrateColony(JSON.stringify(old));
      // v7 (M4c) names a region on every hex; nothing else about a hex changes.
      expect(
        out.eden.hexes.map(({ region, ...h }) => ({ ...h, regionKept: region })),
        name,
      ).toEqual(old.eden.hexes.map((h) => ({ ...h, regionKept: 'ashfall_canyon' })));
      expect(out.colonists, name).toEqual(old.colonists);
      expect(out.resources, name).toEqual({ ...old.resources, salvage: 0 });
      expect(out.rooms, name).toEqual(old.rooms);
      expect(out.eden.shuttle, name).toMatchObject(old.eden.shuttle as object); // plus the M3d orders and upgrades
      expect(out.eden.landing).toBe(old.eden.landing);
      expect(out.minute).toBe(old.minute);
      expect(out.rngState).toBe(old.rngState);
      expect(out.eden.settlements).toHaveLength(old.eden.settlements.length);
      out.eden.settlements.forEach((x, i) => {
        const was = old.eden.settlements[i];
        expect(x.id).toBe(was.id);
        expect(x.stockpile).toEqual(was.stockpile);
        expect(x.job).toEqual(was.job);
        expect(x.hungry).toBe(was.hungry);
        expect(x.foundedAt).toBe(was.foundedAt);
      });
    }
  });

  it('a v2 save with no hex lost is held by a settlement, and the held land never shrinks over time', () => {
    for (const name of FIXTURES) {
      const out = migrateColony(fixture(name));
      const later = simulate(out, out.minute + 3 * 1440).state;
      later.eden.settlements.forEach((x, i) => {
        for (const key of out.eden.settlements[i]!.held) expect(x.held).toContain(key);
      });
    }
  });

  it('a migrated save plays on: it simulates, takes actions and syncs like any other', () => {
    const out = migrateColony(fixture('grown'));
    const id = out.eden.settlements[0]!.id;
    const acted = applyAction(
      out,
      { type: 'crewOrder', settlementId: id, order: ['dig_site', 'farm', 'mine'] },
      out.minute + 5,
    );
    expect(acted.ok).toBe(true);
    const row: ColonyRow = {
      state: JSON.stringify(fixture('grown')), // stored as v2: the server migrates on load
      minute: out.minute,
      seq: 0,
      version: 2,
    };
    const { response } = processSync(row, { slot: 0, op: 'load' }, ms(out.minute + 60), 1);
    expect(response.state.version).toBe(COLONY_VERSION);
    expect(response.state.eden.settlements[0]!.held.length).toBeGreaterThanOrEqual(7);
    expect(migrateColony(serializeColony(response.state))).toEqual(response.state);
  });

  it('is idempotent for saves already at v3 and chains from v1', () => {
    const now = createColony(9, 100);
    expect(migrateColony(serializeColony(now))).toEqual(now);
    const v1: Record<string, unknown> = asBeforeV5(JSON.parse(serializeColony(now)));
    v1.version = 1;
    delete v1.eden;
    expect(migrateColony(v1)).toEqual(now);
  });

  it('maps ownership to the settlement it was nearest to: overlapping borders keep one owner per hex', () => {
    const out = migrateColony(fixture('grown'));
    for (const h of out.eden.hexes) {
      const owner = ownerOf(out.eden, h.q, h.r);
      const old = fixture('grown');
      const i = oldOwner(old.eden.settlements, h.q, h.r);
      if (i >= 0 && !isSite(h)) expect(owner?.id).toBe(old.eden.settlements[i].id);
    }
  });
});

describe('the retired work action', () => {
  const legacy = { type: 'work', settlementId: 's5', hex: '1,0', on: true };
  const wrap = (action: unknown) => ({
    slot: 0,
    op: 'actions',
    baseSeq: 0,
    actions: [{ seq: 1, minute: 5, action }],
  });

  it('the sync parser passes it on to be rejected alone, not as a 400 for the batch', () => {
    expect(() => parseSyncRequest(wrap(legacy))).not.toThrow();
  });

  it('the rules refuse it as an unknown action instead of crashing', () => {
    const { s } = founded(1);
    const r = applyAction(s, legacy as unknown as ColonyAction, s.minute);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('colony.error.unknown_action');
  });

  it('the server rejects an old pending action and applies everything after it', () => {
    const start = createColony(31, T0);
    const log: SyncAction[] = [
      { seq: 1, minute: T0 + 1, action: { type: 'found', q: 0, r: 0 } },
      { seq: 2, minute: T0 + 2, action: legacy as unknown as ColonyAction },
      { seq: 3, minute: T0 + 3, action: { type: 'autoAssign' } },
    ];
    const { response } = processSync(
      { state: serializeColony(start), minute: T0, seq: 0, version: COLONY_VERSION },
      { slot: 0, op: 'actions', baseSeq: 0, actions: log },
      ms(T0 + 10),
      1,
    );
    expect(response.rejected).toEqual([{ seq: 2, error: 'colony.error.unknown_action' }]);
    expect(response.seq).toBe(3);
    expect(response.state.eden.settlements).toHaveLength(1);
  });

  it("the client's replay (reconcile) skips it and keeps the rest of the outbox", () => {
    const start = createColony(31, T0);
    const pending: SyncAction[] = [
      { seq: 1, minute: T0 + 1, action: { type: 'found', q: 0, r: 0 } },
      { seq: 2, minute: T0 + 2, action: legacy as unknown as ColonyAction },
    ];
    const state = reconcile(start, pending, T0 + 5);
    expect(state.eden.settlements).toHaveLength(1);
  });

  it('a queue read after the update drops old entries and keeps the valid ones', () => {
    const queue: SyncAction[] = [
      { seq: 1, minute: 1, action: { type: 'found', q: 0, r: 0 } },
      { seq: 2, minute: 2, action: legacy as unknown as ColonyAction },
      { seq: 3, minute: 3, action: { type: 'crewOrder', settlementId: 's1', order: ['farm'] } },
      {
        seq: 4,
        minute: 4,
        action: { type: 'crewOrder', settlementId: 's1' } as unknown as ColonyAction,
      },
      { seq: 5, minute: 5, action: null as unknown as ColonyAction },
      { seq: 6, minute: 6, action: { type: 'autoAssign' } },
    ];
    expect(dropUnknownActions(queue).map((a) => a.seq)).toEqual([1, 3, 6]);
  });
});

describe('review fixes: founding on held land, Aegis sites, crew order, mixed batches', () => {
  const grown = () => migrateColony(fixture('grown'));

  it('v2-grown holds no Aegis or hostile feature hex after migration (ruins may be held)', () => {
    for (const name of FIXTURES) {
      const out = migrateColony(fixture(name));
      for (const x of out.eden.settlements) {
        for (const key of x.held) {
          const h = hexOf(out, key);
          if (key === hexKey(x.q, x.r)) continue;
          expect(isSite(h), `${name} ${key} ${h.feature}`).toBe(false);
        }
      }
    }
  });

  it('refuses founding on a hex another settlement holds, and charges nothing', () => {
    const s = grown();
    const held = s.eden.settlements.flatMap((x) => x.held);
    expect(held).toContain('-2,3');
    s.resources.alloys = 5000;
    const r = applyAction(s, { type: 'found', q: -2, r: 3 }, s.minute);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('colony.error.eden_hex_held');
    expect(s.resources.alloys).toBe(5000);
  });

  it('a new settlement does not take Aegis sites or hexes with a job under way into its ring', () => {
    const { s: base } = founded(1);
    const s = base;
    for (const h of s.eden.hexes) h.revealed = true;
    const centre = { q: 3, r: 0 };
    for (const n of [centre, ...neighbours(centre)]) {
      const key = hexKey(n.q, n.r);
      if (!s.eden.hexes.some((x) => hexKey(x.q, x.r) === key)) continue;
      setTerrain(s, key, 'flats');
    }
    hexOf(s, '2,0').feature = 'relay';
    s.resources.alloys = 5000;
    s.eden.settlements[0]!.job = { hex: '3,-1', improvement: 'road', remaining: 10 };
    const out = must(s, { type: 'found', q: 3, r: 0 });
    const held = out.eden.settlements[1]!.held;
    expect(held).toContain('3,0');
    expect(held).not.toContain('2,0');
    expect(held).not.toContain('3,-1');
  });

  it('a saved crew order that misses a newer kind still crews it, after the saved ones', () => {
    const { s } = founded(1);
    const settlement = s.eden.settlements[0]!;
    settlement.crewOrder = ['mine', 'farm'];
    expect(crewPriority(settlement, false)).toEqual(['mine', 'farm', 'dig_site', 'turret_nest']);
    expect(crewPriority(settlement, true)).toEqual(['farm', 'mine', 'dig_site', 'turret_nest']);
    expect(
      errorOf(s, { type: 'crewOrder', settlementId: settlement.id, order: ['farm', 'mine'] }),
    ).toBe('colony.error.eden_bad_order');
  });

  it('a batch mixing an unknown action with a valid one applies the valid one', () => {
    const start = createColony(31, T0);
    const { response } = processSync(
      { state: serializeColony(start), minute: T0, seq: 0, version: COLONY_VERSION },
      parseSyncRequest({
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [
          {
            seq: 1,
            minute: T0 + 1,
            action: { type: 'work', settlementId: 's1', hex: '1,0', on: true },
          },
          { seq: 2, minute: T0 + 2, action: { type: 'found', q: 0, r: 0 } },
        ],
      }),
      ms(T0 + 10),
      1,
    );
    expect(response.rejected).toEqual([{ seq: 1, error: 'colony.error.unknown_action' }]);
    expect(response.state.eden.settlements).toHaveLength(1);
  });
});

describe('review fixes: fog', () => {
  it('a fresh founding reveals within 2 of the centre and leaves the outer ring fogged', () => {
    const { s } = founded(1);
    const outer = s.eden.hexes.filter((h) => hexDistance(h, { q: 0, r: 0 }) >= 3);
    expect(outer.length).toBeGreaterThan(0);
    for (const h of outer) expect(h.revealed).toBe(false);
    for (const h of s.eden.hexes) {
      if (hexDistance(h, { q: 0, r: 0 }) <= 2) expect(h.revealed).toBe(true);
    }
  });
});

describe('save v11: Eden grows (M4f)', () => {
  const dir = join(__dirname, '..');
  /** Every older colony save in the test fixtures, whatever slice wrote it. */
  const fixtures = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /(^|\/)fixtures\/v\d+[^/]*\.json$/.test(f))
    .sort();
  type Old = {
    version?: number;
    eden?: {
      hexes: { q: number; r: number }[];
      settlements: OldSettlement[];
      shuttle?: { down: string[]; up: string[]; bound: Record<string, string> };
    };
    missions?: { id: string }[];
    colonists: { id: string }[];
    resources: Record<string, number>;
    kindlings?: { wing: { id: string; hex: string | null; status: string }[]; asleep: number };
  };
  type OldSettlement = { id: string; stockpile: Record<string, number> };

  it('finds the fixtures of every version', () => {
    expect(fixtures.length).toBeGreaterThan(10);
    for (const v of [2, 5, 7, 8, 10]) {
      expect(fixtures.some((f) => f.includes(`/v${v}-`) || f.startsWith(`fixtures/v${v}-`))).toBe(
        true,
      );
    }
  });

  it('loses no hex, colonist or stockpile in any of them', () => {
    let grown = 0;
    let checked = 0;
    for (const file of fixtures) {
      const raw = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Old;
      // Some fixtures of other tests are not colony saves (battles).
      if (raw.version === undefined || !raw.colonists) continue;
      checked++;
      const s = migrateColony(structuredClone(raw));
      expect(s.version, file).toBe(COLONY_VERSION);
      const keys = new Set(s.eden.hexes.map((h) => hexKey(h.q, h.r)));
      for (const h of raw.eden?.hexes ?? []) expect(keys.has(hexKey(h.q, h.r)), file).toBe(true);
      const ids = new Set(s.colonists.map((c) => c.id));
      for (const c of raw.colonists) expect(ids.has(c.id), `${file} ${c.id}`).toBe(true);
      for (const [id, n] of Object.entries(raw.resources)) {
        expect(s.resources[id as 'alloys'], `${file} ${id}`).toBe(n);
      }
      for (const st of raw.eden?.settlements ?? []) {
        const now = s.eden.settlements.find((x) => x.id === st.id)!;
        expect(now.stockpile, file).toEqual(st.stockpile);
      }
      // What stands on each hex, the squads in the field and the shuttle's queues come through as they were. (Saves
      // before v10 gain fields on the way, so theirs are matched on what they had.)
      for (const h of raw.eden?.hexes ?? []) {
        const now = s.eden.hexes.find((x) => x.q === h.q && x.r === h.r)!;
        if (raw.version === 10) expect(now, file).toEqual(h);
        else expect(now, file).toMatchObject(h);
      }
      for (const m of raw.missions ?? []) {
        const now = s.missions.find((x) => x.id === m.id)!;
        if (raw.version === 10) expect(now, file).toEqual(m);
        else expect(now, file).toMatchObject(m);
      }
      const queues = raw.eden?.shuttle;
      if (queues) {
        const { down, up, bound } = s.eden.shuttle;
        expect({ down, up, bound }, file).toEqual({
          down: queues.down,
          up: queues.up,
          bound: queues.bound,
        });
      }
      const actTwoSave = (s.aegis.act ?? 1) >= 2;
      expect(
        s.eden.hexes.some((h) => h.region === 'glass_flats'),
        file,
      ).toBe(actTwoSave);
      if (actTwoSave) {
        grown++;
        for (const gate of EDEN_ACT_TWO_ROOMS) expect(s.vault.unlocks, file).toContain(gate);
      }
      // A crew freed or a wreck recovered stays so; a wreck that had a hex stays on it.
      for (const k of raw.kindlings?.wing ?? []) {
        const after = s.kindlings.wing.find((x) => x.id === k.id)!;
        if (k.hex !== null) expect(after.hex, `${file} ${k.id}`).toBe(k.hex);
        if (k.status === 'recovered' || k.status === 'lost' || k.status === 'taken') {
          expect(after.status, `${file} ${k.id}`).toBe(k.status);
        }
      }
      if (raw.kindlings)
        expect(s.kindlings.asleep, file).toBeGreaterThanOrEqual(raw.kindlings.asleep);
      // It runs on (the prologue's clock stands still until it is played).
      const later = s.minute + (s.campaign.opening ? 0 : 200);
      expect(simulate(s, s.minute + 200).state.minute).toBe(later);
    }
    expect(checked).toBeGreaterThan(10);
    expect(grown).toBeGreaterThan(2);
  }, 60_000);

  it('carries a save from the middle of the prologue on where it was', () => {
    const raw = readFileSync(join(__dirname, 'fixtures', 'v10-prologue.json'), 'utf8');
    const old = JSON.parse(raw) as { campaign: { opening: unknown } };
    const s = migrateColony(raw);
    // the Fall is the escape in the new opening (v14)
    expect(old.campaign.opening).toMatchObject({ step: 'fall' });
    expect(s.campaign.opening).toMatchObject({ step: 'escape' });
    expect(s.eden.hexes.some((h) => h.region === 'glass_flats')).toBe(false);
  });

  it('carries a save from the middle of a sweep on, sweep and all', () => {
    const raw = readFileSync(join(__dirname, 'fixtures', 'v10-sweep.json'), 'utf8');
    const old = JSON.parse(raw) as { minute: number; signal: { sweep: { end: number } } };
    expect(old.signal.sweep.end).toBeGreaterThan(old.minute);
    const s = migrateColony(raw);
    expect(s.signal).toEqual(old.signal);
    const over = simulate(s, old.signal.sweep.end);
    expect(over.events.some((e) => e.type === 'sweep_ended')).toBe(true);
  });

  it('places the Act II wrecks of a v10 save already in Act II, and is stable on a second load', () => {
    const raw = readFileSync(join(__dirname, 'fixtures', 'v10-act2.json'), 'utf8');
    const s = migrateColony(raw);
    for (const k of s.kindlings.wing) {
      if (k.place === 'silverrun_basin' || k.place === 'glass_flats') {
        expect(k.hex, k.id).not.toBeNull();
        if (k.fate === 'taken') expect(k.site, k.id).not.toBeNull();
        expect(k.status).not.toBe('missing');
      }
    }
    expect(migrateColony(serializeColony(s))).toEqual(s);
  });

  it('leaves an Act I save’s board alone until Act II begins', () => {
    const raw = JSON.parse(
      readFileSync(join(__dirname, 'fixtures', 'v10-act1.json'), 'utf8'),
    ) as Old;
    const s = migrateColony(structuredClone(raw));
    expect(s.eden.hexes).toHaveLength(raw.eden!.hexes.length);
    expect(startActTwo(s, s.minute)).toBe(true);
    expect(s.eden.hexes.length).toBe(raw.eden!.hexes.length + 80);
    for (const k of s.kindlings.wing)
      if (k.no !== 16 && k.place !== 'aboard') expect(k.hex).not.toBeNull();
  });
});
