/**
 * The counterattack banners (pure): one line per Aegis strike that needs the player. While the force is inbound the
 * player answers Defend, Auto or Leave, with the odds of Auto and the garrison against the force beside them; once it
 * has landed, a hand-played defense waits like a squad's battle (Fight), and an open battle can be continued.
 * Times are on the server clock, in the one format every squad screen uses ("1 h 23 min").
 */
import { DEFENSE_OPEN_MAX_MINUTES, DEFENSE_WAIT_MINUTES } from '../../data/aegis/balance';
import { t } from '../../i18n';
import type { Attack, ColonyState } from '../../shared/colony';
import { defenseOdds } from '../../shared/aegis';
import type { Tone } from '../squads/rosterText';
import { timeLeft } from '../squads/missionSheet';
import { placeLabel, chanceText } from '../squads/squadText';
import { groundWarOn } from '../../shared/ground/effects';
import { dropRefusal } from '../../shared/ground/rules';
import { readyCinders } from '../ground/groundModel';

export type StrikeActionId = 'defend' | 'auto' | 'leave' | 'fight' | 'show' | 'drop';

export interface StrikeAction {
  id: StrikeActionId;
  labelKey: string;
  enabled: boolean;
  reasonKey?: string;
  primary?: boolean;
  danger?: boolean;
}

export interface StrikeLine {
  attackId: string;
  status: Attack['status'];
  hex: string;
  /** "Aegis strike inbound at Relay, 2 hexes NE of Landfall Base. Lands in 23 min." */
  text: string;
  /** The odds and the garrison against the force (or what waiting costs). */
  detail: string;
  tone: Tone;
  actions: StrikeAction[];
  /** One short line for the chip a card shrinks to while a sheet is open: "Strike at Flats, lands in 4 h 25 min". */
  chip: string;
  /** The action a tap on the banner itself runs, when there is one. */
  tap: StrikeActionId | null;
}

const MAX_LINES = 8;

/** Garrison strength against force, and Auto's chance, in words. */
function oddsText(state: ColonyState, a: Attack): string {
  const odds = defenseOdds(state, a);
  if (!odds) return '';
  return t('ui.strike.odds', {
    strength: odds.strength,
    force: odds.force,
    odds: chanceText(odds.chance),
  });
}

/**
 * The banner lines, most urgent first. `resultPending`: a finished battle's result is still to be filed, so no battle
 * can be started (Fight is offered, dimmed, with the reason). Attacks that wait for the player's return have no line:
 * they begin their warning when the player is here.
 */
export function strikeLines(
  state: ColonyState,
  nowMs: number,
  resultPending = false,
): StrikeLine[] {
  const lines: StrikeLine[] = [];
  const order = [...state.aegis.attacks]
    .filter((a) => a.status !== 'waiting' && a.hex !== null)
    .sort((x, y) => x.landAt - y.landAt || (x.id < y.id ? -1 : 1));
  for (const a of order.slice(0, MAX_LINES)) {
    const hex = a.hex as string;
    const place = placeLabel(state, hex);
    const show: StrikeAction = { id: 'show', labelKey: 'ui.strike.action.show', enabled: true };
    if (a.status === 'warning') {
      const garrisoned = a.soldierIds.length > 0; // the defenders were named when the warning began
      const defending = a.choice === 'defend';
      // The ground war (Act II): with a Drop Bay aboard, a team of Cinders can drop in before the strike lands
      const bay = groundWarOn(state) && state.rooms.some((r) => r.type === 'drop_bay');
      const dropped = (a.dropIds?.length ?? 0) > 0;
      const now = Math.max(state.minute, Math.floor(nowMs / 60_000));
      const refused = bay && !dropped ? dropRefusal(state, hex, now) : null;
      const noTeam = bay && !dropped && readyCinders(state, now).length === 0;
      const dropAction: StrikeAction[] =
        bay && !dropped
          ? [
              {
                id: 'drop',
                labelKey: 'ui.ground.action.drop_strip',
                enabled: refused === null && !noTeam,
                ...(refused
                  ? { reasonKey: refused }
                  : noTeam
                    ? { reasonKey: 'ui.ground.reason.no_team' }
                    : {}),
              },
            ]
          : [];
      lines.push({
        attackId: a.id,
        status: a.status,
        hex,
        text: t(a.story === 'convoy' ? 'ui.act2.strike.warning' : 'ui.strike.warning', {
          place,
          time: timeLeft(a.landAt, nowMs),
        }),
        detail: [
          oddsText(state, a),
          dropped ? t('ui.ground.strip.dropped', { n: a.dropIds?.length ?? 0 }) : '',
          a.story === 'convoy' ? t('ui.act2.strike.leave_note') : '',
          defending ? t('ui.strike.defending') : garrisoned ? '' : t('ui.strike.no_garrison'),
        ]
          .filter((x) => x !== '')
          .join(' '),
        tone: 'bad',
        chip: t(a.story === 'convoy' ? 'ui.act2.strike.chip' : 'ui.strike.chip_warning', {
          place,
          time: timeLeft(a.landAt, nowMs),
        }),
        actions: [
          {
            id: 'defend',
            labelKey: defending ? 'ui.strike.action.defending' : 'ui.strike.action.defend',
            enabled: garrisoned && !defending,
            ...(garrisoned ? {} : { reasonKey: 'colony.error.aegis_no_garrison' }),
            primary: !defending,
          },
          { id: 'auto', labelKey: 'ui.strike.action.auto', enabled: true },
          ...dropAction,
          { id: 'leave', labelKey: 'ui.strike.action.leave', enabled: true, danger: true },
        ],
        tap: null,
      });
    } else if (a.status === 'awaiting_battle' && a.contactAt !== null) {
      lines.push({
        attackId: a.id,
        status: a.status,
        hex,
        text: t('ui.strike.landed', {
          place,
          time: timeLeft(a.contactAt + DEFENSE_WAIT_MINUTES, nowMs),
        }),
        detail: oddsText(state, a),
        tone: 'warn',
        chip: t('ui.strike.chip_landed', { place }),
        actions: [
          {
            id: 'fight',
            labelKey: 'ui.strike.action.fight',
            enabled: !resultPending,
            ...(resultPending ? { reasonKey: 'ui.squads.reason.result_pending' } : {}),
            primary: true,
          },
          { id: 'auto', labelKey: 'ui.strike.action.auto', enabled: true },
          show,
        ],
        tap: resultPending ? null : 'fight',
      });
    } else if (a.status === 'in_battle' && a.openedAt !== null) {
      lines.push({
        attackId: a.id,
        status: a.status,
        hex,
        text: t('ui.strike.in_battle', {
          place,
          time: timeLeft(a.openedAt + DEFENSE_OPEN_MAX_MINUTES, nowMs),
        }),
        detail: '',
        tone: 'warn',
        chip: t('ui.strike.chip_battle', { place }),
        actions: [
          {
            id: 'fight',
            labelKey: 'ui.strike.action.continue',
            enabled: !resultPending,
            ...(resultPending ? { reasonKey: 'ui.squads.reason.result_pending' } : {}),
            primary: true,
          },
          show,
        ],
        tap: resultPending ? null : 'fight',
      });
    }
  }
  return lines;
}
