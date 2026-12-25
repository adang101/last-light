/** Calls (M4k): launching one, winning, failing and letting it go, chains, guests, pairs and what a screen is told. */
import { describe, expect, it } from 'vitest';
import {
  CALL_CHAIN_MAX,
  CALL_PAIR_DISTANCE,
  CALL_PARTIAL_PAY,
  getArchetype,
} from '../../src/data/calls';
import type { ArchetypeId, TwistId } from '../../src/data/calls';
import { t } from '../../src/i18n';
import { markSeen } from '../../src/shared/aegis/online';
import { attackStrength } from '../../src/shared/aegis/counterattack';
import { footprintOf } from '../../src/shared/aegis/footprint';
import { callStrength } from '../../src/shared/calls/garrison';
import { openCall } from '../../src/shared/calls/draw';
import { newCalls } from '../../src/shared/calls/state';
import { callBriefing, callCards, callPairs } from '../../src/shared/calls/views';
import { applyAction } from '../../src/shared/colony/actions';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { entryText } from '../../src/game/colony/reportText';
import { garrisonValue } from '../../src/data/missions/garrison';
import { garrisonOf } from '../../src/shared/missions/plan';
import { signatureOf } from '../../src/shared/signal/signature';
import { colony, launchCall, must, run, squad, STAGE_GEAR, stageOf, withCall } from './helpers';
import type { Stage } from './helpers';

const DAY = 1440;

/** A squad that cannot lose on auto, and one that cannot win. */
const STRONG = { rank: 'captain', weapon: 3, armor: 3 } as const;

type Closed = Extract<ColonyEvent, { type: 'call_closed' }>;
const closedOf = (events: ColonyEvent[]): Closed[] =>
  events.filter((e): e is Closed => e.type === 'call_closed');

/** Send a squad on auto and play it home. `seed` picks the roll until it comes out as wanted. */
function flown(
  archetype: ArchetypeId,
  twist: TwistId,
  want: 'won',
  stage: Stage = stageOf(archetype),
) {
  for (let from = 1; from < 4000; from += 97) {
    const { s, call } = withCall(stage, archetype, twist, from);
    const ids = squad(s, STRONG);
    s.calls!.open[0]!.trap = false;
    delete s.calls!.open[0]!.modifier;
    delete s.calls!.open[0]!.lead;
    s.colonists = s.colonists.filter((c) => !c.soldier || ids.includes(c.id) || c.named);
    const before = cloneState(s);
    let out = must(s, launchCall(s, call, ids));
    delete out.missions[0]!.event;
    const events: ColonyEvent[] = [];
    while (out.missions.length > 0) {
      const r = run(out, out.minute + 30);
      out = r.s;
      events.push(...r.events);
    }
    const closed = closedOf(events)[0];
    if (closed?.result === want) return { before, out, events, call, ids, closed };
  }
  throw new Error(`${archetype}: never ${want}`);
}

/** Fight by hand and report what happened. */
function byHand(
  archetype: ArchetypeId,
  twist: TwistId,
  outcome: 'success' | 'partial' | 'failure',
  survivors?: number,
) {
  const { s, call } = withCall('done', archetype, twist);
  delete s.calls!.open[0]!.lead;
  const ids = squad(s, STRONG);
  let out = must(s, launchCall(s, call, ids, { mode: 'manual' }));
  out = run(out, out.missions[0]!.arriveAt).s;
  const m = out.missions[0]!;
  out = must(out, { type: 'openBattle', missionId: m.id });
  const soldiers = ids.map((id) => ({
    id,
    hp: 5,
    maxHp: 5,
    wounded: false,
    dead: false,
    kills: 0,
  }));
  const people = getArchetype(archetype).survivors;
  out = must(
    out,
    {
      type: 'reportBattle',
      missionId: m.id,
      result: {
        battleSeed: m.battleSeed,
        outcome,
        soldiers,
        ...(people ? { survivors: survivors ?? people } : {}),
      },
    },
    out.minute + 6,
  );
  const events: ColonyEvent[] = [];
  while (out.missions.length > 0) {
    const r = run(out, out.minute + 30);
    out = r.s;
    events.push(...r.events);
  }
  return { out, events, call };
}

describe('winning pays what the card said', () => {
  it('brings the goods home with the squad', () => {
    const { before, events, call } = flown('supply_column', 'borrowed_ground', 'won');
    const home = events.find((e) => e.type === 'mission_returned');
    const loot = home?.type === 'mission_returned' ? home.loot : {};
    expect(loot.alloys).toBeGreaterThanOrEqual(Math.floor(call.pay.alloys! * 0.9));
    expect(loot.salvage).toBeGreaterThanOrEqual(Math.floor(call.pay.salvage! * 0.9));
    // A call takes no land.
    expect(before.eden.hexes.find((h) => `${h.q},${h.r}` === call.hex)?.feature).toBeUndefined();
  }, 60_000);

  it('brings people home, one with the rare trait', () => {
    const { before, out, call, closed } = flown('cut_off_crew', 'borrowed_ground', 'won');
    expect(closed.colonists).toBe(call.pay.colonists);
    const came = out.colonists.filter((c) => !before.colonists.some((x) => x.id === c.id));
    expect(came).toHaveLength(call.pay.colonists!);
    expect(came.some((c) => c.traits.includes(call.pay.trait!))).toBe(true);
  }, 60_000);

  it('gives intel, takes Detection and Signature off, and calls off the strike', () => {
    const drone = flown('downed_drone', 'borrowed_ground', 'won');
    for (const hex of drone.call.pay.intel!) expect(drone.out.intel[hex]).toBeGreaterThan(0);

    const hunt = flown('courier_hunt', 'borrowed_ground', 'won');
    const sites = hunt.out.eden.hexes.filter(
      (h) => h.region === hunt.call.pay.intelRegion && h.feature !== undefined,
    );
    expect(sites.length).toBeGreaterThan(0);
    for (const h of sites) expect(hunt.out.intel[`${h.q},${h.r}`]).toBeGreaterThan(0);

    const post = flown('listening_post', 'borrowed_ground', 'won');
    expect(post.out.calls!.effects).toContainEqual(
      expect.objectContaining({ kind: 'signature', amount: -post.call.pay.signature! }),
    );
    const without = cloneState(post.out);
    without.calls!.effects = [];
    expect(signatureOf(post.out)).toBe(
      Math.max(0, signatureOf(without) - post.call.pay.signature!),
    );

    const quiet = flown('quiet_ground', 'borrowed_ground', 'won');
    expect(quiet.call.pay.detection).toBe(5);

    const relief = flown('garrison_relief', 'borrowed_ground', 'won');
    expect(relief.out.aegis.attacks.some((a) => a.id === `acall${relief.call.n}`)).toBe(false);
  }, 60_000);
});

/** Let the one open call go by hand, and return the colony after. */
function letGo(archetype: ArchetypeId, stage: Stage = stageOf(archetype)) {
  const { s, call } = withCall(stage, archetype, getArchetype(archetype).twists[0]!);
  const r = applyAction(s, { type: 'letGoCall', callId: call.id }, s.minute);
  if (!r.ok) throw new Error(r.error);
  return { before: s, after: r.state, events: r.events, call };
}

/** Let it lapse with nobody there. */
function lapse(archetype: ArchetypeId, stage: Stage = stageOf(archetype)) {
  const { s, call } = withCall(stage, archetype, getArchetype(archetype).twists[0]!);
  s.calls!.nextAt = null;
  const r = simulate(s, call.closesAt);
  return { after: r.state, events: r.events, call };
}

describe('letting go costs what the card said, half when nobody was there', () => {
  it('closes at its minute, at half strength when the player was away', () => {
    const away = lapse('supply_column');
    expect(closedOf(away.events)).toEqual([
      expect.objectContaining({ result: 'let_go', away: true, minute: away.call.closesAt }),
    ]);
    expect(away.after.calls!.strikeBoost).toBeCloseTo(0.05);
    const here = letGo('supply_column');
    expect(here.after.calls!.strikeBoost).toBeCloseTo(0.1);
    expect(closedOf(here.events)[0]).toMatchObject({ away: false });
    // Lapsing with the player here costs in full.
    const { s, call } = withCall('act1', 'supply_column', 'guest');
    const online = run(s, call.closesAt);
    expect(online.s.calls!.strikeBoost).toBeCloseTo(0.1);
  }, 60_000);

  it('makes the next strike a little stronger, once', () => {
    const { after } = letGo('supply_column', 'done');
    const base = attackStrength(after, { tier: 2, hex: null });
    let s = after;
    s.aegis.nextAt = s.minute + 1;
    s = run(s, s.minute + 2).s;
    const attack = s.aegis.attacks.find((a) => a.status === 'warning')!;
    expect(attack.force).toBeCloseTo(1.1);
    expect(attackStrength(s, { ...attack, hex: null })).toBeGreaterThan(base);
    expect(s.calls!.strikeBoost).toBe(0);
  }, 60_000);

  it('raises Detection in Act II and the Alert’s Footprint in Act I', () => {
    const two = letGo('downed_drone', 'act2');
    expect(two.after.signal!.detection - two.before.signal!.detection).toBeCloseTo(3);
    const one = letGo('downed_drone', 'act1');
    expect(footprintOf(one.after) - footprintOf(one.before)).toBeCloseTo(2);
    const later = run(one.after, one.after.minute + 2 * DAY + 5).s;
    expect(later.calls!.effects).toHaveLength(0);
  }, 60_000);

  it('adds to Signature, and to a region’s garrisons, for two days', () => {
    const post = letGo('listening_post');
    expect(signatureOf(post.after) - signatureOf(post.before)).toBeCloseTo(2);

    const hunt = letGo('courier_hunt');
    const region = hunt.before.eden.hexes.find((h) => `${h.q},${h.r}` === hunt.call.hex)!.region;
    const site =
      hunt.before.eden.hexes.find((h) => h.region === region && h.feature === 'stronghold') ??
      hunt.before.eden.hexes.find((h) => h.region === region && h.feature !== undefined)!;
    const hex = `${site.q},${site.r}`;
    const value = (s: ColonyState) => garrisonValue(garrisonOf(s, 'assault', hex));
    const up = value(hunt.after) - value(hunt.before);
    expect(up).toBeGreaterThan(0);
    expect(up).toBeLessThanOrEqual(value(hunt.before) * 0.15 + 8);
    expect(value(run(hunt.after, hunt.after.minute + 2 * DAY + 5).s)).toBe(value(hunt.before));
  }, 60_000);

  it('brings an ordinary announced strike for a garrison relief let go', () => {
    const { after, call } = letGo('garrison_relief');
    expect(after.aegis.attacks).toContainEqual(
      expect.objectContaining({ id: `acall${call.n}`, status: 'waiting', target: call.target }),
    );
    after.aegis.nextAt = after.minute + 100 * DAY;
    after.aegis.extraRate = 0;
    const out = run(after, after.minute + 2);
    const warning = out.events.find(
      (e) => e.type === 'counterattack_warning' && e.attackId === `acall${call.n}`,
    );
    expect(warning).toMatchObject({ hex: call.target });
    // With nobody there it waits for the player, and comes at half strength.
    const away = lapse('garrison_relief');
    const waiting = away.after.aegis.attacks.find((a) => a.id === `acall${away.call.n}`)!;
    expect(waiting.status).toBe('waiting');
    expect(waiting.force).toBe(0.5);
    const full = attackStrength(away.after, { tier: waiting.tier, hex: null });
    expect(attackStrength(away.after, { ...waiting, hex: null })).toBeLessThan(full);
  }, 60_000);

  it('sends survivors to ground, to be the next survivor call’s', () => {
    const { after } = letGo('cut_off_crew');
    expect(after.calls!.gone).toBe(1);
    expect(after.colonists.length).toBeGreaterThan(0);
    const next = openCall(after, after.minute, { archetype: 'cut_off_crew' })!;
    expect(next.theirs).toBe(true);
    expect(after.calls!.gone).toBe(0);
  });
});

describe('a squad on its way', () => {
  it('still plays a call whose clock runs out meanwhile', () => {
    const { s, call } = withCall('act2', 'supply_column', 'guest');
    const ids = squad(s, STRONG);
    s.calls!.open[0]!.closesAt = s.minute + 5;
    let out = must(s, launchCall(s, s.calls!.open[0]!, ids));
    delete out.missions[0]!.event;
    out = run(out, out.minute + 60).s;
    expect(out.calls!.open.map((c) => c.id)).toContain(call.id);
    expect(applyAction(out, { type: 'letGoCall', callId: call.id }, out.minute)).toMatchObject({
      ok: false,
      error: 'colony.error.call_taken',
    });
    const done = run(out, out.minute + DAY);
    expect(closedOf(done.events)[0]!.result).not.toBe('let_go');
  }, 60_000);

  it('fails like any call when it is beaten, and pays half on a partial', () => {
    const lost = byHand('supply_column', 'double_prize', 'failure');
    expect(closedOf(lost.events)[0]).toMatchObject({ result: 'failed' });
    expect(lost.out.calls!.strikeBoost).toBeGreaterThan(0);
    const half = byHand('supply_column', 'borrowed_ground', 'partial');
    expect(closedOf(half.events)[0]).toMatchObject({ result: 'partial' });
    const home = half.events.find((e) => e.type === 'mission_returned');
    const alloys = home?.type === 'mission_returned' ? home.loot.alloys : 0;
    expect(alloys).toBe(Math.floor(half.call.pay.alloys! * CALL_PARTIAL_PAY));
  }, 60_000);

  it('brings home the share of the survivors who were walked out by hand', () => {
    const some = byHand('cut_off_crew', 'borrowed_ground', 'success', 1);
    expect(closedOf(some.events)[0]!.colonists).toBe(Math.round(some.call.pay.colonists! / 3));
  }, 60_000);

  it('never stands in the way of the player’s own mission, nor of the story', () => {
    const { s, call } = withCall('act2', 'storm_salvage', 'borrowed_ground');
    const ids = squad(s, STRONG);
    s.rooms.find((r) => r.type === 'command_bunker')!.tier = 2;
    const out = must(s, launchCall(s, call, ids));
    const others = out.colonists
      .filter((c) => c.soldier?.active && !ids.includes(c.id))
      .slice(0, 4);
    for (const c of others) {
      Object.assign(c.soldier!, { rank: 'sergeant' });
      c.settlementId = null;
    }
    out.eden.hexes.find((h) => `${h.q},${h.r}` === call.hex)!.revealed = true;
    const own = applyAction(
      out,
      {
        type: 'launchMission',
        kind: 'scout',
        hex: call.hex,
        soldierIds: others.map((c) => c.id),
        mode: 'auto',
      },
      out.minute,
    );
    expect(own.ok, own.ok ? '' : own.error).toBe(true);
  });

  it('refuses what a call cannot take', () => {
    const { s, call } = withCall('act2', 'quiet_ground', 'scattered');
    const ids = squad(s, STRONG);
    const why = (a: ReturnType<typeof launchCall>, from = s) => {
      const r = applyAction(from, a, from.minute);
      return r.ok ? null : r.error;
    };
    expect(why(launchCall(s, call, ids, { doctrine: 'standard' }))).toBe(
      'colony.error.call_silent_only',
    );
    expect(why(launchCall(s, call, ids, { kind: 'gather' }))).toBe('colony.error.call_mismatch');
    expect(why(launchCall(s, call, ids, { callId: 'call99' }))).toBe('colony.error.call_gone');
    expect(why(launchCall(s, call, ids, { drop: true }))).toBe('colony.error.call_no_drop');
    expect(why(launchCall(s, call, ids))).toBeNull();

    const walk = withCall('act2', 'listening_post', 'no_dropship');
    const out = must(walk.s, launchCall(walk.s, walk.call, squad(walk.s, STRONG)));
    const m = out.missions[0]!;
    expect(m.travelBack).toBeGreaterThan(m.arriveAt - m.departAt);
    const extract = applyAction(out, { type: 'extractSquad', missionId: m.id }, out.minute);
    expect(extract).toMatchObject({ ok: false, error: 'colony.error.call_no_dropship' });
  });
});

describe('no dropship and events', () => {
  it('rests the squad that walked home twice as long', () => {
    const rest = (twist: TwistId): number => {
      const { s, call } = withCall('act2', 'listening_post', twist);
      delete s.calls!.open[0]!.modifier;
      let out = must(s, launchCall(s, call, squad(s, STRONG)));
      delete out.missions[0]!.event;
      const id = out.missions[0]!.soldierIds[0]!;
      let home = 0;
      while (out.missions.length > 0) {
        out = run(out, out.minute + 1).s;
        home = out.minute;
      }
      return out.colonists.find((c) => c.id === id)!.soldier!.fatigueUntil! - home;
    };
    expect(rest('no_dropship')).toBe(2 * rest('borrowed_ground'));
  }, 60_000);

  it('pays the Cryo-stock a mid-mission choice promised', () => {
    const { s, call } = withCall('act2', 'supply_column', 'borrowed_ground');
    let out = must(s, launchCall(s, call, squad(s, STRONG)));
    const m = out.missions[0]!;
    m.event = {
      kind: 'stranded',
      at: m.arriveAt,
      done: { choice: 0, how: 'answered', at: m.arriveAt },
    };
    const events: ColonyEvent[] = [];
    while (out.missions.length > 0) {
      const r = run(out, out.minute + 30);
      out = r.s;
      events.push(...r.events);
    }
    const home = events.find((e) => e.type === 'mission_returned');
    expect(home?.type === 'mission_returned' ? home.loot.cryo : 0).toBe(5);
  }, 60_000);
});

describe('pairs', () => {
  it('cannot both be taken by one squad, and can by two', () => {
    let tested = 0;
    for (let seed = 1; tested < 3 && seed < 200; seed++) {
      const s = colony('done');
      s.seed = seed;
      s.calls = newCalls();
      const a = openCall(s, s.minute, { archetype: 'supply_column' });
      const b = a && openCall(s, s.minute, { archetype: 'storm_salvage', apart: a.hex });
      if (!a || !b || a.guestId || b.guestId) continue;
      a.pair = b.id;
      b.pair = a.id;
      tested++;
      expect(callPairs(s)).toEqual([[a.id, b.id]]);
      s.rooms.find((r) => r.type === 'command_bunker')!.tier = 3;
      const ids = squad(s, STRONG);
      const out = must(s, launchCall(s, a, ids));
      // Home and rested: the same soldiers still cannot go on the other.
      let home = out;
      delete home.missions[0]!.event;
      home = run(home, home.missions[0]!.completeAt! + 400).s;
      for (const c of home.colonists) {
        if (c.soldier) Object.assign(c.soldier, { fatigueUntil: 0, woundedUntil: 0 });
      }
      const other = home.calls!.open.find((c) => c.id === b.id)!;
      expect(other.spent).toEqual(expect.arrayContaining(ids));
      const again = applyAction(home, launchCall(home, other, ids), home.minute);
      expect(again).toMatchObject({ ok: false, error: 'colony.error.call_pair_spent' });
      const fresh = home.colonists
        .filter((c) => c.soldier?.active && !ids.includes(c.id) && c.settlementId === null)
        .slice(0, 4);
      for (const c of fresh) Object.assign(c.soldier!, { rank: 'sergeant', stationedAt: null });
      const second = applyAction(
        home,
        launchCall(
          home,
          other,
          fresh.map((c) => c.id),
        ),
        home.minute,
      );
      expect(second.ok, second.ok ? '' : second.error).toBe(true);
    }
    expect(tested).toBe(3);
    expect(CALL_PAIR_DISTANCE).toBeGreaterThan(0);
  }, 60_000);
});

describe('chains', () => {
  it('follows a won call with a better paid one within two days, three at the most', () => {
    const { s, call } = withCall('done', 'quiet_ground', 'borrowed_ground');
    expect(call.lead).toBeDefined();
    let state = s;
    state.calls!.nextAt = null;
    const chain: number[] = [1];
    let current = call;
    for (let link = 0; link < CALL_CHAIN_MAX + 1; link++) {
      const ids = squad(state, STRONG);
      for (const c of state.colonists) {
        if (c.soldier) Object.assign(c.soldier, { fatigueUntil: 0, woundedUntil: 0 });
      }
      const out = applyAction(state, launchCall(state, current, ids), state.minute);
      if (!out.ok) throw new Error(out.error);
      delete out.state.missions[0]!.event;
      let next = out.state;
      const events: ColonyEvent[] = [];
      while (next.missions.length > 0) {
        const r = run(next, next.minute + 30);
        next = r.s;
        events.push(...r.events);
      }
      const closed = closedOf(events)[0]!;
      if (closed.result !== 'won' || !closed.lead) break;
      const wonAt = next.minute;
      let opened: ColonyEvent | undefined;
      while (!opened && next.minute < wonAt + 3 * DAY) {
        next.campaign.attacks = {};
        next.aegis.attacks = [];
        const r = run(next, next.minute + 60);
        next = r.s;
        opened = r.events.find((e) => e.type === 'call_opened');
      }
      expect(opened).toMatchObject({ lead: true });
      expect(next.minute - wonAt).toBeLessThanOrEqual(2 * DAY);
      current = next.calls!.open[0]!;
      expect(current.archetype).toBe(call.lead ?? current.archetype);
      chain.push(current.chain);
      state = next;
    }
    expect(chain.length).toBeGreaterThan(1);
    expect(Math.max(...chain)).toBeLessThanOrEqual(CALL_CHAIN_MAX);
    expect(chain).toEqual(chain.map((_, i) => i + 1));
  }, 60_000);
});

describe('the end of a chain', () => {
  it('the third call leaves no lead, not even quiet ground', () => {
    const { s } = withCall('done', 'quiet_ground', 'borrowed_ground');
    for (let chain = 1; chain <= CALL_CHAIN_MAX; chain++) {
      s.calls = newCalls();
      const call = openCall(s, s.minute, { archetype: 'quiet_ground', chain })!;
      expect(call.archetype).toBe('quiet_ground');
      expect(call.lead !== undefined, `link ${chain}`).toBe(chain < CALL_CHAIN_MAX);
    }
  });
});

describe('a guest', () => {
  it('goes with the squad, is off the ship’s work meanwhile, and comes home', () => {
    const { s, call } = withCall('act2', 'supply_column', 'guest');
    const ids = squad(s, STRONG);
    const out = must(s, launchCall(s, call, ids));
    const m = out.missions[0]!;
    expect(m.guestId).toBe(call.guestId);
    const g = out.colonists.find((c) => c.id === call.guestId)!;
    expect(g).toMatchObject({ onCall: true, roomId: null });
    expect(
      applyAction(out, { type: 'enlist', colonistId: g.id, classId: 'medic' }, out.minute),
    ).toMatchObject({ ok: false, error: 'colony.error.on_the_road' });
    delete m.event;
    const home = run(out, out.minute + DAY).s;
    expect(home.colonists.find((c) => c.id === g.id)!.onCall).toBeUndefined();
  });

  it('who falls in a fight by hand makes it half a job, unless it is Sgt. Hale, who cannot die', () => {
    for (const hale of [false, true]) {
      const { s, call } = withCall('act2', 'supply_column', 'guest');
      if (hale) {
        const c = s.colonists.find((x) => x.id === call.guestId)!;
        c.named = 'hale';
      }
      const ids = squad(s, STRONG);
      let out = must(s, launchCall(s, call, ids, { mode: 'manual' }));
      out = run(out, out.missions[0]!.arriveAt).s;
      const m = out.missions[0]!;
      out = must(out, { type: 'openBattle', missionId: m.id });
      const soldiers = [...ids, m.guestId!].map((id) => ({
        id,
        hp: id === m.guestId ? 0 : 5,
        maxHp: 5,
        wounded: false,
        dead: id === m.guestId,
        kills: 0,
      }));
      out = must(
        out,
        {
          type: 'reportBattle',
          missionId: m.id,
          result: { battleSeed: m.battleSeed, outcome: 'success', soldiers },
        },
        out.minute + 6,
      );
      expect(out.missions[0]!.result!.outcome).toBe(hale ? 'success' : 'partial');
      expect(out.colonists.some((c) => c.id === m.guestId)).toBe(hale);
    }
  });

  it('must be free to go', () => {
    const { s, call } = withCall('act2', 'supply_column', 'guest');
    s.colonists.find((c) => c.id === call.guestId)!.injuredUntil = s.minute + 100;
    const r = applyAction(s, launchCall(s, call, squad(s, STRONG)), s.minute);
    expect(r).toMatchObject({ ok: false, error: 'colony.error.call_guest_away' });
    expect(callCards(s)[0]!.refusal).toBe('colony.error.call_guest_away');
  });
});

describe('what a screen is told', () => {
  it('shows every term before launch and never a false call’s truth', () => {
    const { s, call } = withCall('act2', 'storm_salvage', 'false_call');
    const card = callCards(s)[0]!;
    expect(card).toMatchObject({
      id: call.id,
      hex: call.hex,
      minutesLeft: call.closesAt - s.minute,
      pay: call.pay,
      twist: { id: 'false_call', vars: { odds: call.trapOdds } },
      refusal: null,
    });
    for (const key of [card.nameKey, card.lineKey, card.payKey, card.costKey, card.twist.descKey]) {
      expect(t(key, { ...card.payVars, ...card.twist.vars }), key).not.toMatch(/[{}]|^call\./);
    }
    const views = [true, false].map((trap) => {
      const x = cloneState(s);
      x.calls!.open[0]!.trap = trap;
      x.intel[call.hex] = x.minute; // full intel: every pod the card knows of is listed
      const ids = squad(x, STAGE_GEAR.act2);
      return { cards: callCards(x), brief: callBriefing(x, call.id, ids) };
    });
    expect(views[0]).toEqual(views[1]);
    const brief = views[0]!.brief!;
    expect(brief.chanceIfTrap).toBeLessThanOrEqual(brief.chance);
    expect(callStrength({ ...call, trap: true }, s.campaign.act, true)).toBeGreaterThan(
      card.garrison.strength,
    );
    // Intel as the hex has it.
    expect(card.garrison.pods).toBeNull();
    s.intel[call.hex] = s.minute;
    expect(callCards(s)[0]!.garrison.pods!.length).toBeGreaterThan(0);
  });

  it('greys a card for the reason the launch would give', () => {
    const cases: [string, (s: ColonyState) => void][] = [
      ['fine', () => {}],
      [
        'nobody rested',
        (s) => {
          for (const c of s.colonists) if (c.soldier) c.soldier.fatigueUntil = s.minute + 60;
        },
      ],
      [
        'no leader',
        (s) => {
          for (const c of s.colonists) if (c.soldier) c.soldier.rank = 'recruit';
        },
      ],
    ];
    for (const [name, change] of cases) {
      const { s, call } = withCall('act2', 'supply_column', 'second_wave');
      const ids = squad(s, STAGE_GEAR.act2);
      change(s);
      const refusal = callCards(s)[0]!.refusal;
      const tried = applyAction(s, launchCall(s, call, ids), s.minute);
      expect(refusal === null, name).toBe(tried.ok);
      if (name === 'no leader') {
        expect(refusal).toBe(tried.ok ? null : tried.error);
      }
    }
  });

  it('reports what came and how it ended in the away report', () => {
    const { s, call } = withCall('act2', 'supply_column', 'guest');
    s.calls!.nextAt = null;
    const r = simulate(markSeen(cloneState(s), s.minute), call.closesAt + 1);
    const report = buildColonyReport(s, r.state, r.events);
    const entry = report.entries.find((e) => e.kind === 'call' && e.what === 'let_go')!;
    expect(entry).toMatchObject({ what: 'let_go', away: true });
    const line = entryText(entry, { state: r.state } as never).text;
    expect(line).toContain(t('call.supply_column.name'));
    expect(line).toContain(t('call.supply_column.cost'));
    expect(line).toContain('halved');
  });
});
