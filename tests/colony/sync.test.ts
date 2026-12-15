import { describe, expect, it } from 'vitest';
import {
  MAX_BATCH,
  SyncError,
  applyAction,
  createColony,
  markSeen,
  parseSyncRequest,
  processSync,
  reconcile,
  serializeColony,
  simulate,
} from '../../src/shared/colony';
import type { ColonyRow, SyncRequest } from '../../src/shared/colony';
import { scriptedLog } from './syncLog';

const T0 = 20_000_000; // server minute
const ms = (minute: number) => minute * 60_000 + 17_000;
const load: SyncRequest = { slot: 0, op: 'load' };

function fresh(): ColonyRow {
  return processSync(null, load, ms(T0), 7).row;
}

describe('processSync', () => {
  it('creates a new colony at the server minute when there is none', () => {
    const { row, response } = processSync(null, load, ms(T0), 7);
    expect(response.state.minute).toBe(T0);
    expect(response.state.seed).toBe(7);
    expect(response.seq).toBe(0);
    expect(row.minute).toBe(T0);
    expect(row.seq).toBe(0);
    expect(row.state).toBe(serializeColony(response.state));
    expect(response.serverMs).toBe(ms(T0));
  });

  it('simulates a stored colony up to the server minute on load', () => {
    const row = fresh();
    const { response, row: next } = processSync(row, load, ms(T0 + 600), 1);
    expect(response.state.minute).toBe(T0 + 600);
    expect(response.state.seed).toBe(7); // the stored colony, not a new one
    expect(next.minute).toBe(T0 + 600);
    // A sync is the player being here: the stored colony is simulated to now and marked seen.
    expect(serializeColony(response.state)).toBe(
      serializeColony(markSeen(simulate(JSON.parse(row.state), T0 + 600).state, T0 + 600)),
    );
  });

  it('applies actions, advances seq and simulates to now', () => {
    const row = fresh();
    const log = scriptedLog(JSON.parse(row.state), T0 + 1);
    const { response } = processSync(
      row,
      { slot: 0, op: 'actions', baseSeq: 0, actions: log },
      ms(T0 + 500),
      1,
    );
    expect(response.rejected).toEqual([]);
    expect(response.seq).toBe(log.length);
    expect(response.state.minute).toBe(T0 + 500);
    expect(response.state.rooms.filter((r) => r.type === 'quarters').length).toBeGreaterThan(1);
  });

  it('is idempotent: a retried batch changes nothing', () => {
    const row = fresh();
    const log = scriptedLog(JSON.parse(row.state), T0 + 1);
    const req: SyncRequest = { slot: 0, op: 'actions', baseSeq: 0, actions: log };
    const first = processSync(row, req, ms(T0 + 500), 1);
    const again = processSync(first.row, req, ms(T0 + 500), 1);
    expect(again.row).toEqual(first.row);
    expect(again.response.seq).toBe(first.response.seq);
    // a partial overlap applies only the new tail
    const more = scriptedLog(JSON.parse(row.state), T0 + 1, 1).slice(0, 3);
    const tail = processSync(
      first.row,
      { slot: 0, op: 'actions', baseSeq: 0, actions: more },
      ms(T0 + 500),
      1,
    );
    expect(tail.row).toEqual(first.row);
  });

  it('clamps an action minute to [colony minute, server minute]', () => {
    const row = fresh();
    const state = JSON.parse(row.state);
    const builder = state.colonists.find((c: { roomId: string | null }) => !c.roomId).id;
    const build = {
      type: 'build' as const,
      roomType: 'quarters' as const,
      layer: 1,
      x: 4,
      cells: 1,
      builderId: builder,
    };
    // far in the future: runs at the server minute, never ahead
    const future = processSync(
      row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: T0 + 100_000, action: build }],
      },
      ms(T0 + 5),
      1,
    );
    const expected = applyAction(state, build, T0 + 5);
    expect(future.response.state.minute).toBe(T0 + 5);
    expect(serializeColony(future.response.state)).toBe(
      serializeColony(simulate(expected.state, T0 + 5).state),
    );
    // in the past: runs at the colony's own minute, never back
    const past = processSync(
      future.row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 1,
        actions: [{ seq: 2, minute: T0 - 5000, action: { type: 'autoAssign' } }],
      },
      ms(T0 + 5),
      1,
    );
    expect(past.response.state.minute).toBe(T0 + 5);
    expect(past.response.rejected).toEqual([]);
    // NaN is treated as "now"
    const nan = processSync(
      row,
      {
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: Number.NaN, action: build }],
      },
      ms(T0 + 5),
      1,
    );
    expect(nan.response.rejected).toEqual([]);
  });

  it('reports rejected actions with their error and still acknowledges them', () => {
    const row = fresh();
    const actions = [
      { seq: 1, minute: T0, action: { type: 'collect' as const, roomId: 'nope' } },
      { seq: 2, minute: T0, action: { type: 'dig' as const } },
      // garbage that passes the type check but breaks the rules
      { seq: 3, minute: T0, action: { type: 'assign' as const } as never },
    ];
    const { response } = processSync(
      row,
      { slot: 0, op: 'actions', baseSeq: 0, actions },
      ms(T0),
      1,
    );
    expect(response.seq).toBe(3);
    const bySeq = new Map(response.rejected.map((r) => [r.seq, r.error]));
    expect(bySeq.get(1)).toMatch(/^colony\.error\./);
    expect(bySeq.has(3)).toBe(true);
    expect(bySeq.has(2)).toBe(true); // 500 alloys is not enough for layer 3
  });

  it('validates untrusted requests', () => {
    expect(() => parseSyncRequest(null)).toThrow(SyncError);
    expect(() => parseSyncRequest({ slot: 3, op: 'load' })).toThrow(SyncError);
    expect(() => parseSyncRequest({ slot: 0, op: 'nope' })).toThrow(SyncError);
    expect(() =>
      parseSyncRequest({
        slot: 0,
        op: 'actions',
        baseSeq: 0,
        actions: [{ seq: 1, minute: 1, action: { type: 'found', q: 'x', r: 0 } }],
      }),
    ).toThrow(SyncError);
    const big = Array.from({ length: MAX_BATCH + 1 }, (_, i) => ({
      seq: i + 1,
      minute: 1,
      action: { type: 'dig' },
    }));
    expect(() => parseSyncRequest({ slot: 0, op: 'actions', baseSeq: 0, actions: big })).toThrow(
      /too large/,
    );
    expect(parseSyncRequest({ slot: 2, op: 'load' })).toEqual({ slot: 2, op: 'load' });
  });
});

describe('the replay gate', () => {
  it('the server replay of an action log equals the client prediction', () => {
    // The client plays the script on its own, the way the scene does (applyAction at each minute) ...
    const start = createColony(99, T0);
    const log = scriptedLog(start, T0 + 1);
    let client = start;
    for (const a of log)
      client = applyAction(client, a.action, Math.max(client.minute, a.minute)).state;
    client = markSeen(simulate(client, T0 + 600).state, T0 + 600); // a client that is open is here
    // ... and the server replays the same log from its stored row.
    const row: ColonyRow = {
      state: serializeColony(start),
      minute: T0,
      seq: 0,
      version: 1,
    };
    const { response } = processSync(
      row,
      { slot: 0, op: 'actions', baseSeq: 0, actions: log },
      ms(T0 + 600),
      1,
    );
    expect(response.rejected).toEqual([]);
    expect(serializeColony(response.state)).toBe(serializeColony(client));
  });

  it('reconcile: server state plus the unacknowledged outbox equals the client prediction', () => {
    const start = createColony(5, T0);
    const log = scriptedLog(start, T0 + 1);
    let client = start;
    for (const a of log)
      client = applyAction(client, a.action, Math.max(client.minute, a.minute)).state;
    client = simulate(client, T0 + 600).state;
    // the server has acknowledged the first 3; the rest are still in the outbox
    const acked = processSync(
      { state: serializeColony(start), minute: T0, seq: 0, version: 1 },
      { slot: 0, op: 'actions', baseSeq: 0, actions: log.slice(0, 3) },
      ms(T0 + 12),
      1,
    );
    const rebuilt = reconcile(acked.response.state, log.slice(3), T0 + 600);
    expect(serializeColony(rebuilt)).toBe(serializeColony(client));
  });
});
