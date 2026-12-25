import { debriefOf } from '../../src/game/battle/missionBattle';
import { battleResultFrom } from '../../src/game/battle/missionBattle';
import { afterActionModel } from '../../src/game/battle/afterAction';
import { afterAction } from '../../src/game/squads/afterAction';
/** Calls that bring people out (M4k): what a hand-played battle pays by who walked out, and what it asks first. */
import { describe, expect, it } from 'vitest';
import { ARCHETYPES, getArchetype } from '../../src/data/calls';
import type { ArchetypeId, TwistId } from '../../src/data/calls';
import { t } from '../../src/i18n';
import { chebyshev } from '../../src/shared/battle/grid';
import { LIGHT_CLEAR } from '../../src/shared/battle/twists';
import { buildMissionBattle, intelMarksOf } from '../../src/game/battle/missionBattle';
import { callCards } from '../../src/shared/calls/views';
import { cloneState } from '../../src/shared/colony/state';
import { missionBattleSpec } from '../../src/shared/missions';
import {
  callAfterLines,
  callMarks,
  callNotes,
  courierNow,
  leftByLeaving,
} from '../../src/game/battle/callBattle';
import { callPods } from '../../src/shared/calls/garrison';
import type { ColonyEvent } from '../../src/shared/colony/types';
import { fieldIds } from '../../src/shared/missions/field';
import { contact } from './fight';
import { launchCall, must, run, squad, STAGE_GEAR, stageOf, withCall } from './helpers';

const ALL = { objective: true, podCount: true, podDetail: true };
const STRONG = { rank: 'captain', weapon: 3, armor: 3 } as const;

/** Fight a people call by hand and report it: `out` survivors walked out, and whether the guest died. */
function byHand(
  archetype: ArchetypeId,
  twist: TwistId,
  survivors: number,
  o: { guestDies?: boolean } = {},
) {
  const { s, call } = withCall('done', archetype, twist);
  delete s.calls!.open[0]!.lead;
  s.calls!.open[0]!.trap = false;
  delete s.calls!.open[0]!.modifier;
  const ids = squad(s, STRONG);
  let out = must(s, launchCall(s, call, ids, { mode: 'manual' }));
  out = run(out, out.missions[0]!.arriveAt).s;
  const m = out.missions[0]!;
  out = must(out, { type: 'openBattle', missionId: m.id });
  const soldiers = fieldIds(m).map((id) => {
    const dead = o.guestDies === true && id === m.guestId;
    return { id, hp: dead ? 0 : 5, maxHp: 5, wounded: false, dead, kills: 0 };
  });
  const before = out.colonists.length;
  out = must(
    out,
    {
      type: 'reportBattle',
      missionId: m.id,
      result: { battleSeed: m.battleSeed, outcome: 'success', soldiers, survivors },
    },
    out.minute + 6,
  );
  const resolved = out.missions[0]!.result!;
  const reported = out;
  const events: ColonyEvent[] = [];
  while (out.missions.length > 0) {
    const r = run(out, out.minute + 30);
    out = r.s;
    events.push(...r.events);
  }
  const closed = events.find((e) => e.type === 'call_closed');
  if (closed?.type !== 'call_closed') throw new Error('not closed');
  return { out, call, closed, resolved, reported, came: out.colonists.length - before };
}

describe('a people call fought by hand', () => {
  it('is failed when nobody was brought out: no people, no reward, the XP kept', () => {
    for (const a of ['pod_beacon', 'cut_off_crew'] as const) {
      const twist = 'borrowed_ground';
      const none = byHand(a, twist, 0);
      const all = byHand(a, twist, getArchetype(a).survivors!);
      expect(none.closed.result).toBe('failed');
      expect(none.closed.colonists).toBe(0);
      expect(none.came).toBe(0);
      expect(none.resolved.loot).toEqual({});
      expect(none.out.calls!.gone).toBe(all.out.calls!.gone + 1);
      expect(none.resolved.xp).toEqual(all.resolved.xp);
      expect(all.closed.result).toBe('won');
      expect(all.came).toBe(all.call.pay.colonists);
    }
  }, 60_000);

  it('headlines the failure on the after-action, not the won battle', () => {
    const failed = byHand('pod_beacon', 'borrowed_ground', 0);
    const id = failed.reported.missions[0]!.id;
    const after = afterAction(failed.reported, failed.reported, { missionId: id })!;
    expect(after.tone).toBe('bad');
    expect(after.toast).toContain(t('mission.outcome.failure'));
    expect(after.rows.map((r) => r.text)).toContain(t('battle.after.call_failed'));
    const won = byHand('pod_beacon', 'borrowed_ground', 2);
    const good = afterAction(won.reported, won.reported, {
      missionId: won.reported.missions[0]!.id,
    })!;
    expect(good.tone).toBe('ok');
    expect(good.rows.map((r) => r.text)).not.toContain(t('battle.after.call_failed'));
  }, 60_000);

  it('headlines the failure on the battle result too', () => {
    const { s, call } = withCall('act1', 'pod_beacon', 'borrowed_ground');
    const sent = must(s, launchCall(s, call, squad(s, STRONG), { mode: 'manual' }));
    const at = run(sent, sent.missions[0]!.arriveAt).s;
    const b = missionBattleSpec(at, at.missions[0]!.id)!;
    const colony = must(at, { type: 'openBattle', missionId: at.missions[0]!.id });
    for (const [survivors, title, tone] of [
      [0, 'battle.after.call_failed', 'bad'],
      [2, 'battle.after.victory', 'ok'],
    ] as const) {
      const battle = buildMissionBattle(b, {});
      for (const u of battle.units) if (u.team === 'enemy') u.status = 'dead';
      battle.outcome = 'victory';
      const result = { ...battleResultFrom(battle, b, {}), survivors };
      const model = afterActionModel(debriefOf(colony, b, result, battle, {})!, 0);
      expect(model.title).toBe(t(title));
      expect(model.tone).toBe(tone);
    }
  }, 60_000);

  it('pays by the number walked out, and half of that with a guest lost', () => {
    const some = byHand('pod_beacon', 'borrowed_ground', 2);
    expect(some.closed.result).toBe('won');
    expect(some.closed.colonists).toBe(Math.round(some.call.pay.colonists! * 0.5));
    const lost = byHand('pod_beacon', 'guest', 4, { guestDies: true });
    expect(lost.closed.result).toBe('partial');
    expect(lost.closed.colonists).toBe(Math.round(lost.call.pay.colonists! * 0.5));
  }, 60_000);

  it('says nobody was brought out after the battle', () => {
    const { s, call } = withCall('done', 'pod_beacon', 'borrowed_ground');
    const sent = must(s, launchCall(s, call, squad(s, STRONG), { mode: 'manual' }));
    const id = sent.missions[0]!.id;
    const r = { outcome: 'success', auto: false, dead: [] } as const;
    const nobody = callAfterLines(sent, id, { ...r, survivors: 0 });
    const name = t(getArchetype('pod_beacon').nameKey);
    expect(nobody[0]).toBe(t('ui.calls.after.nobody', { call: name }));
    expect(nobody).toContain(t(getArchetype('pod_beacon').costKey));
    expect(callAfterLines(sent, id, { ...r, survivors: 1 })[0]).toBe(
      t('ui.calls.after.won', { call: name }),
    );
  });

  it('keeps count on the line under the header, and asks before the last soldier leaves them', () => {
    const spec = contact('pod_beacon', 'borrowed_ground');
    const state = buildMissionBattle(spec, {});
    const zone = state.pois!.find((p) => p.tag === 'extraction')!;
    const squadUnits = state.units.filter((u) => u.team === 'player');
    for (const u of squadUnits.slice(1)) u.status = 'evacuated';
    const last = squadUnits[0]!;
    last.pos = { ...zone.area[0]! };
    last.ap = 2;
    const evac = { type: 'evac', unitId: last.id } as const;
    const call = spec.call!;
    expect(callNotes(state, call, null)[0]).toBe(t('battle.call.survivors', { out: 0, of: 4 }));
    // Three still waiting across the map and one following: all four are left.
    state.survivors![0]!.status = 'following';
    expect(leftByLeaving(state, call, evac)).toBe(4);
    // One beside the zone goes out with the squad, so it does not count.
    state.survivors![0]!.pos = { ...zone.area[0]! };
    expect(leftByLeaving(state, call, evac)).toBe(3);
    for (const sv of state.survivors!) sv.status = 'out';
    expect(leftByLeaving(state, call, evac)).toBe(0);
    // Not the last soldier: nothing to ask.
    squadUnits[1]!.status = 'active';
    state.survivors![1]!.status = 'waiting';
    expect(leftByLeaving(state, call, evac)).toBe(0);
  }, 60_000);
});

describe('a false call that is bait', () => {
  it('shows the same card, pod count and intel marks as a real one', () => {
    for (const a of ['pod_beacon', 'storm_salvage', 'cut_off_crew', 'downed_drone'] as const) {
      const { s, call } = withCall('done', a, 'false_call');
      const ids = squad(s, STRONG);
      s.intel[call.hex] = s.minute;
      const seen = [false, true].map((trap) => {
        const x = cloneState(s);
        x.calls!.open[0]!.trap = trap;
        const card = callCards(x)[0]!;
        const sent = must(x, launchCall(x, call, ids, { mode: 'manual' }));
        const at = run(sent, sent.missions[0]!.arriveAt).s;
        const spec = missionBattleSpec(at, at.missions[0]!.id)!;
        const state = buildMissionBattle(spec, {});
        return { card, state, marks: intelMarksOf({ ...spec, intel: 'full', marks: ALL }, state) };
      });
      const [real, bait] = seen as [(typeof seen)[0], (typeof seen)[0]];
      expect(bait.card.garrison, a).toEqual(real.card.garrison);
      expect(bait.marks, a).toEqual(real.marks);
      // The trap is there all the same.
      expect(bait.state.pods.length, a).toBe(real.state.pods.length + 1);
      expect(bait.state.units.length, a).toBeGreaterThan(real.state.units.length);
    }
  }, 60_000);

  it('counts no second wave, on the card as on the map', () => {
    const { s, call } = withCall('done', 'supply_column', 'second_wave');
    s.intel[call.hex] = s.minute;
    const sent = must(s, launchCall(s, call, squad(s, STRONG), { mode: 'manual' }));
    const at = run(sent, sent.missions[0]!.arriveAt).s;
    const spec = missionBattleSpec(at, at.missions[0]!.id)!;
    expect(callCards(s)[0]!.garrison.podCount).toBe(buildMissionBattle(spec, {}).pods.length);
  }, 60_000);
});

const contactFrom = (a: ArchetypeId, twist: TwistId, from: number) =>
  contact(a, twist, stageOf(a), STAGE_GEAR[stageOf(a)], from);

describe('the hard light', () => {
  it('stands well clear of the post’s own pylon, on the way to it', () => {
    let checked = 0;
    for (let from = 1; checked < 8; from += 101) {
      const spec = contactFrom('listening_post', 'hard_light', from);
      const state = buildMissionBattle(spec, {});
      const light = state.pois!.find((p) => p.id === state.hardLight!.poiId)!;
      for (const p of state.pois!) {
        if (p.tag !== 'pylon' || p.id === light.id) continue;
        expect(chebyshev(p.pos, light.pos), `seed ${from}`).toBeGreaterThanOrEqual(LIGHT_CLEAR);
      }
      // The button it names is the button there is.
      expect(t('battle.call.opening.hard_light')).toContain(t('battle.action.interact'));
      checked++;
    }
  }, 60_000);
});

describe('the courier hunt', () => {
  it('has a Stalker for a courier at every tier, marked by its own id', () => {
    for (const tier of [1, 2, 3, 4]) {
      const pods = callPods({ archetype: 'courier_hunt', twist: 'borrowed_ground', tier }, false);
      expect(pods.flat(), `tier ${tier}`).toContain('stalker');
    }
    const spec = contact('courier_hunt', 'borrowed_ground');
    const state = buildMissionBattle(spec, {});
    const runner = state.units.find((u) => u.id === state.courierId)!;
    expect(runner.defId).toBe('stalker');
    expect(callMarks(state, spec.call!).get(runner.id)).toBe('courier');
    expect(courierNow(state)).toEqual({ pos: runner.pos, seen: false });
  }, 60_000);

  it('stands near enough the landing to be met within a handful of turns', () => {
    for (const from of [1, 301, 601, 901]) {
      const state = buildMissionBattle(contactFrom('courier_hunt', 'borrowed_ground', from), {});
      const start = state.units.find((u) => u.team === 'player')!.pos;
      for (const p of state.pods) {
        const lead = state.units.find((u) => u.id === (p.leaderId ?? p.unitIds[0]))!;
        // Straight distance; the bot meets them by turn 7 (it was up to 98 walking tiles).
        expect(chebyshev(start, lead.pos), `seed ${from} ${p.id}`).toBeLessThanOrEqual(40);
      }
    }
  }, 60_000);
});

describe('the standing lines', () => {
  it('keep every short objective within a phone’s header', () => {
    for (const a of ARCHETYPES) {
      if (!a.objectiveKey) continue;
      expect(t(`${a.objectiveKey}_short`).length, a.id).toBeLessThanOrEqual(20);
    }
  });

  it('say borrowed ground from the start, and what a false call was only once known', () => {
    const borrowed = contact('pod_beacon', 'borrowed_ground');
    expect(callNotes(buildMissionBattle(borrowed, {}), borrowed.call!, null)).toContain(
      t('battle.call.borrowed'),
    );
    // `contact` fights a false call as bait.
    const spec = contact('pod_beacon', 'false_call');
    const state = buildMissionBattle(spec, {});
    expect(callNotes(state, spec.call!, null)).not.toContain(t('battle.call.bait'));
    state.pods[0]!.active = true;
    expect(callNotes(state, spec.call!, null)).toContain(t('battle.call.bait'));
    const real = { ...spec.call! };
    delete real.ambush;
    expect(callNotes(state, real, null)).toContain(t('battle.call.real'));
  }, 60_000);
});
