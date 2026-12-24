/**
 * Ranks, abilities and respec (M4b). A soldier learns one ability at each rank; the Private pick, the Sergeant branch and
 * the Lieutenant's command ability are the player's choices, kept in `SoldierRecord.picks`.
 */
import {
  ABILITIES,
  COMMAND_ABILITIES,
  SLOT_RANK_LEVEL,
  abilitiesOf,
  branchAbility,
  getAbility,
  privateChoices,
} from '../../data/abilities';
import type { PickSlot } from '../../data/abilities';
import { branchIdsOf } from '../../data/classes';
import { RANK_LEVEL, RANK_XP } from '../../data/missions/balance';
import { RESPEC_DATA_PER_LEVEL, TRAINING_MAX_RANK } from '../../data/soldiers/balance';
import type { SoldierRecord } from '../colony/types';

/** The XP of the top rank the Training Range teaches to: a soldier with this much has nothing left to learn there. */
export const TRAINING_CAP_XP = (RANK_XP.find(([id]) => id === TRAINING_MAX_RANK)?.[1] ??
  500) as number;

export const rankLevelOf = (r: Pick<SoldierRecord, 'rank'>): number => RANK_LEVEL[r.rank];

/** Every ability the soldier has now, in learning order (a pick not yet made counts as the first choice). */
export const abilitiesFor = (r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>): string[] =>
  abilitiesOf(r.classId, rankLevelOf(r), r.picks ?? {});

/** The choice a slot offers a class: ability ids for Private and command, branch ids for the branch slot. */
export function choicesFor(classId: SoldierRecord['classId'], slot: PickSlot): string[] {
  if (slot === 'private') return privateChoices(classId);
  if (slot === 'branch') return branchIdsOf(classId);
  return [...COMMAND_ABILITIES];
}

const SLOT_LEVEL: Record<PickSlot, number> = {
  private: SLOT_RANK_LEVEL.private,
  branch: SLOT_RANK_LEVEL.branch,
  command: SLOT_RANK_LEVEL.command,
};

/** Slots the soldier's rank has opened and the player has not chosen for yet (the rank-up pick the sheet asks for). */
export function pendingPicks(r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>): PickSlot[] {
  const level = rankLevelOf(r);
  return (['private', 'branch', 'command'] as const).filter(
    (slot) => level >= SLOT_LEVEL[slot] && !r.picks?.[slot],
  );
}

/** Why a pick is refused, or null: the slot's rank is not reached, the slot is taken, or the id is not on offer. */
export function pickRefusal(
  r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>,
  slot: PickSlot,
  id: string,
): 'colony.error.soldier_bad_pick' | 'colony.error.soldier_rank_low' | null {
  if (!(['private', 'branch', 'command'] as readonly string[]).includes(slot)) {
    return 'colony.error.soldier_bad_pick';
  }
  if (rankLevelOf(r) < SLOT_LEVEL[slot]) return 'colony.error.soldier_rank_low';
  if (!choicesFor(r.classId, slot).includes(id) || r.picks?.[slot]) {
    return 'colony.error.soldier_bad_pick';
  }
  return null;
}

/** Make a pick (call after `pickRefusal` says it is allowed). */
export function applyPick(r: SoldierRecord, slot: PickSlot, id: string): void {
  r.picks = { ...(r.picks ?? {}), [slot]: id };
}

/** The Data a respec costs: 50 per rank level. */
export const respecCost = (r: Pick<SoldierRecord, 'rank'>): number =>
  RESPEC_DATA_PER_LEVEL * rankLevelOf(r);

/** The branch the soldier follows (their pick, or the class's first when they have not chosen yet) at Sergeant and above. */
export function branchOf(r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>): string | null {
  if (rankLevelOf(r) < SLOT_RANK_LEVEL.branch) return null;
  const ids = branchIdsOf(r.classId);
  return r.picks?.branch && ids.includes(r.picks.branch) ? r.picks.branch : (ids[0] ?? null);
}

/** Does the soldier have this ability? */
export const hasAbility = (
  r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>,
  id: string,
): boolean => abilitiesFor(r).includes(id);

export { ABILITIES, getAbility, branchAbility };
