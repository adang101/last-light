import { describe, expect, it } from 'vitest';
import { AD_DAILY_CAP } from '../../src/data/store';
import { serializeColony } from '../../src/shared/colony/state';
import { processSync } from '../../src/shared/colony/sync';
import type { ColonyRow } from '../../src/shared/colony/sync';
import type { ColonyState } from '../../src/shared/colony/types';
import { adSpeedMinutes } from '../../src/shared/store/grants';
import { handleAdView } from '../../src/shared/store/server';
import type { StoreHandlerEnv } from '../../src/shared/store/server';
import { speedTimers } from '../../src/shared/store/timers';
import type { Grant } from '../../src/shared/store/types';
import { adOffer, adRefusal, adsLeft } from '../../src/shared/store/views';
import {
  everyTimer,
  fakeVerifier,
  memoryDb,
  signed,
  START,
  storeColony,
  unsigned,
} from './helpers';

const MS = 60_000;
const DAY = 1440;
const view = (id: string, extra: object = {}) =>
  signed({ userId: 'u1', slot: 0, viewId: id, ...extra });
const env = (over: Partial<StoreHandlerEnv> = {}) => {
  const mem = memoryDb();
  const e: StoreHandlerEnv = { enabled: true, verifier: fakeVerifier, db: mem.db, ...over };
  return { e, mem };
};
const rowOf = (s: ColonyState): ColonyRow => ({
  state: serializeColony(s),
  minute: s.minute,
  seq: 0,
  version: s.version,
});
const sync = (s: ColonyState, grants: Grant[]) =>
  processSync(rowOf(s), { slot: 0, op: 'load' }, s.minute * MS, 1, { on: true, grants }).response
    .state;

describe('rewarded views', () => {
  it('are refused with the switch off, with no provider and unverified', async () => {
    for (const [over, error] of [
      [{ enabled: false }, 'colony.error.store_off'],
      [{ verifier: null }, 'colony.error.store_no_provider'],
    ] as const) {
      const { e, mem } = env(over);
      expect((await handleAdView(e, view('v1'), START * MS)).body.error).toBe(error);
      expect(mem.views.size).toBe(0);
    }
    const { e, mem } = env();
    const bad = unsigned({ userId: 'u1', slot: 0, viewId: 'v1' });
    expect((await handleAdView(e, bad, START * MS)).body.error).toBe(
      'colony.error.store_unverified',
    );
    expect(mem.views.size).toBe(0);
  });

  it('reward one verified view once, however often and however many at once', async () => {
    const { e, mem } = env();
    const together = await Promise.all(
      Array.from({ length: 8 }, () => handleAdView(e, view('v1'), START * MS)),
    );
    expect(together.filter((r) => r.body.granted)).toHaveLength(1);
    expect(together.every((r) => r.status === 200)).toBe(true);
    // replayed on a later day it is still the same view
    const later = await handleAdView(e, view('v1'), (START + 3 * DAY) * MS);
    expect(later.body).toEqual({ granted: false, duplicate: true });
    expect(mem.views.size).toBe(1);
  });

  it('are capped at five a server day, also when they arrive together', async () => {
    const { e, mem } = env();
    const replies = await Promise.all(
      Array.from({ length: 20 }, (_, i) => handleAdView(e, view(`v${i}`), START * MS)),
    );
    expect(replies.filter((r) => r.body.granted)).toHaveLength(AD_DAILY_CAP);
    expect(replies.filter((r) => r.status === 429)).toHaveLength(20 - AD_DAILY_CAP);
    expect(mem.views.size).toBe(AD_DAILY_CAP);
    // the day turns at the server's midnight, and only then
    const midnight = (Math.floor(START / DAY) + 1) * DAY;
    expect((await handleAdView(e, view('late'), midnight * MS - 1)).status).toBe(429);
    expect((await handleAdView(e, view('next'), midnight * MS)).body.granted).toBe(true);
    // the cap is the player's, across slots; another player has their own
    expect((await handleAdView(e, view('slot1', { slot: 1 }), START * MS)).status).toBe(429);
    expect((await handleAdView(e, view('other', { userId: 'u2' }), START * MS)).body.granted).toBe(
      true,
    );
  });

  it('give 5 Cryo-stock, or 30 minutes off a timer and never more than half of what is left', () => {
    expect(adSpeedMinutes({ left: 200, removable: 150 })).toBe(30);
    expect(adSpeedMinutes({ left: 40, removable: 39 })).toBe(20);
    expect(adSpeedMinutes({ left: 41, removable: 39 })).toBe(20);
    expect(adSpeedMinutes({ left: 100, removable: 12 })).toBe(12);
    expect(adSpeedMinutes({ left: 1, removable: 0 })).toBe(0);

    const s = everyTimer();
    s.research.active = [];
    expect(sync(s, [{ id: 'a', kind: 'cryo', cryo: 5 }]).resources.cryo).toBe(405);
    const sped = sync(s, [{ id: 'a', kind: 'ad_speed', cryo: 5, timer: 'craft:j1' }]);
    expect(speedTimers(sped).find((t) => t.key === 'craft:j1')?.left).toBe(210);
    expect(sped.resources.cryo).toBe(400);
    const squad = sync(s, [{ id: 'a', kind: 'ad_speed', cryo: 5, timer: 'squad:m1' }]);
    expect(squad.missions[0]!.returnAt).toBe(START + 90);
  });

  it('pay the 5 Cryo-stock when the timer has finished or can be cut no further', () => {
    const s = everyTimer();
    for (const timer of ['squad:gone', 'room:rb']) {
      s.rooms.find((r) => r.id === 'rb')!.construction!.remaining = 1;
      const next = sync(s, [{ id: 'a', kind: 'ad_speed', cryo: 5, timer }]);
      expect(next.resources.cryo, timer).toBe(405);
    }
  });
});

describe('the ad offer', () => {
  const offered = () => {
    const s = storeColony();
    s.campaign.mode = 'sandbox';
    return s;
  };

  it('counts what is left of the server day', () => {
    const s = offered();
    expect(adsLeft(s)).toBe(5);
    s.store!.ads = { day: Math.floor(s.minute / DAY), used: 5 };
    expect(adsLeft(s)).toBe(0);
    expect(adRefusal(s)).toBe('colony.error.ad_cap');
    expect(adRefusal(s, s.minute + DAY)).toBeNull();
    // the server writes the count on each sync
    const state = processSync(rowOf(offered()), { slot: 0, op: 'load' }, START * MS, 1, {
      on: true,
      ads: true,
      adsUsed: 2,
    }).response.state;
    expect(adsLeft(state)).toBe(3);
  });

  it('is never made in a battle, an incident, a story scene or the first session', () => {
    const base = offered();
    expect(adRefusal(base)).toBeNull();
    const fight = everyTimer();
    fight.campaign.mode = 'sandbox';
    fight.missions[0]!.status = 'in_battle';
    expect(adRefusal(fight)).toBe('colony.error.ad_battle');
    const fire = offered();
    fire.vault.incidents.push({
      id: 'i1',
      kind: 'fire',
      roomId: fire.rooms[0]!.id,
      source: 'overclock',
      strength: 5,
      max: 5,
      startedAt: START,
    });
    expect(adRefusal(fire)).toBe('colony.error.ad_incident');
    const story = offered();
    story.campaign.events.pending = { id: 'cradle_fault', since: START };
    expect(adRefusal(story)).toBe('colony.error.ad_story');
    const first = offered();
    Object.assign(first.campaign, {
      mode: 'story',
      act: 1,
      chapter: 1,
      chapterStartedAt: START - 59,
    });
    expect(adRefusal(first)).toBe('colony.error.ad_first_session');
    first.campaign.chapterStartedAt = START - 60;
    expect(adRefusal(first)).toBeNull();
    const unstarted = storeColony();
    expect(adRefusal(unstarted)).toBe('colony.error.ad_first_session');
    const bare = offered();
    delete bare.store!.adsOn;
    expect(adRefusal(bare)).toBe('colony.error.store_no_provider');
  });

  it('says why a reward is not on offer', () => {
    const s = offered();
    s.resources.cryo = 500;
    const offer = adOffer(s, 'dig');
    expect(offer.cryo.refusal).toBe('colony.error.storage_full');
    expect(offer.speed?.refusal).toBe('colony.error.speed_no_timer');
    s.dig = { layer: 1, remaining: 1 };
    expect(adOffer(s, 'dig').speed).toEqual({
      key: 'dig',
      minutes: 0,
      refusal: 'colony.error.speed_floor',
    });
  });
});
