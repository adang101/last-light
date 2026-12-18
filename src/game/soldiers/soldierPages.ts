/**
 * The pages of a soldier's sheet that M4b adds (pure): the rank-up pick, the class tree with respec and training, and
 * the loadout. Each returns rows and sheet actions; `squads/soldierSheet` puts them together with the service record.
 */
import { TRAINING_MAX_RANK, TRAINING_XP_PER_HOUR } from '../../data/soldiers/balance';
import { RANK_XP } from '../../data/missions/balance';
import { t } from '../../i18n';
import type { Colonist, ColonyState, SoldierRecord } from '../../shared/colony';
import {
  isLeader,
  isFatigued,
  isResting,
  rangeCapacity,
  respecCost,
  roomTier,
} from '../../shared/soldiers';
import type { Row } from '../colony/colonyText';
import { availability } from '../eden/sheetModel';
import type { SheetAction } from '../eden/sheetModel';
import { spanText } from '../squads/squadText';
import { abilityDesc, abilityIcon, abilityName, abilityStats } from './abilityText';
import { soldierKeys } from './art';
import { classTree, nextPick } from './classTree';
import type { TreeChoice, TreeTier } from './classTree';
import { LOADOUT_SLOTS, slotView } from './loadoutModel';

export type SoldierPage = 'record' | 'tree' | 'loadout';

const ui = (id: string, arg?: string): SheetAction['command'] => ({
  kind: 'ui',
  id,
  ...(arg !== undefined ? { arg } : {}),
});

// --- readiness lines ------------------------------------------------------------------------------------------

/** Tired, resting after a respec, a leader, training: the lines the record page adds under the status. */
export function readinessRows(rec: SoldierRecord, minute: number): Row[] {
  const rows: Row[] = [];
  if (isResting(rec, minute)) {
    rows.push({
      kind: 'warn',
      text: t('ui.soldier.resting', { time: spanText((rec.respecUntil ?? 0) - minute) }),
    });
  } else if (isFatigued(rec, minute)) {
    rows.push({
      kind: 'warn',
      text: t('ui.soldier.fatigued', { time: spanText((rec.fatigueUntil ?? 0) - minute) }),
    });
  }
  if (rec.training) rows.push({ kind: 'text', text: t('ui.soldier.training_now') });
  if (isLeader(rec)) rows.push({ kind: 'dim', text: t('ui.soldier.leader') });
  return rows;
}

// --- the rank-up pick -------------------------------------------------------------------------------------------

const choiceArt = (c: TreeChoice) =>
  c.branchId ? { key: soldierKeys.branch(c.branchId) } : { key: abilityIcon(c.abilityId) };

function choiceName(c: TreeChoice): string {
  return c.branchId ? t(`branch.${c.branchId}.name`) : abilityName(c.id);
}

/** The prompt rows and the pick buttons for the next open choice (empty when there is none). */
export function pickPrompt(
  state: ColonyState,
  colonistId: string,
  rec: SoldierRecord,
  minute: number,
): { rows: Row[]; actions: SheetAction[] } {
  const next = nextPick(rec);
  if (!next) return { rows: [], actions: [] };
  const rows: Row[] = [
    { kind: 'head', text: t(`ui.soldier.pick.${next.slot}`) },
    { kind: 'warn', text: t('ui.soldier.pick.prompt') },
  ];
  const actions: SheetAction[] = [];
  for (const c of next.choices) {
    rows.push({ kind: 'text', text: choiceName(c), art: choiceArt(c) });
    rows.push({
      kind: 'dim',
      text: c.branchId
        ? `${t(`branch.${c.branchId}.desc`)}. ${abilityName(c.abilityId)}: ${abilityDesc(c.abilityId)}`
        : `${abilityStats(c.abilityId)}. ${abilityDesc(c.abilityId)}`,
    });
    const action = {
      type: 'pickAbility',
      colonistId,
      slot: next.slot,
      id: c.id,
    } as const;
    actions.push({
      id: `pick_${next.slot}_${c.id}`,
      labelKey: 'ui.soldier.action.pick',
      vars: { name: choiceName(c) },
      primary: true,
      ...availability(state, action, minute),
      command: { kind: 'dispatch', action },
    });
  }
  if (next.more > 0) rows.push({ kind: 'dim', text: t('ui.soldier.pick.more', { n: next.more }) });
  rows.push({ kind: 'dim', text: t('ui.soldier.pick.note') });
  return { rows, actions };
}

// --- the class tree -------------------------------------------------------------------------------------------

function tierRows(tier: TreeTier): Row[] {
  const rank = t(`rank.${tier.rank}.name`);
  if (tier.state === 'learned' && tier.abilityId) {
    const art = tier.branchId
      ? { key: soldierKeys.branch(tier.branchId) }
      : { key: abilityIcon(tier.abilityId) };
    const name = tier.branchId
      ? t('ui.soldier.tier_branch', {
          rank,
          branch: t(`branch.${tier.branchId}.name`),
          name: abilityName(tier.abilityId),
        })
      : t('ui.soldier.tier', { rank, name: abilityName(tier.abilityId) });
    return [
      { kind: 'text', text: name, art },
      { kind: 'dim', text: `${abilityStats(tier.abilityId)}. ${abilityDesc(tier.abilityId)}` },
    ];
  }
  const locked = {
    key: soldierKeys.abilityFrame(tier.state === 'pending' ? 'selected' : 'locked'),
  };
  if (tier.state === 'pending') {
    return [
      { kind: 'warn', text: t('ui.soldier.tier_pending', { rank }), art: locked },
      {
        kind: 'dim',
        text: t('ui.soldier.tier_choose', { list: tier.choices.map(choiceName).join(' / ') }),
      },
    ];
  }
  const what = tier.fixedAbilityId
    ? abilityName(tier.fixedAbilityId)
    : t('ui.soldier.tier_choose_short', { list: tier.choices.map(choiceName).join(' / ') });
  return [
    {
      kind: 'dim',
      text: t('ui.soldier.tier_locked', { rank, name: what }),
      art: { ...locked, dim: true },
    },
  ];
}

export function treeRows(rec: SoldierRecord): Row[] {
  const rows: Row[] = [{ kind: 'head', text: t('ui.soldier.tree') }];
  for (const tier of classTree(rec)) rows.push(...tierRows(tier));
  rows.push({ kind: 'dim', text: t('ui.soldier.tree_note') });
  return rows;
}

// --- respec and training ---------------------------------------------------------------------------------------

/** Training Range figures: places, trainees, XP an hour, and whether this soldier is past the range's top rank. */
export function trainingRows(state: ColonyState, rec: SoldierRecord): Row[] {
  const tier = roomTier(state, 'training_range');
  const rows: Row[] = [{ kind: 'head', text: t('ui.soldier.training') }];
  if (tier === 0) {
    rows.push({ kind: 'dim', text: t('colony.error.soldier_no_range') });
    return rows;
  }
  const trainees = state.colonists.filter((c) => c.soldier?.training).length;
  rows.push({
    kind: 'kv',
    text: t('ui.soldier.range_places'),
    value: t('ui.soldier.range_places_value', { used: trainees, max: rangeCapacity(state) }),
  });
  rows.push({
    kind: 'kv',
    text: t('ui.soldier.range_xp'),
    value: t('ui.soldier.range_xp_value', { n: TRAINING_XP_PER_HOUR[tier - 1] as number }),
  });
  const cap = RANK_XP.find(([r]) => r === TRAINING_MAX_RANK)?.[1] ?? 0;
  rows.push({
    kind: 'dim',
    text: t(rec.xp >= cap ? 'ui.soldier.range_capped' : 'ui.soldier.range_note', {
      rank: t(`rank.${TRAINING_MAX_RANK}.name`),
    }),
  });
  return rows;
}

export function respecRows(rec: SoldierRecord): Row[] {
  return [
    { kind: 'head', text: t('ui.soldier.respec') },
    {
      kind: 'dim',
      text: t('ui.soldier.respec_note', { cost: respecCost(rec) }),
    },
  ];
}

export function respecAction(
  state: ColonyState,
  colonistId: string,
  rec: SoldierRecord,
  minute: number,
  armed: boolean,
): SheetAction {
  const action = { type: 'respec', colonistId } as const;
  const base = availability(state, action, minute);
  const nothing = !rec.picks && !rec.training;
  return {
    id: 'respec',
    labelKey: armed ? 'ui.soldier.action.respec_confirm' : 'ui.soldier.action.respec',
    vars: { cost: respecCost(rec) },
    danger: true,
    ...(nothing ? { enabled: false, reasonKey: 'ui.soldier.respec_nothing' } : base),
    command: armed ? { kind: 'dispatch', action } : ui('respec_arm'),
  };
}

export function trainAction(
  state: ColonyState,
  colonistId: string,
  rec: SoldierRecord,
  minute: number,
): SheetAction {
  const action = { type: 'trainSoldier', colonistId, training: !rec.training } as const;
  return {
    id: 'train',
    labelKey: rec.training ? 'ui.soldier.action.train_stop' : 'ui.soldier.action.train',
    ...availability(state, action, minute),
    command: { kind: 'dispatch', action },
  };
}

// --- the loadout ------------------------------------------------------------------------------------------------

export function loadoutRows(state: ColonyState, rec: SoldierRecord): Row[] {
  const rows: Row[] = [{ kind: 'head', text: t('ui.soldier.loadout') }];
  for (const slot of LOADOUT_SLOTS) {
    const v = slotView(state, rec, slot);
    const label = t(`ui.soldier.slot.${slot}`);
    if (slot === 'attachment') {
      rows.push({
        kind: 'text',
        text: t('ui.soldier.attach_line', {
          label,
          have: v.attachments.length,
          max: v.capacity,
        }),
        art: { key: v.art, dim: v.attachments.length === 0 },
      });
      if (v.name) rows.push({ kind: 'dim', text: v.name });
      continue;
    }
    rows.push({
      kind: 'text',
      text: v.name
        ? t('ui.soldier.slot_line', { label, name: v.name })
        : t('ui.soldier.slot_empty', { label }),
      art: { key: v.art, dim: v.name === '' },
    });
  }
  rows.push({ kind: 'dim', text: t('ui.soldier.loadout_note') });
  return rows;
}

export function loadoutActions(
  state: ColonyState,
  rec: SoldierRecord,
  colonistId: string,
  minute: number,
): SheetAction[] {
  void colonistId;
  void minute;
  const away = rec.missionId !== null;
  return LOADOUT_SLOTS.map((slot): SheetAction => {
    const noSlots = slot === 'attachment' && slotView(state, rec, slot).capacity === 0;
    return {
      id: `equip_${slot}`,
      labelKey: 'ui.soldier.action.equip',
      vars: { slot: t(`ui.soldier.slot.${slot}`) },
      enabled: !away && !noSlots,
      ...(away
        ? { reasonKey: 'colony.error.soldier_not_aboard' }
        : noSlots
          ? { reasonKey: 'ui.soldier.no_attach_slots' }
          : {}),
      command: ui('equip', slot),
    };
  });
}

export const pageAction = (page: SoldierPage, labelKey: string): SheetAction => ({
  id: `page_${page}`,
  labelKey,
  enabled: true,
  command: ui('soldier_page', page),
});

/** A convenience for the views: which colonist's record this is. */
export const recordOf = (c: Colonist): SoldierRecord | null => c.soldier ?? null;
