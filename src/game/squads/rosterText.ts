/** The words of a roster row and of a mission's status (pure). */
import { t } from '../../i18n';
import type { Mission } from '../../shared/colony';
import type { SoldierRow } from './rosterModel';
import { hexLabel, spanText } from './squadText';

export type Tone = 'ok' | 'warn' | 'bad' | 'dim';

export const missionStatusKey = (status: Mission['status']): string =>
  `ui.squads.mission_status.${status}`;

export interface RowText {
  name: string;
  /** "Rifleman, Private". */
  tag: string;
  /** "XP 120, 130 to Corporal" and the HP. */
  detail: string;
  status: string;
  tone: Tone;
}

export function rowText(row: SoldierRow): RowText {
  const xp = row.nextRank
    ? t('ui.squads.xp_next', {
        xp: row.xp,
        need: row.xpToNext ?? 0,
        rank: t(`rank.${row.nextRank}.name`),
      })
    : t('ui.squads.xp_top', { xp: row.xp });
  let status: string;
  let tone: Tone = 'ok';
  if (row.status === 'on_mission' && row.mission) {
    status = t('ui.squads.status_mission', {
      kind: t(`mission.kind.${row.mission.kind}`),
      hex: hexLabel(row.mission.hex),
      state: t(missionStatusKey(row.mission.status)),
    });
    tone = row.mission.status === 'awaiting_battle' ? 'warn' : 'dim';
  } else if (row.status === 'wounded') {
    status = t('ui.squads.status_wounded', { time: spanText(row.woundMinutes) });
    tone = 'warn';
  } else {
    status = t('ui.squads.status_ready');
  }
  return {
    name: row.name,
    tag: t('ui.squads.class_rank', {
      class: t(`class.${row.classId}.name`),
      rank: t(`rank.${row.rank}.name`),
    }),
    detail: t('ui.squads.row_detail', { xp, hp: row.hp, max: row.maxHp }),
    status,
    tone,
  };
}
