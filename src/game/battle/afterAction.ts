/** The after-action report as plain text rows (translated), built from a debrief. Free of Phaser, so tests can read it. */
import type { ClassId } from '../../shared/types';
import { t } from '../../i18n';
import { sheetText } from '../story/pages';
import { STOCK_IDS } from '../../shared/colony/types';
import type { Debrief } from './missionBattle';
import { kindName } from '../squads/squadText';

export type Tone = 'ok' | 'warn' | 'bad' | 'dim';

export interface AfterActionRow {
  /** First line: name and class. */
  head: string;
  /** Second line: HP, kills, XP and rank-up. */
  detail: string;
  tone: Tone;
}

export interface AfterActionModel {
  title: string;
  tone: Tone;
  subtitle: string;
  rows: AfterActionRow[];
  /** What a story mission's win meant, in short paragraphs. */
  story?: string[];
  summary: string[];
  /** Whether the report is filed, when it applies, or that the battle ran too long to apply. */
  note: string;
  button: string;
  /** The button's string where it is not the battle's usual way back. */
  buttonKey?: string;
}

/** `waitMinutes`: how long until the colony applies the result (the floor after the opening), 0 when it already can. */
export function afterActionModel(d: Debrief, waitMinutes: number): AfterActionModel {
  const rows = d.soldiers.map((s): AfterActionRow => {
    const head = `${s.name}  ${t(`class.${s.classId}.name`)}`;
    if (s.dead) {
      return { head, detail: t('battle.after.fell', { kills: s.kills }), tone: 'bad' };
    }
    const bits = [
      t('battle.after.hp', { hp: s.hp, max: s.maxHp }),
      ...(s.wounded ? [t('battle.after.wounded')] : []),
      t('battle.after.kills', { kills: s.kills }),
      t('battle.after.xp', { xp: s.xp }),
      ...(s.promotedTo
        ? [t('battle.after.promoted', { rank: t(`rank.${s.promotedTo}.name`) })]
        : []),
    ];
    return { head, detail: bits.join('  '), tone: s.wounded ? 'warn' : 'ok' };
  });
  const loot = STOCK_IDS.filter((id) => (d.loot[id] ?? 0) > 0)
    .map((id) => `${d.loot[id]} ${t(`resource.${id}.name`)}`)
    .join(', ');
  const xpTotal = d.soldiers.reduce((n, s) => n + (s.dead ? 0 : s.xp), 0);
  const fallen = d.soldiers.filter((s) => s.dead).length;
  const summary = [
    t('battle.after.enemies', { down: d.enemiesDown, total: d.enemies, turns: d.turns }),
    ...(d.defense
      ? [t(d.defense.held ? 'battle.after.defense_held' : 'battle.after.defense_lost')]
      : [
          d.held
            ? t('battle.after.loot_held')
            : loot
              ? t('battle.after.loot', { list: loot })
              : t('battle.after.loot_none'),
        ]),
    ...(d.captives
      ? [
          t('battle.after.captives', { out: d.captives.out, of: d.captives.of }),
          ...(d.captives.out < d.captives.of ? [t('battle.after.captives_held')] : []),
        ]
      : []),
    ...(d.kindling
      ? [
          t(d.kindling.box ? 'battle.after.box_out' : 'battle.after.box_left'),
          t('battle.after.survivors', { out: d.kindling.out, of: d.kindling.of }),
          ...(d.kindling.load
            ? [t('battle.after.wreck_load', { load: t(`kindling.load.${d.kindling.load}`) })]
            : []),
        ]
      : []),
    t('battle.after.xp_total', { xp: xpTotal }),
    ...(fallen > 0 ? [t('battle.after.casualties', { count: fallen })] : []),
  ];
  const outcomeKey =
    d.outcome === 'success' ? 'victory' : d.outcome === 'partial' ? 'partial' : 'defeat';
  return {
    title: t(d.callFailed ? 'battle.after.call_failed' : `battle.after.${outcomeKey}`),
    tone: d.outcome === 'success' ? 'ok' : d.outcome === 'partial' ? 'warn' : 'bad',
    subtitle: kindName(d),
    rows,
    ...(d.winKey ? { story: sheetText(t(d.winKey)) } : {}),
    summary,
    note: d.expired
      ? t('battle.after.expired')
      : waitMinutes > 0
        ? t('battle.after.filing', { minutes: waitMinutes })
        : t('battle.after.filed'),
    button: t('battle.after.return'),
  };
}

/** The hangar deck's debrief (M4k): who was hurt, and what the Marine says of it. */
export interface HangarReport {
  end: 'won' | 'wounded' | 'down';
  turns: number;
  enemiesDown: number;
  enemies: number;
  soldiers: readonly { name: string; classId: ClassId; hurt: boolean }[];
}

export function hangarAfterModel(r: HangarReport): AfterActionModel {
  const rows = r.soldiers.map((s): AfterActionRow => ({
    head: `${s.name}  ${t(`class.${s.classId}.name`)}`,
    detail: s.hurt ? t('ui.opening.ui.injured') : '',
    tone: s.hurt ? 'warn' : 'ok',
  }));
  return {
    title: t(r.end === 'down' ? 'ui.opening.ui.hangar_relieved' : 'ui.opening.ui.hangar_held'),
    tone: r.end === 'won' ? 'ok' : 'warn',
    subtitle: t('ui.opening.page.hangar.title'),
    rows,
    summary: [
      t('battle.after.enemies', { down: r.enemiesDown, total: r.enemies, turns: r.turns }),
      t(`ui.opening.hangar.end.${r.end}`),
    ],
    note: '',
    button: t('ui.opening.ui.back'),
    buttonKey: 'ui.opening.ui.back',
  };
}
