/** The soldier sheet and the enlist confirm sheet (pure): rows to print and actions to offer, as the other sheets do. */
import { t } from '../../i18n';
import { RANK_XP } from '../../data/missions/balance';
import type { ColonyState, Colonist } from '../../shared/colony';
import type { ClassId } from '../../shared/types';
import type { Row } from '../colony/colonyText';
import { availability } from '../eden/sheetModel';
import type { SheetModel } from '../eden/sheetModel';
import { classFit, CLASS_SKILLS, lossText, roomLoss } from './enlistPlan';
import { rowText } from './rosterText';
import { soldierRow } from './rosterModel';
import { spanText } from './squadText';
import { colonistName } from '../../shared/colony/colonists';
import { jobText } from '../colony/colonyText';
import { soldierKeys } from '../soldiers/art';
import { soldierPortraitKey } from '../pixel/icons';
import {
  loadoutActions,
  loadoutRows,
  pageAction,
  pickPrompt,
  readinessRows,
  respecAction,
  respecRows,
  trainAction,
  trainingRows,
  treeRows,
} from '../soldiers/soldierPages';
import type { SoldierPage } from '../soldiers/soldierPages';
import { cinderActions, cinderRows } from '../ground/groundModel';

export type { SoldierPage };

export interface SoldierSheetOpts {
  page?: SoldierPage;
  /** The respec button was tapped once: the next tap confirms it. */
  respecArmed?: boolean;
}

/** The sheet of a soldier on the roster; null when the colonist is not on it. */
export function soldierSheetModel(
  state: ColonyState,
  colonistId: string,
  minute: number,
  opts: SoldierSheetOpts = {},
): SheetModel | null {
  const c = state.colonists.find((x) => x.id === colonistId);
  if (!c?.soldier?.active) return null;
  const row = soldierRow(state, c, minute);
  if (!row) return null;
  const text = rowText(row);
  const rec = c.soldier;
  const page = opts.page ?? 'record';
  const head: Row[] = [
    // the soldier's own pixel bust in the class kit (made on demand by the sheet)
    {
      kind: 'title',
      text: text.name,
      art: { key: soldierPortraitKey(c.id, rec.classId), large: true },
    },
    { kind: 'sub', text: text.tag, art: { key: soldierKeys.rank(rec.rank) } },
  ];
  if (page === 'tree' || page === 'loadout')
    return soldierPageModel(state, colonistId, rec, minute, page, opts, head);
  const rows: Row[] = [
    ...head,
    // a sentence, not a label and value: "Out: Scout at Glass flats, 2 hexes SE of Landfall Base. Heading home." is long
    { kind: text.tone === 'warn' ? 'warn' : 'text', text: text.status },
    {
      kind: 'kv',
      text: t('ui.squads.sheet.hp'),
      value: t('ui.squads.sheet.hp_value', { hp: row.hp, max: row.maxHp }),
    },
    { kind: 'bar', text: '', frac: row.hp / row.maxHp },
    { kind: 'head', text: t('ui.squads.sheet.record') },
    {
      kind: 'kv',
      text: t('ui.squads.sheet.xp'),
      value: row.nextRank
        ? t('ui.squads.sheet.xp_next', { xp: row.xp, need: row.xpToNext ?? 0 })
        : t('ui.squads.sheet.xp_top', { xp: row.xp }),
    },
    { kind: 'kv', text: t('ui.squads.sheet.kills'), value: String(row.kills) },
    { kind: 'kv', text: t('ui.squads.sheet.strength'), value: String(Math.round(row.strength)) },
    {
      kind: 'kv',
      text: t('ui.squads.sheet.gear'),
      value: t('ui.squads.sheet.gear_value', { weapon: rec.weaponMark, armor: rec.armorMark }),
    },
  ];
  if (row.station) {
    rows.push({ kind: 'kv', text: t('ui.squads.sheet.station'), value: row.station });
  }
  if (row.nextRank) {
    rows.push({
      kind: 'dim',
      text: t('ui.squads.sheet.next_rank', {
        rank: t(`rank.${row.nextRank}.name`),
        total: RANK_XP.find(([r]) => r === row.nextRank)?.[1] ?? 0,
      }),
    });
  }
  if (row.convoy) rows.push({ kind: 'warn', text: t('ui.act2.job_convoy') });
  if (row.status === 'wounded') {
    rows.push({
      kind: 'warn',
      text: t('ui.squads.sheet.wounded', { time: spanText(row.woundMinutes) }),
    });
  }
  rows.push(...readinessRows(rec, minute));
  const prompt = pickPrompt(state, colonistId, rec, minute);
  rows.splice(2, 0, ...prompt.rows);
  rows.push(...cinderRows(state, c, minute));
  const stand = { type: 'standDown', colonistId } as const;
  const actions: SheetModel['actions'] = [...prompt.actions, ...cinderActions(state, c, minute)];
  if (row.mission) {
    actions.push({
      id: 'open_mission',
      labelKey: 'ui.squads.action.open_mission',
      vars: { kind: t(`mission.kind.${row.mission.kind}`) },
      enabled: true,
      primary: true,
      command: { kind: 'mission', missionId: row.mission.id },
    });
  }
  actions.push(
    pageAction('tree', 'ui.soldier.action.page_tree'),
    pageAction('loadout', 'ui.soldier.action.page_loadout'),
  );
  actions.push({
    id: 'stand_down',
    labelKey: 'ui.squads.action.stand_down',
    ...availability(state, stand, minute),
    command: { kind: 'dispatch', action: stand },
  });
  rows.push({
    kind: 'dim',
    text: t('ui.squads.sheet.stand_down_note'),
  });
  return { rows, actions };
}

/** Confirm sheet for enlisting a colonist as a class: what it costs (their ship job) and what they become. */
export function enlistConfirmModel(
  state: ColonyState,
  colonistId: string,
  classId: ClassId,
  minute: number,
): SheetModel | null {
  const c = state.colonists.find((x) => x.id === colonistId);
  if (!c) return null;
  const vet = c.soldier && !c.soldier.active ? c.soldier : null;
  const as = vet ? vet.classId : classId;
  const action = { type: 'enlist', colonistId, classId: as } as const;
  const rows: Row[] = [
    { kind: 'title', text: t('ui.squads.confirm.title', { name: colonistName(c, t) }) },
    { kind: 'sub', text: t(`class.${as}.name`) },
    { kind: 'kv', text: t('ui.squads.confirm.fit'), value: String(classFit(c, as)) },
    ...CLASS_SKILLS[as].map(([skill]) => ({
      kind: 'kv' as const,
      text: t(`skill.${skill}.name`),
      value: String(c.skills[skill]),
    })),
    { kind: 'dim', text: t('ui.squads.confirm.fit_note') },
    { kind: 'head', text: t('ui.squads.confirm.cost') },
    { kind: 'warn', text: t('ui.squads.confirm.leaves', { job: jobText(state, c) }) },
    { kind: 'kv', text: t('ui.squads.confirm.loss'), value: lossText(roomLoss(state, c)) },
    {
      kind: 'dim',
      text: vet
        ? t('ui.squads.confirm.veteran', {
            rank: t(`rank.${vet.rank}.name`),
            class: t(`class.${as}.name`),
          })
        : t('ui.squads.confirm.recruit'),
    },
    { kind: 'dim', text: t('ui.squads.confirm.back_note') },
  ];
  return {
    rows,
    actions: [
      {
        id: 'enlist',
        labelKey: 'ui.squads.action.enlist_as',
        vars: { class: t(`class.${as}.name`) },
        ...availability(state, action, minute),
        primary: true,
        command: { kind: 'dispatch', action },
      },
      {
        id: 'enlist_back',
        labelKey: 'ui.squads.action.back',
        enabled: true,
        command: { kind: 'ui', id: 'enlist_back' },
      },
    ],
  };
}

/** The class tree page and the loadout page of the soldier sheet. */
function soldierPageModel(
  state: ColonyState,
  colonistId: string,
  rec: NonNullable<Colonist['soldier']>,
  minute: number,
  page: 'tree' | 'loadout',
  opts: SoldierSheetOpts,
  head: Row[],
): SheetModel {
  const back = pageAction('record', 'ui.soldier.action.page_record');
  if (page === 'tree') {
    const prompt = pickPrompt(state, colonistId, rec, minute);
    const rows: Row[] = [
      ...head,
      ...prompt.rows,
      ...treeRows(rec),
      ...trainingRows(state, rec),
      ...respecRows(rec),
      ...readinessRows(rec, minute),
    ];
    return {
      rows,
      actions: [
        ...prompt.actions,
        trainAction(state, colonistId, rec, minute),
        respecAction(state, colonistId, rec, minute, opts.respecArmed === true),
        pageAction('loadout', 'ui.soldier.action.page_loadout'),
        back,
      ],
    };
  }
  return {
    rows: [...head, ...loadoutRows(state, rec)],
    actions: [
      ...loadoutActions(state, rec, colonistId, minute),
      pageAction('tree', 'ui.soldier.action.page_tree'),
      back,
    ],
  };
}
