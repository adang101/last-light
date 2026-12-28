/** Hangar craft (bible: "Two Kindlings, never sixteen"): berths, posts, repair, and what each craft is worth. */
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { KINDLING_REPAIR } from '../../src/data/hangar/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { createColony, serializeColony } from '../../src/shared/colony/state';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyAction, ColonyState, CraftPost, Room } from '../../src/shared/colony/types';
import { interceptionOdds, planShuttleRun } from '../../src/shared/eden/shuttle';
import {
  berthsTotal,
  berthsUsed,
  hangarBays,
  postsFor,
  watchChances,
} from '../../src/shared/hangar/rules';
import { hitEscort } from '../../src/shared/hangar/step';
import { Rng } from '../../src/shared/rng';
import { nodeLock } from '../../src/shared/research/rules';
import { getNode } from '../../src/data/research';
import { kindlingSignature } from '../../src/shared/hangar/rules';
import { launchBoarding } from '../../src/shared/vault/boarding';

const hangar = (n: number, tier: 1 | 2 | 3 = 2): Room => ({
  id: `r${900 + n}`,
  type: 'hangar',
  layer: 0,
  x: 10 + 2 * n,
  cells: 2,
  tier,
  tray: 0,
  powered: true,
});

/** An Act II colony with two tier 2 Hangars, two recovered pilots, the research and plenty of everything. */
function fleet(): ColonyState {
  const s = createColony(9, 0);
  delete s.campaign.opening;
  s.campaign.mode = 'sandbox';
  s.campaign.act = 2;
  s.aegis.act = 2;
  s.sectionsOpen = 4;
  s.rooms.push(hangar(1), hangar(2));
  // enough Reactor for the Hangars
  s.rooms.push({
    id: 'r950',
    type: 'reactor',
    layer: 2,
    x: 0,
    cells: 3,
    tier: 3,
    tray: 0,
    powered: true,
  });
  s.research.done.push('kindling_refit');
  for (const c of s.colonists.slice(0, 3)) c.kindling = { role: 'pilot', rating: 2 } as never;
  for (const c of s.colonists.slice(0, 3)) {
    c.roomId = null;
    c.locked = true;
  }
  Object.assign(s.resources, { alloys: 20_000, salvage: 300, data: 5000, cryo: 400 });
  return s;
}

const act = (s: ColonyState, a: ColonyAction) => applyAction(s, a, s.minute);
const must = (s: ColonyState, a: ColonyAction): ColonyState => {
  const r = act(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
  return r.state;
};
const pilot = (s: ColonyState, n: number) => s.colonists[n]!.id;
const flint = (id: string, post: CraftPost = 'escort') => ({
  id,
  kind: 'flint' as const,
  post,
  until: 0,
});
/** K-`no` repaired and on a post. */
function flying(s: ColonyState, no: number, post: CraftPost = 'escort'): ColonyState {
  const k = s.hangar.kindlings[no - 1]!;
  Object.assign(k, { status: 'ready', post, pilot: pilot(s, no - 1) });
  return s;
}

describe('berths', () => {
  it('adds up every working Hangar and counts everything held, the queue too', () => {
    const s = fleet();
    expect(berthsTotal(s)).toBe(8);
    s.hangar.craft.push(flint('a'), { id: 'b', kind: 'lantern', post: 'cargo', until: 0 });
    s.military.armory['mule@1'] = 1;
    expect(berthsUsed(s)).toBe(4);
    s.rooms.find((r) => r.id === 'r902')!.down = true;
    expect(berthsTotal(s)).toBe(4);
    expect(berthsUsed(s)).toBe(4); // nothing held is taken away
  });

  it('refuses a craft with no room, and builds it in Act II', () => {
    const s = fleet();
    s.rooms.push({
      id: 'r960',
      type: 'fabricator',
      layer: 1,
      x: 6,
      cells: 2,
      tier: 1,
      tray: 0,
      powered: true,
    });
    for (const c of s.colonists.slice(3, 5)) c.roomId = 'r960';
    const craft: ColonyAction = { type: 'craft', item: 'flint', mark: 1 };
    const before = s.resources.alloys;
    const queued = must(s, craft);
    expect(before - queued.resources.alloys).toBe(300);
    expect(berthsUsed(queued)).toBe(1);
    const done = simulate(queued, queued.minute + 121).state;
    expect(done.hangar.craft.map((c) => [c.kind, c.post])).toEqual([['flint', 'stood_down']]);
    expect(done.military.armory['flint@1']).toBeUndefined();
    const full = {
      ...s,
      hangar: { ...s.hangar, craft: Array.from({ length: 8 }, (_, i) => flint(`f${i}`)) },
    };
    expect(act(full, craft).error).toBe('colony.error.hangar_full');
    s.aegis.act = 1;
    s.campaign.act = 1;
    expect(act(s, craft).error).toBe('colony.error.craft_needs_act_two');
  });
});

describe('Kindling Refit and the repair', () => {
  it('opens in Act II with the Precursor Vault aboard', () => {
    const s = fleet();
    s.research.done = [];
    Object.assign(s.campaign, { mode: 'story', unlocks: ['research'] });
    expect(nodeLock(s, getNode('kindling_refit')!)?.reason).toBe('unlock');
    s.vault.unlocks.push('precursor_vault');
    expect(nodeLock(s, getNode('kindling_refit')!)).toBeNull();
    s.campaign.act = 1;
    expect(nodeLock(s, getNode('kindling_refit')!)?.reason).toBe('act');
  });

  it('costs what the bible says, takes 3 days and one pilot each', () => {
    const s = fleet();
    const repair: ColonyAction = { type: 'repairKindling', no: 1, pilotId: pilot(s, 0) };
    const r = must(s, repair);
    expect(s.resources.alloys - r.resources.alloys).toBe(1500);
    expect(r.resources.salvage).toBe(s.resources.salvage); // a human machine
    expect(s.resources.data - r.resources.data).toBe(300);
    expect(s.resources.cryo - r.resources.cryo).toBe(50);
    expect(r.colonists.length).toBe(s.colonists.length); // her crew are a headcount aboard her
    expect(berthsUsed(r)).toBe(4);
    r.resources.salvage = 300;
    expect(act(r, { ...repair, no: 2, pilotId: pilot(r, 1) }).error).toBe(
      'colony.error.kindling_one_at_a_time',
    );
    const early = simulate(r, r.minute + KINDLING_REPAIR.minutes - 1).state;
    expect(early.hangar.kindlings[0]!.status).toBe('repair');
    const done = simulate(r, r.minute + KINDLING_REPAIR.minutes);
    expect(done.events).toContainEqual(expect.objectContaining({ type: 'kindling_ready', no: 1 }));
    const next = done.state;
    next.resources.salvage = 300;
    expect(act(next, { ...repair, no: 2 }).error).toBe('colony.error.pilot_taken');
    expect(act(next, { type: 'assignPilot', colonistId: pilot(next, 0) }).error).toBe(
      'colony.error.pilot_taken',
    );
    for (const a of [
      { type: 'enlist', colonistId: pilot(next, 0), classId: 'rifleman' },
      { type: 'assign', colonistId: pilot(next, 0), roomId: null },
    ] as const)
      expect(act(next, a).error, a.type).toBe('colony.error.pilot_taken');
  }, 60_000);

  it('refuses without research, a tier 2 Hangar, a pilot or a crew', () => {
    const s = fleet();
    const repair = { type: 'repairKindling', no: 1, pilotId: pilot(s, 0) } as const;
    const err = (change: (x: ColonyState) => void) => {
      const x = fleet();
      change(x);
      return act(x, repair).error;
    };
    expect(err((x) => (x.research.done = []))).toBe('colony.error.kindling_needs_refit');
    expect(err((x) => x.rooms.forEach((r) => r.type === 'hangar' && (r.tier = 1)))).toBe(
      'colony.error.kindling_needs_hangar',
    );
    expect(err((x) => (x.resources.cryo = 49))).toBe('colony.error.kindling_needs_crew');
    expect(act(s, { ...repair, pilotId: s.colonists[5]!.id }).error).toBe(
      'colony.error.kindling_needs_pilot',
    );
    s.kindlings.asleep = 300;
    const woke = must(s, { ...repair, wakes: true });
    expect([woke.kindlings.wakesUsed, woke.resources.cryo]).toEqual([6, s.resources.cryo]);
  });
});

describe('what a post is worth', () => {
  it('takes the escort off the interception chance: 6 a Kindling, 1 a Flint, three Flints at most', () => {
    const s = flying(fleet(), 1);
    for (let i = 0; i < 5; i++) s.hangar.craft.push(flint(`f${i}`));
    expect(interceptionOdds(s, s.minute, false).parts.escort).toBe(-9);
    expect(interceptionOdds(s, s.minute, false, 'standard', 2).parts.escort).toBe(0);
    expect(kindlingSignature(s, s.minute)).toBe(2);
  });

  it('rolls the watch before Point Defense, each craft by itself', () => {
    const s = flying(fleet(), 1, 'watch');
    for (let i = 0; i < 5; i++) s.hangar.craft.push(flint(`f${i}`, 'watch'));
    expect(watchChances(s, s.minute)).toEqual([50, 10, 10, 10]);
    let stopped = 0;
    for (let i = 0; i < 600; i++) {
      const x = structuredClone(s);
      const events: never[] = [];
      launchBoarding(x, `a${i}`, 2, x.minute, events);
      if (events.some((e: { by?: string }) => e.by === 'watch')) stopped++;
    }
    expect(stopped / 600).toBeGreaterThan(0.56); // 1 - 0.5 x 0.9^3 = 0.64
    expect(stopped / 600).toBeLessThan(0.71);
  }, 60_000);

  it('lets Lanterns carry 20% more each, two at most', () => {
    const s = fleet();
    s.military.hull.shuttle_bay.tier = 1;
    const cap = (n: number) => {
      const x = structuredClone(s);
      for (let i = 0; i < n; i++)
        x.hangar.craft.push({ id: `l${i}`, kind: 'lantern', post: 'cargo', until: 0 });
      x.eden.settlements = [
        {
          id: 's1',
          q: 0,
          r: 0,
          held: [],
          crewOrder: [],
          stockpile: { rations: 0, alloys: 9000, data: 0, cryo: 0 },
        },
      ] as never;
      x.resources.alloys = 0;
      x.rooms.push({
        id: 'r970',
        type: 'storage_depot',
        layer: 3,
        x: 0,
        cells: 3,
        tier: 3,
        tray: 0,
        powered: true,
      });
      return planShuttleRun(x).delivered.alloys;
    };
    const base = cap(0);
    expect([cap(1), cap(2), cap(3)]).toEqual([base * 1.2, base * 1.4, base * 1.4]);
  });
});

describe('losses', () => {
  it('damages one escort, a Flint first, and loses one with a lost run', () => {
    const s = flying(fleet(), 1);
    s.hangar.craft.push(flint('f1'));
    const told: unknown[] = [];
    hitEscort(s, false, 100, told as never);
    expect(told).toEqual([{ type: 'escort_damaged', minute: 100, craft: 'flint' }]);
    expect(s.hangar.craft[0]!.until).toBe(190);
    hitEscort(s, false, 100, []); // the Flint is in repair: the Kindling takes it
    expect(s.hangar.kindlings[0]!.until).toBe(190);
    hitEscort(s, true, 200, []);
    expect(s.hangar.craft).toHaveLength(0);
    expect(s.hangar.kindlings[0]!.status).toBe('ready');
    hitEscort(s, true, 200, []);
    expect(s.hangar.kindlings[0]).toMatchObject({ status: 'lost', pilot: null });
    s.minute = 300;
    for (const c of s.colonists) delete c.injuredUntil;
    expect(act(s, { type: 'repairKindling', no: 1, pilotId: pilot(s, 0) }).error).toBe(
      'colony.error.kindling_lost',
    );
  });

  it('never holds more than two Kindlings, and a lost one never comes back', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const rng = new Rng(seed);
      let s = fleet();
      for (let n = 3; n < 9; n++) s.rooms.push(hangar(n, 3));
      const lost = new Set<number>();
      for (let step = 0; step < 60; step++) {
        s.resources.salvage = 300;
        s.resources.cryo = 400;
        const no = rng.int(0, 3);
        const actions: ColonyAction[] = [
          { type: 'repairKindling', no, pilotId: pilot(s, rng.int(0, 2)) },
          { type: 'setPost', craftId: `k${no}`, post: rng.pick([...postsFor('kindling')]) },
        ];
        const r = act(s, rng.pick(actions));
        if (r.ok) s = r.state;
        if (rng.chance(0.3)) hitEscort(s, rng.chance(0.5), s.minute, []);
        if (rng.chance(0.3)) s = simulate(s, s.minute + KINDLING_REPAIR.minutes).state;
        for (const c of s.colonists) delete c.injuredUntil;
        expect(s.hangar.kindlings.map((k) => k.no)).toEqual([1, 2]);
        for (const k of s.hangar.kindlings) {
          if (lost.has(k.no)) expect(k.status).toBe('lost');
          if (k.status === 'lost') lost.add(k.no);
        }
        const bays = hangarBays(s)
          .flatMap((b) => b.craft)
          .filter((c) => c.kind === 'kindling');
        expect(bays.length).toBeLessThanOrEqual(2);
      }
    }
  }, 60_000);
});

describe('what stands in each Hangar', () => {
  it('lists the Hangars in build order, the Kindlings placed first', () => {
    const s = flying(fleet(), 1);
    s.hangar.craft.push(flint('f1'), { id: 'l1', kind: 'lantern', post: 'cargo', until: 0 });
    expect(hangarBays(s).map((b) => [b.number, b.roomId, b.craft.map((c) => c.id)])).toEqual([
      [1, 'r901', ['k1']], // 4 berths, all hers
      [2, 'r902', ['l1', 'f1']],
    ]);
  });
});

describe('the support units in the Hangar pictures', () => {
  const kinds = (s: ColonyState) => hangarBays(s).map((b) => b.craft.map((c) => c.kind));
  const SIZE: Record<string, number> = { kindling: 4, lantern: 2 };
  const drawn = (bay: { craft: { kind: string }[] }): number =>
    bay.craft.reduce((n, c) => n + (SIZE[c.kind] ?? 1), 0);

  it('come after the craft: the armory stock and those in repair, not those out or in the queue', () => {
    const s = flying(fleet(), 1);
    s.military.armory['mule@1'] = 1;
    s.military.armory['recon_drone@1'] = 2;
    s.ground.repair.push({ item: 'bulldog', readyAt: 90 });
    s.missions.push({ supportId: 'turret_kit' } as never);
    s.military.queue.push({ id: 'j9', item: 'mule' } as never);
    expect(kinds(s)).toEqual([['kindling'], ['drone', 'drone', 'mule', 'bulldog']]);
    expect(hangarBays(s)[1]!.craft.map((c) => c.state)).toEqual(['ready', 'ready', 'ready', 'repair']); // prettier-ignore
  });

  it('never draws more in a bay than its tier has, while everything held fits', () => {
    const rng = new Rng(7);
    for (let round = 0; round < 400; round++) {
      const s = fleet();
      s.rooms = s.rooms.filter((r) => r.type !== 'hangar');
      const tiers = Array.from({ length: rng.int(1, 4) }, () => rng.int(1, 3) as 1 | 2 | 3);
      tiers.forEach((tier, i) => s.rooms.push(hangar(i + 1, tier)));
      const cap = tiers.map((t) => [2, 4, 6][t - 1]!);
      // one Kindling at most where only one Hangar could stand her: a second is the split case below
      if (cap.some((c) => c >= 4) && rng.chance(0.5)) flying(s, 1);
      for (let tries = 0; tries < 30; tries++) {
        const was = structuredClone(s);
        const what = rng.int(0, 3);
        if (what === 0) s.hangar.craft.push(flint(`f${tries}`));
        else if (what === 1)
          s.hangar.craft.push({ id: `l${tries}`, kind: 'lantern', post: 'cargo', until: 0 }); // prettier-ignore
        else if (what === 2) s.military.armory['mule@1'] = (s.military.armory['mule@1'] ?? 0) + 1;
        else s.ground.repair.push({ item: 'recon_drone', readyAt: 90 });
        if (berthsUsed(s) > berthsTotal(s)) Object.assign(s, was);
      }
      hangarBays(s).forEach((bay, i) => expect(drawn(bay), `round ${round}`).toBeLessThanOrEqual(cap[i]!)); // prettier-ignore
    }
  }, 60_000);

  it('stands the overflow in the last Hangar: a Hangar lost, or the berths split', () => {
    const s = flying(flying(fleet(), 1), 2);
    s.rooms = s.rooms.filter((r) => r.type !== 'hangar');
    s.rooms.push(hangar(1, 3), hangar(2, 1));
    expect(kinds(s)).toEqual([['kindling'], ['kindling']]);
    expect(drawn(hangarBays(s)[1]!)).toBe(4); // a 2-berth Hangar: the documented case
  });
});

describe('v16', () => {
  it('gives an older save no small craft and two wrecks', () => {
    const now = createColony(3, 10);
    const old = JSON.parse(serializeColony(now)) as Record<string, unknown>;
    delete old.hangar;
    old.version = 15;
    const s = migrateColony(old);
    expect(s.version).toBe(COLONY_VERSION);
    expect(s).toEqual(now);
    expect(s.hangar.kindlings.map((k) => [k.no, k.status])).toEqual([
      [1, 'wreck'],
      [2, 'wreck'],
    ]);
  });
});
