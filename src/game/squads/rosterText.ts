/** The words of a roster row and of a mission's status (pure). */
import { t } from '../../i18n';
import type { Mission } from '../../shared/colony';
import type { SoldierRow } from './rosterModel';
import { spanText, kindName } from './squadText';

export type Tone = 'ok' | 'warn' | 'bad' | 'dim';

/** The words of a mission's status; a hand-played one that nobody fought went in on its own. */
export const missionStatusKey = (m: Pick<Mission, 'status' | 'mode'>): string =>
  m.mode === 'manual' && m.status === 'working'
    ? 'ui.squads.mission_status.unattended'
    : `ui.squads.mission_status.${m.status}`;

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
      kind: kindName(row.mission),
      place: row.mission.place,
      state: t(missionStatusKey(row.mission)),
    });
    tone =
      row.mission.status === 'awaiting_battle' || row.mission.status === 'in_battle'
        ? 'warn'
        : 'dim';
  } else if (row.convoy) {
    status = t('ui.act2.job_convoy');
    tone = 'dim';
  } else if (row.returnMinutes > 0) {
    status = t('ui.squads.status_returning', { time: spanText(row.returnMinutes) });
    tone = 'dim';
  } else if (row.status === 'wounded') {
    status = t('ui.squads.status_wounded', { time: spanText(row.woundMinutes) });
    tone = 'warn';
  } else if (row.station) {
    status = t('ui.squads.status_station', { settlement: row.station });
  } else {
    status = t('ui.squads.status_ready');
  }
  if (row.station && (row.status === 'wounded' || row.status === 'on_mission')) {
    status += ` ${t('ui.squads.status_station', { settlement: row.station })}`;
  }
  if (row.status !== 'on_mission') {
    if (row.restMinutes > 0) {
      status = t('ui.squads.status_resting', { time: spanText(row.restMinutes) });
      tone = 'warn';
    } else if (row.fatigueMinutes > 0) {
      status = t('ui.squads.status_tired', { time: spanText(row.fatigueMinutes) });
      tone = 'warn';
    } else if (row.training) {
      status = t('ui.squads.status_training');
    }
  }
  if (row.picks > 0) status += `${status.endsWith('.') ? '' : '.'} ${t('ui.squads.status_pick')}`;
  const tag = t('ui.squads.class_rank', {
    class: t(`class.${row.classId}.name`),
    rank: t(`rank.${row.rank}.name`),
  });
  return {
    name: row.name,
    // a Cinder carries the badge (M4e, Act II)
    tag: row.cinder === 'cinder' ? t('ui.ground.cinder.tag', { tag }) : tag,
    detail: t('ui.squads.row_detail', { xp, hp: row.hp, max: row.maxHp }),
    status,
    tone,
  };
}
