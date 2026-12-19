/**
 * Research balance (bible: "Research tree" costs, and the M4 numbers). The research rules read every number from here.
 * Minutes are whole server minutes.
 */
import type { NodeTier, TreeId } from './nodes';

export interface TierCost {
  data: number;
  /** Precursor salvage a node of the Precursor Engineering tree adds (tier 3 nodes cost `salvage` in every tree instead). */
  precursorSalvage: number;
  /** Salvage every tree pays at this tier (tier 3: 100). */
  salvage: number;
  minutes: number;
}

export const TIER_COST: Readonly<Record<NodeTier, TierCost>> = {
  1: { data: 50, precursorSalvage: 10, salvage: 0, minutes: 30 },
  2: { data: 200, precursorSalvage: 40, salvage: 0, minutes: 3 * 60 },
  3: { data: 600, precursorSalvage: 0, salvage: 100, minutes: 10 * 60 },
};

/** The queue holds this many waiting nodes. A running node is not in the queue. */
export const QUEUE_LENGTH = 3;
/** Nodes that can run at once: one, and a second with a tier 3 Lab. */
export const BASE_RESEARCH_SLOTS = 1;
export const LAB_RESEARCH_SLOTS = 2;
/** The Lab tier that adds the second queue. */
export const LAB_SECOND_QUEUE_TIER = 3;

/** The act each tier opens in: tier 1 with research (chapter 3), tier 2 with Act II, tier 3 with Act III (M5). */
export const TIER_ACT: Readonly<Record<NodeTier, number>> = { 1: 1, 2: 2, 3: 3 };

/** A breakthrough (every Precursor Engineering node): the Detection it adds from Act II, none in Act I. */
export const BREAKTHROUGH_TREE: TreeId = 'precursor';
export const BREAKTHROUGH_DETECTION = 2;
export const BREAKTHROUGH_FROM_ACT = 2;

/** Tier 3 rooms without a named node need this many finished tier 2 nodes. */
export const TIER3_ROOM_TIER2_NODES = 2;

/** Effects of the live nodes. */
export const HYDROPONICS_II_RATIONS = 1.1; // rations +10% aboard (Hydroponics) and on Eden (every settlement)
export const FIELD_HOSPITAL_SPEED = 0.25; // healing 25% faster
export const MORALE_PROGRAMS_FACTOR = 1.5; // Mess Hall and Rec Deck morale effects +50%
export const FORTRESS_GARRISON_FACTOR = 1.5; // Walls and crewed Turret Nests +50% garrison
export const FRONTIER_TIME_FACTOR = 0.5; // improvements on new land build 50% faster...
export const FRONTIER_COST_FACTOR = 0.75; // ...and cost 25% less
export const DAMAGE_CONTROL_FACTOR = 0.5; // repairs cost half and take half the time
/** Decks (underground layers) this far down and below need Deck Restoration while the story runs. */
export const DECK_RESTORATION_FROM_LAYER = 4;
/** Engineers capture Aegis nodes in this many turns, by Node Hacking (M4b uses it). */
export const HACK_TURNS = 2;
export const HACK_TURNS_NODE_HACKING = 1;
