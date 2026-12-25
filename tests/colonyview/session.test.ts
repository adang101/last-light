import { describe, expect, it, vi } from 'vitest';
import { ServerClock } from '../../src/game/colony/clock';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { FunctionCallError, LocalBackend } from '../../src/services/backend';
import { ColonySession, BACKOFF_BASE_MS } from '../../src/services/colonySession';
import { type ColonySync, LocalColonySync, NewerGameError } from '../../src/services/colonySync';
import {
  applyAction,
  buildColonyReport,
  shouldReport,
  processSync,
  serializeColony,
  simulate,
} from '../../src/shared/colony';
import type { ColonyRow, ColonyState, SyncRequest, SyncResponse } from '../../src/shared/colony';
import { scriptedLog } from '../colony/syncLog';

const T0 = 20_000_000;

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

/** A fake server: processSync over a row, on a controllable server time. */
function fakeServer(serverMs: number) {
  const srv = {
    ms: serverMs,
    row: null as ColonyRow | null,
    down: false,
    fail: null as FunctionCallError | null,
    calls: [] as SyncRequest[],
  };
  const sync: ColonySync = {
    kind: 'local',
    async request(req: SyncRequest): Promise<SyncResponse> {
      srv.calls.push(req);
      if (srv.fail) throw srv.fail;
      if (srv.down) throw new Error('offline');
      const r = processSync(srv.row, req, srv.ms, 11);
      srv.row = r.row;
      return r.response;
    },
    async list() {
      return { slots: [null, null, null], serverMs: srv.ms };
    },
    async remove() {},
  };
  return { srv, sync };
}

function setup(serverMs = T0 * 60_000 + 5_000) {
  const { srv, sync } = fakeServer(serverMs);
  const storage = memoryStorage();
  let mono = 1_000;
  const make = () =>
    new ColonySession({ sync, slot: 0, storage, mono: () => mono, deviceNow: () => 0 });
  return {
    srv,
    sync,
    storage,
    make,
    advance: (ms: number) => {
      mono += ms;
      srv.ms += ms;
    },
  };
}

describe('ServerClock: the device clock changes nothing', () => {
  it('counts forward from server time with the monotonic clock only', () => {
    let mono = 100;
    const clock = new ServerClock(T0 * 60_000 + 30_000, () => mono);
    expect(clock.nowMinute()).toBe(T0);
    mono += 30_000;
    expect(clock.nowMinute()).toBe(T0 + 1);

    // Move the device clock a day either way: nothing changes, and nothing even reads it.
    const real = Date.now();
    const spy = vi.spyOn(Date, 'now');
    for (const jump of [86_400_000, -86_400_000]) {
      spy.mockReturnValue(real + jump);
      expect(clock.nowMinute()).toBe(T0 + 1);
      expect(clock.nowMs()).toBe(T0 * 60_000 + 60_000);
    }
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('resyncs to the server and never runs backwards', () => {
    let mono = 0;
    const clock = new ServerClock(T0 * 60_000, () => mono);
    mono += 5 * 60_000;
    expect(clock.nowMinute()).toBe(T0 + 5);
    clock.resync(T0 * 60_000 + 3 * 60_000); // the server says it is earlier than we thought
    expect(clock.nowMinute()).toBe(T0 + 5);
    mono += 3 * 60_000;
    expect(clock.nowMinute()).toBe(T0 + 6);
  });

  it('the colony minute and state are the same whatever the device clock says', async () => {
    const run = async (deviceOffset: number) => {
      const { make, srv } = setup();
      const spy = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000 + deviceOffset);
      try {
        const session = make();
        let state = await session.open();
        const minute = Math.max(state.minute, session.clock.nowMinute());
        state = applyAction(state, { type: 'autoAssign' }, minute).state;
        session.record({ type: 'autoAssign' }, minute);
        const r = await session.flush(() => state, true);
        return {
          minute: session.clock.nowMinute(),
          state: serializeColony(r.adopted ?? simulate(state, session.clock.nowMinute()).state),
          stored: srv.row?.state,
        };
      } finally {
        spy.mockRestore();
      }
    };
    const base = await run(0);
    expect(await run(86_400_000)).toEqual(base);
    expect(await run(-86_400_000)).toEqual(base);
  });
});

describe('ColonySession', () => {
  it('opens a new colony from the server and takes its clock', async () => {
    const { make, srv } = setup();
    const session = make();
    const state = await session.open();
    expect(state.minute).toBe(T0);
    expect(session.clock.nowMinute()).toBe(T0);
    expect(srv.calls[0]).toEqual({ slot: 0, op: 'load' });
    expect(session.offline).toBe(false);
  });

  it('flushes the outbox in order, acknowledges it and finds nothing to adopt', async () => {
    const { make, srv, advance } = setup();
    const session = make();
    let state = await session.open();
    advance(500 * 60_000); // the whole script happens in the past of the server's now
    for (const a of scriptedLog(state, T0 + 1)) {
      state = applyAction(state, a.action, Math.max(state.minute, a.minute)).state;
      session.record(a.action, a.minute);
    }
    expect(session.pending).toBe(8);
    const r = await session.flush(() => state);
    expect(r).toMatchObject({ attempted: true, offline: false, rejected: [] });
    expect(session.pending).toBe(0);
    expect(srv.row?.seq).toBe(8);
    // the client's own prediction already equals the server's replay
    expect(r.adopted).toBeNull();
  });

  it('the old session shutdown flush cannot overwrite the new session outbox (one owner per slot)', async () => {
    const { make, srv, storage, advance } = setup();
    const a = make();
    let state = await a.open();
    advance(500 * 60_000);
    const minute = Math.max(state.minute, a.clock.nowMinute());
    state = applyAction(state, { type: 'autoAssign' }, minute).state;
    a.record({ type: 'autoAssign' }, minute);
    // The scene restarts: a new session takes the slot and records an action of its own...
    const b = make();
    const reopened = await b.open();
    b.record({ type: 'collectAll' }, Math.max(reopened.minute, b.clock.nowMinute()));
    const key = 'lastlight.colonysync.0.outbox';
    const before = storage.m.get(key);
    expect(JSON.parse(before as string)).toHaveLength(2);
    // ...while the old session's shutdown flush is still in flight and finishes now.
    await a.flush(() => state, true);
    expect(srv.row?.seq).toBeGreaterThanOrEqual(1);
    expect(storage.m.get(key)).toBe(before);
    // The new session sends everything again; the server ignores what it already has.
    const r = await b.flush(() => reopened, true);
    expect(r.rejected).toEqual([]);
    expect(b.pending).toBe(0);
    expect(srv.row?.seq).toBe(2);
  });

  it('keeps the outbox when offline, backs off, retries and then catches up', async () => {
    const { make, srv, advance, storage } = setup();
    const session = make();
    const state = await session.open();
    srv.down = true;
    session.record({ type: 'autoAssign' }, T0);
    const down = await session.flush(() => state);
    expect(down).toMatchObject({ attempted: true, offline: true });
    expect(session.pending).toBe(1);
    expect(storage.m.get('lastlight.colonysync.0.outbox')).toBeTruthy();
    // backing off: no new attempt yet
    const calls = srv.calls.length;
    expect((await session.flush(() => state)).attempted).toBe(false);
    expect(srv.calls.length).toBe(calls);
    srv.down = false;
    advance(BACKOFF_BASE_MS + 1);
    const up = await session.flush(() => state);
    expect(up).toMatchObject({ attempted: true, offline: false });
    expect(session.pending).toBe(0);
    expect(storage.m.has('lastlight.colonysync.0.outbox')).toBe(false);
  });

  it('survives a reload: the outbox and the cached colony come back, offline too', async () => {
    const { make, srv } = setup();
    const first = make();
    let state = await first.open();
    const log = scriptedLog(state, T0 + 1).slice(0, 3);
    for (const a of log) {
      state = applyAction(state, a.action, Math.max(state.minute, a.minute)).state;
      first.record(a.action, a.minute);
    }
    // reload while the server is unreachable
    srv.down = true;
    const second = make();
    expect(second.pending).toBe(3);
    const restored = await second.open();
    expect(second.offline).toBe(true);
    expect(serializeColony(restored)).toBe(serializeColony(simulate(state, restored.minute).state));
    // back online: the outbox goes out and the server ends up with the same colony
    srv.down = false;
    const r = await second.flush(() => restored, true);
    expect(r.offline).toBe(false);
    expect(srv.row?.seq).toBe(3);
    expect(second.pending).toBe(0);
  });

  it('cannot start offline without a cached colony', async () => {
    const { make, srv } = setup();
    srv.down = true;
    await expect(make().open()).rejects.toThrow('offline');
  });

  it('adopts the server state when it differs, with unacknowledged actions on top', async () => {
    const { make, srv, advance } = setup();
    const session = make();
    let state = await session.open();
    // another device (or a clamp) changed the server colony behind our back
    const stored = JSON.parse(srv.row!.state) as ColonyState;
    const moved = applyAction(stored, { type: 'dig' }, stored.minute);
    stored.resources.alloys += 1000;
    srv.row = { ...srv.row!, state: serializeColony(stored) };
    expect(moved.ok).toBeDefined();
    advance(60_000);
    const minute = session.clock.nowMinute();
    const action = { type: 'dig' as const };
    state = applyAction(state, action, minute).state;
    session.record(action, minute);
    const r = await session.flush(() => state);
    expect(r.adopted).not.toBeNull();
    expect(r.adopted!.resources.alloys).toBeGreaterThan(state.resources.alloys);
  });

  it('shows rejected actions and drops them; drops a batch the server will never accept', async () => {
    const { make, srv } = setup();
    const session = make();
    const state = await session.open();
    session.record({ type: 'collect', roomId: 'nope' }, T0);
    const r = await session.flush(() => state);
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0]!.error).toMatch(/^colony\.error\./);
    expect(r.rejected[0]!.action).toEqual({ type: 'collect', roomId: 'nope' });
    expect(session.pending).toBe(0);

    srv.fail = new FunctionCallError('bad action', 400);
    session.record({ type: 'autoAssign' }, T0);
    const bad = await session.flush(() => state);
    expect(bad.offline).toBe(false);
    expect(bad.rejected[0]!.error).toBe('bad_action');
    expect(session.pending).toBe(0);
  });

  it('sends a heartbeat only when due', async () => {
    const { make, srv, advance } = setup();
    const session = make();
    const state = await session.open();
    const n = srv.calls.length;
    expect((await session.flush(() => state)).attempted).toBe(false);
    advance(5 * 60_000 + 1);
    expect((await session.flush(() => state)).attempted).toBe(true);
    expect(srv.calls.length).toBe(n + 1);
    expect(srv.calls.at(-1)).toMatchObject({ op: 'actions', actions: [] });
  });
});

describe('ColonySession.lastSeen and the colony report', () => {
  const DAY = 86_400_000;

  /** First launch, a build recorded and flushed, then the player leaves. */
  async function playAndLeave() {
    const ctx = setup();
    const first = ctx.make();
    expect(first.lastSeen).toBeNull();
    let state = await first.open();
    expect(first.lastSeen).toBeNull(); // no previous cache on a first launch
    state = applyAction(state, { type: 'collectAll' }, state.minute).state;
    first.record({ type: 'collectAll' }, state.minute);
    await first.flush(() => state, true);
    return ctx;
  }

  function reopen(ctx: Awaited<ReturnType<typeof playAndLeave>>, deviceMs: number, down = false) {
    ctx.srv.down = down;
    const session = new ColonySession({
      sync: ctx.sync,
      slot: 0,
      storage: ctx.storage,
      mono: () => 1_000,
      deviceNow: () => deviceMs,
    });
    return session;
  }

  it('is the previous cache with its pending actions on top, and the report ignores the device clock (online)', async () => {
    const reports: string[] = [];
    for (const jump of [0, DAY, -DAY]) {
      const ctx = await playAndLeave();
      ctx.srv.ms += 8 * 60 * 60_000; // eight server hours pass
      const session = reopen(ctx, 1_700_000_000_000 + jump);
      const now = await session.open();
      expect(session.lastSeen).not.toBeNull();
      const seen = session.lastSeen!;
      expect(seen.minute).toBeLessThan(now.minute);
      const sim = simulate(seen, now.minute);
      expect(sim.state.minute - seen.minute).toBe(480);
      const report = buildColonyReport(seen, sim.state, sim.events);
      reports.push(
        JSON.stringify({ seen: serializeColony(seen), report, now: serializeColony(now) }),
      );
    }
    expect(reports[1]).toBe(reports[0]);
    expect(reports[2]).toBe(reports[0]);
  });

  it('includes pending outbox actions after the cache, never earlier than the cache (offline)', async () => {
    const ctx = await playAndLeave();
    const cache = JSON.parse(ctx.storage.m.get('lastlight.colonysync.0.cache')!) as {
      state: string;
      seq: number;
      serverMs: number;
    };
    const cachedState = JSON.parse(cache.state) as ColonyState;
    // An action made offline after the last sync, stamped five minutes later.
    ctx.storage.m.set(
      'lastlight.colonysync.0.outbox',
      JSON.stringify([
        { seq: cache.seq, minute: cachedState.minute + 1, action: { type: 'collectAll' } },
        { seq: cache.seq + 1, minute: cachedState.minute + 5, action: { type: 'autoAssign' } },
      ]),
    );
    const seens: string[] = [];
    for (const deviceMs of [0, 1_700_000_000_000 - DAY, 1_700_000_000_000 + DAY]) {
      const session = reopen(ctx, deviceMs, true);
      await session.open();
      expect(session.offline).toBe(true);
      expect(session.lastSeen!.minute).toBeGreaterThanOrEqual(cachedState.minute + 5);
      expect(session.lastSeen!.minute).toBeGreaterThanOrEqual(Math.floor(cache.serverMs / 60_000));
      seens.push(serializeColony(session.lastSeen!));
    }
    // lastSeen never reads the device clock: identical whatever it said.
    expect(new Set(seens).size).toBe(1);
  });
  it('opens a cache saved before the Eden update (v1) offline, and still has a welcome-back report', async () => {
    const ctx = await playAndLeave();
    const key = 'lastlight.colonysync.0.cache';
    const cache = JSON.parse(ctx.storage.m.get(key)!) as { state: string };
    const v2 = JSON.parse(cache.state) as Record<string, unknown>;
    const v1 = { ...v2, version: 1 } as Record<string, unknown>;
    delete v1.eden;
    v1.colonists = (v2.colonists as Record<string, unknown>[]).map((c) => {
      const rest = { ...c };
      delete rest.settlementId;
      return rest;
    });
    ctx.storage.m.set(key, JSON.stringify({ ...cache, state: JSON.stringify(v1) }));
    const cacheMs = (JSON.parse(ctx.storage.m.get(key)!) as { serverMs: number }).serverMs;
    const session = reopen(ctx, cacheMs + 8 * 60 * 60_000, true); // the device clock says eight hours passed
    const now = await session.open();
    expect(session.offline).toBe(true);
    expect(now.eden.hexes).toHaveLength(40);
    expect(now.colonists.every((c) => c.settlementId === null)).toBe(true);
    const seen = session.lastSeen;
    expect(seen).not.toBeNull();
    expect(seen!.eden).toBeDefined();
    const sim = simulate(seen!, now.minute);
    const report = buildColonyReport(seen!, sim.state, sim.events);
    expect(report.awayMinutes).toBeGreaterThanOrEqual(1);
    expect(shouldReport(report)).toBe(true);
  });
});

describe('offline, spending is shut (the server would refuse a stale speed-up)', () => {
  it('drops the cached store switch on an offline start and when a flush fails', async () => {
    const t = setup();
    const open: ColonySync = {
      ...t.sync,
      async request(req) {
        const res = await t.sync.request(req);
        return { ...res, state: { ...res.state, store: { on: true } } };
      },
    };
    const make = () =>
      new ColonySession({ sync: open, slot: 0, storage: t.storage, mono: () => 1_000 });
    const session = make();
    const state = await session.open();
    expect(state.store?.on).toBe(true);
    t.srv.down = true;
    await session.flush(() => state, true);
    expect(state.store).toBeUndefined();
    expect((await make().open()).store).toBeUndefined();
  });
});

describe('an answer from a newer game', () => {
  /** The same server, a save version later. */
  const newer = (res: SyncResponse): SyncResponse => ({
    ...res,
    state: { ...res.state, version: COLONY_VERSION + 1 },
  });
  const rig = () => {
    const base = setup();
    let updated = false;
    const inner = base.sync.request.bind(base.sync);
    base.sync.request = async (req) => {
      const res = await inner(req);
      return updated ? newer(res) : res;
    };
    return { ...base, update: () => (updated = true) };
  };
  const act = async (session: ColonySession, state: ColonyState) => {
    const minute = Math.max(state.minute, session.clock.nowMinute());
    session.record({ type: 'autoAssign' }, minute);
  };

  it('stops the session: what the server took leaves the outbox, the rest is kept, nothing more is sent', async () => {
    const { make, srv, storage, update } = rig();
    const session = make();
    const state = await session.open();
    await act(session, state);
    update();
    const sent = await session.flush(() => state, true);
    expect(sent).toMatchObject({ newer: true, adopted: null, offline: false });
    expect(storage.getItem('lastlight.colonysync.0.outbox')).toBeNull();
    const calls = srv.calls.length;
    await act(session, state);
    const kept = storage.getItem('lastlight.colonysync.0.outbox');
    expect(kept).toContain('"seq":2');
    expect(await session.flush(() => state, true)).toMatchObject({ newer: true });
    expect(srv.calls).toHaveLength(calls);
    expect(storage.getItem('lastlight.colonysync.0.outbox')).toBe(kept);
  });

  it('refuses to start on a load, touching neither outbox nor cache, online or offline after', async () => {
    const { make, srv, storage, update } = rig();
    const first = make();
    const state = await first.open();
    await act(first, state); // never sent
    const before = [...storage.m].filter(([k]) => !k.endsWith('.owner'));
    update();
    await expect(make().open()).rejects.toThrow(NewerGameError);
    expect([...storage.m].filter(([k]) => !/\.(owner|newer)$/.test(k))).toEqual(before);
    // the cache is behind that server now: no offline play on it, whose numbers may be used up
    srv.down = true;
    await expect(make().open()).rejects.toThrow(NewerGameError);
  });

  it('is what the local backend says of a newer save, which it leaves as it was', async () => {
    const storage = memoryStorage();
    const backend = new LocalBackend(storage);
    const state = JSON.stringify({ version: COLONY_VERSION + 1 });
    await backend.writeSave(0, { colony: state });
    const before = storage.getItem('lastlight.save.0');
    const sync = new LocalColonySync(backend);
    await expect(sync.request({ slot: 0, op: 'load' })).rejects.toThrow(NewerGameError);
    expect(storage.getItem('lastlight.save.0')).toBe(before);
  });
});

describe('a save the local backend cannot read', () => {
  it('is kept under its own key before a new colony starts, and the session says so', async () => {
    const storage = memoryStorage();
    const backend = new LocalBackend(storage);
    const colony = '{"version":6,"rooms":"broken"';
    await backend.writeSave(0, { colony, other: 1 });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const open = async () => {
      const session = new ColonySession({
        sync: new LocalColonySync(backend),
        slot: 0,
        storage,
        mono: () => 0,
      });
      await session.open();
      return session;
    };
    const kept = async () => (await backend.loadSave(0))!.data as Record<string, unknown>;
    expect((await open()).setAside).toBe(true);
    expect(await kept()).toMatchObject({ colonyUnreadable: [colony], other: 1 });
    // the new colony reads; a second bad save does not push the first one out, nor does emptying the slot
    expect((await open()).setAside).toBe(false);
    await backend.writeSave(0, { ...(await kept()), colony: 'junk' });
    await open();
    await new LocalColonySync(backend).remove(0);
    expect((await kept()).colonyUnreadable).toEqual([colony, 'junk']);
    warn.mockRestore();
  });
});

describe('an offline start with nothing to send', () => {
  it('reconnects once the backoff is over, not at the next heartbeat', async () => {
    const { make, srv, advance } = setup();
    await make().open();
    srv.down = true;
    const session = make();
    const state = await session.open();
    expect([session.offline, session.pending]).toEqual([true, 0]);
    const calls = srv.calls.length;
    expect((await session.flush(() => state)).attempted).toBe(false); // still backing off
    srv.down = false;
    advance(BACKOFF_BASE_MS);
    expect(await session.flush(() => state)).toMatchObject({ attempted: true, offline: false });
    expect(srv.calls).toHaveLength(calls + 1);
    // and back online it is the heartbeat again
    advance(BACKOFF_BASE_MS);
    expect((await session.flush(() => state)).attempted).toBe(false);
  });
});
