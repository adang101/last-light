import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { FEATURE_IDS, TERRAIN_IDS, TERRAINS, featureNameKey } from '../../src/data/eden/terrain';
import { IMPROVEMENTS } from '../../src/data/eden/improvements';
import {
  SyncError,
  applyAction,
  buildColonyReport,
  createColony,
  migrateColony,
  parseSyncRequest,
  processSync,
  reconcile,
  serializeColony,
  simulate,
} from '../../src/shared/colony';
import type { ColonyAction, ColonyEvent, ColonyRow, SyncAction } from '../../src/shared/colony';
import { generateEden } from '../../src/shared/eden/generate';
import { tables } from '../../src/i18n';
import { entryText, lookupFrom, reportModel } from '../../src/game/colony/reportText';
import { eventText } from '../../src/game/colony/colonyText';
import { RING1, busyEden, founded, hexOf, must, setTerrain, settle } from './helpers';

const T0 = 20_000_000;
const ms = (minute: number) => minute * 60_000 + 17_000;

describe('save migration v1 to v2', () => {
  it('the version is 2', () => {
    expect(COLONY_VERSION).toBe(2);
    expect(createColony(1, 0).version).toBe(2);
  });

  it('adds Eden (generated from the seed, the shuttle scheduled from the save minute) and settlementId', () => {
    const now = createColony(12, 5000);
    const v1: Record<string, unknown> = JSON.parse(serializeColony(now));
    delete v1.eden;
    v1.version = 1;
    v1.colonists = (v1.colonists as Record<string, unknown>[]).map((c) => {
      const rest = { ...c };
      delete rest.settlementId;
      return rest;
    });
    const migrated = migrateColony(JSON.stringify(v1));
    expect(migrated.version).toBe(2);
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
    const v1: Record<string, unknown> = JSON.parse(serializeColony(now));
    v1.version = 1;
    delete v1.eden;
    const migrated = migrateColony(v1);
    expect(migrated.rngState).toBe(now.rngState);
    expect(migrated.resources).toEqual(now.resources);
  });

  it('round trips a busy v2 save through JSON', () => {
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
    { type: 'work', settlementId: 's5', hex: '1,0', on: true },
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
      { type: 'work', settlementId: 's5', hex: '1,0' },
      { type: 'work', settlementId: 's5', hex: '1,0', on: 'yes' },
      { type: 'work', settlementId: 5, hex: '1,0', on: true },
      { type: 'work', settlementId: '', hex: '1,0', on: true },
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

  it('still refuses unknown action types', () => {
    expect(() => parseSyncRequest(wrap({ type: 'teleport' }))).toThrow(SyncError);
  });
});

describe('sync: the server replays the new actions', () => {
  /** A scripted Eden session: found, send down, land, work, improve, recall, cancel. */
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
      at(T0 + 400, { type: 'work', settlementId: sid, hex: RING1[0] as string, on: true }),
      at(T0 + 401, { type: 'work', settlementId: sid, hex: RING1[1] as string, on: true }),
      at(T0 + 402, {
        type: 'improve',
        settlementId: sid,
        hex: RING1[2] as string,
        improvement: 'road',
      }),
      at(T0 + 403, { type: 'recall', colonistIds: [ids[0] as string] }),
      at(T0 + 404, { type: 'work', settlementId: sid, hex: RING1[1] as string, on: false }),
    ];
    return list.map((a, i) => ({ ...a, seq: i + 1 }));
  }

  it('the server replay equals the client prediction, with nothing rejected', () => {
    const start = createColony(31, T0);
    const log = script(start);
    let client = start;
    for (const a of log)
      client = applyAction(client, a.action, Math.max(client.minute, a.minute)).state;
    client = simulate(client, T0 + 1000).state;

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
    setTerrain(s, '0,0', 'ash');
    s.eden.settlements[0]!.stockpile.rations = 0;
    setTerrain(s, RING1[0] as string, 'canyon');
    const start = must(s, {
      type: 'improve',
      settlementId: id,
      hex: RING1[0] as string,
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
