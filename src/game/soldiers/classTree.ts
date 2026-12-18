/**
 * The class tree of a soldier (pure): one tier per rank from Recruit to Lieutenant, what each tier gave (or waits for),
 * and the choices the player is asked to make (the Private pick, the Sergeant branch, the Lieutenant's command ability).
 * The soldier sheet and the rank-up prompt draw it; the rules are in `shared/soldiers/ranks`.
 */
import { ABILITIES, SLOT_RANK_LEVEL, branchAbility, getAbility } from '../../data/abilities';
import type { AbilityKind, AbilitySlot, PickSlot } from '../../data/abilities';
import { RANKS } from '../../data/classes';
import type { SoldierRecord } from '../../shared/colony';
import { choicesFor, pendingPicks, rankLevelOf } from '../../shared/soldiers';
import type { ClassId, RankId } from '../../shared/types';

export const TREE_SLOTS: readonly AbilitySlot[] = [
  'recruit',
  'private',
  'corporal',
  'branch',
  'command',
];

export type TierState = 'learned' | 'pending' | 'locked';

export interface TreeChoice {
  /** The id sent to `pickAbility` (an ability id, or a branch id for the branch slot). */
  id: string;
  /** The ability it grants (a branch's own ability). */
  abilityId: string;
  /** Set for branch choices. */
  branchId?: string;
  kind: AbilityKind;
}

export interface TreeTier {
  slot: AbilitySlot;
  rank: RankId;
  level: number;
  state: TierState;
  /** The ability the tier gave; null while the choice is open or the rank is not reached with a choice to make. */
  abilityId: string | null;
  branchId: string | null;
  /** Fixed tiers: the ability that waits at the rank (locked or not). Choice tiers: empty. */
  fixedAbilityId: string | null;
  /** What the player may pick here (choice slots only). */
  choices: TreeChoice[];
  /** The slot to send to `pickAbility` for a choice tier, else null. */
  pickSlot: PickSlot | null;
}

const PICK_SLOTS: readonly AbilitySlot[] = ['private', 'branch', 'command'];

const rankAt = (level: number): RankId => (RANKS[level - 1]?.id ?? 'recruit') as RankId;

/** The options a pick slot offers a class, with the ability each grants. */
export function choiceOptions(classId: ClassId, slot: PickSlot): TreeChoice[] {
  return choicesFor(classId, slot).flatMap((id): TreeChoice[] => {
    if (slot === 'branch') {
      const abilityId = branchAbility(classId, id);
      const def = abilityId ? getAbility(abilityId) : undefined;
      return abilityId && def ? [{ id, abilityId, branchId: id, kind: def.kind }] : [];
    }
    const def = getAbility(id);
    return def ? [{ id, abilityId: id, kind: def.kind }] : [];
  });
}

/** The five tiers of the class tree for a soldier's class, rank and picks. */
export function classTree(r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>): TreeTier[] {
  const level = rankLevelOf(r);
  return TREE_SLOTS.map((slot): TreeTier => {
    const need = SLOT_RANK_LEVEL[slot];
    const reached = level >= need;
    const pickSlot = (PICK_SLOTS as readonly string[]).includes(slot) ? (slot as PickSlot) : null;
    const choices = pickSlot ? choiceOptions(r.classId, pickSlot) : [];
    const base = {
      slot,
      rank: rankAt(need),
      level: need,
      choices,
      pickSlot,
    };
    if (!pickSlot) {
      const fixed = ABILITIES.find((a) => a.classId === r.classId && a.slot === slot);
      return {
        ...base,
        state: reached ? 'learned' : 'locked',
        abilityId: reached ? (fixed?.id ?? null) : null,
        branchId: null,
        fixedAbilityId: fixed?.id ?? null,
      };
    }
    const picked = r.picks?.[pickSlot];
    const choice = choices.find((c) => c.id === picked);
    if (!reached) {
      return { ...base, state: 'locked', abilityId: null, branchId: null, fixedAbilityId: null };
    }
    if (!choice) {
      return { ...base, state: 'pending', abilityId: null, branchId: null, fixedAbilityId: null };
    }
    return {
      ...base,
      state: 'learned',
      abilityId: choice.abilityId,
      branchId: choice.branchId ?? null,
      fixedAbilityId: null,
    };
  });
}

/** The first slot the soldier has to choose for, with its options, or null. */
export function nextPick(
  r: Pick<SoldierRecord, 'classId' | 'rank' | 'picks'>,
): { slot: PickSlot; choices: TreeChoice[]; more: number } | null {
  const pending = pendingPicks(r);
  const slot = pending[0];
  if (!slot) return null;
  return { slot, choices: choiceOptions(r.classId, slot), more: pending.length - 1 };
}
