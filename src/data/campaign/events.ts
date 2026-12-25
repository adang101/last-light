import type { ResourceId, RoomTypeId } from '../../shared/colony/types';
import type { Officer } from './trust';
import { ACT_TWO_EVENTS, COURIER_EVENT } from './actTwo';

export type { Officer };

/**
 * The twelve Act I events (bible: "Engagement systems": short events with a choice). Each has two or three choices
 * with a mechanical effect; one of them (`safe`) costs nothing and is what the story takes for the player if the
 * event is left unanswered for a day, so being away never punishes. Text: `campaign.event.<id>.title`, `.text`,
 * `.choice.<i>` and `.result.<i>`.
 */

export type EventEffect =
  /** Add (or take) stock; a cost the ship cannot pay makes the choice unavailable. */
  | { kind: 'resource'; resource: ResourceId; amount: number }
  /** Every colonist's morale, up or down (kept between 0 and 100). */
  | { kind: 'morale'; amount: number }
  /** XP for every soldier on the roster. */
  | { kind: 'xp'; amount: number }
  /** New colonists wake aboard (survivors, defectors). */
  | { kind: 'colonists'; count: number }
  /** Reveal this many fogged hexes next to the revealed map, nearest the landing first. */
  | { kind: 'reveal'; count: number }
  /** Trust with Wren or an officer, in points of the event data: each moves the meter by `TRUST_PER_EVENT_POINT` (5). */
  | { kind: 'trust'; who: Officer; amount: number }
  | { kind: 'flag'; id: string }
  /** The ship's injured are well at once. */
  | { kind: 'heal' };

export interface EventChoice {
  effects: readonly EventEffect[];
}

/** A held sensor dampener, a trained Cinder, Sgt. Hale aboard, a farm in Silverrun, people living on Eden. */
export type EventNeed = 'dampener' | 'cinder' | 'hale' | 'basin_farm' | 'settlers';

export interface EventDef {
  id: string;
  /** The first chapter it can appear in. */
  minChapter: number;
  /** The act it belongs to (absent: Act I). */
  act?: number;
  /** It waits for the player: nothing is chosen for them after a day. */
  waits?: boolean;
  /** A story flag it needs (the Hale event). */
  requires?: string;
  /** A room that must stand (finished, not Wrecked) for the event to make sense. */
  needsRoom?: RoomTypeId;
  /** Other things the colony must have for the event to make sense. */
  needs?: readonly EventNeed[];
  titleKey: string;
  textKey: string;
  choices: readonly EventChoice[];
  /** The choice taken for the player when the event waits a day. It has no cost. */
  safe: number;
}

const e = (
  id: string,
  minChapter: number,
  safe: number,
  choices: readonly (readonly EventEffect[])[],
  requires?: string,
): EventDef => ({
  id,
  minChapter,
  titleKey: `campaign.event.${id}.title`,
  textKey: `campaign.event.${id}.text`,
  choices: choices.map((effects) => ({ effects })),
  safe,
  ...(requires ? { requires } : {}),
});

const res = (resource: ResourceId, amount: number): EventEffect => ({
  kind: 'resource',
  resource,
  amount,
});
const trust = (who: Officer, amount: number): EventEffect => ({ kind: 'trust', who, amount });

export const EVENTS: readonly EventDef[] = [
  // A pulse in the canyon: share it, keep it quiet, or have it traced.
  e('wren_static', 1, 1, [
    [res('data', 20), trust('wren', 1)],
    [trust('wren', 1)],
    [res('alloys', -20), { kind: 'reveal', count: 2 }],
  ]),
  // Moreau's still: a drink for the crew, or the parts for the reactor.
  e('moreau_still', 1, 1, [
    [{ kind: 'morale', amount: 8 }, trust('moreau', 1)],
    [trust('okafor', 1)],
  ]),
  // Takeda asks for a day to sample the ash.
  e('takeda_ash', 1, 1, [
    [res('data', -20), { kind: 'reveal', count: 1 }, trust('takeda', 1)],
    [trust('okafor', 1)],
  ]),
  // A muster drill, or a rest.
  e('okafor_drill', 1, 1, [
    [{ kind: 'xp', amount: 15 }, { kind: 'morale', amount: -4 }, trust('okafor', 1)],
    [{ kind: 'morale', amount: 3 }],
  ]),
  // Mould in the hydroponics trays.
  {
    ...e('hydro_blight', 1, 2, [
      [res('rations', -40), { kind: 'morale', amount: 2 }],
      [res('alloys', -30), trust('takeda', 1)],
      [{ kind: 'flag', id: 'blight_waited' }],
    ]),
    needsRoom: 'hydroponics',
  },
  // A sealed ration crate in the lower deck.
  e('ration_crate', 1, 1, [
    [res('rations', 60)],
    [{ kind: 'morale', amount: 6 }, trust('wren', 1)],
  ]),
  // The night watch tells the story of the jump.
  e('night_watch', 1, 1, [[{ kind: 'morale', amount: 6 }], [trust('wren', 1)]]),
  // A downed mote in the canyon, still warm.
  e('mote_wreck', 2, 1, [
    [res('alloys', 40), res('data', 10)],
    [res('data', 25), trust('moreau', 1)],
    [{ kind: 'flag', id: 'mote_left' }],
  ]),
  // A cradle alarm in the cryo bay.
  e('cradle_fault', 2, 1, [[res('cryo', -3), trust('takeda', 1)], [trust('wren', 1)]]),
  // A faint beacon: somebody else came down in the dark.
  e('faint_beacon', 2, 1, [
    [res('alloys', -30), { kind: 'colonists', count: 1 }],
    [{ kind: 'reveal', count: 1 }],
  ]),
  // Ash rain over the canyon.
  e('ash_rain', 3, 0, [[{ kind: 'morale', amount: 4 }], [res('alloys', -20), { kind: 'heal' }]]),
  // Hale's dog tags (she has to be aboard first).
  e(
    'hale_tags',
    2,
    1,
    [[{ kind: 'flag', id: 'hale_asked' }, trust('hale', 2)], [trust('hale', 1)]],
    'hale_joined',
  ),
];

export const EVENT_IDS: readonly string[] = EVENTS.map((x) => x.id);
/** An event of either act (the courier case among them). */
export const getEvent = (id: string): EventDef | undefined =>
  EVENTS.find((x) => x.id === id) ??
  ACT_TWO_EVENTS.find((x) => x.id === id) ??
  (id === COURIER_EVENT.id ? COURIER_EVENT : undefined);
