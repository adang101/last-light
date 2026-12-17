import type { ClassId } from '../shared/types';
import { branchIdsOf } from './classes';

/**
 * Soldier abilities (bible: "Military structure, classes and customization", M4 numbers: Soldiers). Every soldier learns
 * one at each rank: the class's ability at Recruit, a pick of two at Private, the class aura at Corporal, a branch (and
 * its ability) at Sergeant and one of three command abilities at Lieutenant. Text: `ability.<id>.name` and `.desc`.
 */

/** Where in a soldier's career an ability is learned. */
export type AbilitySlot = 'recruit' | 'private' | 'corporal' | 'branch' | 'command';

/** How it is used: `active` abilities are battle actions, `passive` ones always apply, `aura` ones buff allies nearby. */
export type AbilityKind = 'active' | 'passive' | 'aura';

export type AbilityTarget = 'enemy' | 'ally' | 'tile' | 'self' | 'cone' | 'squad';

export interface AbilityDef {
  id: string;
  /** The class that learns it, or `command` for the Lieutenant's three. */
  classId: ClassId | 'command';
  slot: AbilitySlot;
  /** The branch that grants it (slot `branch`). */
  branchId?: string;
  kind: AbilityKind;
  /** AP spent to use it (active abilities). */
  ap: number;
  /** Turns before it can be used again (0: none). A cooldown of 3 means "once in 3 turns". */
  cooldown: number;
  /** Uses per battle (absent: not limited that way). */
  perBattle?: number;
  /** Ammo spent. */
  ammo?: number;
  target?: AbilityTarget;
  /** Tiles: the reach of a targeted ability, or the radius of an aura. */
  range?: number;
  nameKey: string;
  descKey: string;
}

const ab = (
  id: string,
  classId: AbilityDef['classId'],
  slot: AbilitySlot,
  kind: AbilityKind,
  more: Partial<Omit<AbilityDef, 'id' | 'classId' | 'slot' | 'kind' | 'nameKey' | 'descKey'>> = {},
): AbilityDef => ({
  id,
  classId,
  slot,
  kind,
  ap: 0,
  cooldown: 0,
  ...more,
  nameKey: `ability.${id}.name`,
  descKey: `ability.${id}.desc`,
});

export const ABILITIES: readonly AbilityDef[] = [
  // Rifleman
  ab('suppress', 'rifleman', 'recruit', 'active', { ap: 1, ammo: 2, target: 'enemy' }),
  ab('run_and_gun', 'rifleman', 'private', 'active', { ap: 2, cooldown: 3, target: 'enemy' }),
  ab('hail_of_bullets', 'rifleman', 'private', 'active', {
    ap: 1,
    ammo: 3,
    cooldown: 3,
    target: 'enemy',
  }),
  ab('steady', 'rifleman', 'corporal', 'aura', { range: 4 }),
  ab('covering_advance', 'rifleman', 'branch', 'active', {
    branchId: 'fireteam_lead',
    ap: 1,
    cooldown: 3,
    target: 'squad',
    range: 4,
  }),
  ab('breacher_drill', 'rifleman', 'branch', 'passive', { branchId: 'breacher' }),
  // Marksman
  ab('steady_aim', 'marksman', 'recruit', 'active', { ap: 1, target: 'self' }),
  ab('deadeye', 'marksman', 'private', 'active', { ap: 1, target: 'enemy' }),
  ab('spotters_eye', 'marksman', 'private', 'active', { ap: 1, target: 'enemy' }),
  ab('spotter', 'marksman', 'corporal', 'aura', { range: 6 }),
  ab('kill_zone', 'marksman', 'branch', 'active', {
    branchId: 'warden',
    ap: 1,
    cooldown: 3,
    target: 'self',
  }),
  ab('reaper_rush', 'marksman', 'branch', 'passive', { branchId: 'reaper' }),
  // Heavy
  ab('suppressing_cone', 'heavy', 'recruit', 'active', {
    ap: 1,
    ammo: 2,
    target: 'cone',
    range: 3,
  }),
  ab('shredder', 'heavy', 'private', 'passive'),
  ab('hold_the_line', 'heavy', 'private', 'passive'),
  ab('anchor', 'heavy', 'corporal', 'aura', { range: 2 }),
  ab('shield_dome', 'heavy', 'branch', 'active', {
    branchId: 'bastion',
    ap: 1,
    perBattle: 1,
    target: 'tile',
  }),
  ab('hammer_drill', 'heavy', 'branch', 'passive', { branchId: 'demolisher' }),
  // Engineer
  ab('hack', 'engineer', 'recruit', 'passive'),
  ab('field_turret', 'engineer', 'private', 'active', { ap: 1, perBattle: 1, target: 'tile' }),
  ab('repair_cover', 'engineer', 'private', 'active', { ap: 1, target: 'tile' }),
  ab('tinker', 'engineer', 'corporal', 'aura', { range: 4 }),
  ab('fabricate_turrets', 'engineer', 'branch', 'active', {
    branchId: 'fabricator',
    ap: 1,
    perBattle: 2,
    target: 'tile',
  }),
  ab('shield_break', 'engineer', 'branch', 'active', {
    branchId: 'saboteur',
    ap: 1,
    cooldown: 2,
    target: 'enemy',
    range: 6,
  }),
  // Medic
  ab('field_triage', 'medic', 'recruit', 'passive'),
  ab('remote_revive', 'medic', 'private', 'active', { ap: 1, target: 'ally', range: 4 }),
  ab('steady_hands', 'medic', 'private', 'passive'),
  ab('field_care', 'medic', 'corporal', 'aura', { range: 4 }),
  ab('field_surgeon', 'medic', 'branch', 'passive', { branchId: 'field_surgeon' }),
  ab('stim', 'medic', 'branch', 'active', {
    branchId: 'combat_chemist',
    ap: 1,
    target: 'ally',
    range: 4,
  }),
  // Scout
  ab('scan', 'scout', 'recruit', 'active', { ap: 1, target: 'self', range: 6 }),
  ab('shadowstep', 'scout', 'private', 'active', { ap: 1, cooldown: 2, target: 'tile' }),
  ab('flanker', 'scout', 'private', 'passive'),
  ab('pathfinding', 'scout', 'corporal', 'aura', { range: 4 }),
  ab('forward_recon', 'scout', 'branch', 'passive', { branchId: 'pathfinder' }),
  ab('ghost_strike', 'scout', 'branch', 'active', {
    branchId: 'ghost',
    ap: 1,
    cooldown: 3,
    target: 'enemy',
  }),
  // The Lieutenant's command abilities: one per battle for the whole team.
  ab('rally', 'command', 'command', 'active', { ap: 1, perBattle: 1, target: 'ally' }),
  ab('coordinated_fire', 'command', 'command', 'active', {
    ap: 1,
    perBattle: 1,
    target: 'squad',
  }),
  ab('fall_back', 'command', 'command', 'active', { ap: 1, perBattle: 1, target: 'squad' }),
];

export const ABILITY_IDS: readonly string[] = ABILITIES.map((a) => a.id);

export function getAbility(id: string): AbilityDef | undefined {
  return ABILITIES.find((a) => a.id === id);
}

/** What a soldier has picked: the Private ability, the branch (at Sergeant) and the command ability (at Lieutenant). */
export interface SoldierPicks {
  private?: string;
  branch?: string;
  command?: string;
}

/** The rank level (1 Recruit .. 7 Major) each slot opens at. */
export const SLOT_RANK_LEVEL: Readonly<Record<AbilitySlot, number>> = {
  recruit: 1,
  private: 2,
  corporal: 3,
  branch: 4,
  command: 5,
};

/** The slots that need a choice from the player. */
export const PICK_SLOTS = ['private', 'branch', 'command'] as const;
export type PickSlot = (typeof PICK_SLOTS)[number];

export const COMMAND_ABILITIES: readonly string[] = ['rally', 'coordinated_fire', 'fall_back'];

/** The two Private abilities of a class. */
export const privateChoices = (classId: ClassId): string[] =>
  ABILITIES.filter((a) => a.classId === classId && a.slot === 'private').map((a) => a.id);

/** The branch ability a branch grants. */
export const branchAbility = (classId: ClassId, branchId: string): string | undefined =>
  ABILITIES.find((a) => a.classId === classId && a.slot === 'branch' && a.branchId === branchId)
    ?.id;

/**
 * Every ability a soldier of `classId` and `rank` has, in learning order. A pick not yet made falls back to the first
 * choice, so a soldier never fights without the ability their rank earned (the screens ask the player to choose).
 */
export function abilitiesOf(
  classId: ClassId,
  rankLevel: number,
  picks: SoldierPicks = {},
): string[] {
  const branchIds = branchIdsOf(classId);
  const out: string[] = [];
  for (const a of ABILITIES) {
    if (a.classId !== classId || a.slot !== 'recruit') continue;
    out.push(a.id);
  }
  if (rankLevel >= SLOT_RANK_LEVEL.private) {
    const choices = privateChoices(classId);
    const pick = picks.private && choices.includes(picks.private) ? picks.private : choices[0];
    if (pick) out.push(pick);
  }
  if (rankLevel >= SLOT_RANK_LEVEL.corporal) {
    for (const a of ABILITIES) if (a.classId === classId && a.slot === 'corporal') out.push(a.id);
  }
  if (rankLevel >= SLOT_RANK_LEVEL.branch) {
    const branch = picks.branch && branchIds.includes(picks.branch) ? picks.branch : branchIds[0];
    const id = branch ? branchAbility(classId, branch) : undefined;
    if (id) out.push(id);
  }
  if (rankLevel >= SLOT_RANK_LEVEL.command) {
    out.push(picks.command && COMMAND_ABILITIES.includes(picks.command) ? picks.command : 'rally');
  }
  return out;
}
