/**
 * The defensive rooms (M4c; bible: "Defensive rooms"): what Point Defense stops, who the Armory arms, what a Chapel
 * gives. Read-only helpers over the state, so the step, the shuttle and the screens' models all read one answer. An
 * unstaffed defensive room does nothing: the numbers here are scaled by crew who are really at their posts.
 */
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import { ARMORY_ARMS, CHAPEL_MORALE, POINT_DEFENSE_STOP } from '../../data/vault/balance';
import { spotterBlock } from '../kindlings/pilots';
import { isAboard } from '../colony/colonists';
import type { Colonist, ColonyState, Room } from '../colony/types';
import { numeric } from './crew';
import { crewIn, isInjured } from './rooms';

/** A room that stands and works: finished, not offline (an incident, or Wrecked) and powered. */
export const standing = (r: Room): boolean => !r.construction && !r.down && r.powered;

/** Share of a room's crew places filled by crew who are there, 0 to 1 (a room that takes nobody counts as full). */
export function staffing(s: ColonyState, room: Room, now: number): number {
  const slots = slotsOf(getRoomDef(room.type), room.cells);
  if (slots <= 0) return 1;
  return Math.min(1, crewIn(s, room.id, now).length / slots);
}

/** Is Covering fire cooling down: a run flew with it less than 30 minutes ago. */
export const coveringCooling = (s: Pick<ColonyState, 'vault'>, now: number): boolean =>
  now < s.vault.coveringUntil;

/**
 * The percent of boarding craft Point Defense stops: each standing room stops its tier's share, scaled by how full its
 * crew is, and several rooms stop independently. Nothing while Covering fire has the rooms offline.
 */
export function pointDefenseStop(s: ColonyState, now: number = s.minute): number {
  if (coveringCooling(s, now)) return 0;
  let miss = 1;
  let spotter = 0; // one Kindling pilot posted in a standing room adds its points (M4j), once
  for (const r of s.rooms) {
    if (r.type !== 'point_defense' || !standing(r)) continue;
    const share = ((POINT_DEFENSE_STOP[r.tier - 1] as number) / 100) * staffing(s, r, now);
    miss *= 1 - share;
    if (spotter === 0) spotter = spotterBlock(crewIn(s, r.id, now));
  }
  return Math.min(100, Math.round((1 - miss) * 10000 + spotter * 100) / 100);
}

/** Can the shuttle fly with Covering fire at `now`: a Point Defense room stands, has a crew member at its post, and is not cooling. */
export function coveringReady(s: ColonyState, now: number = s.minute): boolean {
  if (coveringCooling(s, now)) return false;
  return s.rooms.some(
    (r) => r.type === 'point_defense' && standing(r) && crewIn(s, r.id, now).length > 0,
  );
}

/** How many crew the Armory arms: its tier's number for each standing Armory with at least one crew member working in it. */
export function armoryCapacity(s: ColonyState, now: number = s.minute): number {
  let cap = 0;
  for (const r of s.rooms) {
    if (r.type !== 'armory' || !standing(r) || crewIn(s, r.id, now).length === 0) continue;
    cap += ARMORY_ARMS[r.tier - 1] as number;
  }
  return cap;
}

const canBeArmed = (s: ColonyState, c: Colonist, now: number): boolean =>
  isAboard(s, c) && !isInjured(c, now) && !c.soldier?.active;

/**
 * Who is armed against boarders: every soldier aboard (always), then up to the Armory's capacity of the other crew.
 * The player's `armed` list is armed first, in order; the rest of the places go to the best Combat first, then by id.
 */
export function armedIds(s: ColonyState, now: number = s.minute): Set<string> {
  const out = new Set<string>();
  for (const c of s.colonists) if (c.soldier?.active && isAboard(s, c)) out.add(c.id);
  let room = armoryCapacity(s, now);
  if (room <= 0) return out;
  for (const id of s.vault.armed) {
    if (room <= 0) break;
    const c = s.colonists.find((x) => x.id === id);
    if (c && !out.has(id) && canBeArmed(s, c, now)) {
      out.add(id);
      room--;
    }
  }
  const rest = s.colonists
    .filter((c) => !out.has(c.id) && canBeArmed(s, c, now))
    .sort((a, b) => b.skills.combat - a.skills.combat || numeric(a.id) - numeric(b.id));
  for (const c of rest) {
    if (room <= 0) break;
    out.add(c.id);
    room--;
  }
  return out;
}

/** The morale a Chapel gives every ship colonist when somebody is lost: the best standing Chapel's tier, 0 without one. */
export function chapelBonus(s: Pick<ColonyState, 'rooms'>): number {
  let best = 0;
  for (const r of s.rooms) {
    if (r.type === 'chapel' && standing(r))
      best = Math.max(best, CHAPEL_MORALE[r.tier - 1] as number);
  }
  return best;
}

/** Is there a standing Chapel (the Memorial Wall can be visited)? */
export const hasChapel = (s: Pick<ColonyState, 'rooms'>): boolean =>
  s.rooms.some((r) => r.type === 'chapel' && standing(r));
