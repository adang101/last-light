/**
 * Roads and shared stockpiles (M4f), with the other things Act II adds to the board: the settlement cap, the Settler
 * Charter's price, Uplinks, Ash Restoration and the Precursor Vault.
 */
import { describe, expect, it } from 'vitest';
import { RESTORE_COST_ALLOYS, RESTORE_MINUTES } from '../../src/data/eden/balance';
import { simulate } from '../../src/shared/colony/sim';
import { parseSyncRequest } from '../../src/shared/colony/sync';
import type { ColonyState } from '../../src/shared/colony/types';
import { hexKey } from '../../src/shared/eden/hex';
import { linkedGroups } from '../../src/shared/eden/roads';
import { foundCost, settlementCap } from '../../src/shared/eden/rules';
import { planShuttleRun } from '../../src/shared/eden/shuttle';
import { linkView, regionsView, restoreView } from '../../src/shared/eden/views';
import { activateVigil } from '../../src/shared/vault/selectors';
import { nodeLock } from '../../src/shared/research/rules';
import { getNode } from '../../src/data/research';
import { addRoom } from '../colony/helpers';
import { actTwo, layRoads, withSecond } from './actTwoBoard';
import { errorOf, founded, hexOf, must, settle, stepTo } from './helpers';

const groupsOf = (s: ColonyState): string[][] =>
  linkedGroups(s.eden).map((g) => g.map((x) => x.id));

describe('roads that link settlements', () => {
  it('join them only by an unbroken line of held Road hexes', () => {
    const { s, base, other, roads } = withSecond();
    expect(groupsOf(s)).toEqual([[base], [other]]);
    layRoads(s, base, roads.slice(0, 2));
    expect(groupsOf(s)).toEqual([[base], [other]]);
    layRoads(s, base, roads.slice(2));
    expect(groupsOf(s)).toEqual([[base, other]]);
    expect(linkView(s, other)!.linkedTo).toEqual([base]);
    expect(linkView(s, other)!.cap).toBe(1200);
    // A Contested hex breaks the line until it is held again.
    const cut = structuredClone(s);
    hexOf(cut, roads[1]!).contested = { left: 60, force: 100 };
    expect(groupsOf(cut)).toEqual([[base], [other]]);
  });

  it('lay a Road beside an improvement that already stands, which keeps working', () => {
    const { s, base, roads } = withSecond();
    const key = roads[0]!;
    hexOf(s, key).improvement = 'farm';
    const settlement = s.eden.settlements[0]!;
    if (!settlement.held.includes(key)) settlement.held.push(key);
    settle(s, base, 2);
    const next = must(s, { type: 'improve', settlementId: base, hex: key, improvement: 'road' });
    const done = simulate(next, next.minute + 60).state;
    expect(hexOf(done, key)).toMatchObject({ improvement: 'farm', road: true });
    expect(
      errorOf(done, { type: 'improve', settlementId: base, hex: key, improvement: 'road' }),
    ).toBe('colony.error.eden_improved');
  });

  it('share one stockpile: capped per settlement, eaten together, Hungry together', () => {
    const { s, base, other, roads } = withSecond();
    layRoads(s, base, roads);
    // The people live in one, the food is in the other.
    settle(s, base, 4);
    s.eden.settlements[1]!.stockpile.rations = 500;
    s.eden.settlements[1]!.stockpile.alloys = 600;
    s.eden.settlements[0]!.stockpile.alloys = 600;
    const fed = stepTo(s, s.minute + 30).state;
    expect(fed.eden.settlements.map((x) => x.hungry)).toEqual([false, false]);
    const view = linkView(fed, base)!;
    expect(view.stockpile.alloys).toBeCloseTo(1200);
    expect(view.people).toBe(4);
    const [a, b] = fed.eden.settlements;
    expect(a!.stockpile.rations).toBeCloseTo(b!.stockpile.rations);
    // Apart, the same people would eat only what their own settlement has.
    const alone = structuredClone(s);
    for (const key of roads) delete hexOf(alone, key).improvement;
    alone.eden.settlements[0]!.stockpile.rations = 0;
    hexOf(alone, hexKey(0, 0)).terrain = 'canyon';
    hexOf(alone, hexKey(0, 0)).river = false;
    expect(stepTo(alone, alone.minute + 5).state.eden.settlements[0]!.hungry).toBe(true);
    expect(other).toBeTruthy();
  });

  it('reckons the shuttle’s reserve over the group and draws from both', () => {
    const { s, base, roads } = withSecond();
    layRoads(s, base, roads);
    settle(s, base, 10);
    const [a, b] = s.eden.settlements;
    a!.stockpile.rations = 20;
    b!.stockpile.rations = 100;
    s.resources.rations = 0;
    const plan = planShuttleRun(s);
    // 120 in all, less 10 people's 6 hours.
    expect(plan.delivered.rations).toBe(60);
    expect(plan.takes.filter((t) => t.resource === 'rations')).toHaveLength(1);
    const flown = simulate(s, (Math.floor(s.minute / 180) + 1) * 180).state;
    expect(flown.eden.settlements.reduce((n, x) => n + x.stockpile.rations, 0)).toBeLessThan(80);
    for (const x of flown.eden.settlements) expect(x.stockpile.rations).toBeGreaterThanOrEqual(0);
  });

  it('neither makes nor loses goods when a link breaks and forms again', () => {
    const { s, base, roads } = withSecond();
    layRoads(s, base, roads);
    const [a, b] = s.eden.settlements;
    a!.stockpile.alloys = 600;
    b!.stockpile.alloys = 100;
    a!.stockpile.rations = 0;
    b!.stockpile.rations = 333.3;
    s.eden.shuttle.destroyed = true; // nothing leaves, and nobody lives there to make or eat anything
    const total = (x: ColonyState, r: 'alloys' | 'rations'): number =>
      x.eden.settlements.reduce((n, st) => n + st.stockpile[r], 0);
    let now = s;
    let parted = 0;
    for (let i = 0; i < 100; i++) {
      now = simulate(now, now.minute + 1).state;
      const middle = hexOf(now, roads[1]!);
      if (i % 7 === 0) middle.contested = { left: 9999, force: 1 };
      else delete middle.contested;
      if (groupsOf(now).length === 2) parted++;
      expect(total(now, 'alloys')).toBeCloseTo(700, 6);
      expect(total(now, 'rations')).toBeCloseTo(333.3, 6);
    }
    expect(parted).toBeGreaterThan(5);
    expect(now.eden.settlements[0]!.stockpile.alloys).toBeCloseTo(350);
  }, 60_000);

  it('gives the same result however the time is split', () => {
    const { s, base, roads } = withSecond();
    layRoads(s, base, roads);
    settle(s, base, 6);
    s.eden.settlements[1]!.stockpile.rations = 200;
    const to = s.minute + 1500;
    let split = s;
    for (let m = s.minute + 17; m < to; m += 17) split = simulate(split, m).state;
    expect(simulate(split, to).state).toEqual(simulate(s, to).state);
  }, 60_000);
});

describe('the settlement cap and founding', () => {
  it('allows 3 in Act I and 6 from Act II, at 300 Alloys or 200 with the Settler Charter', () => {
    const { s } = founded(1);
    expect(settlementCap(s)).toBe(3);
    const two = actTwo(1).s;
    expect(settlementCap(two)).toBe(6);
    expect(foundCost(two)).toBe(300);
    two.research.done.push('settler_charter');
    expect(foundCost(two)).toBe(200);
    const h = two.eden.hexes.find((x) => x.region === 'silverrun_basin' && !x.feature)!;
    h.revealed = true;
    const after = must(two, { type: 'found', q: h.q, r: h.r });
    expect(after.resources.alloys).toBe(two.resources.alloys - 200);
  });
});

describe('Uplinks and the Vigils', () => {
  it('capturing a region’s Uplink silences its Vigil for good', () => {
    const { s, base } = actTwo(3);
    activateVigil(s, 'v1', s.minute);
    activateVigil(s, 'v2', s.minute);
    const uplink = s.eden.hexes.find(
      (h) => h.region === 'silverrun_basin' && h.feature === 'uplink',
    )!;
    uplink.revealed = true;
    const view = (x: ColonyState) => Object.fromEntries(regionsView(x).map((r) => [r.id, r.vigil]));
    expect(view(s)).toEqual({
      ashfall_canyon: 'active',
      silverrun_basin: 'active',
      glass_flats: 'none',
    });
    s.missions.push({
      id: 'm1',
      kind: 'capture',
      mode: 'auto',
      status: 'working',
      hex: hexKey(uplink.q, uplink.r),
      originId: base,
      soldierIds: [],
      supportId: null,
      doctrine: 'standard',
      launchedAt: s.minute,
      arriveAt: s.minute,
      completeAt: s.minute + 1,
      returnAt: null,
      travelBack: 10,
      intel: 'full',
      battleSeed: 1,
      contactAt: s.minute,
      openedAt: null,
    } as unknown as ColonyState['missions'][number]);
    // Run until it resolves; with an empty squad the odds are against it, so force the win by trying seeds.
    let out: ReturnType<typeof simulate> | null = null;
    for (let seed = 1; seed < 200; seed++) {
      s.missions[0]!.battleSeed = seed;
      const r = simulate(s, s.minute + 2);
      if (r.events.some((e) => e.type === 'vigil_silenced')) {
        out = r;
        break;
      }
    }
    expect(out, 'a winning roll').not.toBeNull();
    expect(view(out!.state).silverrun_basin).toBe('silenced');
    expect(view(out!.state).ashfall_canyon).toBe('active');
  }, 60_000);
});

describe('Ash Restoration', () => {
  function ash(): { s: ColonyState; key: string } {
    const { s } = actTwo(2);
    const key = hexKey(1, 0);
    const h = hexOf(s, key);
    h.terrain = 'ash';
    h.river = false;
    delete h.feature;
    for (const x of s.eden.hexes) if (x.feature === 'foundry') delete x.feature;
    return { s, key };
  }

  it('needs the research, costs 300 Alloys and takes 24 hours', () => {
    const { s, key } = ash();
    expect(errorOf(s, { type: 'restore', hex: key })).toBe('colony.error.restore_locked');
    s.research.done.push('ash_restoration');
    expect(restoreView(s, key)).toMatchObject({ refusal: null, cost: RESTORE_COST_ALLOYS });
    const going = must(s, { type: 'restore', hex: key });
    expect(going.resources.alloys).toBe(s.resources.alloys - RESTORE_COST_ALLOYS);
    expect(errorOf(going, { type: 'restore', hex: key })).toBe('colony.error.restore_busy');
    const early = simulate(going, going.minute + RESTORE_MINUTES - 1);
    expect(hexOf(early.state, key).terrain).toBe('ash');
    const done = simulate(early.state, going.minute + RESTORE_MINUTES);
    expect(hexOf(done.state, key).terrain).toBe('flats');
    expect(done.events.filter((e) => e.type === 'hex_restored')).toHaveLength(1);
    expect(simulate(going, going.minute + RESTORE_MINUTES).state).toEqual(done.state);
  }, 60_000);

  it('passes the sync check', () => {
    const body = {
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: 5, action: { type: 'restore', hex: '1,0' } }],
    };
    expect(() => parseSyncRequest(body)).not.toThrow();
  });
});

describe('the Rec Deck and the Precursor Vault', () => {
  it('a Precursor Vault aboard opens Precursor Engineering tier 2', () => {
    const { s } = actTwo(1);
    s.campaign.mode = 'story';
    s.campaign.act = 2;
    s.campaign.unlocks.push('research');
    const node = getNode('beam_lance')!;
    expect(nodeLock(s, node)?.reason).toBe('unlock');
    addRoom(s, 'precursor_vault', 2, 0, 2);
    expect(nodeLock(s, node)).toBeNull();
  });

  it('takes 50 salvage to build and now and then wakes something, the same however time is split', () => {
    const { s } = actTwo(1);
    s.vault.unlocks.push('precursor_vault_room');
    s.resources.salvage = 49;
    s.resources.alloys = 1000;
    const builder = s.colonists[0]!.id;
    const build = {
      type: 'build',
      roomType: 'precursor_vault',
      layer: 2,
      x: 0,
      cells: 2,
      builderId: builder,
    } as const;
    expect(errorOf(s, build)).toBe('colony.error.cannot_afford');
    s.resources.salvage = 50;
    const built = must(s, build);
    expect(built.resources.salvage).toBe(0);

    const have = actTwo(1).s;
    const room = addRoom(have, 'precursor_vault', 2, 0, 2);
    // Walk the days until one wakes something; a day has one seeded minute to do it in.
    let woke = 0;
    let at = have;
    for (let day = 0; day < 250 && woke === 0; day++) {
      const r = simulate(at, at.minute + 1440);
      woke += r.events.filter(
        (e) => e.type === 'incident_started' && e.source === 'reactivation',
      ).length;
      if (woke === 0) at = r.state;
    }
    expect(woke).toBeGreaterThan(0);
    const whole = simulate(at, at.minute + 1440);
    let split = at;
    for (let m = at.minute + 111; m < at.minute + 1440; m += 111) split = simulate(split, m).state;
    expect(simulate(split, at.minute + 1440).state).toEqual(whole.state);
    expect(room.type).toBe('precursor_vault');
  }, 60_000);
});

describe('the Rec Deck’s morale', () => {
  it('lifts morale on top of the Mess Hall', () => {
    const target = (rooms: readonly ('mess_hall' | 'rec_deck')[]): number => {
      const { s } = actTwo(1);
      s.rooms = s.rooms.filter((r) => r.type === 'command_bunker');
      const reactor = addRoom(s, 'reactor', 1, 0, 3, { tier: 3 });
      for (const c of s.colonists.slice(4, 10)) c.roomId = reactor.id;
      addRoom(s, 'quarters', 2, 0, 3, { tier: 3 });
      let x = 3;
      for (const type of rooms) {
        const room = addRoom(s, type, 2, x, 2);
        x += 2;
        if (type === 'mess_hall') for (const c of s.colonists.slice(0, 4)) c.roomId = room.id;
      }
      s.resources.rations = 1000;
      return simulate(s, s.minute + 1440).state.colonists.at(-1)!.morale;
    };
    expect(target(['rec_deck'])).toBe(target([]) + 5);
    expect(target(['mess_hall', 'rec_deck'])).toBe(target(['mess_hall']) + 5);
  }, 60_000);
});
