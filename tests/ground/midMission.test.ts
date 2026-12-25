import { describe, expect, it } from 'vitest';
import {
  COMMS_EVENT_LEAD_MINUTES,
  EVENT_WINDOW_MINUTES,
  EVENT_WINDOW_RELAXED_MINUTES,
  MID_EVENTS,
} from '../../src/data/missions/events';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { rollModifiers } from '../../src/shared/ground/effects';
import { commsLead, eventShowAt, rollEvent } from '../../src/shared/ground/midMission';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { launch, mission, stepTo, target } from '../missions/helpers';
import { nextEvent } from './forcing';
import { put, stepOnline, warColony } from './helpers';

/** A launched Auto gather that draws an event, with the squad still outbound. */
function evented(seed = 1) {
  const { s, ids } = warColony(seed);
  const hex = target(s, 2, 0, 'flats');
  nextEvent(s, 'gather', hex, true);
  const r = applyAction(s, launch('gather', hex, ids, 'auto'), s.minute);
  if (!r.ok) throw new Error(r.error);
  return { s: r.state, ids, hex };
}

const answer = (s: ReturnType<typeof evented>['s'], choice: number | 'command') =>
  applyAction(s, { type: 'answerMissionEvent', missionId: mission(s).id, choice }, s.minute);

describe('mid-mission events: the draw', () => {
  it('about one auto mission in three draws one, never a hand-played or a story mission, nor in Act I', () => {
    const { s } = warColony();
    let drawn = 0;
    let n = 0;
    for (let i = 1; i <= 900; i++) {
      const id = `m${i}`;
      const modifiers = rollModifiers(s.seed, id, 'gather');
      if (modifiers.includes('ambush_site')) continue;
      n++;
      const base = { id, story: undefined, mode: 'auto', modifiers, arriveAt: 100 } as const;
      if (rollEvent(s, base, 60)) drawn++;
      expect(rollEvent(s, { ...base, mode: 'manual' }, 60)).toBeUndefined();
      expect(rollEvent(s, { ...base, story: 'x' }, 60)).toBeUndefined();
    }
    expect(drawn / n).toBeGreaterThan(0.28);
    expect(drawn / n).toBeLessThan(0.39);
    const act1 = warColony().s;
    act1.aegis.act = 1;
    for (let i = 1; i < 100; i++) {
      const base = {
        id: `m${i}`,
        story: undefined,
        mode: 'auto',
        modifiers: [] as never[],
        arriveAt: 1,
      } as const;
      expect(rollEvent(act1, base, 60)).toBeUndefined();
    }
  });

  it('an Ambush site always draws the ambush', () => {
    const { s } = warColony();
    const base = { id: 'm1', story: undefined, mode: 'auto', arriveAt: 50 } as const;
    const e = rollEvent(s, { ...base, modifiers: ['ambush_site'] }, 60)!;
    expect(e.kind).toBe('ambush');
    expect(e.at).toBeGreaterThan(50);
  });

  it('every event has a safe choice, text and at least two ways to answer', () => {
    for (const e of MID_EVENTS) {
      expect(e.choices.length).toBeGreaterThanOrEqual(2);
      expect(e.safe).toBeGreaterThanOrEqual(0);
      expect(e.safe).toBeLessThan(e.choices.length);
      // the leader's judgment is never a gamble: it never costs chance
      expect(e.choices[e.safe]!.chance).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('mid-mission events: waiting for an answer', () => {
  it('shows a card when it comes due and the player is here; unanswered, the leader takes the safe choice after 5 minutes', () => {
    const { s } = evented();
    const m0 = mission(s);
    expect(m0.event).toBeDefined();
    const due = eventShowAt(s, m0);
    const to = stepOnline(s, due);
    const m = mission(to.state);
    expect(m.event!.shownAt).toBe(due);
    expect(to.events.some((e) => e.type === 'mid_event')).toBe(true);
    expect(m.event!.done).toBeUndefined();
    // four minutes later it is still open
    const four = stepOnline(to.state, due + EVENT_WINDOW_MINUTES - 1);
    expect(mission(four.state).event!.done).toBeUndefined();
    const five = stepOnline(four.state, due + EVENT_WINDOW_MINUTES);
    expect(mission(five.state).event!.done).toMatchObject({ how: 'default' });
    const done = five.events.find((e) => e.type === 'mid_event_done');
    expect(done).toMatchObject({ how: 'default' });
  });

  it('answering applies the choice: its minutes and its points', () => {
    const { s } = evented();
    const m0 = mission(s);
    const due = eventShowAt(s, m0);
    const shown = stepOnline(s, due).state;
    const before = mission(shown).completeAt!;
    const r = answer(shown, 1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const m = mission(r.state);
    expect(m.event!.done).toMatchObject({ choice: 1, how: 'answered' });
    const choice = MID_EVENTS.find((e) => e.id === m.event!.kind)!.choices[1]!;
    expect(m.completeAt).toBe(before + choice.minutes);
    expect(r.events.some((e) => e.type === 'mid_event_done')).toBe(true);
    // a second answer is refused: it is settled
    const again = answer(r.state, 0);
    expect(again.ok).toBe(false);
  });

  it('refuses an answer with no card, and a choice that is not there', () => {
    const { s } = evented();
    const early = answer(s, 0);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.error).toBe('colony.error.event_none');
    const shown = stepOnline(s, eventShowAt(s, mission(s))).state;
    const bad = answer(shown, 9);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toBe('colony.error.event_bad_choice');
  });

  it('relaxed timers: the window doubles, or switches off and the leader decides at once', () => {
    expect(EVENT_WINDOW_RELAXED_MINUTES).toBe(2 * EVENT_WINDOW_MINUTES);
    const { s } = evented();
    const set = applyAction(s, { type: 'setRelaxedTimers', mode: 'doubled' }, s.minute);
    if (!set.ok) throw new Error(set.error);
    const due = eventShowAt(set.state, mission(set.state));
    const shown = stepOnline(set.state, due).state;
    const mid = stepOnline(shown, due + EVENT_WINDOW_MINUTES).state;
    expect(mission(mid).event!.done).toBeUndefined(); // still open at 5 minutes
    const end = stepOnline(mid, due + EVENT_WINDOW_RELAXED_MINUTES).state;
    expect(mission(end).event!.done).toMatchObject({ how: 'default' });

    const off = applyAction(s, { type: 'setRelaxedTimers', mode: 'off' }, s.minute);
    if (!off.ok) throw new Error(off.error);
    const on = stepOnline(off.state, due);
    expect(mission(on.state).event!.done).toMatchObject({ how: 'relaxed' });
    expect(mission(on.state).event!.shownAt).toBeUndefined();
    expect(on.events.some((e) => e.type === 'mid_event')).toBe(false);
  });

  it('a Comms Array shows it 5 minutes earlier', () => {
    const { s } = evented();
    const due = eventShowAt(s, mission(s));
    const withComms = structuredClone(s);
    put(withComms, 'comms_array', 1);
    expect(eventShowAt(withComms, mission(withComms))).toBe(
      Math.max(mission(s).arriveAt, due - COMMS_EVENT_LEAD_MINUTES),
    );
    expect(COMMS_EVENT_LEAD_MINUTES).toBe(5);
    expect(eventShowAt(withComms, mission(withComms))).toBeLessThan(due);
  });
});

describe('mid-mission events: Take Command', () => {
  it('hands the auto mission to the player as a hand-played battle', () => {
    const { s } = evented();
    const shown = stepOnline(s, eventShowAt(s, mission(s))).state;
    const r = answer(shown, 'command');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const m = mission(r.state);
    expect(m.mode).toBe('manual');
    expect(m.status).toBe('awaiting_battle');
    expect(m.completeAt).toBeNull();
    expect(r.events.some((e) => e.type === 'mission_contact')).toBe(true);
    expect(missionBattleSpec(r.state, m.id)).not.toBeNull();
  });
});

describe('mid-mission events: while the player is away', () => {
  it('an event that comes due offline takes the safe default at once, with no card', () => {
    const { s } = evented();
    s.aegis.lastSeen = s.minute; // gone from the launch on
    const m0 = mission(s);
    const due = eventShowAt(s, m0);
    expect(due - s.minute).toBeGreaterThan(30); // the 30 minutes of "online" have run out by then
    const r = stepTo(s, due);
    const m = mission(r.state);
    expect(m.event!.done).toMatchObject({ how: 'offline', choice: 0, at: due });
    expect(m.event!.shownAt).toBeUndefined();
    expect(r.events.some((e) => e.type === 'mid_event')).toBe(false);
    expect(r.events.some((e) => e.type === 'mid_event_done')).toBe(true);
  });

  it('nobody dies when it is left to the default: the whole mission is split-invariant', () => {
    const { s } = evented();
    s.aegis.lastSeen = s.minute;
    const end = mission(s).completeAt! + 400;
    let stepped = structuredClone(s);
    const events = [];
    for (let m = s.minute + 1; m <= end; m++) {
      const r = simulate(stepped, m);
      stepped = r.state;
      events.push(...r.events);
    }
    const jump = simulate(structuredClone(s), end);
    expect(stepped).toEqual(jump.state);
    expect(events).toEqual(jump.events);
    expect(events.some((e) => e.type === 'mid_event_done')).toBe(true);
    expect(events.filter((e) => e.type === 'mission_resolved')).toHaveLength(1);
    const resolved = events.find((e) => e.type === 'mission_resolved');
    expect(resolved).toMatchObject({ dead: [] });
  }, 60_000);

  it('the online path is split-invariant too (the card, the window, the default)', () => {
    const { s } = evented();
    const due = eventShowAt(s, mission(s));
    s.aegis.lastSeen = due + 100; // here through the whole window, never after
    const end = due + EVENT_WINDOW_MINUTES + 3;
    let stepped = structuredClone(s);
    const events = [];
    for (let m = s.minute + 1; m <= end; m++) {
      const r = simulate(stepped, m);
      stepped = r.state;
      events.push(...r.events);
    }
    const jump = simulate(structuredClone(s), end);
    expect(stepped).toEqual(jump.state);
    expect(events).toEqual(jump.events);
    expect(events.filter((e) => e.type === 'mid_event')).toHaveLength(1);
  });
});

describe('mid-mission events: the Comms Array that counts', () => {
  it('leads by 5 minutes when it is built, powered and standing (no crew needed), else not at all', () => {
    const { s } = warColony();
    expect(commsLead(s)).toBe(0);
    const room = put(s, 'comms_array', 1);
    expect(commsLead(s)).toBe(COMMS_EVENT_LEAD_MINUTES);
    room.powered = false;
    expect(commsLead(s)).toBe(0);
    room.powered = true;
    room.down = true;
    expect(commsLead(s)).toBe(0);
  });
});
