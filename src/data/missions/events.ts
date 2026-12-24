/**
 * Mid-mission events (bible: "Squad deployment and mission resolution"): about one auto mission in three sends a
 * decision to the player while the squad is out: an ambush on the road, a stranded civilian, an unexpected cache or a
 * Castellan waking. The player has a few minutes; if they do not answer, the squad uses its leader's judgment (the safe
 * choice), and anything that comes due while the player is away takes it at once. Take Command (always offered) hands
 * the mission to the player as a hand-played battle. Text: `event.<id>.name`, `.desc` and `event.<id>.<choice>`.
 */
export type MidEventId = 'ambush' | 'stranded' | 'cache' | 'castellan';

export interface EventChoice {
  id: string;
  /** Added to the success chance, in points. */
  chance: number;
  /** Added to the loot factor (0.15 = 15% more). */
  loot: number;
  /** Minutes added to the work. */
  minutes: number;
  /** Cryo-stock and salvage a successful mission adds. */
  cryo: number;
  salvage: number;
}

export interface MidEventDef {
  id: MidEventId;
  nameKey: string;
  descKey: string;
  choices: readonly EventChoice[];
  /** The leader's judgment: the choice taken when nobody answers. Never a gamble. */
  safe: number;
}

const choice = (id: string, c: Partial<Omit<EventChoice, 'id'>> = {}): EventChoice => ({
  id,
  chance: 0,
  loot: 0,
  minutes: 0,
  cryo: 0,
  salvage: 0,
  ...c,
});

const def = (id: MidEventId, safe: number, choices: readonly EventChoice[]): MidEventDef => ({
  id,
  nameKey: `event.${id}.name`,
  descKey: `event.${id}.desc`,
  choices,
  safe,
});

export const MID_EVENTS: readonly MidEventDef[] = [
  def('ambush', 0, [
    choice('dig_in', { chance: 5, minutes: 15 }),
    choice('push_on', { chance: -5, loot: 0.15 }),
    choice('circle_round', { minutes: 30, loot: -0.1 }),
  ]),
  def('stranded', 0, [
    choice('take_aboard', { cryo: 5, minutes: 10 }),
    choice('leave_beacon', { loot: 0.05 }),
  ]),
  def('cache', 0, [
    choice('strip_it', { loot: 0.2, minutes: 10 }),
    choice('check_traps', { loot: 0.35, minutes: 25, salvage: 5 }),
    choice('mark_and_move', { chance: 3 }),
  ]),
  def('castellan', 0, [
    choice('withdraw', { minutes: 30, loot: -0.25 }),
    choice('strike_now', { chance: -10, loot: 0.25 }),
    choice('go_quiet', { chance: 5, minutes: 20 }),
  ]),
];

export const getMidEvent = (id: string): MidEventDef | undefined =>
  MID_EVENTS.find((e) => e.id === id);

/** One auto mission in three draws an event. */
export const EVENT_ONE_IN = 3;
/** Minutes an unanswered event waits before the leader decides (10 with relaxed timers). */
export const EVENT_WINDOW_MINUTES = 5;
export const EVENT_WINDOW_RELAXED_MINUTES = 10;
/** A Comms Array shows the event this many minutes earlier. */
export const COMMS_EVENT_LEAD_MINUTES = 5;
