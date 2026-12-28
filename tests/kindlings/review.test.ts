/**
 * Review fixes for the lost wing (M4j): the shuttle pilot's one post, taken crews' sites, K-03's story recovery and the
 * small mismatches with the bible (condition, naming a cluster, free pickups, stale loot, held land).
 */
import { describe, expect, it } from 'vitest';
import {
  SPOTTER_BLOCK,
  POD_LOAD_REWARD,
  FREED_WOUNDED_MINUTES,
} from '../../src/data/kindlings/balance';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { ROOMS } from '../../src/data/colony/rooms';
import { WOUNDED_AFTER_MINUTES } from '../../src/data/kindlings/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type {
  Colonist,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  EdenHex,
  Kindling,
} from '../../src/shared/colony/types';
import { generateEden } from '../../src/shared/eden/generate';
import { hexKey, range } from '../../src/shared/eden/hex';
import { resolveMission } from '../../src/shared/missions/resolve';
import {
  allPods,
  bringHome,
  generateKindlings,
  kindlingLoot,
  pickUpNear,
  pilotIntercept,
  placeKindlings,
  recoverStoryKindling,
  recoveryTarget,
  shuttlePilot,
} from '../../src/shared/kindlings';
import { canRepair } from '../../src/shared/vault/actions';
import { canRespond } from '../../src/shared/vault/incidents';
import { pointDefenseStop } from '../../src/shared/vault';
import { scenario, addDefense } from '../vault/scenarios';
import { founded, settle } from '../eden/helpers';
import { stepTo } from '../missions/helpers';
import { ashfall, kindling, launch, missionColony, must, reveal, runAuto } from './helpers';

const errorOf = (r: { ok: boolean; error?: ColonyErrorKey }): ColonyErrorKey | undefined =>
  r.ok ? undefined : r.error;

// ---- the pilot's one post ------------------------------------------------------------------------------------------

/** An Act II ship with Point Defense staffed, and a rating 3 Kindling pilot on the roll (not posted anywhere). */
function shipWithPilot(): { s: ColonyState; pilot: Colonist; pdId: string } {
  const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1', 'v2'], chapter: 8 });
  addDefense(s);
  const pd = s.rooms.find((r) => r.type === 'point_defense')!;
  const pilot = s.colonists.find((c) => c.settlementId === null && !c.soldier)!;
  pilot.kindling = { id: 'K-01', role: 'pilot', rating: 3 };
  pilot.roomId = null;
  pilot.locked = false;
  return { s, pilot, pdId: pd.id };
}

describe('the pilot at the stick has one post', () => {
  it('cannot be assigned to a room, build, respond to an incident or repair', () => {
    const { s, pilot, pdId } = shipWithPilot();
    const at = must(s, { type: 'assignPilot', colonistId: pilot.id });
    expect(at.eden.shuttle.pilot).toBe(pilot.id);
    expect(
      errorOf(applyAction(at, { type: 'assign', colonistId: pilot.id, roomId: pdId }, at.minute)),
    ).toBe('colony.error.kindling_at_stick');
    // A build with the pilot as the builder.
    const def = ROOMS.find((r) => !r.fixed && r.gate === undefined && r.minCells === 1)!;
    let spot: { layer: number; x: number } | null = null;
    for (let layer = 0; layer <= at.layersOpen && !spot; layer++) {
      for (let x = 0; x < AFT_COLUMNS && !spot; x++) {
        if (!at.rooms.some((r) => r.layer === layer && x < r.x + r.cells && r.x < x + 1)) {
          spot = { layer, x };
        }
      }
    }
    expect(spot).not.toBeNull();
    at.resources.alloys = 10_000;
    const built = applyAction(
      at,
      {
        type: 'build',
        roomType: def.id,
        layer: spot!.layer,
        x: spot!.x,
        cells: 1,
        builderId: pilot.id,
      },
      at.minute,
    );
    expect(errorOf(built)).toBe('colony.error.kindling_at_stick');
    expect(canRespond(at, pilot.id, at.minute)).toBe(false);
    const c = at.colonists.find((x) => x.id === pilot.id)!;
    expect(canRepair(at, c, at.minute)).toBe(false);
    // Standing down from the stick frees them again.
    const off = must(at, { type: 'assignPilot', colonistId: null });
    expect(off.eden.shuttle.pilot).toBeNull();
    expect(canRespond(off, pilot.id, off.minute)).toBe(true);
  });

  it('is not queued for Eden', () => {
    const f = founded(1);
    const c = f.s.colonists.find((x) => x.settlementId === null)!;
    c.kindling = { id: 'K-01', role: 'pilot', rating: 2 };
    const at = must(f.s, { type: 'assignPilot', colonistId: c.id });
    const r = applyAction(
      at,
      { type: 'sendDown', settlementId: f.id, colonistIds: [c.id] },
      at.minute,
    );
    expect(errorOf(r)).toBe('colony.error.kindling_at_stick');
  });

  it('is refused for a colonist waiting on the shuttle manifest or answering an incident', () => {
    const { s, pilot } = shipWithPilot();
    const queued = cloneState(s);
    queued.eden.shuttle.down.push(pilot.id);
    expect(
      errorOf(applyAction(queued, { type: 'assignPilot', colonistId: pilot.id }, queued.minute)),
    ).toBe('colony.error.eden_queued');
    const busy = cloneState(s);
    busy.vault.responders.push({
      id: pilot.id,
      roomId: busy.rooms[0]!.id,
      from: null,
      auto: false,
    });
    expect(
      errorOf(applyAction(busy, { type: 'assignPilot', colonistId: pilot.id }, busy.minute)),
    ).toBe('colony.error.responding');
  });

  it('only flies from the stick: a pilot with a room or a build in hand is not at it', () => {
    const { s, pilot, pdId } = shipWithPilot();
    const at = must(s, { type: 'assignPilot', colonistId: pilot.id });
    expect(shuttlePilot(at)?.id).toBe(pilot.id);
    expect(pilotIntercept(at)).toBe(-4);
    const posted = cloneState(at);
    posted.colonists.find((c) => c.id === pilot.id)!.roomId = pdId;
    expect(shuttlePilot(posted)).toBeUndefined();
    expect(pilotIntercept(posted)).toBe(0);
    const building = cloneState(at);
    building.colonists.find((c) => c.id === pilot.id)!.building = true;
    expect(shuttlePilot(building)).toBeUndefined();
  });

  it("Point Defense's spotter and the stick never stack: pointDefenseStop counts a pilot only in the room", () => {
    const { s, pilot, pdId } = shipWithPilot();
    const pd = s.rooms.find((r) => r.id === pdId)!;
    pd.cells = 2;
    for (const c of s.colonists) if (c.roomId === pdId) c.roomId = null;
    const crew = s.colonists.filter(
      (c) => c.id !== pilot.id && c.roomId === null && c.settlementId === null,
    );
    const staff = crew.slice(0, 3);
    for (const c of staff) c.roomId = pdId;
    const without = pointDefenseStop(s);
    // The pilot in the room as a fourth hand: the spotter's points on top of a fuller crew.
    pilot.roomId = pdId;
    const spotted = pointDefenseStop(s);
    const ordinary = cloneState(s);
    ordinary.colonists.find((c) => c.id === pilot.id)!.kindling = undefined;
    expect(spotted - pointDefenseStop(ordinary)).toBeCloseTo(SPOTTER_BLOCK, 6);
    expect(spotted).toBeGreaterThan(without);
    // Taking the stick moves them out of the room: no spotter points, and the stick pays instead.
    const at = must(s, { type: 'assignPilot', colonistId: pilot.id });
    expect(at.colonists.find((c) => c.id === pilot.id)!.roomId).toBeNull();
    expect(pilotIntercept(at)).toBe(-4);
    expect(pointDefenseStop(at)).toBeCloseTo(without, 6);
    // And back in the room is refused, so the two bonuses can never be had at once.
    expect(
      errorOf(applyAction(at, { type: 'assign', colonistId: pilot.id, roomId: pdId }, at.minute)),
    ).toBe('colony.error.kindling_at_stick');
    // A save that somehow holds both gives the room's spotter and not the stick's points.
    const both = cloneState(s);
    both.eden.shuttle.pilot = pilot.id;
    expect(pilotIntercept(both)).toBe(0);
    expect(pointDefenseStop(both)).toBeCloseTo(spotted, 6);
  });

  it('a shot-down shuttle draws once for a pilot who is also on the manifest', () => {
    let found = false;
    for (let seed = 1; seed <= 200 && !found; seed++) {
      const f = founded(seed);
      f.s.aegis.act = 5;
      f.s.aegis.tier = 5;
      settle(f.s, f.id, 4);
      f.s.resources.alloys = 3000;
      const s = f.s;
      s.eden.shuttle.chaffNext = true;
      s.eden.shuttle.up = s.colonists.filter((c) => c.settlementId === f.id).map((c) => c.id);
      const pilot = s.colonists.find((c) => c.settlementId === null)!;
      pilot.kindling = { id: 'K-01', role: 'pilot', rating: 1 };
      pilot.roomId = null;
      // A save in which the pilot is both at the stick and waiting on the manifest (no action allows it any more;
      // isAboard already keeps such a pilot off the stick, and the loop's guard is belt and braces).
      s.eden.shuttle.pilot = pilot.id;
      s.eden.shuttle.down.push(pilot.id);
      s.eden.shuttle.bound[pilot.id] = f.id;
      s.aegis.lastSeen = 0;
      const r = simulate(s, s.eden.shuttle.nextRun);
      const hit = r.events.find((e) => e.type === 'shuttle_intercepted');
      if (hit?.type !== 'shuttle_intercepted' || hit.outcome !== 'shot_down') continue;
      found = true;
      expect(new Set(hit.injured).size).toBe(hit.injured.length);
      expect(hit.injured.filter((id) => id === pilot.id)).toHaveLength(1);
    }
    expect(found).toBe(true);
  }, 60_000);
});

// ---- taken crews ---------------------------------------------------------------------------------------------------

/** The Ashfall board plus Silverrun and the Glass Flats, each a radius-3 region with one Foundry and one stronghold. */
function grownEden(seed: number) {
  const eden = generateEden(seed, 0);
  const extra: EdenHex[] = [];
  for (const [region, cq] of [
    ['silverrun_basin', 30],
    ['glass_flats', -30],
  ] as const) {
    const cells = range({ q: cq, r: 0 }, 3);
    cells.forEach((c, i) => {
      const hex: EdenHex = {
        q: c.q,
        r: c.r,
        region,
        terrain: 'flats',
        river: false,
        revealed: false,
      };
      if (i === 5) hex.feature = 'foundry';
      if (i === 20) hex.feature = 'stronghold';
      extra.push(hex);
    });
  }
  return { ...eden, hexes: [...eden.hexes, ...extra] };
}

describe('the site holding a taken crew', () => {
  it('is set when its region comes onto the board: a Foundry or stronghold of that region', () => {
    for (const seed of [1, 2, 3]) {
      const eden = generateEden(seed, 0);
      const wing = generateKindlings(seed, eden, 0);
      const taken = wing.wing.filter((k) => k.fate === 'taken');
      expect(taken.map((k) => k.no)).toContain(12);
      for (const k of taken) expect(k.site, `${seed} ${k.id}`).toBeNull(); // no region yet
      const grown = grownEden(seed);
      placeKindlings(wing, seed, grown);
      for (const k of taken) {
        expect(k.site, `${seed} ${k.id}`).not.toBeNull();
        const h = grown.hexes.find((x) => hexKey(x.q, x.r) === k.site)!;
        expect(h.region).toBe(k.place);
        expect(['foundry', 'stronghold']).toContain(h.feature);
      }
      for (const k of wing.wing.filter((x) => x.fate !== 'taken')) expect(k.site).toBeNull();
      // Placing again changes nothing.
      const again = JSON.stringify(wing);
      placeKindlings(wing, seed, grown);
      expect(JSON.stringify(wing)).toBe(again);
    }
  });

  it('is not claimed for a crew whose site was already cleared when the wreck is reached', () => {
    const { s } = missionColony(1);
    const foundry = s.eden.hexes.find((h) => h.feature === 'foundry')!;
    const k = ashfall(s).find((x) => x.fate === 'survived' && x.story === undefined)!;
    reveal(s, k.hex!);
    const make = (cleared: boolean): [ColonyState, Kindling] => {
      const t = cloneState(s);
      const w = kindling(t, k.no);
      w.fate = 'taken';
      w.site = hexKey(foundry.q, foundry.r);
      if (cleared) delete t.eden.hexes.find((h) => h.q === foundry.q && h.r === foundry.r)!.feature;
      return [t, w];
    };
    // Still held: the box names the site and the crew stay Taken.
    const [held, wHeld] = make(false);
    bringHome(held, wHeld, { outcome: 'success', medic: true }, held.minute, []);
    expect(wHeld.status).toBe('taken');
    expect(wHeld.home).toBe(0);
    // Already cleared: the crew are free, Wounded for 12 hours with stasis sickness.
    const [free, wFree] = make(true);
    const asleep = free.kindlings.asleep;
    const events: ColonyEvent[] = [];
    bringHome(free, wFree, { outcome: 'success', medic: true }, free.minute, events);
    expect(wFree.status).toBe('recovered');
    expect(wFree.home).toBe(wFree.survivors);
    expect(free.kindlings.asleep).toBe(asleep + wFree.survivors);
    const hurt = free.colonists.filter((c) => c.kindling?.id === wFree.id);
    expect(hurt.length).toBeGreaterThan(0);
    for (const c of hurt)
      expect((c.injuredUntil as number) - free.minute).toBe(FREED_WOUNDED_MINUTES);
    expect(events.find((e) => e.type === 'kindling_recovered')).toMatchObject({
      fate: 'recovered',
      wounded: true,
    });
  });
});

// ---- beacons ---------------------------------------------------------------------------------------------------------

describe('beacons already due', () => {
  it('are heard by the sim for a story colony in Act II, and the Shardspine only from chapter 12', () => {
    const { s } = missionColony(1);
    s.campaign.mode = 'story';
    s.campaign.phase = 'complete';
    const place = (st: ColonyState, p: string) => st.kindlings.wing.filter((k) => k.place === p);
    s.campaign.act = 1;
    s.campaign.chapter = 5;
    const early = simulate(s, s.minute + 5).state;
    expect(place(early, 'silverrun_basin').every((k) => k.status === 'missing')).toBe(true);
    s.campaign.act = 2;
    const act2 = simulate(s, s.minute + 5).state;
    for (const p of ['silverrun_basin', 'glass_flats']) {
      expect(
        place(act2, p).every((k) => k.status === 'heard' && k.heardAt !== null),
        p,
      ).toBe(true);
    }
    expect(place(act2, 'shardspine_mountains').every((k) => k.status === 'missing')).toBe(true);
    act2.campaign.chapter = 12;
    const late = simulate(act2, act2.minute + 5).state;
    expect(place(late, 'shardspine_mountains').every((k) => k.status === 'heard')).toBe(true);
  });
});

// ---- K-03 -------------------------------------------------------------------------------------------------------------

describe('K-03 and the story', () => {
  it('cannot be launched at as an ordinary recovery until the story has won, then can', () => {
    const { s } = missionColony(1);
    const k3 = kindling(s, 3);
    const t = reveal(s, k3.hex!);
    expect(k3.status).not.toBe('recovered');
    expect(kindling(t, 3).status).toBe('located');
    expect(recoveryTarget(t, k3.hex!)).toBeUndefined();
    const ids = missionColony(1).ids;
    expect(() => must(t, launch('recovery', k3.hex!, ids, 'auto'))).toThrow(/kindling_not_located/);
    t.campaign.won.push('pod');
    expect(recoveryTarget(t, k3.hex!)?.id).toBe('K-03');
  });

  it("the story's recovery brings the hull, the box and the load home as well", () => {
    const { s } = missionColony(1);
    const k3 = kindling(s, 3);
    s.resources.alloys = 0;
    s.resources.data = 0;
    s.resources.rations = 0;
    s.resources.cryo = 0;
    const loot = kindlingLoot(k3, 'success');
    const events: ColonyEvent[] = [];
    recoverStoryKindling(s, s.minute, events);
    expect(kindling(s, 3).status).toBe('recovered');
    for (const [id, n] of Object.entries(loot) as [keyof ColonyState['resources'], number][]) {
      expect(s.resources[id], id).toBe(n);
    }
    expect(s.resources.alloys).toBeGreaterThanOrEqual(60);
    expect(s.resources.data).toBeGreaterThanOrEqual(30);
    // Done once: the wreck is Recovered, so a second call brings nothing.
    const alloys = s.resources.alloys;
    recoverStoryKindling(s, s.minute, events);
    expect(s.resources.alloys).toBe(alloys);
  });
});

// ---- small mismatches ---------------------------------------------------------------------------------------------

/** The first Ashfall wreck of a fate that has an unfound pod cluster on the board. */
function withHiddenCluster(fate: Kindling['fate'], seed = 1): { s: ColonyState; k: Kindling } {
  for (let sd = seed; sd < seed + 40; sd++) {
    const { s } = missionColony(sd);
    const k = ashfall(s).find((x) => x.fate === fate && x.story === undefined);
    if (k && k.pods.some((c) => c.hex !== null && !c.found && !c.home)) return { s, k };
  }
  throw new Error(`no ${fate} wreck with a hidden cluster`);
}

describe('small mismatches with the bible', () => {
  it('a Medical load heals the wait only when the grade brings the load home', () => {
    const { s, k } = withHiddenCluster('survived');
    k.load = 'medical';
    k.locatedAt = 0;
    const late = WOUNDED_AFTER_MINUTES + 10;
    const partial = cloneState(s);
    bringHome(partial, kindling(partial, k.no), { outcome: 'partial', medic: false }, late, []);
    expect(kindling(partial, k.no).wounded).toBe(true);
    const full = cloneState(s);
    bringHome(full, kindling(full, k.no), { outcome: 'success', medic: false }, late, []);
    expect(kindling(full, k.no).wounded).toBe(false);
  });

  it('only a recovered officer names a cluster: a Lost crew names none', () => {
    const { s, k } = withHiddenCluster('survived');
    const events: ColonyEvent[] = [];
    k.load = 'spares'; // (a survey load's descent scan would find more)
    const found = k.pods.filter((c) => c.found).length;
    bringHome(s, k, { outcome: 'success', medic: true }, s.minute, events);
    expect(k.pods.filter((c) => c.found)).toHaveLength(found + 1);
    expect(events.filter((e) => e.type === 'pods_found')).toHaveLength(1);

    const lost = missionColony(1);
    const w = ashfall(lost.s).find((x) => x.fate === 'lost')!;
    const before = w.pods.map((c) => c.found);
    const ev: ColonyEvent[] = [];
    bringHome(lost.s, w, { outcome: 'success', medic: true }, lost.s.minute, ev);
    expect(w.status).toBe('lost');
    expect(w.pods.map((c) => c.found)).toEqual(before);
    expect(ev.some((e) => e.type === 'pods_found')).toBe(false);
  });

  it('a squad that finishes any mission next to a found cluster brings it home, a failed one included', () => {
    const { s, ids } = missionColony(1);
    const k = ashfall(s).find((x) => x.fate === 'survived' && x.story === undefined)!;
    const t = reveal(s, k.hex!);
    const c = kindling(t, k.no).pods.find((x) => x.hex !== null)!;
    c.hex = k.hex; // lying at the wreck itself
    c.found = true;
    const { state } = runAuto(t, 'recovery', k.hex!, ids, 'failure');
    expect(kindling(state, k.no).status).toBe('located'); // the failure left the wreck alone ...
    expect(allPods(state.kindlings).find((x) => x.id === c.id)!.home).toBe(true); // ... but not the cluster
  });

  it('a pod pickup that fails brings nobody home, and a free pickup takes the mission grade as its share', () => {
    const { s, ids } = missionColony(1);
    const k = ashfall(s)[0]!;
    const [a, b] = k.pods.filter((x) => x.hex !== null);
    a!.hex = '2,-1';
    b!.hex = '2,-1';
    a!.found = b!.found = true;
    const t = reveal(s, '2,-1');
    const failed = runAuto(t, 'pickup', '2,-1', ids, 'failure').state;
    expect(allPods(failed.kindlings).filter((x) => x.home)).toHaveLength(0);

    const u = cloneState(t);
    const load = 'spares' as const;
    const cl = allPods(u.kindlings).find((x) => x.id === b!.id)!;
    cl.load = load;
    u.resources.alloys = 0;
    expect(pickUpNear(u, '2,-1', u.minute, [], 0.5)).toBe(true);
    expect(u.resources.alloys).toBe(Math.floor((POD_LOAD_REWARD[load].alloys as number) * 0.5));
  });

  it('a recovery resolved after its wreck was dealt with takes no loot', () => {
    const { s, ids } = missionColony(1);
    const k = ashfall(s).find((x) => x.fate === 'survived' && x.story === undefined)!;
    const t = reveal(s, k.hex!);
    const sent = must(t, launch('recovery', k.hex!, ids, 'auto'));
    const on = stepTo(sent, (sent.missions[0]!.completeAt as number) - 1).state;
    const w = kindling(on, k.no);
    w.status = 'recovered'; // another recovery (or the story) got there first
    const m = on.missions[0]!;
    resolveMission(
      on,
      m,
      { outcome: 'success', roll: 40, chance: 80, auto: true, injured: [], dead: [] },
      on.minute,
      [],
    );
    expect(m.result!.loot).toEqual({});
    // And one whose goods were fixed while the wreck was still Located is not paid twice.
    const paid = must(t, launch('recovery', k.hex!, ids, 'auto'));
    const mid = stepTo(paid, (paid.missions[0]!.completeAt as number) - 1).state;
    resolveMission(
      mid,
      mid.missions[0]!,
      { outcome: 'success', roll: 40, chance: 80, auto: true, injured: [], dead: [] },
      mid.minute,
      [],
    );
    expect(Object.keys(mid.missions[0]!.result!.loot).length).toBeGreaterThan(0);
    kindling(mid, k.no).status = 'recovered';
    const stock = (st: ColonyState) =>
      st.resources.alloys + st.eden.settlements.reduce((n, x) => n + x.stockpile.alloys, 0);
    const before = stock(mid);
    const done = stepTo(mid, mid.missions[0]!.returnAt! + 1).state;
    expect(stock(done) - before).toBeLessThan(60); // no hull's Alloys
  });

  it('wrecks and pods keep off held land by default', () => {
    const seed = 4;
    const { s } = missionColony(seed);
    const eden = s.eden;
    const wing = s.kindlings;
    for (const k of wing.wing) {
      k.hex = null;
      k.fix = null;
      for (const c of k.pods) c.hex = null;
    }
    for (const c of wing.emberPods) c.hex = null;
    const settlement = eden.settlements[0]!;
    const held = eden.hexes
      .filter((h) => (h.q - h.r) % 3 === 0)
      .map((h) => hexKey(h.q, h.r))
      .filter((key) => key !== eden.landing);
    settlement.held.push(...held);
    placeKindlings(wing, seed, eden);
    const keys = new Set(held);
    for (const k of wing.wing.filter((x) => x.place === 'ashfall_canyon')) {
      expect(k.hex).not.toBeNull();
      expect(keys.has(k.hex!), k.id).toBe(false);
    }
    for (const c of allPods(wing)) if (c.hex !== null) expect(keys.has(c.hex), c.id).toBe(false);
  });
});
