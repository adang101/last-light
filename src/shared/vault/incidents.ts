/**
 * Starting, ending and wrecking things in the vault: shared by the step, the triggers, the prologue and the
 * actions. Every function mutates the state it is given (callers pass their own copy) and appends events.
 */
import { fliesKindling } from '../hangar/rules';
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import {
  INCIDENTS,
  LANCE_DAMAGE,
  MAX_INTEGRITY,
  PROLOGUE_FIRE_STRENGTH,
} from '../../data/vault/balance';
import { autoAssignColonists } from '../colony/autoassign';
import { isAboard } from '../colony/colonists';
import { isStriking } from '../colony/core';
import type {
  ColonyEvent,
  ColonyState,
  Incident,
  IncidentKind,
  IncidentSource,
  Room,
} from '../colony/types';
import { crewIn, incidentsIn, integrityOf, isHullRing, isInjured } from './rooms';
import { advanceBoarders } from './route';

/** A new incident in a room. It starts acting on the next minute. */
export function startIncident(
  s: ColonyState,
  kind: IncidentKind,
  room: Room,
  source: IncidentSource,
  now: number,
  events: ColonyEvent[],
): Incident {
  const strength =
    source === 'prologue' && kind === 'fire' ? PROLOGUE_FIRE_STRENGTH : INCIDENTS[kind].strength;
  const incident: Incident = {
    id: `i${s.vault.nextId++}`,
    kind,
    roomId: room.id,
    source,
    strength,
    max: strength,
    startedAt: now,
  };
  s.vault.incidents.push(incident);
  room.down = true;
  events.push({
    type: 'incident_started',
    minute: now,
    incidentId: incident.id,
    kind,
    roomId: room.id,
    source,
  });
  return incident;
}

/** Colonists in the room's answer: its working crew and its responders, counted once. */
export function answeringCount(s: ColonyState, roomId: string, now: number): number {
  const ids = new Set(crewIn(s, roomId, now).map((c) => c.id));
  for (const r of s.vault.responders) if (r.roomId === roomId) ids.add(r.id);
  return ids.size;
}

/** Send the room's responders back to where they were (their old room if it has a free place, else idle). */
export function releaseResponders(s: ColonyState, roomId: string): boolean {
  let moved = false;
  const keep = [];
  for (const r of s.vault.responders) {
    if (r.roomId !== roomId) {
      keep.push(r);
      continue;
    }
    const c = s.colonists.find((x) => x.id === r.id);
    if (!c) continue;
    moved = true;
    const home = r.from === null ? undefined : s.rooms.find((x) => x.id === r.from);
    if (home && !home.construction && (home.integrity ?? MAX_INTEGRITY) > 0) {
      const cap = slotsOf(getRoomDef(home.type), home.cells);
      const there = s.colonists.filter((x) => x.roomId === home.id && !x.building).length;
      c.roomId = there < cap ? home.id : null;
    } else {
      c.roomId = null;
    }
  }
  s.vault.responders = keep;
  return moved;
}

export function resolveIncident(
  s: ColonyState,
  incident: Incident,
  now: number,
  events: ColonyEvent[],
  wrecked = false,
): void {
  const answered = answeringCount(s, incident.roomId, now);
  s.vault.incidents.splice(s.vault.incidents.indexOf(incident), 1);
  events.push({
    type: 'incident_resolved',
    minute: now,
    incidentId: incident.id,
    kind: incident.kind,
    roomId: incident.roomId,
    answered,
    wrecked,
  });
  if (incidentsIn(s, incident.roomId).length === 0) releaseResponders(s, incident.roomId);
}

/** A room at 0 integrity: its incidents burn out with it, and it stays offline until repaired. */
export function wreckRoom(s: ColonyState, room: Room, now: number, events: ColonyEvent[]): void {
  room.integrity = 0;
  room.down = true;
  // Boarders (M4c) cut into the next room toward the Bridge when their room is wrecked; everything else burns out.
  for (const i of [...incidentsIn(s, room.id)]) {
    if (i.kind === 'boarding' && advanceBoarders(s, i, now, events)) continue;
    resolveIncident(s, i, now, events, true);
  }
  releaseResponders(s, room.id);
  // Nobody keeps a post in a wreck: its crew go looking for work elsewhere (a repairer stays: they are the builder).
  const freed = s.colonists.filter((c) => c.roomId === room.id && !c.building).map((c) => c.id);
  for (const c of s.colonists) if (freed.includes(c.id)) c.roomId = null;
  if (freed.length > 0) autoAssignColonists(s, new Set(freed));
  events.push({ type: 'room_wrecked', minute: now, roomId: room.id });
}

/** Take integrity off a room; at 0 it is Wrecked. Returns whether it was wrecked. */
export function damageRoom(
  s: ColonyState,
  room: Room,
  amount: number,
  now: number,
  events: ColonyEvent[],
): boolean {
  if (amount <= 0) return false;
  const left = integrityOf(room) - amount;
  if (left <= 0) {
    wreckRoom(s, room, now, events);
    return true;
  }
  room.integrity = left;
  return false;
}

/**
 * A Vigil lance reaches a room: 50 integrity at once and a fire, and a hull breach as well on the hull ring (bible:
 * "Incident kinds"). The prologue's strikes (`source` 'prologue') carry the big fire it needs.
 */
export function lanceHit(
  s: ColonyState,
  room: Room,
  now: number,
  events: ColonyEvent[],
  source: IncidentSource = 'lance',
  damage = LANCE_DAMAGE,
): void {
  if (damageRoom(s, room, damage, now, events)) return;
  startIncident(s, 'fire', room, source, now, events);
  if (isHullRing(room)) startIncident(s, 'breach', room, source, now, events);
}

/** Crew who can be sent from where they are: aboard, well, not building and not already answering. */
export function canRespond(s: ColonyState, id: string, now: number): boolean {
  const c = s.colonists.find((x) => x.id === id);
  return (
    c !== undefined &&
    isAboard(s, c) &&
    !c.building &&
    !isInjured(c, now) &&
    !isStriking(c) &&
    s.eden.shuttle.pilot !== id && // the pilot at the stick answers nothing (M4j)
    !fliesKindling(s, id) &&
    !s.vault.responders.some((r) => r.id === id)
  );
}
