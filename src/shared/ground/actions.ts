/** The ground war's actions (M4e): answering a mid-mission event, support options, Extraction, the Cinder course, relaxed timers. */
import type { ColonyAction, ColonyErrorKey, ColonyEvent, ColonyState } from '../colony/types';
import { dropToDefend, trainCinder } from './cinders';
import { answerError, settleEvent } from './midMission';
import { callSupport, extractSquad } from './support';

export type GroundAction = Extract<
  ColonyAction,
  {
    type:
      | 'answerMissionEvent'
      | 'callSupport'
      | 'extractSquad'
      | 'trainCinder'
      | 'setRelaxedTimers'
      | 'dropToDefend';
  }
>;
export const GROUND_ACTION_TYPES: readonly GroundAction['type'][] = [
  'answerMissionEvent',
  'callSupport',
  'extractSquad',
  'trainCinder',
  'setRelaxedTimers',
  'dropToDefend',
];
export const isGroundAction = (a: ColonyAction): a is GroundAction =>
  (GROUND_ACTION_TYPES as readonly string[]).includes(a.type);

export type GroundOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };

export function performGround(s: ColonyState, a: GroundAction): GroundOutcome {
  switch (a.type) {
    case 'answerMissionEvent': {
      const m = s.missions.find((x) => x.id === a.missionId);
      const bad = answerError(m, a.choice);
      if (bad || !m) return { error: bad ?? 'colony.error.event_none' };
      const events: ColonyEvent[] = [];
      settleEvent(s, m, a.choice, 'answered', s.minute, events);
      return { ok: true, events };
    }
    case 'callSupport':
      return callSupport(s, a);
    case 'extractSquad':
      return extractSquad(s, a);
    case 'trainCinder':
      return trainCinder(s, a);
    case 'dropToDefend':
      return dropToDefend(s, a);
    case 'setRelaxedTimers': {
      if (a.mode === 'standard') delete s.ground.relaxed;
      else if (a.mode === 'doubled' || a.mode === 'off') s.ground.relaxed = a.mode;
      else return { error: 'colony.error.relaxed_bad' };
      return { ok: true, events: [] };
    }
  }
}
