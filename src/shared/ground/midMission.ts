/**
 * Mid-mission events (M4e): about one auto mission in three sends the player a decision while the squad is out. The
 * card shows when the event comes due (5 minutes earlier with a Comms Array); the player has `EVENT_WINDOW_MINUTES`
 * (doubled with relaxed timers) and an unanswered event takes the leader's safe choice. With timers switched off, or
 * when the event comes due while the player is away, the leader takes it at once.
 * Every transition depends on the state and the minute only, so any split of time gives the same result.
 */
import {
  COMMS_EVENT_LEAD_MINUTES,
  EVENT_ONE_IN,
  EVENT_WINDOW_MINUTES,
  EVENT_WINDOW_RELAXED_MINUTES,
  MID_EVENTS,
  getMidEvent,
} from '../../data/missions/events';
import type { MidEventId } from '../../data/missions/events';
import { isOnline } from '../aegis/online';
import type {
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Mission,
  MissionEvent,
} from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { battlePods } from '../missions/plan';
import { usableTier } from './rules';
import { groundWarOn } from './effects';

/** Does the mission draw an event: auto missions only (a hand-played one is the player's already), never a story one. */
export function rollEvent(
  s: ColonyState,
  m: Pick<Mission, 'id' | 'story' | 'mode' | 'modifiers' | 'arriveAt'>,
  duration: number,
  key: string = m.id,
): MissionEvent | undefined {
  if (!groundWarOn(s) || m.story !== undefined || m.mode !== 'auto' || duration < 2)
    return undefined;
  const rng = new Rng(seedFromString(`${s.seed}:event:${key}`));
  const forced = m.modifiers?.includes('ambush_site') === true;
  const drawn = rng.chance(100 / EVENT_ONE_IN);
  const kind: MidEventId = forced ? 'ambush' : (rng.pick(MID_EVENTS).id as MidEventId);
  if (!forced && !drawn) return undefined;
  return { kind, at: m.arriveAt + Math.ceil(duration / 2) };
}

/** Minutes earlier the card shows: 5 with a built, powered Comms Array. */
export const commsLead = (s: Pick<ColonyState, 'rooms'>): number =>
  usableTier(s, 'comms_array') > 0 ? COMMS_EVENT_LEAD_MINUTES : 0;

/** The minutes the window stays open for the player's answer. */
export const eventWindow = (s: Pick<ColonyState, 'ground'>): number =>
  s.ground.relaxed === 'doubled' ? EVENT_WINDOW_RELAXED_MINUTES : EVENT_WINDOW_MINUTES;

/** The minute the card is shown (or was): when the event comes due, less the Comms Array's lead, never before the landing. */
export const eventShowAt = (s: Pick<ColonyState, 'rooms'>, m: Mission): number =>
  m.event ? Math.max(m.arriveAt, m.event.at - commsLead(s)) : Infinity;

/** Is an event card open on this mission (shown, not settled)? */
export const eventOpen = (m: Mission): boolean =>
  m.status !== 'returning' &&
  m.event !== undefined &&
  m.event.shownAt !== undefined &&
  m.event.done === undefined;

/** Settle the event with a choice (an index, or `command`). */
export function settleEvent(
  s: ColonyState,
  m: Mission,
  choice: number | 'command',
  how: 'answered' | 'default' | 'offline' | 'relaxed',
  now: number,
  events: ColonyEvent[],
): void {
  const ev = m.event as MissionEvent;
  ev.done = { choice, how, at: now };
  events.push({ type: 'mid_event_done', minute: now, missionId: m.id, kind: ev.kind, choice, how });
  if (choice === 'command') {
    // Take Command: the squad stops working and is in contact; the player fights it by hand.
    m.mode = 'manual';
    m.status = 'awaiting_battle';
    m.contactAt = now;
    m.completeAt = null;
    m.garrisonSize = battlePods(s, m).reduce((n, pod) => n + pod.length, 0);
    events.push({ type: 'mission_contact', minute: now, missionId: m.id });
    return;
  }
  const picked = getMidEvent(ev.kind)?.choices[choice];
  if (picked && m.completeAt !== null) m.completeAt += picked.minutes;
}

/** The leader's judgment for an event: its safe choice, never `command`. */
export const safeChoice = (ev: MissionEvent): number => getMidEvent(ev.kind)?.safe ?? 0;

/** One minute of an auto mission's event (called for a working mission before its completion check). */
export function stepEvent(s: ColonyState, m: Mission, now: number, events: ColonyEvent[]): void {
  const ev = m.event;
  if (!ev || ev.done || m.status !== 'working') return;
  const online = isOnline(s.aegis, now);
  if (ev.shownAt === undefined) {
    if (now < eventShowAt(s, m)) return;
    if (!online) return settleEvent(s, m, safeChoice(ev), 'offline', now, events);
    // Timed events switched off (accessibility): the leader decides at once.
    if (s.ground.relaxed === 'off') {
      return settleEvent(s, m, safeChoice(ev), 'relaxed', now, events);
    }
    ev.shownAt = now;
    events.push({
      type: 'mid_event',
      minute: now,
      missionId: m.id,
      kind: ev.kind,
      closesAt: now + eventWindow(s),
    });
    return;
  }
  if (!online) return settleEvent(s, m, safeChoice(ev), 'offline', now, events);
  if (s.ground.relaxed === 'off') {
    return settleEvent(s, m, safeChoice(ev), 'relaxed', now, events);
  }
  const over = now >= ev.shownAt + eventWindow(s);
  if (over || (m.completeAt !== null && now >= m.completeAt)) {
    settleEvent(s, m, safeChoice(ev), 'default', now, events);
  }
}

/** Why an answer is refused, or null. */
export function answerError(m: Mission | undefined, choice: unknown): ColonyErrorKey | null {
  if (!m || !m.event || !eventOpen(m) || m.status !== 'working') return 'colony.error.event_none';
  if (choice === 'command') return m.completeAt === null ? 'colony.error.event_no_command' : null;
  const n = getMidEvent(m.event.kind)?.choices.length ?? 0;
  if (typeof choice !== 'number' || !Number.isInteger(choice) || choice < 0 || choice >= n) {
    return 'colony.error.event_bad_choice';
  }
  return null;
}
