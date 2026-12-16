/**
 * The prologue's three simultaneous lance strikes (bible: "Prologue: The Last Burn"). The campaign (M3e part 2)
 * calls `strikePrologue` with the three rooms it names. The crew can only reach one in time: the player sends them
 * into the room they choose (`sendCrew`, one room only), the Bridge picks the first room when nobody has chosen
 * within `PROLOGUE_AUTO_MINUTES`, and the other rooms burn to Wrecked. The saved room is held: its fire no longer
 * costs integrity, so exactly the room the crew were sent to survives.
 */
import { MAX_RESPONDERS } from '../../data/vault/balance';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { pickIdle, sendTo } from './crew';
import { lanceHit } from './incidents';
import { incidentsIn, isWrecked } from './rooms';

/** Strike the given rooms at once. Nothing is auto-answered; `PROLOGUE_AUTO_MINUTES` later the Bridge chooses. */
export function strikePrologue(
  s: ColonyState,
  roomIds: readonly string[],
  now: number,
  events: ColonyEvent[] = [],
): ColonyEvent[] {
  s.vault.prologue = { roomIds: [...roomIds], startedAt: now, saved: null };
  for (const id of roomIds) {
    const room = s.rooms.find((r) => r.id === id);
    if (room && !isWrecked(room)) lanceHit(s, room, now, events, 'prologue');
  }
  return events;
}

/** Mark the chosen room as the one the crew hold. Returns whether anything changed. */
export function holdRoom(s: ColonyState, roomId: string): boolean {
  const p = s.vault.prologue;
  if (!p || p.saved !== null) return false;
  p.saved = roomId;
  for (const i of incidentsIn(s, roomId)) i.contained = true;
  return true;
}

/** The Bridge sends crew into the room (the player did not choose in time). */
export function chooseProloguePlace(
  s: ColonyState,
  roomId: string,
  now: number,
  events: ColonyEvent[],
): boolean {
  const room = s.rooms.find((r) => r.id === roomId);
  if (!room || !holdRoom(s, roomId)) return false;
  sendTo(
    s,
    room,
    pickIdle(s, MAX_RESPONDERS, 'engineering', now).map((c) => c.id),
    true,
    now,
    events,
  );
  return true;
}
