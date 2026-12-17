/** Choosing and sending crew to a room's incidents (shared by the Bridge's auto-answer, the prologue and the action). */
import { isStriking } from '../colony/core';
import type { Colonist, ColonyEvent, ColonyState, Room, SkillId } from '../colony/types';
import { canRespond } from './incidents';
import { incidentsIn } from './rooms';

/** Ids are a letter and a counter. */
export const numeric = (id: string): number => Number(id.slice(1));

/** Pick `count` crew to send: idle crew first, then soldiers aboard; best at `skill` first, then by id. */
export function pickIdle(s: ColonyState, count: number, skill: SkillId, now: number): Colonist[] {
  const idle = (c: Colonist): boolean =>
    c.roomId === null && canRespond(s, c.id, now) && !isStriking(c);
  const rank = (a: Colonist, b: Colonist): number =>
    b.skills[skill] - a.skills[skill] || numeric(a.id) - numeric(b.id);
  const crew = s.colonists.filter((c) => idle(c) && !c.soldier?.active).sort(rank);
  const soldiers = s.colonists.filter((c) => idle(c) && c.soldier?.active).sort(rank);
  return [...crew, ...soldiers].slice(0, count);
}

/** Put colonists into a room's answer (they leave their jobs; they go back when the room's incidents end). */
export function sendTo(
  s: ColonyState,
  room: Room,
  ids: readonly string[],
  auto: boolean,
  now: number,
  events: ColonyEvent[],
): void {
  const first = incidentsIn(s, room.id)[0];
  const sent: string[] = [];
  for (const id of ids) {
    const c = s.colonists.find((x) => x.id === id);
    if (!c) continue;
    s.vault.responders.push({ id, roomId: room.id, from: c.roomId, auto });
    c.roomId = null;
    sent.push(id);
  }
  if (sent.length > 0 && first) {
    events.push({
      type: 'crew_sent',
      minute: now,
      incidentId: first.id,
      roomId: room.id,
      colonistIds: sent,
      auto,
    });
  }
}
