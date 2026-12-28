/** Creating, copying and (de)serializing the colony state. */
import { cloneHangar, newHangar } from '../hangar/state';
import {
  COLONY_VERSION,
  START_COLONISTS,
  START_LAYERS_OPEN,
  START_RESOURCES,
  START_ROOMS,
} from '../../data/colony/balance';
import { generateEden } from '../eden/generate';
import { newAegis } from '../aegis/schedule';
import { cloneCampaign, newCampaign } from '../campaign/state';
import { cloneCalls } from '../calls/state';
import { cloneSignal } from '../signal/state';
import { cloneGround, newGround } from '../ground/state';
import { cloneKindlings, emptyKindlings } from '../kindlings/state';
import { cloneResearch, newResearch } from '../research/state';
import { cloneMilitary, newMilitary } from '../soldiers/state';
import { cloneVault, newVault } from '../vault/state';
import { Rng } from '../rng';
import { autoAssignColonists } from './autoassign';
import { generateColonists } from './colonists';
import { migrateColony } from './migrate';
import type { AegisState, Attack, ColonyState, Colonist, EdenState, Mission, Room } from './types';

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
    sectionsOpen: 0,
    hangar: newHangar(),
    hungry: false,
    nextId,
    eden: generateEden(seed, minute), // its own generator: `rng` above is never used for the map
    missions: [],
    intel: {},
    aegis: newAegis(seed, minute),
    vault: newVault(),
    campaign: newCampaign('unstarted'),
    research: newResearch(),
    military: newMilitary(),
    kindlings: emptyKindlings(),
    ground: newGround(),
  };
  autoAssignColonists(state); // the starting rooms are staffed from minute 0
  return state;
}

function cloneColonist(c: Colonist): Colonist {
  // traits and skills are never mutated by the rules, so they are shared.
  return c.soldier ? { ...c, soldier: { ...c.soldier } } : { ...c };
}

function cloneMission(m: Mission): Mission {
  const out: Mission = { ...m, soldierIds: [...m.soldierIds] };
  if (m.modifiers) out.modifiers = [...m.modifiers];
  if (m.event) out.event = { ...m.event, ...(m.event.done ? { done: { ...m.event.done } } : {}) };
  if (m.support)
    out.support = {
      ...m.support,
      ...(m.support.reinforce ? { reinforce: [...m.support.reinforce] } : {}),
    };
  if (m.result) {
    out.result = {
      ...m.result,
      loot: { ...m.result.loot },
      xp: { ...m.result.xp },
      kills: { ...m.result.kills },
      injured: [...m.result.injured],
      dead: [...m.result.dead],
    };
  }
  return out;
}

function cloneAegis(a: AegisState): AegisState {
  return {
    ...a,
    attacks: a.attacks.map((x) => {
      const out: Attack = { ...x, soldierIds: [...x.soldierIds] };
      if (x.dropIds) out.dropIds = [...x.dropIds];
      if (x.pendingResult) {
        out.pendingResult = {
          ...x.pendingResult,
          soldiers: x.pendingResult.soldiers.map((e) => ({ ...e })),
        };
      }
      return out;
    }),
  };
}

function cloneRoom(r: Room): Room {
  return r.construction ? { ...r, construction: { ...r.construction } } : { ...r };
}

function cloneEden(e: EdenState): EdenState {
  return {
    hexes: e.hexes.map((h) => (h.contested ? { ...h, contested: { ...h.contested } } : { ...h })),
    landing: e.landing,
    settlements: e.settlements.map((st) => {
      const copy = {
        ...st,
        held: [...st.held],
        crewOrder: [...st.crewOrder],
        stockpile: { ...st.stockpile },
      };
      if (st.job) copy.job = { ...st.job };
      else delete copy.job;
      return copy;
    }),
    shuttle: {
      ...e.shuttle,
      down: [...e.shuttle.down],
      bound: { ...e.shuttle.bound },
      up: [...e.shuttle.up],
      upgrades: [...e.shuttle.upgrades],
      ...(e.shuttle.second ? { second: { ...e.shuttle.second } } : {}),
    },
  };
}

/** Deep copy (structurally shares only the never-mutated colonist skills and traits). */
export function cloneState(s: ColonyState): ColonyState {
  const out: ColonyState = {
    ...s,
    resources: { ...s.resources },
    colonists: s.colonists.map(cloneColonist),
    rooms: s.rooms.map(cloneRoom),
    eden: cloneEden(s.eden),
    missions: s.missions.map(cloneMission),
    intel: { ...s.intel },
    aegis: cloneAegis(s.aegis),
    vault: cloneVault(s.vault),
    campaign: cloneCampaign(s.campaign),
    research: cloneResearch(s.research),
    military: cloneMilitary(s.military),
    kindlings: cloneKindlings(s.kindlings),
    ground: cloneGround(s.ground),
    hangar: cloneHangar(s.hangar),
  };
  if (s.signal) out.signal = cloneSignal(s.signal);
  if (s.met) out.met = [...s.met];
  if (s.calls) out.calls = cloneCalls(s.calls);
  if (s.priorities) out.priorities = [...s.priorities];
  if (s.dig) out.dig = { ...s.dig };
  else delete out.dig;
  return out;
}

export function serializeColony(state: ColonyState): string {
  return JSON.stringify(state);
}

export function deserializeColony(json: string): ColonyState {
  return migrateColony(json);
}
