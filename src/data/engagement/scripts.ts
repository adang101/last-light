import type {
  EngagementCard,
  EngagementId,
  IncidentKind,
  RoomTypeId,
} from '../../shared/colony/types';

/**
 * The prologue's three ship engagements as data (bible: "Ship engagements (the prologue only)"). The rules in
 * `shared/engagement` read every number from here. An engagement is a script of exchanges: the cards it allows, its
 * contacts and their hull pips, and what each volley strikes.
 */

/** The Dawnbreaker: charge steps an exchange while the Reactor is online / while it is fully staffed; fires at `FIRES_AT`; pips per shot. */
export const DAWNBREAKER_STEP = 1;
export const DAWNBREAKER_STAFFED_STEP = 2;
export const DAWNBREAKER_FIRES_AT = 3;
export const DAWNBREAKER_DAMAGE = 2;
/** Brace: the next volley's incidents start at this share of their strength. */
export const BRACE_SHARE = 0.5;
/** The Kindling wing: its sixteen numbers, and how many wink out of the strip each exchange once it is launched. */
export const WING_SIZE = 16;
export const WING_LOSS_PER_EXCHANGE = 4;
/** The Fall: the jump drive needs this many points; an exchange gives 1, and 2 while the strained Reactor is online. */
export const JUMP_SPOOL = 4;
/** The exercise's grade (0 best): the sparring frigate's hull down in this many exchanges or fewer is an A, else a B; time up is a C. */
export const EXERCISE_FAST_EXCHANGES = 4;

/** What one strike of a volley does: the kind of incident and the room type it falls on. */
export interface StrikeDef {
  room: RoomTypeId;
  kind: IncidentKind;
}

export interface ContactDef {
  id: string;
  /** Hull pips (0: it cannot be hit and never fights the Ember). */
  hull: number;
  /** Does it fire on the Ember? */
  hostile: boolean;
}

export interface EngagementScript {
  id: EngagementId;
  /** The cards the script shows, in order (at most three). */
  cards: readonly EngagementCard[];
  contacts: readonly ContactDef[];
  /** The volley of each exchange, cycling through the list. An empty list: nothing fires. */
  volleys: readonly (readonly StrikeDef[])[];
  /** Training rounds start drill fires that burn nothing and hurt nobody. */
  drill: boolean;
  /** The most exchanges it can last (a script always ends). */
  maxExchanges: number;
}

export const EXERCISE: EngagementScript = {
  id: 'exercise',
  cards: ['dawnbreaker', 'brace'],
  contacts: [{ id: 'sparring_frigate', hull: 6, hostile: true }],
  volleys: [
    [{ room: 'hydroponics', kind: 'fire' }],
    [{ room: 'quarters', kind: 'fire' }],
    [{ room: 'reactor', kind: 'fire' }],
  ],
  drill: true,
  maxExchanges: 6,
};

export const FALL: EngagementScript = {
  id: 'fall',
  cards: ['brace'],
  contacts: [
    { id: 'harvest_fleet', hull: 0, hostile: false },
    { id: 'defense_fleet', hull: 0, hostile: false },
  ],
  // Surges strike the strained Reactor every exchange.
  volleys: [[{ room: 'reactor', kind: 'surge' }]],
  drill: false,
  maxExchanges: 4,
};

/**
 * The ambush is fixed: whatever the player does, the wing is launched (by the card, or by the script at
 * `AMBUSH_FORCE_AT`), the Dawnbreaker fires once, the wing breaks, and then the three lances strike.
 */
export const AMBUSH: EngagementScript = {
  id: 'ambush',
  cards: ['dawnbreaker', 'brace', 'kindlings'],
  contacts: [
    { id: 'vigil', hull: 8, hostile: true },
    { id: 'swarm', hull: 4, hostile: true },
  ],
  volleys: [
    [
      { room: 'command_bunker', kind: 'breach' },
      { room: 'quarters', kind: 'fire' },
    ],
    [
      { room: 'hydroponics', kind: 'fire' },
      { room: 'reactor', kind: 'surge' },
    ],
  ],
  drill: false,
  maxExchanges: 8,
};
/** The exchange at which the ambush plays the Launch Kindlings and Dawnbreaker beats itself if the player has not. */
export const AMBUSH_FORCE_AT = 3;

export const SCRIPTS: Readonly<Record<EngagementId, EngagementScript>> = {
  exercise: EXERCISE,
  fall: FALL,
  ambush: AMBUSH,
};
