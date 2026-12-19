/**
 * Scenarios for the M4c ship defense tests: a founded colony put into Act I or Act II at a chosen Alert tier with the
 * Vigils overhead, optionally with the defensive rooms built and staffed, and a driver that keeps the player online.
 */
import { markSeen } from '../../src/shared/aegis/online';
import { simulate } from '../../src/shared/colony/sim';
import { autoAssignColonists } from '../../src/shared/colony/autoassign';
import type { ColonyEvent, ColonyState, Room, RoomTypeId } from '../../src/shared/colony/types';
import { applyAction } from '../../src/shared/colony/actions';
import { activateVigil, incidentsIn, isWrecked } from '../../src/shared/vault';
import { canRespond } from '../../src/shared/vault/incidents';
import { MAX_RESPONDERS } from '../../src/data/vault/balance';
import { addRoom } from '../colony/helpers';
import { founded } from '../eden/helpers';

export interface ScenarioOptions {
  seed: number;
  /** 1 or 2: the act the story is in. */
  act: 1 | 2;
  /** The Alert tier the Footprint holds the colony at (1 to 3). */
  tier: number;
  /** The Vigils overhead. */
  vigils: readonly string[];
  /** The campaign chapter (7 or later opens Skiff boardings in Act II). */
  chapter?: number;
  /** Build a staffed Shield Array and Point Defense (both tier 1), a Sensor Suite and an Armory. */
  defended?: boolean;
  startMinute?: number;
}

/** Destroyed Foundries needed (4 Footprint each) on top of the Landfall Base's 6 to hold each tier. */
const FOUNDRIES_FOR_TIER: Readonly<Record<number, number>> = { 1: 0, 2: 4, 3: 10 };

/** Rooms of the defended ship, on layers 0 and 2 (the start rooms use layers 0 and 1). */
export const DEFENSE_LAYOUT: readonly {
  type: RoomTypeId;
  layer: number;
  x: number;
  cells: number;
}[] = [
  { type: 'point_defense', layer: 0, x: 3, cells: 1 },
  { type: 'shield_array', layer: 0, x: 4, cells: 2 },
  { type: 'sensor_suite', layer: 0, x: 6, cells: 1 },
  { type: 'armory', layer: 2, x: 0, cells: 2 },
  { type: 'reactor', layer: 2, x: 2, cells: 2 },
];

export function addDefense(s: ColonyState, layout = DEFENSE_LAYOUT): Room[] {
  const rooms = layout.map((l) => addRoom(s, l.type, l.layer, l.x, l.cells));
  autoAssignColonists(s);
  return rooms;
}

export function scenario(o: ScenarioOptions): ColonyState {
  const { s } = founded(o.seed, o.startMinute ?? 0);
  s.resources.alloys = 5000;
  s.resources.rations = 2000;
  s.aegis.act = o.act;
  s.aegis.foundriesDestroyed = FOUNDRIES_FOR_TIER[o.tier] ?? 0;
  s.aegis.tier = o.tier;
  s.campaign.act = o.act;
  s.campaign.chapter = o.chapter ?? (o.act === 2 ? 5 : 2);
  s.vault.unlocks.push('shield_array', 'sensor_suite', 'point_defense');
  for (const v of o.vigils) activateVigil(s, v, s.minute);
  if (o.defended) addDefense(s);
  else autoAssignColonists(s);
  return s;
}

export interface Run {
  state: ColonyState;
  events: ColonyEvent[];
}

/**
 * Play `days` server days with the player always here (the worst case for incidents): the clock moves in short steps
 * and the player is marked as seen at each one. `tend` runs between steps (answering, repairing).
 */
export function playOnline(
  s: ColonyState,
  days: number,
  opts: { step?: number; tend?: (s: ColonyState) => ColonyState } = {},
): Run {
  const step = opts.step ?? 5;
  const end = s.minute + days * 1440;
  let state = s;
  const events: ColonyEvent[] = [];
  while (state.minute < end) {
    markSeen(state, state.minute);
    const r = simulate(state, Math.min(end, state.minute + step));
    state = r.state;
    events.push(...r.events);
    // The player holds the land: a Contested hex is never lost to the countdown in these runs.
    for (const h of state.eden.hexes) delete h.contested;
    if (opts.tend) state = opts.tend(state);
  }
  return { state, events };
}

/**
 * What an attentive player does between steps: repair every Wrecked room and send idle crew to every room that has an
 * incident (up to the room's limit). It uses only public actions, so it can never do what the rules refuse.
 */
export function tendShip(s: ColonyState): ColonyState {
  let state = s;
  for (const room of state.rooms) {
    if (isWrecked(room) && !room.construction) {
      const r = applyAction(state, { type: 'repairRoom', roomId: room.id }, state.minute);
      if (r.ok) state = r.state;
    }
  }
  const hot = [...new Set(state.vault.incidents.map((i) => i.roomId))];
  for (const roomId of hot) {
    const have = state.vault.responders.filter((r) => r.roomId === roomId).length;
    const idle = state.colonists
      .filter((c) => c.roomId === null && canRespond(state, c.id, state.minute))
      .slice(0, MAX_RESPONDERS - have)
      .map((c) => c.id);
    if (idle.length === 0 || incidentsIn(state, roomId).length === 0) continue;
    const r = applyAction(state, { type: 'sendCrew', roomId, colonistIds: idle }, state.minute);
    if (r.ok) state = r.state;
  }
  return state;
}
