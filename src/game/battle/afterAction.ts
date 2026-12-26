/** The after-action report as plain text rows (translated), built from a debrief. Free of Phaser, so tests can read it. */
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

/** What the range's report is built from (the Anvil: nobody is ever hurt). */
export interface RangeReport {
  cleared: boolean;
  turns: number;
  enemiesDown: number;
  enemies: number;
  soldiers: { name: string; classId: string; kills: number; taggedOut: boolean }[];
}

/** The live-fire range's after-action: the Marines' kills, who was tagged out, and that nobody is hurt. */
export function rangeAfterModel(r: RangeReport): AfterActionModel {
  const rows = r.soldiers.map((s): AfterActionRow => ({
    head: `${s.name}  ${t(`class.${s.classId}.name`)}`,
    detail: [
      t('battle.after.kills', { kills: s.kills }),
      ...(s.taggedOut ? [t('ui.prologue.range.tagged_out')] : []),
    ].join('  '),
    tone: s.taggedOut ? 'warn' : 'ok',
  }));
  return {
    title: t(r.cleared ? 'ui.prologue.range.cleared' : 'ui.prologue.range.tagged'),
    tone: r.cleared ? 'ok' : 'warn',
    subtitle: t('ui.prologue.range.title'),
    rows,
    summary: [
      t('battle.after.enemies', { down: r.enemiesDown, total: r.enemies, turns: r.turns }),
      t('ui.prologue.range.nobody_hurt'),
    ],
    note: t('ui.prologue.range.filing'), // it is filed when the ship takes it, not yet
    button: t('ui.prologue.range.back'),
  };
}
