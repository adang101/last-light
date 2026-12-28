import {
  CLASS_BASE,
  RANK_LEVEL,
  RANK_XP,
  STRENGTH_PER_ARMOR_MARK,
  STRENGTH_PER_RANK_LEVEL,
  STRENGTH_PER_WEAPON_MARK,
  SUPPORT_STRENGTH,
  WOUNDED_STRENGTH_FACTOR,
} from '../../data/missions/balance';
import type { RankId } from '../types';
import type { Colonist, SoldierRecord } from '../colony/types';

export const isWounded = (r: Pick<SoldierRecord, 'woundedUntil'>, minute: number): boolean =>
  r.woundedUntil > minute;

/**
 * A soldier as they stand: hurt aboard or in a fight (`injuredUntil`, the colonist's) is a wound like any other, and
 * the later of the two heals last. For reading only: where the wound is the colonist's, this is a copy.
 */
export function fighting(c: Pick<Colonist, 'soldier' | 'injuredUntil'>): SoldierRecord {
  const r = c.soldier as SoldierRecord;
  return (c.injuredUntil ?? 0) > r.woundedUntil ? { ...r, woundedUntil: c.injuredUntil! } : r;
}

/** Class base + 10 x rank level + 8 x weapon mark + 8 x armor mark; a wounded soldier counts half. */
export function soldierStrength(r: SoldierRecord, minute: number): number {
  const full =
    CLASS_BASE[r.classId] +
    STRENGTH_PER_RANK_LEVEL * RANK_LEVEL[r.rank] +
    STRENGTH_PER_WEAPON_MARK * r.weaponMark +
    STRENGTH_PER_ARMOR_MARK * r.armorMark;
  return isWounded(r, minute) ? full * WOUNDED_STRENGTH_FACTOR : full;
}

/** S: the soldiers' strength plus the support unit's. An unknown support id adds nothing. */
export function squadStrength(
  soldiers: readonly SoldierRecord[],
  supportId: string | null,
  minute: number,
): number {
  let total = supportId !== null ? (SUPPORT_STRENGTH[supportId] ?? 0) : 0;
  for (const r of soldiers) total += soldierStrength(r, minute);
  return total;
}

/** The highest rank a total XP earns (up to Captain). */
export function rankForXp(xp: number): RankId {
  let rank: RankId = 'recruit';
  for (const [id, need] of RANK_XP) if (xp >= need) rank = id;
  return rank;
}

/** Rank is never lowered by `rankForXp`: a veteran who stood down and came back keeps theirs. */
export function promotedRank(current: RankId, xp: number): RankId {
  const earned = rankForXp(xp);
  return RANK_LEVEL[earned] > RANK_LEVEL[current] ? earned : current;
}
