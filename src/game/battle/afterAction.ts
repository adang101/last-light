/** The after-action report as plain text rows (translated), built from a debrief. Free of Phaser, so tests can read it. */
import { t } from '../../i18n';
import { RESOURCE_IDS } from '../../shared/colony/types';
import type { Debrief } from './missionBattle';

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
  const loot = RESOURCE_IDS.filter((id) => (d.loot[id] ?? 0) > 0)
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
    t('battle.after.xp_total', { xp: xpTotal }),
    ...(fallen > 0 ? [t('battle.after.casualties', { count: fallen })] : []),
  ];
  const outcomeKey =
    d.outcome === 'success' ? 'victory' : d.outcome === 'partial' ? 'partial' : 'defeat';
  return {
    title: t(`battle.after.${outcomeKey}`),
    tone: d.outcome === 'success' ? 'ok' : d.outcome === 'partial' ? 'warn' : 'bad',
    subtitle: t(`mission.kind.${d.kind}`),
    rows,
    summary,
    note: d.expired
      ? t('battle.after.expired')
      : waitMinutes > 0
        ? t('battle.after.filing', { minutes: waitMinutes })
        : t('battle.after.filed'),
    button: t('battle.after.return'),
  };
}
