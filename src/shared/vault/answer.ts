/**
 * Answer per minute (bible: "How an incident plays"): for each crew member in the room, their answering skill / 5
 * (an average 5 counts as 1; a matching trait doubles it), times 1.5 for armed crew against boarders, times
 * (1 + the Bridge bonus). The answering skill is Combat against boarders and Engineering against everything else.
 * The Bridge bonus is the sum of the Bridge crew's Command as a percentage, up to +30% (+40% with Wren's trust).
 */
import { TRAITS } from '../../data/colony/traits';
import {
  ANSWER_SKILL_NORM,
  ANSWER_TRAIT_MULT,
  ARMED_BOARDER_MULT,
  BRIDGE_BONUS_CAP,
  INCIDENTS,
} from '../../data/vault/balance';
import { bridgeCap } from '../campaign/trust';
import type { Colonist, ColonyState, Incident, Room, SkillId } from '../colony/types';
import { armedIds } from './defense';
import { crewIn, isInjured, respondersIn } from './rooms';

/** Boarding parties: the incidents that Combat answers and armed crew fight at 1.5 times. */
export const isBoarders = (kind: Incident['kind']): boolean =>
  kind === 'boarding' || kind === 'lamprey';

/** The Bridge's crew bonus as a fraction (0 to 0.3): their Command skills added up, in percent. */
export function bridgeBonus(s: ColonyState): number {
  const now = s.minute;
  let sum = 0;
  for (const room of s.rooms) {
    if (room.type !== 'command_bunker' || room.construction || room.down) continue;
    for (const c of crewIn(s, room.id, now)) sum += c.skills.command;
  }
  return Math.min(bridgeCap(s, BRIDGE_BONUS_CAP), sum) / 100; // Wren's trust raises the cap to 40%
}

/** One colonist's answer per minute in a room, before the Bridge bonus. */
export function answerOf(c: Colonist, room: Pick<Room, 'type'>, skill: SkillId): number {
  const matching = c.traits.some((id) => TRAITS.find((t) => t.id === id)?.doublesIn === room.type);
  return (c.skills[skill] / ANSWER_SKILL_NORM) * (matching ? ANSWER_TRAIT_MULT : 1);
}

/** Who answers in a room right now: its crew and its responders (the prologue's cut-off rooms have no resident crew). */
export function answerers(s: ColonyState, room: Room, residents: boolean): Colonist[] {
  const out = residents ? [...crewIn(s, room.id, s.minute)] : [];
  for (const c of respondersIn(s, room.id)) if (!isInjured(c, s.minute)) out.push(c);
  return out;
}

/**
 * Points per minute the room's crew take off an incident. `incident` picks the answering skill (Combat against
 * boarders) and whether the room's resident crew count (the prologue's unsaved rooms are cut off).
 */
export function answerPerMinute(
  s: ColonyState,
  incident: Pick<Incident, 'kind' | 'roomId' | 'source' | 'contained'>,
): number {
  const room = s.rooms.find((r) => r.id === incident.roomId);
  if (!room) return 0;
  const skill = INCIDENTS[incident.kind].skill;
  const residents = incident.source !== 'prologue' || incident.contained === true;
  const armed = isBoarders(incident.kind) ? armedIds(s) : null;
  let sum = 0;
  for (const c of answerers(s, room, residents)) {
    sum += answerOf(c, room, skill) * (armed?.has(c.id) ? ARMED_BOARDER_MULT : 1);
  }
  return sum * (1 + bridgeBonus(s));
}
