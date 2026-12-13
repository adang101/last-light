/** Creating, copying and (de)serializing the colony state. */
import {
  COLONY_VERSION,
  START_COLONISTS,
  START_LAYERS_OPEN,
  START_RESOURCES,
  START_ROOMS,
} from '../../data/colony/balance';
import { Rng } from '../rng';
import { autoAssignColonists } from './autoassign';
import { generateColonists } from './colonists';
import type { ColonyState, Colonist, Room } from './types';

export const MINUTES_PER_DAY = 1440;

/** Server day index (UTC) of a server minute. */
export function dayOf(minute: number): number {
  return Math.floor(minute / MINUTES_PER_DAY);
}

export function createColony(seed: number, minute: number): ColonyState {
  const rng = new Rng(seed);
  const colonists = generateColonists(rng, START_COLONISTS, 1);
  let nextId = 1;
  const rooms: Room[] = START_ROOMS.map(([type, layer, x, cells]) => ({
    id: `r${nextId++}`,
    type,
    layer,
    x,
    cells,
    tier: 1,
    tray: 0,
    powered: true,
  }));
  const state: ColonyState = {
    version: COLONY_VERSION,
    seed,
    rngState: rng.getState(),
    minute,
    lastCryoDay: dayOf(minute),
    resources: { ...START_RESOURCES },
    colonists,
    rooms,
    layersOpen: START_LAYERS_OPEN,
    hungry: false,
    nextId,
  };
  autoAssignColonists(state); // the starting rooms are staffed from minute 0
  return state;
}

function cloneColonist(c: Colonist): Colonist {
  // traits and skills are never mutated by the rules, so they are shared.
  return { ...c };
}

function cloneRoom(r: Room): Room {
  return r.construction ? { ...r, construction: { ...r.construction } } : { ...r };
}

/** Deep copy (structurally shares only the never-mutated colonist skills and traits). */
export function cloneState(s: ColonyState): ColonyState {
  const out: ColonyState = {
    ...s,
    resources: { ...s.resources },
    colonists: s.colonists.map(cloneColonist),
    rooms: s.rooms.map(cloneRoom),
  };
  if (s.dig) out.dig = { ...s.dig };
  else delete out.dig;
  return out;
}

export function serializeColony(state: ColonyState): string {
  return JSON.stringify(state);
}

export function deserializeColony(json: string): ColonyState {
  const parsed = JSON.parse(json) as Partial<ColonyState> | null;
  if (!parsed || typeof parsed !== 'object' || parsed.version !== COLONY_VERSION) {
    throw new Error(`colony save version mismatch (expected ${COLONY_VERSION})`);
  }
  return parsed as ColonyState;
}
