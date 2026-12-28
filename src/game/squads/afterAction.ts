/**
 * The after-action sheet and toast for a mission that resolved while the player was in the game (pure). The sheet is
 * a snapshot taken at the moment of resolution: the fallen leave the colony then, so their names come from the state
 * before. The loot and XP are delivered, and ranks given, when the squad is home (the sheet says so).
 */
import { gesture } from '../ui/pointer';
import { nobodyOut } from '../../shared/calls/mission';
import { t } from '../../i18n';
import { sheetRows } from '../story/pages';
import { getSite } from '../../data/campaign/chapters';
import type { ColonyEvent, ColonyState, Mission } from '../../shared/colony';
import { isSuccess } from '../../shared/missions/autoresolve';
import type { Row } from '../colony/colonyText';
import type { PanelAction } from '../colony/interaction';
import { resultRows } from './missionSheet';
import { callAfterLines } from '../battle/callBattle';
import type { Tone } from './rosterText';
import { nameOf, placeLabel, kindName } from './squadText';

export type ResolvedEvent = Extract<ColonyEvent, { type: 'mission_resolved' }>;

export interface AfterAction {
  missionId: string;
  /** The toast line. */
  toast: string;
  tone: Tone;
  rows: Row[];
  /** A tap on the toast opens another sheet instead (the Alert sheet), when set; `signal` marks the Signal sheet, `event` a mid-mission decision card. */
  opens?: 'alert' | 'signal' | 'event' | 'store';
  /** Rows worded again each second while the sheet is open (the Alert sheet's countdowns). */
  live?: () => Row[];
  /** The sheet's buttons (the Signal sheet's), read again whenever the rows are. */
  actions?: () => PanelAction[];
  /** The buttons stand above the rows. */
  actionsFirst?: boolean;
  /** The sheet closed or gave way to another (the store's art is released). */
  onClose?: () => void;
}

const toneOf = (outcome: ResolvedEvent['outcome'], dead: number): Tone =>
  dead > 0 || outcome === 'failure' ? 'bad' : outcome === 'partial' ? 'warn' : 'ok';

/** What a story mission's win meant, told with the result. */
function winRows(m: Mission): Row[] {
  const key = m.story && m.result && isSuccess(m.result.outcome) ? getSite(m.story)?.winKey : null;
  return key ? sheetRows(t(key)) : [];
}

/**
 * The after-action of a resolution. `state` is the colony after it (the mission is still listed, heading home);
 * `before` the colony just before, where the fallen can still be named. Null when the mission is not in `state`.
 */
export function afterAction(
  state: ColonyState,
  before: ColonyState,
  e: Pick<ResolvedEvent, 'missionId'>,
): AfterAction | null {
  const m = state.missions.find((x) => x.id === e.missionId);
  if (!m?.result) return null;
  const names = (id: string) => nameOf(id, state, before);
  const kind = kindName(m);
  const place = placeLabel(state, m.hex);
  // a rescue call with nobody brought out failed, however the fighting went
  const callFailed = m.callKind !== undefined && nobodyOut({ archetype: m.callKind }, m.result);
  return {
    missionId: m.id,
    toast: gesture('ui.squads.after.toast', {
      kind,
      place,
      outcome: t(
        `mission.outcome.${m.result.extracted ? 'extracted' : callFailed ? 'failure' : m.result.outcome}`,
      ),
    }),
    tone: m.result.extracted
      ? 'warn'
      : callFailed
        ? 'bad'
        : toneOf(m.result.outcome, m.result.dead.length),
    rows: [
      { kind: 'title', text: t('ui.squads.after.title', { kind, place }) },
      ...(callFailed && !m.result.extracted
        ? [{ kind: 'warn', text: t('battle.after.call_failed') } satisfies Row]
        : []),
      {
        kind: 'sub',
        text: t(
          m.result.extracted
            ? 'ui.squads.after.how_extracted'
            : m.mode === 'auto'
              ? 'ui.squads.after.how_auto'
              : m.result.auto
                ? 'ui.squads.after.how_unattended'
                : 'ui.squads.after.how_hand',
        ),
      },
      ...resultRows(m, names, state),
      // M4k: what the call came to, and what a false call's beacon was
      ...(m.result.extracted
        ? []
        : callAfterLines(state, m.id, {
            outcome: m.result.outcome,
            auto: m.result.auto,
            dead: m.result.dead,
            ...(m.result.survivors !== undefined ? { survivors: m.result.survivors } : {}),
          }).map((text): Row => ({ kind: 'text', text }))),
      ...winRows(m),
    ],
  };
}
