/**
 * What the M4f screens read: the regions of the board (names and the continent zoom), the Cryo Bay sheet, the Shuttle
 * Bay sheet, the road link on a settlement sheet and Restore on an ash hex. Pure read models over the state; the words
 * are string keys.
 */
import { RESTORE_COST_ALLOYS, RESTORE_MINUTES } from '../../data/eden/balance';
import { WAKE_COST_CRYO } from '../../data/eden/cryo';
import { REGIONS } from '../../data/eden/regions';
import { shuttlePeriod } from '../kindlings/pilots';
import { bankedWakes } from '../kindlings/states';
import { freeBeds } from '../campaign/people';
import type { ColonyErrorKey, ColonyState, RegionId, ResourceId, Tier } from '../colony/types';
import { wakeRefusal, wakeSize } from './cryo';
import { nextRunOf, nextRunOfSecond } from './generate';
import { hexKey } from './hex';
import { restoreRefusal } from './restore';
import { groupCap, groupOf } from './roads';
import { edenIndex, heldKeys, hexAt, settlementPops } from './rules';
import { carryCap, interceptionOdds } from './shuttle';
import type { InterceptionOdds, ShuttleNo } from './shuttle';

export interface RegionView {
  id: RegionId;
  nameKey: string;
  /** Is the region on the board at all (Act II's two join when the act begins)? */
  open: boolean;
  hexes: number;
  revealed: number;
  held: number;
  settlements: number;
  vigil: 'active' | 'silenced' | 'none';
}

export function regionsView(s: ColonyState): RegionView[] {
  const held = heldKeys(s.eden);
  const centres = new Set(s.eden.settlements.map((x) => hexKey(x.q, x.r)));
  return REGIONS.map((def) => {
    const hexes = s.eden.hexes.filter((h) => h.region === def.id);
    const keys = hexes.map((h) => hexKey(h.q, h.r));
    const vigil = s.vault.vigils.find((v) => v.region === def.id);
    return {
      id: def.id,
      nameKey: def.nameKey,
      open: hexes.length > 0,
      hexes: hexes.length,
      revealed: hexes.filter((h) => h.revealed).length,
      held: keys.filter((k) => held.has(k)).length,
      settlements: keys.filter((k) => centres.has(k)).length,
      vigil: vigil === undefined ? 'none' : vigil.active ? 'active' : 'silenced',
    };
  });
}

export interface CryoBayView {
  tier: Tier;
  /** Colonists a standard wake brings, and its price. */
  count: number;
  cost: number;
  freeBeds: number;
  /** A wake under way: how many, and minutes left. */
  thawing: { count: number; remaining: number } | null;
  /** Why the wake button is off; null when it may be pressed. */
  refusal: ColonyErrorKey | null;
  freeWakes: number;
  upgrading: number | null;
}

export function cryoBayView(s: ColonyState): CryoBayView {
  const bay = s.military.hull.cryo_bay;
  return {
    tier: bay.tier,
    count: wakeSize(s),
    cost: WAKE_COST_CRYO,
    freeBeds: Math.max(0, freeBeds(s)),
    thawing: bay.thawing ? { count: bay.thawing.count, remaining: bay.thawing.remaining } : null,
    refusal: wakeRefusal(s),
    freeWakes: bankedWakes(s.kindlings),
    upgrading: bay.upgrading?.remaining ?? null,
  };
}

export interface ShuttleView {
  no: ShuttleNo;
  destroyed: boolean;
  readyAt: number;
  /** The minute it next leaves (meaningless while destroyed). */
  nextRun: number;
  odds: InterceptionOdds;
}

export interface ShuttleBayView {
  tier: Tier;
  /** Units of each resource one run carries; null: no limit (Act I). */
  carry: number | null;
  shuttles: ShuttleView[];
  upgrading: number | null;
}

export function shuttleBayView(s: ColonyState): ShuttleBayView {
  const bay = s.military.hull.shuttle_bay;
  const carry = carryCap(s);
  const carries = s.eden.shuttle.up.length + s.eden.shuttle.down.length > 0;
  const view = (
    no: ShuttleNo,
    hull: { destroyed: boolean; readyAt: number },
    nextRun: number,
  ): ShuttleView => ({
    no,
    destroyed: hull.destroyed,
    readyAt: hull.readyAt,
    nextRun,
    odds: interceptionOdds(s, nextRun, carries, undefined, no),
  });
  const first = s.eden.shuttle;
  const shuttles = [view(1, first, nextRunOf(first, s.minute, shuttlePeriod(s)))];
  if (first.second) {
    shuttles.push(view(2, first.second, nextRunOfSecond(first.second, s.minute)));
  }
  return {
    tier: bay.tier,
    carry: Number.isFinite(carry) ? carry : null,
    shuttles,
    upgrading: bay.upgrading?.remaining ?? null,
  };
}

export interface LinkView {
  /** The settlements this one shares a stockpile with (not itself). */
  linkedTo: string[];
  /** The shared stockpile and its cap per resource. */
  stockpile: Record<ResourceId, number>;
  cap: number;
  /** People living in the group (the shuttle's Rations reserve is reckoned over them). */
  people: number;
}

export function linkView(s: ColonyState, settlementId: string): LinkView | null {
  const group = groupOf(s.eden, settlementId);
  if (group.length === 0) return null;
  const stockpile = { rations: 0, alloys: 0, data: 0, cryo: 0 };
  const pops = settlementPops(s.colonists);
  let people = 0;
  for (const st of group) {
    people += pops.get(st.id) ?? 0;
    for (const r of Object.keys(stockpile) as ResourceId[]) stockpile[r] += st.stockpile[r];
  }
  return {
    linkedTo: group.filter((x) => x.id !== settlementId).map((x) => x.id),
    stockpile,
    cap: groupCap(group),
    people,
  };
}

export interface RestoreView {
  cost: number;
  minutes: number;
  /** Minutes left of a restoration under way; null: none. */
  remaining: number | null;
  refusal: ColonyErrorKey | null;
}

/** The Restore button of a hex sheet; null for a hex that is neither ash nor being restored. */
export function restoreView(s: ColonyState, key: string): RestoreView | null {
  const h = hexAt(edenIndex(s.eden), key);
  if (!h || (h.terrain !== 'ash' && h.restoring === undefined)) return null;
  return {
    cost: RESTORE_COST_ALLOYS,
    minutes: RESTORE_MINUTES,
    remaining: h.restoring ?? null,
    refusal: restoreRefusal(s, key),
  };
}
