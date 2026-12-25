/** The plot strip's read model (M4j): contacts with their hull pips and intent markers, the cards and the gun's charge. */
import { DAWNBREAKER_FIRES_AT, SCRIPTS, WING_SIZE } from '../../data/engagement/scripts';
import type { ColonyState, EngagementCard, EngagementId } from '../colony/types';
import { nextVolleyRooms, playableCards } from './engagement';

export interface ContactView {
  id: string;
  hull: number;
  maxHull: number;
  hostile: boolean;
}

export interface EngagementView {
  id: EngagementId;
  exchange: number;
  maxExchanges: number;
  contacts: ContactView[];
  /** The rooms the next volley will strike (the intent markers and the cutaway's red brackets). */
  intent: string[];
  /** The cards the script shows, and the ones that can be played now. */
  cards: EngagementCard[];
  playable: EngagementCard[];
  charge: number;
  chargeNeeded: number;
  brace: boolean;
  /** The Kindlings have been launched (the wing may have broken since). */
  launched: boolean;
  /** The Kindling wing's numbers still flying (0 until launched). */
  wing: number;
  wingSize: number;
  /** The Fall's jump drive: spool points out of those needed. */
  spool: number;
  /** The last volley has struck: the crew choose the room to hold. */
  last: boolean;
}

/** The engagement the prologue is in, or null (the rooms trial, live fire, or no prologue). */
export function engagementView(s: ColonyState): EngagementView | null {
  const op = s.campaign.opening;
  const e = op?.engagement;
  if (!op || !e) return null;
  const script = SCRIPTS[e.id];
  return {
    id: e.id,
    exchange: e.exchange,
    maxExchanges: script.maxExchanges,
    contacts: script.contacts.map((c, i) => ({
      id: c.id,
      hull: e.hull[i] ?? 0,
      maxHull: c.hull,
      hostile: c.hostile,
    })),
    intent: nextVolleyRooms(s, e),
    cards: [...script.cards],
    playable: playableCards(e),
    charge: e.charge,
    chargeNeeded: DAWNBREAKER_FIRES_AT,
    brace: e.brace,
    launched: e.launched,
    wing: e.wing,
    wingSize: WING_SIZE,
    spool: e.spool,
    last: e.last,
  };
}
