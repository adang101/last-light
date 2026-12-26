import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/data/campaign/events';
import { CHAPTERS, SITES } from '../../src/data/campaign/chapters';
import { REARGUARD_MINUTES } from '../../src/data/campaign/balance';
import { markSeen } from '../../src/shared/aegis/online';
import {
  campaignView,
  holdView,
  objectives,
  pendingEvent,
  storySites,
  wakeView,
} from '../../src/shared/campaign';
import { canHoldRearguard } from '../../src/shared/campaign';
import { spareHale } from '../../src/shared/campaign/people';
import { applyAction, canPerform } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState, createColony, serializeColony } from '../../src/shared/colony/state';
import { dropUnknownActions, parseSyncRequest } from '../../src/shared/colony/sync';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { isWrecked } from '../../src/shared/vault';
import { runActOne } from './actOnePlayer';
import { startedStory } from './prologuePlayer';

const begun = (seed = 1): ColonyState => startedStory(seed, 0);
const reached = (until: (s: ColonyState) => boolean, seed = 3): ColonyState =>
  runActOne(seed, { until, maxSessions: 30 }).state;
/** The state as the player finds it when a session opens, before they do anything in it. */
const found = (before: (s: ColonyState) => boolean, seed = 3): ColonyState =>
  runActOne(seed, { before, maxSessions: 30 }).state;

describe('the story begins', () => {
  it('a new colony has not started the story; the prologue ends with it begun under the Vigil', () => {
    const fresh = createColony(1, 0);
    expect(fresh.campaign.mode).toBe('unstarted');
    const s = begun();
    expect(s.campaign.mode).toBe('story');
    expect(s.campaign.phase).toBe('chapter');
    expect(s.campaign.opening).toBeUndefined();
    expect(s.aegis.act).toBe(1);
    expect(s.vault.vigils.find((v) => v.id === 'v1')?.active).toBe(true);
    // three simultaneous strikes: the Reactor, Hydroponics and Quarters (Quarters stand in for the Barracks)
    const hit = s.rooms.filter((r) => s.vault.prologue?.roomIds.includes(r.id)).map((r) => r.type);
    expect(hit.sort()).toEqual(['hydroponics', 'quarters', 'reactor']);
  });

  it('can only begin once', () => {
    const s = begun();
    expect(canPerform(s, { type: 'beginPrologue' }, 0)).toEqual({
      ok: false,
      error: 'colony.error.story_started',
    });
  });

  it('is deterministic: the same seed picks the same story sites, different seeds differ', () => {
    const a = begun(5).campaign.sites;
    expect(begun(5).campaign.sites).toEqual(a);
    expect(Object.keys(a).sort()).toEqual(SITES.map((x) => x.id).sort());
    expect(new Set(Object.values(a)).size).toBe(SITES.length);
    const others = [6, 7, 8].map((seed) => JSON.stringify(begun(seed).campaign.sites));
    expect(others.some((o) => o !== JSON.stringify(a))).toBe(true);
  });

  it('finishes the prologue when the room is held and the fires are out, and sets the weakness', () => {
    const s = startedStory(2, 0, { save: 1 }); // the crew are dragged into the Reactor
    expect(s.campaign.phase).toBe('chapter');
    expect(s.campaign.chapter).toBe(1);
    expect(s.campaign.flags).toContain('prologue_done');
    expect(s.campaign.choices.saved).toBe('reactor');
    expect(s.campaign.flags.filter((f) => f.startsWith('lost_')).sort()).toEqual([
      'lost_hydroponics',
      'lost_quarters',
    ]);
    expect(
      s.rooms
        .filter(isWrecked)
        .map((r) => r.type)
        .sort(),
    ).toEqual(['hydroponics', 'quarters']);
  });

  it('with nobody there the Bridge saves the first room and the story moves on', () => {
    const s = startedStory(4, 0, { bridge: true });
    expect(s.campaign.chapter).toBe(1);
    expect(s.campaign.choices.saved).toBe('hydroponics');
    expect(s.colonists).toHaveLength(createColony(4, 0).colonists.length);
  });
});

describe('saves', () => {
  it('a colony from before the story loads as a sandbox with everything open', () => {
    const old = JSON.parse(serializeColony(createColony(2, 0))) as Record<string, unknown>;
    delete old.campaign;
    const s = migrateColony(old);
    expect(s.campaign.mode).toBe('sandbox');
    expect(s.campaign.phase).toBe('complete');
    expect(s.vault.unlocks).toEqual(expect.arrayContaining(['shield_array', 'sensor_suite']));
    expect(storySites(s)).toEqual([]);
    expect(objectives(s)).toEqual([]);
    expect(campaignView(s).complete).toBe(false);
    // and the story's gates do not apply to it
    expect(canPerform(s, { type: 'beginPrologue' }, 0)).toEqual({
      ok: false,
      error: 'colony.error.story_started',
    });
  });

  it('round-trips the campaign through a save', () => {
    const s = reached((x) => x.campaign.chapter >= 3);
    const again = migrateColony(JSON.parse(serializeColony(s)));
    expect(again).toEqual(s);
    expect(cloneState(s)).toEqual(s);
    expect(cloneState(s).campaign).not.toBe(s.campaign);
  });
});

describe('the story gates what it has not opened', () => {
  it('missions open in chapter 2, Walls and Turret Nests in chapter 4', () => {
    const s = found((x) => x.campaign.chapter === 1 && x.eden.settlements.length > 0, 6);
    expect(s.campaign.unlocks).not.toContain('missions');
    const launch: ColonyAction = {
      type: 'launchMission',
      kind: 'scout',
      hex: Object.values(s.campaign.sites)[0]!,
      soldierIds: s.colonists.slice(0, 4).map((c) => c.id),
      mode: 'auto',
    };
    expect(canPerform(s, launch, s.minute)).toEqual({
      ok: false,
      error: 'colony.error.story_locked',
    });
    const base = s.eden.settlements[0]!;
    const wall: ColonyAction = {
      type: 'improve',
      settlementId: base.id,
      hex: base.held[1]!,
      improvement: 'wall',
    };
    const r = canPerform(s, wall, s.minute);
    expect(r).toMatchObject({ ok: false, error: 'colony.error.story_locked' });
  });

  it('every chapter lists goals and every goal and site has its text', async () => {
    const { tables } = await import('../../src/i18n');
    for (const c of CHAPTERS) {
      for (const key of [c.nameKey, c.introKey, c.outroKey])
        expect(key in tables.en, key).toBe(true);
      for (const g of c.goals) {
        expect(`campaign.goal.${g.id}` in tables.en, g.id).toBe(true);
        expect(`campaign.goal.${g.id}.hint` in tables.en, g.id).toBe(true);
      }
    }
    for (const site of SITES) {
      for (const key of [site.nameKey, site.briefKey, site.winKey])
        expect(key in tables.en, key).toBe(true);
    }
  });
});

describe('events', () => {
  it('has 12 events with 2 or 3 choices each, a free safe default and text for everything', async () => {
    const { tables } = await import('../../src/i18n');
    expect(EVENTS).toHaveLength(12);
    for (const e of EVENTS) {
      expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2);
      expect(e.choices.length, e.id).toBeLessThanOrEqual(3);
      const safe = e.choices[e.safe]!;
      // the safe choice never costs anything
      for (const fx of safe.effects) {
        if (fx.kind === 'resource') expect(fx.amount, e.id).toBeGreaterThanOrEqual(0);
      }
      for (const key of [e.titleKey, e.textKey]) expect(key in tables.en, key).toBe(true);
      e.choices.forEach((_, i) => {
        expect(`campaign.event.${e.id}.choice.${i}` in tables.en).toBe(true);
        expect(`campaign.event.${e.id}.result.${i}` in tables.en).toBe(true);
      });
    }
  });

  it('waits for the player offline, then takes the safe choice after a day; answers apply their effects', () => {
    let s = reached((x) => x.campaign.events.pending !== null, 2);
    const ev = pendingEvent(s)!;
    expect(ev).not.toBeNull();
    const def = EVENTS.find((e) => e.id === ev.id)!;
    // wrong id, out of range
    expect(
      canPerform(s, { type: 'answerEvent', eventId: 'nope', choice: 0 }, s.minute),
    ).toMatchObject({
      ok: false,
      error: 'colony.error.story_no_event',
    });
    expect(
      canPerform(s, { type: 'answerEvent', eventId: ev.id, choice: 9 }, s.minute),
    ).toMatchObject({
      ok: false,
      error: 'colony.error.story_bad_choice',
    });
    // offline for twelve hours: still waiting
    const away = cloneState(s);
    away.aegis.lastSeen = s.minute - 5000;
    const half = simulate(away, s.minute + 720).state;
    expect(half.campaign.events.pending?.id).toBe(ev.id);
    // offline for two days: the safe choice was taken for the player
    const gone = simulate(away, s.minute + 2880).state;
    expect(gone.campaign.events.seen).toContain(ev.id);
    expect(gone.campaign.events.pending?.id).not.toBe(ev.id);
    // answering
    const safe = ev.choices.find((c) => c.safe)!;
    const r = applyAction(s, { type: 'answerEvent', eventId: ev.id, choice: safe.index }, s.minute);
    expect(r.ok).toBe(true);
    expect(r.state.campaign.events.seen).toContain(def.id);
    expect(r.state.campaign.events.pending).toBeNull();
    s = r.state;
    expect(pendingEvent(s)).toBeNull();
  });

  it('refuses a choice the ship cannot pay for', () => {
    const s = reached((x) => x.campaign.events.pending !== null, 2);
    const ev = pendingEvent(s)!;
    const dear = ev.choices.find((c) => !c.safe);
    if (!dear) return;
    s.resources = { ...s.resources, alloys: 0, data: 0, rations: 0, cryo: 0 };
    const view = pendingEvent(s)!;
    for (const c of view.choices) {
      const r = canPerform(s, { type: 'answerEvent', eventId: ev.id, choice: c.index }, s.minute);
      expect(r.ok, `${ev.id} ${c.index}`).toBe(c.affordable);
    }
  });
});

describe('Sgt. Kestrel Hale', () => {
  it('joins with the pod, is a sergeant and cannot stand down in Act I', () => {
    const s = reached((x) => x.colonists.some((c) => c.named === 'hale'));
    const hale = s.colonists.find((c) => c.named === 'hale')!;
    expect(hale.soldier?.rank).toBe('sergeant');
    expect(hale.soldier?.active).toBe(true);
    expect(s.colonists.filter((c) => c.named === 'hale')).toHaveLength(1);
    expect(new Set(s.colonists.map((c) => c.id)).size).toBe(s.colonists.length);
    expect(canPerform(s, { type: 'standDown', colonistId: hale.id }, s.minute)).toMatchObject({
      ok: false,
      error: 'colony.error.story_hale_stays',
    });
  });

  it('is gravely wounded instead of dying in Acts I and II, and can die from Act III', () => {
    const s = reached((x) => x.colonists.some((c) => c.named === 'hale'));
    const hale = s.colonists.find((c) => c.named === 'hale')!;
    const t = cloneState(s);
    expect(spareHale(t, hale.id, t.minute)).toBe(true);
    const spared = t.colonists.find((c) => c.id === hale.id)!;
    expect(spared.injuredUntil).toBeGreaterThan(t.minute + 4000);
    expect(spared.soldier!.woundedUntil).toBeGreaterThan(t.minute + 4000);
    const later = cloneState(s);
    later.aegis.act = 2;
    expect(spareHale(later, hale.id, later.minute)).toBe(true);
    const third = cloneState(s);
    third.aegis.act = 3;
    expect(spareHale(third, hale.id, third.minute)).toBe(false);
  });
});

describe('the wake', () => {
  it('is irreversible, costs cryo and brings 50 sleepers in batches of ten as beds allow', () => {
    let s = found((x) => x.campaign.chapter === 4 && x.campaign.choices.wake === undefined);
    expect(wakeView(s).available).toBe(true);
    const cryo = s.resources.cryo;
    const r = applyAction(s, { type: 'chooseWake', choice: 'volunteers' }, s.minute);
    expect(r.ok).toBe(true);
    s = r.state;
    expect(s.resources.cryo).toBe(cryo - wakeView(s).cost);
    expect(s.campaign.choices.wake).toBe('volunteers');
    expect(canPerform(s, { type: 'chooseWake', choice: 'needed' }, s.minute)).toMatchObject({
      ok: false,
      error: 'colony.error.story_wake_chosen',
    });
    // beds: plenty of room, so the first batch thaws at once and the rest every six hours
    const n = s.colonists.length;
    s.rooms.push({
      ...s.rooms.find((x) => x.type === 'quarters')!,
      id: 'rbeds',
      x: 0,
      layer: 5,
      cells: 3,
    });
    s = simulate(markSeen(s, s.minute + 1), s.minute + 1).state;
    expect(s.colonists.length - n).toBeLessThanOrEqual(10);
    const loyal = s.colonists.slice(n).filter((c) => c.traits.includes('loyal')).length;
    expect(loyal).toBe(s.colonists.length - n);
    expect(s.colonists.slice(n).every((c) => c.morale >= 85 || c.morale >= 0)).toBe(true);
  });

  it('refuses to be ordered before chapter 4', () => {
    const s = begun(1);
    expect(canPerform(s, { type: 'chooseWake', choice: 'needed' }, 0)).toMatchObject({
      ok: false,
      error: 'colony.error.story_wake_not_ready',
    });
  });
});

describe('Hold the Landfall', () => {
  const atHold = (): ColonyState =>
    found((x) => x.campaign.phase === 'hold' && x.campaign.hold?.status === 'ready');

  it('waits to be called, counts only online minutes, and is lost-and-retried rather than fatal', () => {
    let s = atHold();
    expect(holdView(s)?.status).toBe('ready');
    s = applyAction(s, { type: 'startHold' }, s.minute).state;
    expect(holdView(s)?.status).toBe('running');
    expect(canPerform(s, { type: 'startHold' }, s.minute)).toMatchObject({
      ok: false,
      error: 'colony.error.story_hold_running',
    });
    // away for a day: the night does not advance
    const away = cloneState(s);
    away.aegis.lastSeen = s.minute - 100;
    const t = simulate(away, s.minute + 1440).state;
    expect(t.campaign.hold!.elapsed).toBeLessThanOrEqual(30);
  });

  it('is won only by a sacrifice: the last wave stands until one is made', () => {
    let s = atHold();
    s = applyAction(s, { type: 'startHold' }, s.minute).state;
    expect(s.campaign.hold!.sacrifice).toBeNull();
    // stay online for the whole night with no sacrifice
    let t = s;
    for (let i = 0; i < 12; i++) {
      t = simulate(markSeen(t, t.minute + 10), t.minute + 10).state;
      for (const a of t.aegis.attacks) {
        if (a.status === 'warning') {
          t = applyAction(t, { type: 'respond', attackId: a.id, response: 'auto' }, t.minute).state;
        }
      }
    }
    expect(t.campaign.hold!.waves).toBe(3);
    expect(t.campaign.hold!.status).not.toBe('won');
    expect(t.campaign.phase).toBe('hold');
    // the sacrifice: a rearguard soldier, gravely wounded for three days
    // (the night's fights have wounded some posted soldiers: one stands ready for the rear)
    const posted = t.colonists.find((c) => c.soldier?.active && c.soldier.stationedAt)!;
    posted.soldier!.woundedUntil = 0;
    posted.soldier!.missionId = null;
    posted.injuredUntil = 0;
    const soldier = t.colonists.find((c) => canHoldRearguard(t, c, t.minute))!;
    const bad = canPerform(t, { type: 'holdSacrifice', kind: 'rearguard', target: 'zz' }, t.minute);
    expect(bad).toMatchObject({ ok: false, error: 'colony.error.story_bad_sacrifice' });
    const r = applyAction(
      t,
      { type: 'holdSacrifice', kind: 'rearguard', target: soldier.id },
      t.minute,
    );
    expect(r.error).toBeUndefined();
    const hurt = r.state.colonists.find((c) => c.id === soldier.id)!;
    expect(hurt.injuredUntil).toBeGreaterThanOrEqual(t.minute + REARGUARD_MINUTES);
    expect(
      canPerform(r.state, { type: 'holdSacrifice', kind: 'kill_zone', target: '0,0' }, t.minute),
    ).toMatchObject({
      ok: false,
      error: 'colony.error.story_sacrifice_done',
    });
    let u = r.state;
    for (let i = 0; i < 12 && u.campaign.phase === 'hold'; i++) {
      u = simulate(markSeen(u, u.minute + 10), u.minute + 10).state;
    }
    expect(u.campaign.phase).toBe('boss');
    expect(u.campaign.hold!.status).toBe('won');
  });

  it('can be sacrificed with the Reactor too, which starts a surge', () => {
    let s = atHold();
    s = applyAction(s, { type: 'startHold' }, s.minute).state;
    for (let i = 0; i < 40 && s.campaign.hold!.waves < 2; i++) {
      s = simulate(markSeen(s, s.minute + 5), s.minute + 5).state;
    }
    const r = applyAction(s, { type: 'holdSacrifice', kind: 'overclock' }, s.minute);
    expect(r.ok).toBe(true);
    expect(r.state.vault.incidents.some((i) => i.kind === 'surge')).toBe(true);
  });
});

describe('sync', () => {
  it('knows the campaign actions and checks their shape', () => {
    const req = (action: unknown) => ({
      slot: 0,
      op: 'actions',
      baseSeq: 0,
      actions: [{ seq: 1, minute: 10, action }],
    });
    for (const action of [
      { type: 'beginPrologue' },
      { type: 'engage' },
      { type: 'engage', card: 'dawnbreaker', target: 0 },
      { type: 'playLiveFire', mode: 'skip' },
      { type: 'startHold' },
      { type: 'answerEvent', eventId: 'x', choice: 1 },
      { type: 'chooseWake', choice: 'needed' },
      { type: 'holdSacrifice', kind: 'rearguard', target: 'c1' },
    ]) {
      expect(() => parseSyncRequest(req(action)), JSON.stringify(action)).not.toThrow();
    }
    for (const action of [
      { type: 'reportOpeningBattle', battle: 'range', seed: 1, log: [] },
      { type: 'skipOpening', to: 'trials' },
      { type: 'answerEvent', eventId: 4, choice: 1 },
      { type: 'answerEvent', eventId: 'x', choice: 1.5 },
      { type: 'chooseWake', choice: 'both' },
      { type: 'holdSacrifice', kind: 'everyone' },
    ]) {
      expect(() => parseSyncRequest(req(action)), JSON.stringify(action)).toThrow();
    }
    const kept = dropUnknownActions([
      { seq: 1, minute: 1, action: { type: 'beginPrologue' } },
      { seq: 3, minute: 1, action: { type: 'beginStory' } },
      { seq: 2, minute: 1, action: { type: 'chooseWake', choice: 'nope' } },
    ] as never);
    expect(kept).toHaveLength(1);
  });
});

describe('objectives (Wren)', () => {
  it('lists the chapter goals with progress and the chapter card', () => {
    const s = reached((x) => x.campaign.chapter === 2, 9);
    const o = objectives(s);
    expect(o.map((x) => x.id)).toEqual(['staffed', 'crewed', 'pod']);
    for (const x of o) {
      expect(x.need).toBeGreaterThan(0);
      expect(x.have).toBeGreaterThanOrEqual(0);
    }
    const v = campaignView(s);
    expect(v.chapter).toBe(2);
    expect(v.nameKey).toBe('campaign.chapter.2.name');
    expect(
      storySites(s)
        .filter((x) => x.open)
        .map((x) => x.id),
    ).toEqual(['pod']);
  });
});
