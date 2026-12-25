/**
 * The mission sheet, the result rows and the mission strip (pure). A mission in the field has a status, a countdown
 * to its next change and, once it has resolved, a result. Hand-played missions waiting for the player show Fight (or
 * Continue battle). Times come from the server clock (`nowMs`), never the device's.
 */
import {
  AUTO_LOOT_FACTOR,
  BATTLE_MAX_MINUTES,
  DOCTRINES,
  MANUAL_WAIT_MINUTES,
} from '../../data/missions/balance';
import { getArchetype } from '../../data/calls';
import { t } from '../../i18n';
import { callOf } from '../../shared/calls';
import { fieldOdds, promotedRank, timeoutResolveAt } from '../../shared/colony';
import type { ColonyState, Mission } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import { eventStripText, missionGroundActions, missionGroundRows } from '../ground/groundModel';
import type { Row } from '../colony/colonyText';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { chanceBand, chanceText, lootText, placeLabel, spanText } from './squadText';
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

/** The minute an unattended hand-played mission at contact resolves itself (the rules' own: `timeoutResolveAt`). */
export const autoResolveAt = (m: Mission): number | null => timeoutResolveAt(m);

/** "1 h 23 min" until a minute mark on the server clock: the one time format every squad screen uses. */
export const timeLeft = (minute: number, nowMs: number): string =>
  spanText(Math.ceil(secondsUntil(minute, nowMs) / 60));

/** The line that tells what the countdown counts to. */
function etaRow(m: Mission, nowMs: number): Row | null {
  const at = nextChangeAt(m);
  if (at === null) return null;
  const time = timeLeft(at, nowMs);
  switch (m.status) {
    case 'outbound': {
      const departing = nowMs < m.departAt * MS_PER_MINUTE;
      if (departing) {
        return {
          kind: 'kv',
          text: t('ui.squads.mission.departs'),
          value: timeLeft(m.departAt, nowMs),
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
  // Pulled out: no battle, so no casualties, loot or XP to list.
  if (r.extracted) {
    return [
      { kind: 'head', text: t('ui.squads.result.head') },
      { kind: 'text', text: t('mission.outcome.extracted') },
      { kind: 'dim', text: t('ui.squads.result.extracted') },
    ];
  }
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

/** Percent of the loot table an auto-resolved result pays: the auto haircut times the doctrine's own factor. */
export const lootPercent = (doctrine: Mission['doctrine']): number =>
  Math.round(AUTO_LOOT_FACTOR * DOCTRINES[doctrine].loot * 100);

export interface MissionSheetContext {
  /** The server clock in ms. */
  nowMs: number;
  /** A finished battle's result is still waiting to be filed: it cannot be fought again. */
  resultPending: boolean;
  /** Extraction was tapped once and awaits its confirm (the ground war). */
  extractArmed?: boolean;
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
        place: placeLabel(state, m.hex),
      }),
    },
    {
      kind: 'sub',
      text: m.result?.extracted
        ? t('ui.squads.mission.sub_extracted', { status: t(missionStatusKey(m)) })
        : m.mode === 'manual'
          ? t('ui.squads.mission.sub_manual', { status: t(missionStatusKey(m)) })
          : t('ui.squads.mission.sub', {
              mode: t(`ui.squads.mode.${m.mode}`),
              doctrine,
              status: t(missionStatusKey(m)),
            }),
    },
  ];
  const call = callOf(state, m);
  if (call) {
    rows.push({
      kind: 'sub',
      text: t('ui.calls.mission_for', { call: t(getArchetype(call.archetype).nameKey) }),
    });
  }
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
  actions.push(...missionGroundActions(state, m, minute, ctx.extractArmed === true));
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
  const field = fieldOdds(state, m, minute);
  if (field) {
    const { odds, ifLeftAlone } = field;
    rows.push(
      ifLeftAlone
        ? {
            kind: 'kv',
            text: t('ui.squads.mission.odds_alone'),
            value: t('ui.squads.mission.odds_alone_value', {
              chance: odds.chance,
              band: t(`ui.odds.band.${chanceBand(odds.chance)}`),
              doctrine: t('ui.squads.doctrine.cautious'),
            }),
          }
        : { kind: 'kv', text: t('ui.squads.mission.odds'), value: chanceText(odds.chance) },
    );
    rows.push({ kind: 'bar', text: '', frac: odds.chance / 100, tone: chanceBand(odds.chance) });
    rows.push({
      kind: 'dim',
      text: ifLeftAlone
        ? t('ui.squads.mission.loot_manual', { loot: lootPercent('cautious') })
        : t('ui.squads.mission.loot_auto', { doctrine, loot: lootPercent(m.doctrine) }),
    });
  }
  rows.push(...missionGroundRows(state, m));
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
  /** The battle can be fought (or resumed) straight from the banner; false while a result is still to be filed. */
  fight: boolean;
  /** The line is a mid-mission decision (M4e): a tap opens its card, not a battle. */
  event?: boolean;
}

/**
 * The banner on the Colony and Map tabs when a squad needs the player: at the target with a battle waiting, or in a
 * battle left open. Null when nothing does. `nowMs` is the server clock; `resultPending` says a finished battle's
 * result is still to be filed (no battle can start until it is).
 */
export function missionStripLine(
  state: ColonyState,
  nowMs: number,
  resultPending = false,
): StripLine | null {
  // a squad waiting on a decision comes first: its card has a clock
  for (const m of state.missions) {
    const text = eventStripText(state, m, nowMs);
    if (text !== null) return { missionId: m.id, tone: 'warn', fight: false, event: true, text };
  }
  for (const m of state.missions) {
    if (m.mode !== 'manual') continue;
    if (m.status === 'awaiting_battle' && m.contactAt !== null) {
      return {
        missionId: m.id,
        tone: 'warn',
        fight: !resultPending,
        text: t('ui.squads.strip.waiting', {
          place: placeLabel(state, m.hex),
          time: timeLeft(autoResolveAt(m) ?? m.contactAt + MANUAL_WAIT_MINUTES, nowMs),
        }),
      };
    }
    if (m.status === 'in_battle' && m.openedAt !== null) {
      return {
        missionId: m.id,
        tone: 'warn',
        fight: !resultPending,
        text: t('ui.squads.strip.in_battle', {
          place: placeLabel(state, m.hex),
          time: timeLeft(m.openedAt + BATTLE_MAX_MINUTES, nowMs),
        }),
      };
    }
  }
  return null;
}
