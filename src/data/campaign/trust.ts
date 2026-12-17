/**
 * Officer trust (bible: "Progression, research and endings" and the M4 numbers). Each officer has a meter from 0 to
 * 100 that starts at 50. High trust gives the officer's bonus, low trust switches it off and slows their tree, and at
 * the bottom they stop briefing. Every number the trust rules read is here.
 */
import type { TreeId } from '../research/nodes';

export type Officer = 'wren' | 'okafor' | 'takeda' | 'moreau' | 'hale';
/** The order officers are listed in (the trust strip, the briefings). */
export const OFFICERS: readonly Officer[] = ['okafor', 'takeda', 'moreau', 'wren', 'hale'];
export const isOfficer = (v: unknown): v is Officer =>
  typeof v === 'string' && (OFFICERS as readonly string[]).includes(v);

/** The tree each officer argues for. Hale has none: she is a soldier, not a department head. */
export const OFFICER_TREE: Readonly<Record<Officer, TreeId | null>> = {
  okafor: 'doctrine',
  takeda: 'life',
  moreau: 'precursor',
  wren: 'signals',
  hale: null,
};

export const TRUST_MIN = 0;
export const TRUST_MAX = 100;
export const TRUST_START = 50;
/** Seventy or more is High (the bonus is on); thirty or less is Low (the bonus is off, the tree is slower); ten or less: no briefing. */
export const TRUST_HIGH = 70;
export const TRUST_LOW = 30;
export const TRUST_SILENT = 10;

/** The moves. An event choice moves trust by this much for each point the event data gives (+1 becomes +5). */
export const TRUST_PER_EVENT_POINT = 5;
/** Starting the node an officer recommended in their briefing. */
export const TRUST_ADVICE_FOLLOWED = 3;
/** Finishing a node in the officer's tree. */
export const TRUST_NODE_DONE = 1;
/** An irreversible story choice (the probe wreck, chapter 6). */
export const TRUST_STORY_CHOICE = 10;

/** A save from the M3 counters: 50 plus this much for each point of the old counter. */
export const TRUST_PER_OLD_POINT = 5;

/** The bonuses of High trust. */
export const OKAFOR_AIM = 5; // +5 aim to squads in battle
export const OKAFOR_AUTO_POINTS = 2; // +2 points of success on Auto
export const TAKEDA_MEDBAY_SPEED = 0.25; // the Medbay heals 25% faster (added to the tier's bonus)
export const MOREAU_COST_CUT = 0.15; // crafting and repairs cost 15% less
export const WREN_AUTO_RESPONDERS = 3; // the Bridge sends 3 crew to each incident offline instead of 2
export const WREN_BRIDGE_CAP = 40; // and its bonus cap rises from 30% to 40%
export const HALE_WILL = 10; // +10 Will to any squad she is in

/** A tree whose officer's trust is Low takes this many times as long to research. */
export const LOW_TRUST_RESEARCH_FACTOR = 1.5;
