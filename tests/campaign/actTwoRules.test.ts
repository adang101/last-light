import { describe, expect, it } from 'vitest';
import {
  ACT_TWO_CHAPTERS,
  ACT_TWO_EVENTS,
  ACT_TWO_SITES,
  COURIER_EVENT,
} from '../../src/data/campaign/actTwo';
import { isHereNow, markSeen } from '../../src/shared/aegis/online';
import { campaignView, pendingEvent, storySites, wreckView } from '../../src/shared/campaign';
import { boardingsOpen } from '../../src/shared/vault/boarding';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import { parseSyncRequest } from '../../src/shared/colony/sync';
import type { ColonyAction, ColonyState, Colonist } from '../../src/shared/colony/types';
import { spareHale } from '../../src/shared/campaign/people';
import { firstDrop } from '../../src/shared/campaign/actTwo';
import { at, begun } from './actTwoStates';
import { actOneEnd } from './actTwoPlayer';

/** Act II's rules (M4g): the way in, the wreck, the first drop, the first boarding, the events and Sgt. Hale. */
const apply = (s: ColonyState, a: ColonyAction, minute = s.minute) => applyAction(s, a, minute);
const must = (s: ColonyState, a: ColonyAction, minute = s.minute): ColonyState => {
  const r = apply(s, a, minute);
  expect(r.error, a.type).toBeUndefined();
  return r.state;
};
const refused = (s: ColonyState, a: ColonyAction): string | undefined =>
  apply(s, a).error as string | undefined;
/** The colony with the player here, `minutes` on. */
const later = (s: ColonyState, minutes: number): ColonyState =>
  simulate(markSeen(cloneState(s), s.minute + minutes), s.minute + minutes).state;

const haleOf = (s: ColonyState): Colonist => s.colonists.find((c) => c.named === 'hale')!;

/** Five soldiers aboard, fit and ready, all Cinders; Hale among them unless told otherwise. */
function cinders(s: ColonyState, withHale = true): string[] {
  const squad = s.colonists
    .filter((c) => c.soldier?.active && (withHale || c.named !== 'hale'))
    .sort((a, b) => Number(b.named === 'hale') - Number(a.named === 'hale'))
    .slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, {
      cinder: true,
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
      missionId: null,
    });
    delete c.soldier!.homeAt;
    delete c.injuredUntil;
  }
  return squad.map((c) => c.id);
}

describe('opening Act II', () => {
  it('is offered to a finished Act I colony and opens chapter 5 with the Signal', () => {
    const s = actOneEnd(3);
    expect(campaignView(s)).toMatchObject({ complete: true, canBeginActTwo: true });
    const t = must(s, { type: 'beginActTwo' });
    expect(t.campaign).toMatchObject({ act: 2, chapter: 5, phase: 'chapter', done: [] });
    expect(t.aegis.act).toBe(2);
    expect(t.signal?.detection).toBe(0);
    expect(t.vault.vigils.find((v) => v.id === 'v2')?.active).toBe(true);
    expect(Object.keys(t.campaign.sites)).toEqual(
      expect.arrayContaining(ACT_TWO_SITES.map((x) => x.id)),
    );
    // Wren hears the eight beacons beyond the rim as she starts listening
    const u = later(t, 1);
    const heard = u.kindlings.wing.filter(
      (k) => k.place === 'silverrun_basin' || k.place === 'glass_flats',
    );
    expect(heard).toHaveLength(8);
    expect(heard.every((k) => k.status !== 'missing')).toBe(true);
    expect(campaignView(t)).toMatchObject({ complete: false, canBeginActTwo: false });
    expect(refused(t, { type: 'beginActTwo' })).toBe('colony.error.story_act_two_not_ready');
  }, 60_000);

  it('goes through sync, and malformed actions are refused there', () => {
    const request = (action: unknown) => ({
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: 0, action }],
    });
    for (const action of [
      { type: 'beginActTwo' },
      { type: 'chooseWreck', choice: 'bury' },
      { type: 'startConvoy', route: 'river', soldierIds: ['c1'] },
      { type: 'abortConvoy' },
    ]) {
      expect(() => parseSyncRequest(request(action))).not.toThrow();
    }
    expect(() => parseSyncRequest(request({ type: 'chooseWreck', choice: 'keep' }))).toThrow();
    expect(() =>
      parseSyncRequest(request({ type: 'startConvoy', route: 'air', soldierIds: [] })),
    ).toThrow();
  });

  it('has four chapters and twelve events, each with a free safe choice and text', async () => {
    const { tables } = await import('../../src/i18n');
    expect(ACT_TWO_CHAPTERS.map((c) => c.n)).toEqual([5, 6, 7, 8]);
    for (const c of ACT_TWO_CHAPTERS) {
      for (const key of [c.nameKey, c.introKey, c.outroKey])
        expect(tables.en).toHaveProperty([key]);
      for (const g of c.goals) {
        expect(tables.en).toHaveProperty([`campaign.goal.${g.id}`]);
        expect(tables.en).toHaveProperty([`campaign.goal.${g.id}.hint`]);
      }
    }
    for (const x of ACT_TWO_SITES) {
      for (const key of [x.nameKey, x.briefKey, x.winKey]) expect(tables.en).toHaveProperty([key]);
    }
    expect(ACT_TWO_EVENTS).toHaveLength(12);
    for (const e of [...ACT_TWO_EVENTS, COURIER_EVENT]) {
      for (const fx of e.choices[e.safe]!.effects) {
        expect(fx.kind === 'resource' && fx.amount < 0, e.id).toBe(false);
      }
      // every event moves somebody's trust one way or another
      expect(
        e.choices.some((c) => c.effects.some((f) => f.kind === 'trust')),
        e.id,
      ).toBe(true);
      expect(tables.en).toHaveProperty([e.titleKey]);
      expect(tables.en).toHaveProperty([e.textKey]);
      e.choices.forEach((_, i) => {
        expect(tables.en).toHaveProperty([`campaign.event.${e.id}.choice.${i}`]);
        expect(tables.en).toHaveProperty([`campaign.event.${e.id}.result.${i}`]);
      });
    }
  });
});

describe('the probe wreck', () => {
  /** Chapter 6 with nobody having been to the wreck. */
  const fresh = (): ColonyState => {
    const s = at('ch6');
    delete s.intel[s.campaign.sites.probe_wreck!];
    s.campaign.flags = s.campaign.flags.filter((f) => f !== 'wreck_reached' && f !== 'wreck_skiff');
    s.campaign.done = [];
    s.campaign.chapterStartedAt = s.minute;
    s.missions = [];
    return s;
  };
  const probe = (s: ColonyState) => storySites(s).find((x) => x.id === 'probe_wreck')!;

  it('is a scout for twelve hours, then an assault: a Skiff got there first', () => {
    const s = later(fresh(), 60);
    expect(probe(s)).toMatchObject({ kind: 'scout', open: true });
    expect(wreckView(s)).toMatchObject({ reached: false, skiff: false, choiceOpen: false });
    const away = simulate(s, s.minute + 3 * 1440).state; // the player is gone for days
    expect(probe(away)).toMatchObject({ kind: 'assault', open: true });
    expect(wreckView(away)).toMatchObject({ skiff: true, skiffAt: null });
  }, 60_000);

  it('counts at once if a squad has already been there', () => {
    const s = fresh();
    s.intel[s.campaign.sites.probe_wreck!] = s.minute - 5000;
    const t = later(s, 1);
    expect(wreckView(t)).toMatchObject({ reached: true, choiceOpen: true });
  }, 60_000);

  it('is stripped for salvage at a price, or buried, once and for good', () => {
    const s = fresh();
    expect(refused(s, { type: 'chooseWreck', choice: 'strip' })).toBe(
      'colony.error.story_wreck_not_ready',
    );
    s.intel[s.campaign.sites.probe_wreck!] = s.minute;
    const open = later(s, 1);
    open.signal!.detection = 20;
    open.resources.salvage = 10;
    Object.assign(open.campaign.trust, { moreau: 50, takeda: 50 });
    const strip = must(open, { type: 'chooseWreck', choice: 'strip' });
    expect(strip.resources.salvage).toBe(70);
    expect(strip.signal!.detection).toBeCloseTo(25, 0);
    expect(strip.campaign.trust).toMatchObject({ moreau: 60, takeda: 40 });
    expect(strip.campaign.flags).toContain('probe_stripped');
    const bury = must(open, { type: 'chooseWreck', choice: 'bury' });
    expect(bury.resources.salvage).toBe(10);
    expect(bury.signal!.detection).toBeCloseTo(15, 0);
    expect(bury.campaign.trust).toMatchObject({ moreau: 40, takeda: 60 });
    expect(bury.campaign.flags).toContain('probe_buried');
    expect(refused(bury, { type: 'chooseWreck', choice: 'strip' })).toBe(
      'colony.error.story_wreck_chosen',
    );
    // and the chapter turns, with the Vault open for building
    const next = later(bury, 2);
    expect(next.campaign.chapter).toBe(7);
    expect(next.vault.unlocks).toContain('precursor_vault_room');
  }, 60_000);
});

describe('the first drop', () => {
  /** Chapter 7, the drop not yet made. */
  const before = (): ColonyState => {
    const s = at('ch7');
    s.campaign.done = [];
    s.missions = [];
    if (!s.rooms.some((r) => r.type === 'drop_bay')) {
      s.rooms.push({
        id: 'r999',
        type: 'drop_bay',
        layer: 0,
        x: 7,
        cells: 2,
        tier: 1,
        tray: 0,
        powered: true,
      });
    }
    delete s.rooms.find((r) => r.type === 'drop_bay')!.construction;
    s.ground.drops = [];
    return s;
  };
  const launch = (s: ColonyState, ids: string[], drop = true): ColonyAction => ({
    type: 'launchMission',
    kind: 'sabotage',
    hex: s.campaign.sites.cinderfall!,
    soldierIds: ids,
    mode: 'auto',
    ...(drop ? { drop: true } : {}),
  });

  it('goes in by pod, with Sgt. Hale while she is fit', () => {
    const s = before();
    const ids = cinders(s);
    expect(refused(s, launch(s, ids, false))).toBe('colony.error.story_needs_drop');
    const without = cinders(s, false);
    expect(refused(s, launch(s, without))).toBe('colony.error.story_hale_leads');
    expect(must(s, launch(s, ids)).missions[0]).toMatchObject({ story: 'cinderfall', drop: true });
  }, 60_000);

  it.each(['hurt', 'away', 'gone'])(
    'goes without her if she is %s',
    (why) => {
      const s = before();
      const ids = cinders(s, false);
      const hale = haleOf(s);
      if (why === 'hurt') hale.injuredUntil = s.minute + 3000;
      else if (why === 'away') hale.soldier!.stationedAt = s.eden.settlements[0]!.id;
      else s.colonists = s.colonists.filter((c) => c !== hale);
      expect(must(s, launch(s, ids)).missions[0]?.story).toBe('cinderfall');
    },
    60_000,
  );

  it.each(['missing', 'located', 'taken'] as const)(
    "brings K-12's crew home from a %s wreck and names the first Cinder",
    (status) => {
      const s = before();
      const k = s.kindlings.wing.find((x) => x.no === 12)!;
      Object.assign(k, { status, home: 0 });
      const ids = cinders(s);
      firstDrop(s, { soldierIds: ids, hex: s.campaign.sites.cinderfall! }, s.minute, []);
      expect(k.status).toBe('recovered');
      expect(k.home).toBeGreaterThan(0);
      expect(s.campaign.flags).toEqual(expect.arrayContaining(['first_drop', 'hale_first_cinder']));
    },
    60_000,
  );

  it('is met at once when the crew are already home', () => {
    const s = before();
    s.kindlings.wing.find((x) => x.no === 12)!.status = 'recovered';
    const t = later(s, 2);
    expect(t.campaign.done).toContain('cinderfall');
    expect(storySites(t).find((x) => x.id === 'cinderfall')?.open).toBe(false);
  }, 60_000);
});

describe('the first boarding', () => {
  const due = (): ColonyState => {
    const s = at('ch7');
    s.campaign.done = ['cinderfall'];
    s.campaign.act2!.boarding = 'pending';
    s.campaign.act2!.boardingId = null;
    s.campaign.flags = s.campaign.flags.filter((f) => f !== 'boarding_repelled');
    s.vault.incidents = [];
    s.signal!.sweep = null;
    s.signal!.sweepDay = Math.floor(s.minute / 1440) + 30;
    return s;
  };

  it('waits for the player, and holds every other Skiff back until it has been beaten', () => {
    const s = due();
    s.aegis.lastSeen = s.minute - 600;
    expect(boardingsOpen(s)).toBe(false);
    const away = simulate(s, s.minute + 2 * 1440).state;
    expect(away.campaign.act2!.boarding).toBe('pending');
    const here = later(away, 2);
    expect(here.campaign.act2!.boarding).toBe('active');
    expect(here.vault.incidents.some((i) => i.id === here.campaign.act2!.boardingId)).toBe(true);
    const beaten = cloneState(here);
    beaten.vault.incidents = [];
    const done = later(beaten, 2);
    expect(done.campaign.act2!.boarding).toBe('repelled');
    expect(done.campaign.flags).toContain('boarding_repelled');
    expect(boardingsOpen(done)).toBe(true);
    expect(isHereNow(done.aegis, done.minute)).toBe(true);
  }, 60_000);

  it('is beaten in time even if the player leaves it to the crew', () => {
    const s = later(due(), 2);
    const away = simulate(s, s.minute + 3 * 1440).state;
    expect(away.campaign.act2!.boarding).toBe('repelled');
    expect(away.colonists.length).toBeGreaterThanOrEqual(s.colonists.length);
  }, 60_000);
});

describe('events', () => {
  it('bring the courier case first once K-07 is reached, and wait for the answer', () => {
    const s = at('ch6');
    s.campaign.events = { ...s.campaign.events, pending: null, nextAt: s.minute, seen: [] };
    const k = s.kindlings.wing.find((x) => x.no === 7)!;
    k.box = true;
    const t = later(s, 1);
    expect(pendingEvent(t)?.id).toBe('courier_case');
    const week = simulate(t, t.minute + 6 * 1440).state;
    expect(pendingEvent(week)?.id).toBe('courier_case');
    Object.assign(week.campaign.trust, { wren: 50, okafor: 50 });
    const hand = must(week, { type: 'answerEvent', eventId: 'courier_case', choice: 0 });
    expect(hand.campaign.trust).toMatchObject({ okafor: 55, wren: 45 });
    const wren = must(week, { type: 'answerEvent', eventId: 'courier_case', choice: 1 });
    expect(wren.campaign.trust).toMatchObject({ okafor: 40, wren: 55 });
  }, 60_000);

  it('are only Act II ones in Act II', () => {
    const s = begun();
    s.campaign.events = { seen: [], pending: null, nextAt: s.minute };
    const t = later(s, 1);
    expect(ACT_TWO_EVENTS.map((e) => e.id)).toContain(pendingEvent(t)?.id);
  }, 60_000);
});

describe('Sgt. Hale', () => {
  it('cannot die in Act II', () => {
    const s = begun();
    expect(spareHale(s, haleOf(s).id, s.minute)).toBe(true);
    expect(haleOf(s).injuredUntil).toBeGreaterThan(s.minute);
  }, 60_000);
});
