/**
 * The mission sheet, the result rows and the mission strip (pure). A mission in the field has a status, a countdown
 * to its next change and, once it has resolved, a result. Hand-played missions waiting for the player show Fight (or
 * Continue battle). Times come from the server clock (`nowMs`), never the device's.
 */
import {
  BATTLE_MAX_MINUTES,
  DOCTRINES,
  MANUAL_WAIT_MINUTES,
  MISSION_MINUTES,
  TIMEOUT_DURATION_FACTOR,
} from '../../data/missions/balance';
import { t } from '../../i18n';
import { briefingOdds, promotedRank } from '../../shared/colony';
import type { ColonyState, Mission } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import type { Row } from '../colony/colonyText';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { countdownText } from '../eden/shuttleStrip';
import { hexLabel, lootText, spanText } from './squadText';
import { missionStatusKey } from './rosterText';
import type { Tone } from './rosterText';

const MS_PER_MINUTE = 60_000;

/** Whole seconds from the server clock to a minute mark (never negative). */
export const secondsUntil = (minute: number, nowMs: number): number =>
  Math.max(0, Math.ceil((minute * MS_PER_MINUTE - nowMs) / 1000));

/** The server minute a mission next changes state, or null when only the player can change it. */
export function nextChangeAt(m: Mission): number | null {
  switch (m.status) {
    case 'outbound':
      return m.arriveAt;
    case 'working':
      return m.completeAt;
    case 'awaiting_battle':
      return autoResolveAt(m);
    case 'in_battle':
      return m.openedAt === null ? null : m.openedAt + BATTLE_MAX_MINUTES;
    case 'returning':
      return m.returnAt;
  }
}

/**
 * When an unattended hand-played mission at contact would resolve itself: it waits `MANUAL_WAIT_MINUTES`, then works
 * like an auto mission on Cautious for 1.5 times the kind's minutes.
 */
export function autoResolveAt(m: Mission): number | null {
  if (m.contactAt === null) return null;
  return (
    m.contactAt + MANUAL_WAIT_MINUTES + Math.ceil(MISSION_MINUTES[m.kind] * TIMEOUT_DURATION_FACTOR)
  );
}

/** The line that tells what the countdown counts to. */
function etaRow(m: Mission, nowMs: number): Row | null {
  const at = nextChangeAt(m);
  if (at === null) return null;
  const left = secondsUntil(at, nowMs);
  const time = countdownText(left);
  switch (m.status) {
    case 'outbound': {
      const departing = nowMs < m.departAt * MS_PER_MINUTE;
      if (departing) {
        return {
          kind: 'kv',
          text: t('ui.squads.mission.departs'),
          value: countdownText(secondsUntil(m.departAt, nowMs)),
        };
      }
      return { kind: 'kv', text: t('ui.squads.mission.arrives'), value: time };
    }
    case 'working':
      return { kind: 'kv', text: t('ui.squads.mission.done_in'), value: time };
    case 'awaiting_battle':
      return { kind: 'kv', text: t('ui.squads.mission.auto_in'), value: time };
    case 'in_battle':
      return { kind: 'kv', text: t('ui.squads.mission.battle_auto_in'), value: time };
    case 'returning':
      return { kind: 'kv', text: t('ui.squads.mission.home_in'), value: time };
  }
}

/** Rows that tell what a mission came to: outcome, roll, casualties, loot, XP and the ranks it will earn. */
export function resultRows(
  m: Mission,
  names: (id: string) => string,
  state: Pick<ColonyState, 'colonists'>,
): Row[] {
  const r = m.result;
  if (!r) return [];
  const rows: Row[] = [
    { kind: 'head', text: t('ui.squads.result.head') },
    {
      kind: r.outcome === 'failure' ? 'warn' : 'text',
      text: t(`mission.outcome.${r.outcome}`),
    },
  ];
  if (r.auto && r.roll !== null && r.chance !== null) {
    rows.push({
      kind: 'dim',
      text: t('ui.squads.result.roll', { roll: r.roll, chance: r.chance }),
    });
  }
  rows.push({
    kind: 'kv',
    text: t('ui.squads.result.injured'),
    value: r.injured.length > 0 ? r.injured.map(names).join(', ') : t('ui.squads.result.none'),
  });
  rows.push({
    kind: r.dead.length > 0 ? 'warn' : 'kv',
    text:
      r.dead.length > 0
        ? t('ui.squads.result.lost', { names: r.dead.map(names).join(', ') })
        : t('ui.squads.result.lost_label'),
    ...(r.dead.length > 0 ? {} : { value: t('ui.squads.result.none') }),
  });
  const loot = lootText(r.loot);
  rows.push({
    kind: 'kv',
    text: t('ui.squads.result.loot'),
    value: r.held ? t('ui.squads.result.held') : loot || t('ui.squads.result.none'),
  });
  const xps = Object.entries(r.xp);
  if (xps.length > 0) {
    const total = xps.reduce((n, [, x]) => n + x, 0);
    rows.push({
      kind: 'kv',
      text: t('ui.squads.result.xp'),
      value: t('ui.squads.result.xp_value', { each: Math.round(total / xps.length) }),
    });
  }
  for (const [id, gain] of xps) {
    const rec = state.colonists.find((c) => c.id === id)?.soldier;
    if (!rec) continue;
    const rank = promotedRank(rec.rank, rec.xp + gain);
    if (rank !== rec.rank) {
      rows.push({
        kind: 'text',
        text: t('ui.squads.result.promoted', { name: names(id), rank: t(`rank.${rank}.name`) }),
      });
    }
  }
  rows.push({ kind: 'dim', text: t('ui.squads.result.on_return') });
  return rows;
}

export interface MissionSheetContext {
  /** The server clock in ms. */
  nowMs: number;
  /** A finished battle's result is still waiting to be filed: it cannot be fought again. */
  resultPending: boolean;
}

/** Fight (or Continue battle) is offered when the mission is hand-played and a battle is waiting. */
export const canFight = (m: Mission): boolean =>
  m.mode === 'manual' && (m.status === 'awaiting_battle' || m.status === 'in_battle');

/** The sheet of one mission in the field; null when the mission is gone. */
export function missionSheetModel(
  state: ColonyState,
  missionId: string,
  ctx: MissionSheetContext,
  minute: number,
): SheetModel | null {
  const m = state.missions.find((x) => x.id === missionId);
  if (!m) return null;
  const doctrine = t(`ui.squads.doctrine.${m.doctrine}`);
  const rows: Row[] = [
    {
      kind: 'title',
      text: t('ui.squads.mission.title', {
        kind: t(`mission.kind.${m.kind}`),
        hex: hexLabel(m.hex),
      }),
    },
    {
      kind: 'sub',
      text: t('ui.squads.mission.sub', {
        mode: t(`ui.squads.mode.${m.mode}`),
        doctrine,
        status: t(missionStatusKey(m.status)),
      }),
    },
  ];
  const actions: SheetAction[] = [];
  if (canFight(m)) {
    const resume = m.status === 'in_battle';
    actions.push({
      id: 'fight',
      labelKey: resume ? 'ui.squads.action.continue_battle' : 'ui.squads.action.fight',
      enabled: !ctx.resultPending,
      ...(ctx.resultPending ? { reasonKey: 'ui.squads.reason.result_pending' } : {}),
      primary: true,
      command: { kind: 'fight', missionId },
    });
  }
  actions.push({
    id: 'target',
    labelKey: 'ui.squads.action.show_target',
    enabled: true,
    command: { kind: 'select', hex: m.hex },
  });
  const eta = etaRow(m, ctx.nowMs);
  if (m.status === 'awaiting_battle') {
    rows.push({ kind: 'warn', text: t('ui.squads.mission.waiting') });
  } else if (m.status === 'in_battle') {
    rows.push({ kind: 'warn', text: t('ui.squads.mission.in_battle') });
  }
  if (eta) rows.push(eta);
  if (!m.result) {
    const odds = briefingOdds(state, m, minute);
    rows.push({
      kind: 'kv',
      text: t('ui.squads.mission.odds'),
      value: `${odds.chance}%`,
    });
    rows.push({ kind: 'bar', text: '', frac: odds.chance / 100 });
    rows.push({
      kind: 'dim',
      text: t('ui.squads.mission.doctrine_note', {
        doctrine,
        loot: Math.round(DOCTRINES[m.doctrine].loot * 100),
      }),
    });
  }
  rows.push({ kind: 'head', text: t('ui.squads.mission.squad') });
  for (const id of m.soldierIds) {
    const c = state.colonists.find((x) => x.id === id);
    if (!c?.soldier) continue;
    rows.push({
      kind: 'kv',
      text: colonistName(c, t),
      value: `${t(`class.${c.soldier.classId}.name`)}, ${t(`rank.${c.soldier.rank}.name`)}`,
    });
  }
  const names = (id: string) => {
    const c = state.colonists.find((x) => x.id === id);
    return c ? colonistName(c, t) : '?';
  };
  rows.push(...resultRows(m, names, state));
  return { rows, actions };
}

// --- the strip ---------------------------------------------------------------------------------------------
export interface StripLine {
  missionId: string;
  text: string;
  tone: Tone;
}

/**
 * The banner on the Colony and Map tabs when a squad needs the player: at the target with a battle waiting, or in a
 * battle left open. Null when nothing does. `nowMs` is the server clock.
 */
export function missionStripLine(state: ColonyState, nowMs: number): StripLine | null {
  for (const m of state.missions) {
    if (m.mode !== 'manual') continue;
    if (m.status === 'awaiting_battle') {
      const at = autoResolveAt(m);
      const left = at === null ? 0 : secondsUntil(at, nowMs);
      return {
        missionId: m.id,
        tone: 'warn',
        text: t('ui.squads.strip.waiting', {
          time: spanText(Math.ceil(left / 60)),
          kind: t(`mission.kind.${m.kind}`),
        }),
      };
    }
    if (m.status === 'in_battle' && m.openedAt !== null) {
      const left = secondsUntil(m.openedAt + BATTLE_MAX_MINUTES, nowMs);
      return {
        missionId: m.id,
        tone: 'warn',
        text: t('ui.squads.strip.in_battle', {
          kind: t(`mission.kind.${m.kind}`),
          time: countdownText(left),
        }),
      };
    }
  }
  return null;
}
