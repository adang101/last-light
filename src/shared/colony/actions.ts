/**
 * Player actions. Both entry points first simulate to `minute`, then validate and apply the action on the
 * simulated state. Inputs are never mutated. On failure `ok` is false, `error` names the reason, and `state`
 * is the simulated state (time has still passed) with the simulation's events and nothing from the action.
 */
import { onTheRoad } from './colonists';
import { getRoomDef, ROOMS, slotsOf, takesCrew, pricedCells } from '../../data/colony/rooms';
import { isHangarAction, performHangar } from '../hangar/actions';
import { fliesKindling } from '../hangar/rules';
import { nextSection, occupied, placeRefusal, roomRect, sectionLock } from './grid';
import {
  BUILD_MINUTES_BY_CELLS,
  DEMOLISH_REFUND,
  DIG_COST_PER_LAYER,
  DIG_MINUTES_PER_LAYER,
  MAX_LAYERS,
  TIER3_COST_MULT,
  TIER3_MINUTES,
  TIER3_SALVAGE,
  UPGRADE_COST_MULT,
  UPGRADE_MINUTES,
} from '../../data/colony/balance';
import { isEdenAction, performEden } from '../eden/actions';
import { orderWake, wakeRefusal } from '../eden/cryo';
import { isAegisAction, openDefense, performAegis, reportDefense } from '../aegis/actions';
import { markSeen } from '../aegis/online';
import { isMissionAction, performMission } from '../missions/actions';
import { isCampaignAction, performCampaign } from '../campaign/actions';
import {
  isOpeningAction,
  openOnDuringOpening,
  performOpening,
  progressOpening,
  slipBuild,
} from '../campaign/opening';
import { isKindlingAction, performKindling } from '../kindlings/actions';
import { isStoreAction, performStore } from '../store/actions';
import { isSignalAction, performSignal } from '../signal/actions';
import { isGroundAction, performGround } from '../ground/actions';
import { isResearchAction, performResearch } from '../research/actions';
import { deckOpen } from '../research/effects';
import { tier3Lock } from '../research/rules';
import { fixedUpgrade, isSoldierAction, performSoldier } from '../soldiers/actions';
import { isVaultAction, performVault } from '../vault/actions';
import { isWrecked } from '../vault/rooms';
import { callById } from '../calls/mission';
import { closeCall } from '../calls/step';
import { isStriking, storageCap, trayResource } from './core';
import { autoAssignColonists } from './autoassign';
import { simulate } from './sim';
import { cloneState } from './state';
import type {
  Colonist,
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyResult,
  ColonyState,
  Room,
  RoomDef,
} from './types';

type Outcome = { error: ColonyErrorKey } | { events: ColonyEvent[] };

const fail = (error: ColonyErrorKey): Outcome => ({ error });
const done = (events: ColonyEvent[] = []): Outcome => ({ events });

/** Build cost: `def.cost` Alloys per cell (catalog costs are per cell, so a 2-cell Mess Hall costs 2 x 150). */
export function buildCost(def: RoomDef, cells: number): number {
  return def.cost * pricedCells(def, cells);
}

/** Upgrade cost: `def.cost x UPGRADE_COST_MULT` per cell. */
export function upgradeCost(def: RoomDef, cells: number): number {
  return Math.ceil(def.cost * UPGRADE_COST_MULT) * pricedCells(def, cells);
}

/** Tier 3 upgrade cost in Alloys (M4a): 6 times the base cost per cell. The 20 Precursor salvage is `TIER3_SALVAGE`. */
export function tier3Cost(def: RoomDef, cells: number): number {
  return def.cost * TIER3_COST_MULT * pricedCells(def, cells);
}

/** What the room cost in Alloys in total (tier 1 build, plus each upgrade it has had): the demolish refund base. */
export function paidFor(room: Room): number {
  const def = getRoomDef(room.type);
  return (
    buildCost(def, room.cells) +
    (room.tier >= 2 ? upgradeCost(def, room.cells) : 0) +
    (room.tier >= 3 ? tier3Cost(def, room.cells) : 0)
  );
}

/** Why a room of this type and width cannot stand at this deck and column, or null when it can. */
function placeError(
  s: ColonyState,
  type: Room['type'],
  layer: number,
  x: number,
  cells: number,
  ignoreId?: string,
): ColonyErrorKey | null {
  const at = roomRect({ type, layer, x, cells });
  const refused = placeRefusal(s, at);
  if (refused !== null) return `colony.error.${refused}`;
  return occupied(s.rooms, at, ignoreId) ? 'colony.error.occupied' : null;
}

function workersIn(s: ColonyState, roomId: string): Colonist[] {
  return s.colonists.filter((c) => c.roomId === roomId && !c.building);
}

/** Colonists on Eden, waiting in the Shuttle Bay, at the shuttle's stick, or on the soldier roster take no ship jobs. */
function unavailable(s: ColonyState, c: Colonist): ColonyErrorKey | null {
  if (onTheRoad(c)) return 'colony.error.on_the_road';
  if (c.settlementId !== null) return 'colony.error.eden_away';
  if (s.eden.shuttle.down.includes(c.id)) return 'colony.error.eden_queued';
  if (s.eden.shuttle.pilot === c.id) return 'colony.error.kindling_at_stick'; // one post at a time (M4j)
  if (fliesKindling(s, c.id)) return 'colony.error.pilot_taken';
  if (c.soldier?.missionId) return 'colony.error.mission_busy';
  if (c.soldier?.active) return 'colony.error.soldier_enlisted';
  if ((c.injuredUntil ?? 0) > s.minute) return 'colony.error.injured';
  return null;
}

function checkBuilder(s: ColonyState, builderId: string): Colonist | ColonyErrorKey {
  const b = s.colonists.find((c) => c.id === builderId);
  if (!b) return 'colony.error.unknown_colonist';
  const away = unavailable(s, b);
  if (away) return away;
  if (b.building || isStriking(b) || s.vault.responders.some((r) => r.id === b.id)) {
    return 'colony.error.builder_busy';
  }
  return b;
}

function pay(s: ColonyState, cost: number): boolean {
  if (s.resources.alloys < cost) return false;
  s.resources.alloys -= cost;
  return true;
}

function build(s: ColonyState, a: Extract<ColonyAction, { type: 'build' }>): Outcome {
  const def = ROOMS.find((r) => r.id === a.roomType);
  if (!def) return fail('colony.error.unknown_room');
  if (def.fixed) return fail('colony.error.fixed');
  if (def.gate !== undefined && !s.vault.unlocks.includes(def.gate)) {
    return fail('colony.error.room_locked');
  }
  if (def.hullRing && a.layer !== 0) return fail('colony.error.hull_ring_only');
  if (!Number.isInteger(a.cells) || a.cells < def.minCells || a.cells > def.maxCells) {
    return fail('colony.error.bad_cells');
  }
  const refused = placeError(s, def.id, a.layer, a.x, a.cells);
  if (refused !== null) return fail(refused);
  const builder = checkBuilder(s, a.builderId);
  if (typeof builder === 'string') return fail(builder);
  // The Precursor Vault (M4f) also takes Precursor salvage.
  const salvage = def.salvage ?? 0;
  if (s.resources.salvage < salvage) return fail('colony.error.cannot_afford');
  if (!pay(s, buildCost(def, a.cells))) return fail('colony.error.cannot_afford');
  s.resources.salvage -= salvage;
  // Merging happens when construction finishes (see merge.ts): the new cells are a room of their own until then,
  // so a neighbour keeps producing untouched and construction covers only the new cells' time.
  const id = `r${s.nextId++}`;
  s.rooms.push({
    id,
    type: def.id,
    layer: a.layer,
    x: a.x,
    cells: a.cells,
    tier: 1,
    tray: 0,
    powered: true,
    construction: {
      kind: 'build',
      remaining: BUILD_MINUTES_BY_CELLS[pricedCells(def, a.cells) - 1] as number,
      builderId: builder.id,
    },
  });
  builder.roomId = id;
  builder.building = true;
  return done();
}

function upgrade(s: ColonyState, a: Extract<ColonyAction, { type: 'upgrade' }>): Outcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  const def = getRoomDef(room.type);
  if (def.fixed && room.type !== 'command_bunker') return fail('colony.error.fixed');
  if (room.tier >= 3) return fail('colony.error.max_tier');
  if (room.construction) return fail('colony.error.room_busy');
  if (isWrecked(room)) return fail('colony.error.room_wrecked');
  if (def.fixed) return upgradeFixed(s, room, a.builderId);
  // Tier 3 (M4a): the node the tree names for the room (or any two finished tier 2 nodes), 6 times the base cost and
  // 20 Precursor salvage, 8 hours of work.
  const toThree = room.tier === 2;
  if (toThree && tier3Lock(s, room.type) !== null) return fail('colony.error.research_locked');
  const builder = checkBuilder(s, a.builderId);
  if (typeof builder === 'string') return fail(builder);
  if (toThree) {
    if (s.resources.alloys < tier3Cost(def, room.cells) || s.resources.salvage < TIER3_SALVAGE) {
      return fail('colony.error.cannot_afford');
    }
    s.resources.alloys -= tier3Cost(def, room.cells);
    s.resources.salvage -= TIER3_SALVAGE;
  } else if (!pay(s, upgradeCost(def, room.cells))) {
    return fail('colony.error.cannot_afford');
  }
  room.construction = {
    kind: 'upgrade',
    remaining: toThree ? TIER3_MINUTES : UPGRADE_MINUTES,
    builderId: builder.id,
  };
  builder.roomId = room.id;
  builder.building = true;
  return done();
}

/**
 * The Bridge is a fixed room, upgraded on its sheet (M4b): 500 Alloys to tier 2, then 1,500 Alloys and 20 salvage to
 * tier 3, with no research. Its tier is the squads in the field (1 / 2 / 3).
 */
function upgradeFixed(s: ColonyState, room: Room, builderId: string): Outcome {
  const next = fixedUpgrade(room.tier);
  if (!next) return fail('colony.error.max_tier');
  const builder = checkBuilder(s, builderId);
  if (typeof builder === 'string') return fail(builder);
  if (s.resources.alloys < next.alloys || s.resources.salvage < next.salvage) {
    return fail('colony.error.cannot_afford');
  }
  s.resources.alloys -= next.alloys;
  s.resources.salvage -= next.salvage;
  room.construction = { kind: 'upgrade', remaining: next.minutes, builderId: builder.id };
  builder.roomId = room.id;
  builder.building = true;
  return done();
}

function move(s: ColonyState, a: Extract<ColonyAction, { type: 'move' }>): Outcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  if (getRoomDef(room.type).fixed) return fail('colony.error.fixed');
  if (room.construction) return fail('colony.error.room_busy');
  if (workersIn(s, room.id).length > 0) return fail('colony.error.not_empty');
  // A hull-ring room stays on the ring when it is moved too.
  if (getRoomDef(room.type).hullRing && a.layer !== 0) return fail('colony.error.hull_ring_only');
  const refused = placeError(s, room.type, a.layer, a.x, room.cells, room.id);
  if (refused !== null) return fail(refused);
  room.layer = a.layer;
  room.x = a.x;
  return done();
}

function demolish(s: ColonyState, a: Extract<ColonyAction, { type: 'demolish' }>): Outcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  if (getRoomDef(room.type).fixed) return fail('colony.error.fixed');
  if (room.construction) return fail('colony.error.room_busy');
  // The refund may fill Alloys up to the storage cap but never lowers a stock that is already above it.
  const refund = Math.floor(DEMOLISH_REFUND * paidFor(room));
  const cap = storageCap(
    s.rooms.filter((r) => r !== room),
    'alloys',
  );
  s.resources.alloys = Math.max(s.resources.alloys, Math.min(cap, s.resources.alloys + refund));
  for (const c of s.colonists) if (c.roomId === room.id) c.roomId = null;
  s.rooms.splice(s.rooms.indexOf(room), 1); // the tray is lost with the room: collect first
  return done();
}

function dig(s: ColonyState, forward: boolean): Outcome {
  if (s.dig) return fail('colony.error.dig_busy');
  if (forward) return openSection(s);
  const layer = s.layersOpen + 1;
  if (layer > MAX_LAYERS) return fail('colony.error.max_layers');
  if (!deckOpen(s, layer)) return fail('colony.error.deck_needs_research'); // Deck Restoration (decks 4 to 6)
  if (!pay(s, DIG_COST_PER_LAYER * layer)) return fail('colony.error.cannot_afford');
  s.dig = { layer, remaining: DIG_MINUTES_PER_LAYER * layer };
  return done();
}

/** The next forward section, under the same one job as the aft decks. */
function openSection(s: ColonyState): Outcome {
  const lock = sectionLock(s);
  if (lock !== null) return fail(`colony.error.${lock}`);
  const next = nextSection(s)!;
  if (!pay(s, next.cost)) return fail('colony.error.cannot_afford');
  s.dig = { section: next.id, remaining: next.minutes };
  return done();
}

function assign(s: ColonyState, a: Extract<ColonyAction, { type: 'assign' }>): Outcome {
  const colonist = s.colonists.find((c) => c.id === a.colonistId);
  if (!colonist) return fail('colony.error.unknown_colonist');
  const away = unavailable(s, colonist);
  if (away) return fail(away);
  if (colonist.building) return fail('colony.error.builder_busy');
  if (s.vault.responders.some((r) => r.id === colonist.id)) return fail('colony.error.responding');
  if (a.roomId === null) {
    colonist.roomId = null;
    return done();
  }
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  const def = getRoomDef(room.type);
  if (room.construction) return fail('colony.error.room_busy');
  if (!takesCrew(def)) return fail('colony.error.no_workers');
  if (colonist.roomId === room.id) return done();
  if (workersIn(s, room.id).length >= slotsOf(def, room.cells)) {
    return fail('colony.error.room_full');
  }
  colonist.roomId = room.id;
  return done();
}

function autoAssign(s: ColonyState): Outcome {
  autoAssignColonists(s);
  return done();
}

function lock(s: ColonyState, a: Extract<ColonyAction, { type: 'lock' }>): Outcome {
  const c = s.colonists.find((x) => x.id === a.colonistId);
  if (!c) return fail('colony.error.unknown_colonist');
  c.locked = a.locked;
  return done();
}

type CollectResult = { error: ColonyErrorKey } | { event: ColonyEvent };

function collectRoom(s: ColonyState, room: Room, minute: number): CollectResult {
  const resource = trayResource(getRoomDef(room.type));
  if (resource === undefined) return { error: 'colony.error.nothing_to_collect' };
  const whole = Math.floor(room.tray);
  if (whole < 1) return { error: 'colony.error.nothing_to_collect' };
  const space = Math.max(0, storageCap(s.rooms, resource) - s.resources[resource]);
  const take = Math.min(whole, space);
  if (take < 1) return { error: 'colony.error.storage_full' };
  s.resources[resource] += take;
  room.tray -= take; // the fractional rest (and any excess over the cap) stays in the tray
  return { event: { type: 'collected', minute, roomId: room.id, resource, amount: take } };
}

function collect(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'collect' }>,
  minute: number,
): Outcome {
  const room = s.rooms.find((r) => r.id === a.roomId);
  if (!room) return fail('colony.error.unknown_room');
  const r = collectRoom(s, room, minute);
  return 'error' in r ? fail(r.error) : done([r.event]);
}

function collectAll(s: ColonyState, minute: number): Outcome {
  const events: ColonyEvent[] = [];
  let blocked: ColonyErrorKey = 'colony.error.nothing_to_collect';
  for (const room of s.rooms) {
    const r = collectRoom(s, room, minute);
    if ('event' in r) events.push(r.event);
    else if (r.error === 'colony.error.storage_full') blocked = r.error;
  }
  return events.length > 0 ? done(events) : fail(blocked);
}

/**
 * The prologue (M4j): its own actions, and while it runs only the ship's chores are open. Every rule runs on the
 * prologue's sub-clock (the colony's minute is lent and put back), and the story begins when the ambush ends.
 */
function perform(s: ColonyState, action: ColonyAction, minute: number): Outcome {
  const op = s.campaign.opening;
  if (isOpeningAction(action)) {
    const r = performOpening(s, action, minute);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (!op) return performAny(s, action, minute);
  if (!openOnDuringOpening(action)) return fail('colony.error.story_locked');
  const trial = slipBuild(s, action);
  if (trial === 'blocked') return fail('colony.error.prologue_wrong_step');
  if (trial === 'free' && action.type === 'build') {
    // the yard pays for the Reactor: credit its cost so the ordinary build rules take it back
    const def = ROOMS.find((x) => x.id === action.roomType);
    if (def && Number.isInteger(action.cells)) s.resources.alloys += buildCost(def, action.cells);
  }
  const base = s.minute;
  s.minute = base + op.t;
  const r = performAny(s, action, s.minute);
  s.minute = base;
  if ('error' in r) return r;
  const events = [...r.events];
  progressOpening(s, events);
  return done(events);
}

function performAny(s: ColonyState, action: ColonyAction, minute: number): Outcome {
  if (action.type === 'wake') {
    const error = wakeRefusal(s);
    if (error !== null) return fail(error);
    orderWake(s, minute);
    return done();
  }
  if (isEdenAction(action)) {
    const r = performEden(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isStoreAction(action)) {
    const r = performStore(s, action);
    return r.ok ? done(r.events) : fail(r.error);
  }
  if (isAegisAction(action)) {
    const r = performAegis(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  // `openBattle` and `reportBattle` name a hand-played defense by its attack id exactly as they name a mission.
  if (
    (action.type === 'openBattle' || action.type === 'reportBattle') &&
    s.aegis.attacks.some((x) => x.id === action.missionId)
  ) {
    const r =
      action.type === 'openBattle'
        ? openDefense(s, action.missionId)
        : reportDefense(s, action.missionId, action.result);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isCampaignAction(action)) {
    const r = performCampaign(s, action, minute);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isResearchAction(action)) {
    const r = performResearch(s, action, minute);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isSoldierAction(action)) {
    const r = performSoldier(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isVaultAction(action)) {
    const r = performVault(s, action, minute);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isMissionAction(action)) {
    const r = performMission(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isKindlingAction(action)) {
    const r = performKindling(s, action, minute);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isHangarAction(action)) {
    const r = performHangar(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (isGroundAction(action)) {
    const r = performGround(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  if (action.type === 'letGoCall') {
    // Letting a call go (M4k) costs what its card says, in full: the player is here to have chosen it.
    const call = callById(s, action.callId);
    if (!call) return fail('colony.error.call_gone');
    if (call.missionId !== undefined) return fail('colony.error.call_taken');
    const events: ColonyEvent[] = [];
    closeCall(s, call, 'let_go', false, s.minute, events);
    return done(events);
  }
  if (isSignalAction(action)) {
    const r = performSignal(s, action);
    return 'error' in r ? fail(r.error) : done(r.events);
  }
  switch (action.type) {
    case 'build':
      return build(s, action);
    case 'upgrade':
      return upgrade(s, action);
    case 'move':
      return move(s, action);
    case 'demolish':
      return demolish(s, action);
    case 'dig':
      return dig(s, action.forward === true);
    case 'assign':
      return assign(s, action);
    case 'autoAssign':
      return autoAssign(s);
    case 'lock':
      return lock(s, action);
    case 'collect':
      return collect(s, action, minute);
    case 'collectAll':
      return collectAll(s, minute);
    default:
      // A type this build does not know (an action queued by an older version): refuse, never crash.
      return fail('colony.error.unknown_action');
  }
}

export function applyAction(
  state: ColonyState,
  action: ColonyAction,
  minute: number,
): ColonyResult {
  const sim = simulate(state, minute);
  // Validation runs before any change on the simulated copy; on error the copy is returned as simulated.
  const probe = cloneState(sim.state);
  // The prologue freezes the colony's minute: its actions still run at the player's real minute (the story's clock starts there).
  const real = probe.campaign.opening ? Math.max(sim.state.minute, minute) : sim.state.minute;
  const outcome = perform(probe, action, real);
  if ('error' in outcome)
    return { ok: false, state: sim.state, events: sim.events, error: outcome.error };
  markSeen(probe, probe.minute); // the player is here: counterattacks may start, Contested hexes count down
  return { ok: true, state: probe, events: [...sim.events, ...outcome.events] };
}

export function canPerform(
  state: ColonyState,
  action: ColonyAction,
  minute: number,
): { ok: boolean; error?: ColonyErrorKey } {
  const r = applyAction(state, action, minute);
  return r.ok ? { ok: true } : { ok: false, error: r.error as ColonyErrorKey };
}
