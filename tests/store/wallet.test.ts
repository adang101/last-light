import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILD_MINUTES_BY_CELLS, DIG_MINUTES_PER_LAYER } from '../../src/data/colony/balance';
import { getImprovementDef } from '../../src/data/eden/improvements';
import { fixedUpgrade } from '../../src/shared/soldiers/actions';
import { applyAction } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { createColony, serializeColony } from '../../src/shared/colony/state';
import { parseSyncRequest, processSync, reconcile } from '../../src/shared/colony/sync';
import type { SyncAction, SyncRequest } from '../../src/shared/colony/sync';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { speedTimers } from '../../src/shared/store/timers';
import { speedUpViews, storeView } from '../../src/shared/store/views';
import { SPEED_MAX_AGE_MINUTES } from '../../src/data/store';
import { interceptionOdds } from '../../src/shared/eden/shuttle';
import { hexKey, neighbours } from '../../src/shared/eden/hex';
import { setStore } from '../../src/shared/store/server';
import { everyTimer, START, storeColony } from './helpers';

const MS = 60_000;
const speed = (timer: string, cryo = 1000): ColonyAction => ({ type: 'speedUp', timer, cryo });
const act = (s: ColonyState, a: ColonyAction) => applyAction(s, a, s.minute);
const ok = (s: ColonyState, a: ColonyAction): ColonyState => {
  const r = act(s, a);
  expect(r.error).toBeUndefined();
  return r.state;
};
/** Try an improvement; when it starts, check the job carries its length exactly if the store is open. */
function ok_(s: ColonyState, a: ColonyAction): boolean {
  const r = applyAction(s, a, s.minute);
  if (!r.ok) return false;
  const job = r.state.eden.settlements[0]!.job!;
  expect(job.total).toBe(r.state.store?.on ? job.remaining : undefined);
  return true;
}
const left = (s: ColonyState, key: string) => speedTimers(s).find((t) => t.key === key)?.left;

/** The kind and full length of each fresh timer `everyTimer` starts, keys that carry a colonist left out. */
const EXPECTED: Record<string, [string, number]> = {
  'room:rb': ['build', BUILD_MINUTES_BY_CELLS[1]!],
  dig: ['dig', 4 * DIG_MINUTES_PER_LAYER],
  'eden:s1': ['eden_build', getImprovementDef('habitat').minutes],
  'research:unknown_node': ['research', 600],
  'craft:j1': ['craft', 240],
  'hull:shuttle_bay': ['hull_upgrade', fixedUpgrade(1)!.minutes],
  thaw: ['thaw', 60],
  'shuttle:1': ['shuttle_rebuild', 360],
  'shuttle:2': ['shuttle_repair', 200],
  'squad:m1': ['squad_home', 120],
};

describe('the switch', () => {
  it('is off unless the server says so: nothing is stored and every store action is refused', () => {
    const made = processSync(null, { slot: 0, op: 'load' }, START * MS, 5);
    expect(made.response.state.store).toBeUndefined();
    expect(made.row.state).not.toContain('"store"');
    const s = made.response.state;
    expect(act(s, speed('dig')).error).toBe('colony.error.store_off');
    expect(speedUpViews(s)).toEqual([]);
    const view = storeView(s);
    expect([view.open, view.refusal, view.packs.length]).toEqual([
      false,
      'colony.error.store_off',
      0,
    ]);
    expect(view.ads.cryo.refusal).toBe('colony.error.store_off');

    const request: SyncRequest = {
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: START, action: speed('dig') }],
    };
    for (const server of [undefined, { on: false }]) {
      const res = processSync(made.row, request, START * MS, 5, server).response;
      expect(res.rejected).toEqual([{ seq: 1, error: 'colony.error.store_off' }]);
    }
  });

  it('is shut again as soon as the server turns it off, whatever the stored colony says', () => {
    const row = {
      state: serializeColony(everyTimer()),
      minute: START,
      seq: 0,
      version: createColony(1, 0).version,
    };
    const request: SyncRequest = {
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: START, action: speed('thaw') }],
    };
    expect(processSync(row, request, START * MS, 5, { on: true }).response.rejected).toEqual([]);
    const off = processSync(row, request, START * MS, 5).response;
    expect(off.rejected).toEqual([{ seq: 1, error: 'colony.error.store_off' }]);
    expect(off.state.store?.on).toBeUndefined();
    expect(off.state.resources.cryo).toBe(400);
  });
});

describe('a client cannot add Cryo-stock through sync', () => {
  const run = (body: unknown, server?: { on: boolean }) => {
    const base = processSync(null, { slot: 0, op: 'load' }, START * MS, 5, server);
    return processSync(base.row, parseSyncRequest(body), START * MS, 5, server).response;
  };

  it('ignores forged state, grants and switches, and refuses forged actions', () => {
    const forged = [
      { type: 'grantCryo', amount: 999 },
      { type: 'grant', cryo: 999 },
      { type: 'applyGrants', grants: [{ id: 'x', kind: 'cryo', cryo: 999 }] },
      { type: 'collectAll', resources: { cryo: 999 }, cryo: 999 },
      { type: 'speedUp', timer: 'thaw', cryo: 1, resources: { cryo: 999 } },
    ];
    for (const server of [undefined, { on: true }]) {
      const control = run({ slot: 0, op: 'actions', baseSeq: 0, actions: [] }, server);
      const res = run(
        {
          slot: 0,
          op: 'actions',
          baseSeq: 0,
          state: { resources: { cryo: 999 } },
          store: { on: true },
          grants: [{ id: 'x', kind: 'cryo', cryo: 999 }],
          actions: forged.map((action, i) => ({ seq: i + 1, minute: START, action })),
        },
        server,
      );
      expect(res.state.resources.cryo).toBe(control.state.resources.cryo);
      expect(res.rejected.map((r) => r.seq)).toEqual([1, 2, 3, 4, 5]);
      expect(res.state.store?.on).toBe(server?.on ? true : undefined);
      expect(res.state.store?.applied).toBeUndefined();
    }
  });

  it('rejects a speed-up that names a negative, zero, fractional or absurd amount', () => {
    for (const cryo of [-100, 0, 1.5, 1e12, Number.NaN, '5']) {
      const action = { type: 'speedUp', timer: 'thaw', cryo };
      expect(() =>
        parseSyncRequest({
          slot: 0,
          op: 'actions',
          baseSeq: 0,
          actions: [{ seq: 1, minute: 0, action }],
        }),
      ).toThrow(/bad action/);
      // and the rules refuse it too, whoever calls them
      const r = act(everyTimer(), action as unknown as ColonyAction);
      expect(r.error).toBe('colony.error.speed_bad');
      expect(r.state.resources.cryo).toBe(400);
    }
  });
});

describe('speed-ups', () => {
  it('lists each timer the bible names, with what may come off it', () => {
    const s = everyTimer();
    const got = Object.fromEntries(speedTimers(s).map((t) => [t.key, t]));
    for (const [key, [kind, length]] of Object.entries(EXPECTED)) {
      expect(got[key], key).toMatchObject({ kind, left: length });
      // a repair is 60 minutes on the end of a wait for the run; every other timer is all its own
      const full = key === 'shuttle:2' ? 60 : length;
      // a fast builder runs through work half as fast again, so their minutes are fewer
      if (got[key]!.left === length) {
        expect(got[key]!.removable, key).toBe(Math.floor((full * 3) / 4));
      }
    }
    expect(
      speedTimers(s)
        .map((t) => t.kind)
        .sort(),
    ).toEqual(
      [
        'build',
        'craft',
        'dig',
        'eden_build',
        'hangar_repair',
        'healing',
        'hull_upgrade',
        'research',
        'shuttle_rebuild',
        'shuttle_repair',
        'squad_home', // the mission's squad
        'squad_home', // the dropped team
        'thaw',
      ].sort(),
    );
  });

  it('offers no speed-up in the prologue', () => {
    const s = everyTimer();
    expect(speedUpViews(s).length).toBeGreaterThan(0);
    s.campaign.opening = { step: 'rooms' } as ColonyState['campaign']['opening'];
    expect(speedUpViews(s)).toEqual([]);
  });

  it('never lists a way out, time on target, fatigue, training, a course, a walk out or a restoration', () => {
    const s = storeColony();
    const c = s.colonists[0]!;
    c.soldier = {
      classId: 'rifleman',
      rank: 'recruit',
      xp: 0,
      kills: 0,
      weaponMark: 1,
      armorMark: 1,
      active: true,
      missionId: 'm9',
      woundedUntil: 0,
      fatigueUntil: s.minute + 500,
      respecUntil: s.minute + 500,
      cinderUntil: s.minute + 500,
      arrivesAt: s.minute + 500,
    };
    s.eden.hexes[0]!.restoring = 500;
    for (const status of ['outbound', 'working', 'awaiting_battle', 'in_battle'] as const) {
      s.missions = [{ ...everyTimer().missions[0]!, status, returnAt: null }];
      expect(speedTimers(s)).toEqual([]);
    }
  });

  it('charges 1 Cryo-stock a started quarter hour, only for what it removes', () => {
    const s = everyTimer();
    // 1 Cryo: exactly 15 minutes.
    let next = ok(s, speed('research:unknown_node', 1));
    expect([next.resources.cryo, left(next, 'research:unknown_node')]).toEqual([399, 585]);
    // Asking for more than the floor allows is charged only for the floor: 45 minutes, 3 Cryo.
    next = ok(s, speed('thaw', 100));
    expect([next.resources.cryo, left(next, 'thaw')]).toEqual([397, 15]);
    // A part block costs one.
    const t = everyTimer();
    t.military.hull.cryo_bay.thawing!.remaining = 20;
    next = ok(t, speed('thaw', 100));
    expect([next.resources.cryo, left(next, 'thaw')]).toEqual([398, 1]);
  });

  it('refuses when the player cannot pay, when there is no timer and when the floor is reached', () => {
    const s = everyTimer();
    s.resources.cryo = 2;
    const poor = act(s, speed('thaw', 3));
    expect(poor.error).toBe('colony.error.cannot_afford');
    expect([poor.state.resources.cryo, left(poor.state, 'thaw')]).toEqual([2, 60]);
    expect(act(s, speed('thaw', 2)).ok).toBe(true);
    expect(act(s, speed('room:nope')).error).toBe('colony.error.speed_no_timer');
    s.resources.cryo = 100;
    const floored = ok(s, speed('thaw'));
    expect(act(floored, speed('thaw')).error).toBe('colony.error.speed_floor');
    expect(speedUpViews(floored).find((v) => v.key === 'thaw')?.refusal).toBe(
      'colony.error.speed_floor',
    );
  });

  it('never takes any timer under a quarter of its length, however it is bought, nor ends it itself', () => {
    const start = everyTimer();
    for (const timer of speedTimers(start)) {
      let s = start;
      let removed = 0;
      for (let i = 0; i < 100; i++) {
        const r = act(s, speed(timer.key, 1));
        const after = speedTimers(r.state).find(
          (t) => t.key === timer.key || t.kind === timer.kind,
        );
        if (!r.ok) break;
        expect(after, timer.key).toBeDefined();
        s = r.state;
        removed += 15;
        // Keys that carry their end minute move with it.
        if (!speedTimers(s).some((t) => t.key === timer.key)) break;
      }
      const after = speedTimers(s).find((t) => t.key === timer.key);
      if (!after) continue;
      expect(after.left, timer.key).toBeGreaterThanOrEqual(1);
      expect(timer.left - after.left, timer.key).toBeLessThanOrEqual(
        Math.floor((timer.left * 3) / 4),
      );
      expect(removed).toBeGreaterThanOrEqual(timer.left - after.left);
    }
  });

  it('holds the floor over the whole length when the timer has already run part way', () => {
    // A 6-hour rebuild: at most 270 minutes come off, in one go or bought again later.
    let s = everyTimer();
    s = ok(s, speed('shuttle:1', 10)); // 150
    s = simulate(s, s.minute + 30).state;
    s = ok(s, speed('shuttle:1'));
    expect(s.eden.shuttle.readyAt).toBe(START + 90);
    expect(s.resources.cryo).toBe(400 - 10 - 8);
    // and healing that has run down keeps the length it started with
    let h = everyTimer();
    const id = h.colonists[1]!.id;
    h = ok(h, speed(`heal:${id}`, 2)); // 200 long: 30 off
    h = simulate(h, h.minute + 10).state;
    const before = h.colonists[1]!.injuredUntil!;
    h = ok(h, speed(`heal:${id}`));
    expect(before - h.colonists[1]!.injuredUntil!).toBeLessThanOrEqual(150 - 30);
  });

  it('starts afresh on a new injury', () => {
    let s = everyTimer();
    const id = s.colonists[1]!.id;
    s = ok(s, speed(`heal:${id}`));
    s.colonists[1]!.injuredUntil = s.minute + 400;
    expect(speedTimers(s).find((t) => t.key === `heal:${id}`)?.removable).toBe(300);
  });

  it('finishes a sped timer in the simulation, at the new minute and no earlier', () => {
    let s = everyTimer();
    s = ok(s, speed('thaw'));
    const crew = s.colonists.length;
    expect(simulate(s, START + 14).state.colonists.length).toBe(crew);
    expect(simulate(s, START + 15).state.colonists.length).toBe(crew + 5);
    let m = ok(everyTimer(), speed('squad:m1'));
    expect(m.missions[0]!.returnAt).toBe(START + 30);
    expect(simulate(m, START + 29).state.missions).toHaveLength(1);
    expect(simulate(m, START + 30).state.missions).toHaveLength(0);
    // a dropped team walks home together, for one price
    m = everyTimer();
    const lead = m.colonists[3]!.id;
    m = ok(m, speed(`drop:${lead}`));
    expect(m.colonists[3]!.soldier!.homeAt).toBe(m.colonists[4]!.soldier!.homeAt);
    expect(m.resources.cryo).toBe(400 - 8);
  });

  it('keeps the dice of a repaired run: paying never rerolls the interception or who is lost', () => {
    const outcomes = new Set<string>();
    let lost = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = storeColony(seed);
      s.eden.settlements = everyTimer(seed).eden.settlements; // a shuttle flies only to a settlement
      s.eden.shuttle.flyAt = START + 240;
      s.aegis.nextAt = START + 100_000; // no counterattack to take the settlement first
      s.aegis.nextExtraAt = 0;
      s.eden.shuttle.down = s.colonists.slice(0, 8).map((c) => c.id);
      for (const id of s.eden.shuttle.down) s.eden.shuttle.bound[id] = 's1';
      const run = (state: ColonyState, flight: number) => {
        state.aegis.lastSeen = flight; // the player is here, so a shot-down run can kill
        const events = simulate(state, START + 241).events;
        const flew = events.find((e) => e.type === 'shuttle_run');
        expect(flew?.minute, `seed ${seed}`).toBe(flight);
        const hit = events.find((e) => e.type === 'shuttle_intercepted');
        return hit?.type === 'shuttle_intercepted'
          ? { outcome: hit.outcome, cargo: hit.cargoLost, dead: hit.dead, hurt: hit.injured }
          : { outcome: 'clear', cargo: 0, dead: [], hurt: [] };
      };
      const paid = ok(s, speed('shuttle:1'));
      expect(paid.eden.shuttle.flyAt).toBe(START + 195);
      const slow = run(structuredClone(s), START + 240);
      expect(run(paid, START + 195), `seed ${seed}`).toEqual(slow);
      outcomes.add(slow.outcome);
      lost += slow.dead.length;
    }
    // or the check would prove nothing
    expect(outcomes.size).toBe(4);
    expect(lost).toBeGreaterThan(0);
  });

  it('is split invariant and replays on the server as the client predicted it', () => {
    let s = everyTimer();
    s.research.active = []; // the made-up node has no effect to apply
    const actions: SyncAction[] = [
      { seq: 1, minute: START, action: speed('thaw', 2) },
      { seq: 2, minute: START + 3, action: speed('squad:m1', 3) },
      { seq: 3, minute: START + 7, action: speed('shuttle:1', 4) },
      { seq: 4, minute: START + 40, action: speed('craft:j1') },
    ];
    const row = { state: serializeColony(s), minute: START, seq: 0, version: s.version };
    for (const a of actions) s = ok(simulate(s, a.minute).state, a.action);
    const jump = simulate(s, START + 500).state;
    let steps = s;
    for (let m = s.minute + 1; m <= START + 500; m++) steps = simulate(steps, m).state;
    expect(steps).toEqual(jump);

    // the player is here for each: a sync a minute after it, and one at the end
    let stored = row;
    let seq = 0;
    for (const a of actions) {
      const sent = processSync(
        stored,
        { slot: 0, op: 'actions', baseSeq: seq, actions: [a] },
        (a.minute + 1) * MS,
        5,
        { on: true },
      );
      expect(sent.response.rejected).toEqual([]);
      stored = sent.row;
      seq = sent.response.seq;
    }
    const server = processSync(stored, { slot: 0, op: 'load' }, (START + 500) * MS, 5, {
      on: true,
    }).response;
    expect(server.rejected).toEqual([]);
    const client = reconcile(migrateColony(row.state), actions, START + 500);
    expect(server.state.resources).toEqual(client.resources);
    expect(server.state.colonists).toEqual(client.colonists);
    expect(server.state.military).toEqual(client.military);
    expect(server.state.eden.shuttle).toEqual(client.eden.shuttle);
  });

  it('loads every older save with the store absent', () => {
    const dir = 'tests/campaign/fixtures';
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(3);
    for (const f of files) {
      const raw = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Record<string, unknown>;
      const state = migrateColony(raw.state ?? raw);
      expect(state.store, f).toBeUndefined();
      expect(() => speedTimers(state)).not.toThrow();
    }
  });
});

describe('the review findings', () => {
  const load = (
    s: ColonyState,
  ): { state: string; minute: number; seq: number; version: number } => ({
    state: serializeColony(s),
    minute: s.minute,
    seq: 0,
    version: s.version,
  });

  it('refuses a backdated speed-up and applies the rest of the sync', () => {
    const row = load(everyTimer());
    const now = START + 100;
    const send = (minute: number) =>
      processSync(
        row,
        {
          slot: 0,
          op: 'actions',
          baseSeq: 0,
          actions: [
            { seq: 1, minute, action: speed('dig', 1) },
            { seq: 2, minute, action: { type: 'setRelaxedTimers', mode: 'off' } },
          ],
        },
        now * MS,
        5,
        { on: true },
      ).response;
    const old = send(START);
    expect(old.rejected).toEqual([{ seq: 1, error: 'colony.error.speed_stale' }]);
    expect(old.seq).toBe(2);
    expect(old.rejected.map((r) => r.seq)).not.toContain(2);
    expect(send(now - SPEED_MAX_AGE_MINUTES - 1).rejected).toHaveLength(1);
    expect(send(now - SPEED_MAX_AGE_MINUTES).rejected).toEqual([]);
    expect(send(Number.NaN).rejected).toHaveLength(1);
  });

  it('holds the quarter floor on an improvement that Open Frontier halved', () => {
    const s = everyTimer();
    const job = s.eden.settlements[0]!.job!;
    const full = getImprovementDef(job.improvement).minutes;
    const half = Math.ceil(full / 2);
    // as `improve` leaves it: a shortened job part done, longer than the floor of the unshortened one
    job.remaining = half - 10;
    job.total = half;
    const cut = speedTimers(s).find((t) => t.key === 'eden:s1')!;
    expect(job.remaining - cut.removable).toBe(half - 10 - Math.floor((half * 3) / 4));
    // a job from before the store: only what is known of it
    delete job.total;
    const old = speedTimers(s).find((t) => t.key === 'eden:s1')!;
    expect(old.removable).toBe(Math.floor(((half - 10) * 3) / 4));
  });

  it('starts every improvement with its own full length while the store is open', () => {
    for (const on of [true, false]) {
      const s = everyTimer();
      if (!on) setStore(s, { on: false }, s.minute);
      const st = s.eden.settlements[0]!;
      delete st.job;
      s.colonists[5]!.settlementId = st.id;
      s.colonists[5]!.roomId = null;
      const at = neighbours(st).find((n) =>
        ok_(s, {
          type: 'improve',
          settlementId: st.id,
          hex: hexKey(n.q, n.r),
          improvement: 'road',
        }),
      );
      expect(at).toBeDefined();
    }
  });

  it('keeps one dropped team under its own floor when another lands on the same minute', () => {
    const s = everyTimer();
    const [a, b] = s.colonists.filter((c) => c.soldier?.homeAt !== undefined);
    // the team listed first has no ledger: the other one is sped onto its minute
    a!.soldier!.homeAt = s.minute + 100;
    b!.soldier!.homeAt = s.minute + 400;
    const sped = ok(s, speed(`drop:${b!.id}`, 20)); // 300 minutes: to the quarter floor
    const merged = speedTimers(sped).filter(
      (t) => t.kind === 'squad_home' && t.key.startsWith('drop:'),
    );
    expect(merged).toHaveLength(1);
    expect([merged[0]!.left, merged[0]!.removable]).toEqual([100, 0]);
  });

  it('shows and removes whole minutes of healing with a Medbay', () => {
    const s = everyTimer();
    const c = s.colonists[1]!;
    c.injuredUntil = s.minute + 200.6;
    const t = speedTimers(s).find((x) => x.key === `heal:${c.id}`)!;
    expect([t.left, t.removable]).toEqual([201, 150]);
    c.injuredUntil = s.minute + 1.5;
    expect(speedTimers(s).find((x) => x.key === `heal:${c.id}`)!.removable).toBe(0);
  });

  it('records a Cinder walk only while the store is open', () => {
    for (const on of [true, false]) {
      const s = everyTimer();
      if (!on) setStore(s, { on: false }, s.minute);
      Object.assign(s.missions[0]!, {
        status: 'working',
        drop: true,
        completeAt: s.minute + 1,
        returnAt: null,
      });
      const after = simulate(s, s.minute + 1).state.missions[0]!;
      expect(after.status).toBe('returning');
      expect(after.homeMinutes !== undefined).toBe(on);
    }
  });

  it('keeps the odds of a paid repair as they stood, through the flight', () => {
    const s = everyTimer();
    const flyAt = s.eden.shuttle.second!.flyAt!;
    const before = interceptionOdds(s, s.minute, false, 'standard', 2);
    const sped = ok(s, speed('shuttle:2', 2));
    const worse = structuredClone(sped);
    worse.aegis.tier = 5;
    worse.vault.vigils = [];
    const after = interceptionOdds(worse, flyAt, false, 'standard', 2);
    expect(after.parts.base).toBe(before.parts.base);
    expect(after.parts.vigil).toBe(before.parts.vigil);
    // the unsped hull has nothing frozen, and the figures are spent by the flight
    expect(sped.eden.shuttle.rollThreat).toBeUndefined();
    const flown = simulate(sped, flyAt + 1).state;
    expect(flown.eden.shuttle.second!.rollThreat).toBeUndefined();
    expect(flown.eden.shuttle.second!.rollAt).toBeUndefined();
  });

  it('leaves no store field behind when the switch goes off', () => {
    const s = everyTimer();
    setStore(s, { on: true, ads: true, buy: true, adsUsed: 2 }, s.minute);
    setStore(s, { on: false }, s.minute);
    expect(s.store).toBeUndefined();
  });

  it('shuts spending on a colony whose switch can no longer be heard', () => {
    const s = everyTimer();
    setStore(s, undefined, s.minute);
    expect(speedUpViews(s)).toEqual([]);
    expect(act(s, speed('dig')).error).toBe('colony.error.store_off');
  });
});
