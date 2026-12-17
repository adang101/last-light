/**
 * Officer trust (M4a; bible: "Progression, research and endings"). Five meters from 0 to 100, starting at 50: Wren,
 * Okafor-Reyes, Takeda, Moreau and Hale. They move with the commander's choices (see `data/campaign/trust.ts`), and
 * their thresholds switch the officers' bonuses on (High, 70 or more) and off (Low, 30 or less), slow the officer's
 * tree (Low) and silence their briefing (10 or less). Pure reads, plus `moveTrust`, which changes the state it is given.
 */
import {
  HALE_WILL,
  LOW_TRUST_RESEARCH_FACTOR,
  MOREAU_COST_CUT,
  OFFICERS,
  OFFICER_TREE,
  OKAFOR_AIM,
  OKAFOR_AUTO_POINTS,
  TAKEDA_MEDBAY_SPEED,
  TRUST_HIGH,
  TRUST_LOW,
  TRUST_MAX,
  TRUST_MIN,
  TRUST_SILENT,
  TRUST_START,
  WREN_AUTO_RESPONDERS,
  WREN_BRIDGE_CAP,
} from '../../data/campaign/trust';
import type { Officer } from '../../data/campaign/trust';
import type { TreeId } from '../../data/research/nodes';
import type { ColonyEvent, ColonyState, TrustReason } from '../colony/types';

type Trusting = { campaign: Pick<ColonyState['campaign'], 'trust'> };

/** A fresh meter for every officer. */
export function newTrust(): Record<string, number> {
  return Object.fromEntries(OFFICERS.map((o) => [o, TRUST_START]));
}

export const clampTrust = (n: number): number => Math.max(TRUST_MIN, Math.min(TRUST_MAX, n));

/** An officer's trust, 0 to 100 (a meter that was never moved reads 50). */
export function trustOf(s: Trusting, who: Officer): number {
  const v = s.campaign.trust[who];
  return typeof v === 'number' && Number.isFinite(v) ? clampTrust(v) : TRUST_START;
}

export type TrustLevel = 'low' | 'normal' | 'high';

export function trustLevel(value: number): TrustLevel {
  return value >= TRUST_HIGH ? 'high' : value <= TRUST_LOW ? 'low' : 'normal';
}

export const isHigh = (s: Trusting, who: Officer): boolean => trustOf(s, who) >= TRUST_HIGH;
export const isLow = (s: Trusting, who: Officer): boolean => trustOf(s, who) <= TRUST_LOW;
/** At 10 or less an officer gives no briefing. */
export const briefs = (s: Trusting, who: Officer): boolean => trustOf(s, who) > TRUST_SILENT;

/**
 * Move an officer's trust by `delta` (kept between 0 and 100). Pushes a `trust_changed` event when the value moved.
 * Returns the change actually made.
 */
export function moveTrust(
  s: ColonyState,
  who: Officer,
  delta: number,
  why: TrustReason,
  now: number,
  events?: ColonyEvent[],
): number {
  const from = trustOf(s, who);
  const to = clampTrust(from + delta);
  s.campaign.trust[who] = to;
  if (to !== from) events?.push({ type: 'trust_changed', minute: now, who, from, to, why });
  return to - from;
}

/** The officer who argues for a tree. */
export function officerOfTree(tree: TreeId): Officer {
  return OFFICERS.find((o) => OFFICER_TREE[o] === tree) as Officer;
}

/** Is the officer of this tree at Low trust (their tree's research takes 50% longer)? */
export const researchSlow = (s: Trusting, tree: TreeId): boolean => isLow(s, officerOfTree(tree));
export const researchMinutes = (s: Trusting, tree: TreeId, base: number): number =>
  researchSlow(s, tree) ? Math.ceil(base * LOW_TRUST_RESEARCH_FACTOR) : base;

// ---- the bonuses -----------------------------------------------------------------------------------------------------

/** Okafor-Reyes (High): +5 aim to squads in battle. */
export const aimBonus = (s: Trusting): number => (isHigh(s, 'okafor') ? OKAFOR_AIM : 0);
/** Okafor-Reyes (High): +2 points of success on Auto. */
export const autoPoints = (s: Trusting): number => (isHigh(s, 'okafor') ? OKAFOR_AUTO_POINTS : 0);
/** Takeda (High): the Medbay heals 25% faster (on top of the tier's bonus). */
export const medbaySpeed = (s: Trusting): number => (isHigh(s, 'takeda') ? TAKEDA_MEDBAY_SPEED : 0);
/** Moreau (High): crafting and repairs cost 15% less. */
export const craftCostFactor = (s: Trusting): number =>
  isHigh(s, 'moreau') ? 1 - MOREAU_COST_CUT : 1;
/** Wren (High): the Bridge sends 3 crew to each incident while the player is away, instead of 2. */
export const bridgeResponders = (s: Trusting, base: number): number =>
  isHigh(s, 'wren') ? Math.max(base, WREN_AUTO_RESPONDERS) : base;
/** Wren (High): the Bridge bonus caps at 40% instead of 30%. */
export const bridgeCap = (s: Trusting, base: number): number =>
  isHigh(s, 'wren') ? Math.max(base, WREN_BRIDGE_CAP) : base;
/** Hale (High): +10 Will to any squad she is in. */
export const haleWill = (s: Trusting): number => (isHigh(s, 'hale') ? HALE_WILL : 0);

export interface TrustView {
  officer: Officer;
  tree: TreeId | null;
  value: number;
  level: TrustLevel;
  /** The officer's bonus is on (High). */
  bonusOn: boolean;
  /** Their tree takes 50% longer (Low). */
  slow: boolean;
  /** They give no briefing (10 or less). */
  silent: boolean;
  /** `research.officer.<id>.name`, `.bonus` and `.low`. */
  nameKey: string;
  bonusKey: string;
  lowKey: string;
}

/** The trust strip: every officer, their meter and what it does now. */
export function trustView(s: Trusting): TrustView[] {
  return OFFICERS.map((officer) => {
    const value = trustOf(s, officer);
    const level = trustLevel(value);
    const tree = OFFICER_TREE[officer];
    return {
      officer,
      tree,
      value,
      level,
      bonusOn: level === 'high',
      slow: level === 'low' && tree !== null,
      silent: value <= TRUST_SILENT,
      nameKey: `research.officer.${officer}.name`,
      bonusKey: `research.officer.${officer}.bonus`,
      lowKey: `research.officer.${officer}.low`,
    };
  });
}
