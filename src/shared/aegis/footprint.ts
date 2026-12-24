/**
 * Footprint and the Aegis Alert (bible: "Footprint and the Aegis Alert", Economy: Footprint). Footprint is a pure
 * function of the state, recomputed whenever it is read. The Alert tier follows it: it rises at once and falls
 * by at most one tier every two days (stored in `aegis.tier` for that), and an act caps it (Act I: tier 2);
 * Footprint beyond the cap's range is Pressure, which adds extra counterattacks.
 */
import {
  ACT_TIER_CAP,
  FOOTPRINT_DESTROYED_FOUNDRY,
  FOOTPRINT_HELD_HEX,
  FOOTPRINT_NODE,
  FOOTPRINT_RING_RADIUS,
  FOOTPRINT_SETTLEMENT,
  FOOTPRINT_SOLDIERS_PER_POINT,
  PRESSURE_PER_EXTRA_ATTACK,
  TIER_FALL_MINUTES,
  TIER_FROM,
} from '../../data/aegis/balance';
import type { AegisState, ColonyState } from '../colony/types';
import { hexDistance, parseHexKey } from '../eden/hex';
import { edenIndex } from '../eden/rules';
import { callFootprint } from '../calls/state';

/** What Footprint is made of, for the Alert sheet ("one dial, visible from both tabs"). */
export interface FootprintBreakdown {
  settlements: number;
  heldHexes: number;
  nodes: number;
  soldiers: number;
  foundries: number;
  /** What a call let go added for a time (M4k). */
  calls: number;
  total: number;
  /** Counts behind the points: settlements, other held hexes, captured nodes, soldiers on the roster. */
  counts: { settlements: number; heldHexes: number; nodes: number; soldiers: number };
}

type FootprintInput = Pick<ColonyState, 'eden' | 'colonists' | 'aegis' | 'calls'>;

export function footprintBreakdown(s: FootprintInput): FootprintBreakdown {
  const index = edenIndex(s.eden);
  let settlements = 0;
  let heldHexes = 0;
  let nodes = 0;
  let nodePoints = 0;
  for (const st of s.eden.settlements) {
    settlements++;
    for (const key of st.held) {
      const at = parseHexKey(key);
      if (!at) continue;
      if (hexDistance(st, at) <= FOOTPRINT_RING_RADIUS) continue; // the ring is part of the settlement's points
      const feature = index.get(key)?.feature;
      if (feature !== undefined) {
        // A captured Aegis node counts instead of the held-hex points (a Ruin counts nothing).
        const points = FOOTPRINT_NODE[feature] ?? 0;
        if (points > 0) {
          nodes++;
          nodePoints += points;
        }
      } else {
        heldHexes++;
      }
    }
  }
  let soldiers = 0;
  for (const c of s.colonists) if (c.soldier?.active) soldiers++;
  const soldierPoints = Math.floor(soldiers / FOOTPRINT_SOLDIERS_PER_POINT);
  const foundries = s.aegis.foundriesDestroyed * FOOTPRINT_DESTROYED_FOUNDRY;
  const parts = {
    settlements: settlements * FOOTPRINT_SETTLEMENT,
    heldHexes: heldHexes * FOOTPRINT_HELD_HEX,
    nodes: nodePoints,
    soldiers: soldierPoints,
    foundries,
    calls: callFootprint(s),
  };
  return {
    ...parts,
    total:
      parts.settlements +
      parts.heldHexes +
      parts.nodes +
      parts.soldiers +
      parts.foundries +
      parts.calls,
    counts: { settlements, heldHexes, nodes, soldiers },
  };
}

/** Footprint: how much of a threat the player is to the Aegis. */
export function footprintOf(s: FootprintInput): number {
  return footprintBreakdown(s).total;
}

/** The Alert tier (1 to 5) a Footprint earns, before any act cap. */
export function tierForFootprint(footprint: number): number {
  let tier = 1;
  for (let i = 0; i < TIER_FROM.length; i++)
    if (footprint >= (TIER_FROM[i] as number)) tier = i + 1;
  return tier;
}

/**
 * The act the story is in (1 to 5): `aegis.act`, which the campaign (M3e) sets as the story moves on. Until it does,
 * every colony is in Act I.
 */
export function actOf(s: Pick<ColonyState, 'aegis'>): number {
  return s.aegis.act ?? 1;
}

/** The highest tier the current act allows. */
export function tierCap(s: Pick<ColonyState, 'aegis'>): number {
  return ACT_TIER_CAP[Math.min(ACT_TIER_CAP.length, Math.max(1, actOf(s))) - 1] as number;
}

/**
 * Pressure: Footprint above the top of the capped tier's range. Every `PRESSURE_PER_EXTRA_ATTACK` points adds one
 * extra counterattack a day. With the Alert at the top tier there is no range above, so none.
 */
export function pressureFor(footprint: number, cap: number): number {
  const above = TIER_FROM[cap]; // the first Footprint of the tier past the cap
  if (above === undefined) return 0;
  return Math.max(0, footprint - above + 1);
}

export const extraAttacksFor = (pressure: number): number =>
  Math.floor(pressure / PRESSURE_PER_EXTRA_ATTACK);

/**
 * The Aegis Alert tier (1 to 5): the stored tier, raised at once to what Footprint now earns (under the act's
 * cap). It only falls in the simulation (`nextTier`), one tier per two days, so reading it is always current.
 */
export function alertTierOf(s: FootprintInput & Pick<ColonyState, 'minute'>): number {
  const cap = tierCap(s);
  return Math.min(cap, Math.max(s.aegis.tier, Math.min(cap, tierForFootprint(footprintOf(s)))));
}

/** Pressure and its extra attacks a day, for the Alert sheet. */
export function pressureOf(s: FootprintInput & Pick<ColonyState, 'minute'>): number {
  return pressureFor(footprintOf(s), tierCap(s));
}

/**
 * The tier for this minute with the slow fall, given the Footprint: rises at once, otherwise drops by one tier
 * when `TIER_FALL_MINUTES` have passed since the last change. The caller stores the result.
 */
export function nextTier(
  s: Pick<ColonyState, 'aegis' | 'minute'>,
  footprint: number,
  now: number,
): number {
  const a: AegisState = s.aegis;
  const cap = tierCap(s);
  const target = Math.min(cap, tierForFootprint(footprint));
  if (target >= a.tier) return target;
  if (now - a.tierChangedAt >= TIER_FALL_MINUTES) return a.tier - 1;
  return Math.min(cap, a.tier);
}
