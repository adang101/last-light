/**
 * Build and move planning for the colony view (pure, no Phaser): who builds, which cells accept a room, and
 * what the Build menu offers. Every answer comes from the shared rules (`canPerform`); nothing here changes
 * a rule.
 */
import { fliesKindling } from '../../shared/hangar/rules';
import { DIG_COST_PER_LAYER, DIG_MINUTES_PER_LAYER, MAX_LAYERS } from '../../data/colony/balance';
import {
  FORWARD_SECTIONS,
  SHIP_COLUMNS,
  isShipCell,
  forwardSectionOf,
  type ForwardSectionId,
} from '../../data/colony/shipGrid';
import {
  beside,
  nextSection,
  occupied,
  placeRefusal,
  roomRect,
  sectionLock,
} from '../../shared/colony/grid';
import { getRoomDef, ROOMS } from '../../data/colony/rooms';
import { buildCost, canPerform, isCrew, isStriking } from '../../shared/colony';
import { straddlesLift } from '../../shared/colony/grid';
import type { ColonyErrorKey, ColonyState, RoomDef, RoomTypeId } from '../../shared/colony';

export interface BuildSpot {
  layer: number;
  x: number;
  /** The new room would touch a finished room of the same type and tier: it merges when construction ends. */
  merges: boolean;
}

/**
 * A free colonist the rules would take as a builder (aboard and not enlisted, not building or striking, not hurt, not
 * flying the shuttle, not answering an incident): unassigned ones first, then highest Engineering, then id.
 */
export function pickBuilder(state: ColonyState): string | null {
  const free = state.colonists.filter(
    (c) =>
      isCrew(state, c) &&
      !c.building &&
      !isStriking(c) &&
      (c.injuredUntil ?? 0) <= state.minute &&
      state.eden.shuttle.pilot !== c.id &&
      !fliesKindling(state, c.id) &&
      !state.vault.responders.some((r) => r.id === c.id),
  );
  if (free.length === 0) return null;
  free.sort((a, b) => {
    const ua = a.roomId === null ? 0 : 1;
    const ub = b.roomId === null ? 0 : 1;
    if (ua !== ub) return ua - ub;
    if (a.skills.engineering !== b.skills.engineering) {
      return b.skills.engineering - a.skills.engineering;
    }
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  return free[0]!.id;
}

/** Whether a room of this type placed there would touch a finished same-type tier-1 room it can merge with. */
function touchesSame(
  state: ColonyState,
  type: RoomTypeId,
  layer: number,
  x: number,
  cells: number,
) {
  const at = roomRect({ type, layer, x, cells });
  return state.rooms.some(
    (r) =>
      r.type === type &&
      r.tier === 1 &&
      !r.construction &&
      r.layer === layer &&
      beside(roomRect(r), at) &&
      !straddlesLift(Math.min(x, r.x), cells + r.cells),
  );
}

/** Where the geometry alone would let a rectangle stand (the rules are asked about each of these). */
function freePlaces(
  state: ColonyState,
  type: RoomTypeId,
  cells: number,
  ignoreId?: string,
): { layer: number; x: number }[] {
  const out: { layer: number; x: number }[] = [];
  for (let layer = 0; layer <= MAX_LAYERS; layer++) {
    for (let x = 0; x + cells <= SHIP_COLUMNS; x++) {
      const at = roomRect({ type, layer, x, cells });
      if (placeRefusal(state, at) === null && !occupied(state.rooms, at, ignoreId))
        out.push({ layer, x });
    }
  }
  return out;
}

/** Every (layer, x) where `canPerform` would accept a `build` of this type and width with the auto-picked builder. */
export function validBuildSpots(
  state: ColonyState,
  roomType: RoomTypeId,
  cells: number,
  first = false,
): BuildSpot[] {
  const builderId = pickBuilder(state);
  if (builderId === null) return [];
  const spots: BuildSpot[] = [];
  for (const { layer, x } of freePlaces(state, roomType, cells)) {
    const r = canPerform(
      state,
      { type: 'build', roomType, layer, x, cells, builderId },
      state.minute,
    );
    if (!r.ok) continue;
    spots.push({ layer, x, merges: touchesSame(state, roomType, layer, x, cells) });
    if (first) break;
  }
  return spots;
}

/** Every (layer, x) where `canPerform` would accept moving this room. Empty when the room cannot move at all. */
export function validMoveSpots(state: ColonyState, roomId: string): { layer: number; x: number }[] {
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  return freePlaces(state, room.type, room.cells, roomId).filter(
    ({ layer, x }) =>
      !(layer === room.layer && x === room.x) &&
      canPerform(state, { type: 'move', roomId, layer, x }, state.minute).ok,
  );
}

export interface BuildMenuItem {
  def: RoomDef;
  type: RoomTypeId;
  /** The chosen width, clamped into the type's range. */
  cells: number;
  minCells: number;
  maxCells: number;
  cost: number;
  enabled: boolean;
  /** A string key for why the card is dimmed. */
  reasonKey?: string;
}

/** The buildable types (not the bunker) in catalog order. */
export const BUILDABLE: readonly RoomDef[] = ROOMS.filter((r) => !r.fixed);

/** Why the opening does not let this room be built now, though there is a spot for it. */
function notYet(state: ColonyState, type: RoomTypeId): string | undefined {
  const op = state.campaign.opening;
  if (!op) return undefined;
  if (op.step !== 'slip' || op.stage > 1) return 'ui.colony.build.after_opening';
  if (type !== 'reactor') return 'ui.colony.build.after_reactor';
  return op.stage === 0 ? 'ui.colony.build.after_crew' : undefined;
}

/** One card per buildable room type for the chosen widths (default: the type's narrowest). */
export function buildMenuItems(
  state: ColonyState,
  cellsByType: Partial<Record<RoomTypeId, number>> = {},
): BuildMenuItem[] {
  const builder = pickBuilder(state);
  // A room the campaign has not opened yet (Shield Array, Sensor Suite) is not offered.
  return BUILDABLE.filter(
    (def) => def.gate === undefined || state.vault.unlocks.includes(def.gate),
  ).map((def) => {
    const cells = Math.min(
      def.maxCells,
      Math.max(def.minCells, cellsByType[def.id] ?? def.minCells),
    );
    const cost = buildCost(def, cells);
    let reasonKey: ColonyErrorKey | string | undefined = notYet(state, def.id);
    if (reasonKey) {
      // the opening's order comes first: there are open spots, and it is not their fault
    } else if (builder === null) reasonKey = 'ui.colony.build.no_builder';
    else if (state.resources.alloys < cost) reasonKey = 'colony.error.cannot_afford';
    else if (validBuildSpots(state, def.id, cells, true).length === 0) {
      reasonKey = 'ui.colony.build.no_space';
    }
    return {
      def: getRoomDef(def.id),
      type: def.id,
      cells,
      minCells: def.minCells,
      maxCells: def.maxCells,
      cost,
      enabled: reasonKey === undefined,
      ...(reasonKey ? { reasonKey } : {}),
    };
  });
}

// --- HUD button models ------------------------------------------------------------------------------------

/** Rooms whose tray holds at least one whole unit (what Collect all would take, before the storage cap). */
export function readyTrays(state: ColonyState): number {
  return state.rooms.filter((r) => {
    const def = getRoomDef(r.type);
    return (
      !r.construction &&
      def.produces !== undefined &&
      def.produces.resource !== 'power' &&
      r.tray >= 1
    );
  }).length;
}

export interface CollectAllModel {
  count: number;
  enabled: boolean;
  reasonKey?: string;
}

export function collectAllModel(state: ColonyState): CollectAllModel {
  const count = readyTrays(state);
  if (count === 0) return { count, enabled: false, reasonKey: 'colony.error.nothing_to_collect' };
  const r = canPerform(state, { type: 'collectAll' }, state.minute);
  return { count, enabled: r.ok, ...(r.error ? { reasonKey: r.error } : {}) };
}

export interface DigModel {
  /** The layer the next dig opens (or the one being dug). */
  layer: number;
  cost: number;
  minutes: number;
  enabled: boolean;
  reasonKey?: string;
  /** 0..1 while a dig runs. */
  progress?: number;
}

export function digModel(state: ColonyState): DigModel {
  if (state.dig && state.dig.layer !== undefined) {
    const layer = state.dig.layer;
    const minutes = DIG_MINUTES_PER_LAYER * layer;
    return {
      layer,
      cost: DIG_COST_PER_LAYER * layer,
      minutes,
      enabled: false,
      reasonKey: 'colony.error.dig_busy',
      progress: Math.min(1, Math.max(0, 1 - state.dig.remaining / minutes)),
    };
  }
  const layer = Math.min(MAX_LAYERS, state.layersOpen + 1);
  const r = canPerform(state, { type: 'dig' }, state.minute);
  return {
    layer,
    cost: DIG_COST_PER_LAYER * layer,
    minutes: DIG_MINUTES_PER_LAYER * layer,
    enabled: r.ok,
    ...(r.error ? { reasonKey: r.error } : {}),
  };
}

/** How many cells the next forward section has (the gun and the cut corners are not in it). */
export function sectionCells(id: ForwardSectionId): number {
  const f = FORWARD_SECTIONS.find((x) => x.id === id)!;
  let n = 0;
  for (let deck = f.deck; deck < f.deck + f.decks; deck++)
    for (let x = f.x; x < f.x + f.cols; x++)
      if (isShipCell(deck, x) && forwardSectionOf(deck, x) === id) n++;
  return n;
}

export interface SectionModel {
  /** The section that opens next, or the one being opened. */
  id: ForwardSectionId;
  cells: number;
  cost: number;
  minutes: number;
  enabled: boolean;
  reasonKey?: string;
  /** 0..1 while this section is being opened. */
  progress?: number;
}

/**
 * The control that opens the forward half, or null where there is nothing to offer: every section is open, or the
 * story has not reached Act II (a colony outside the story: its aft decks are not all open).
 */
export function sectionModel(state: ColonyState): SectionModel | null {
  const next = nextSection(state);
  if (!next) return null;
  const base = {
    id: next.id,
    cells: sectionCells(next.id),
    cost: next.cost,
    minutes: next.minutes,
  };
  if (state.dig?.section !== undefined) {
    return {
      ...base,
      enabled: false,
      reasonKey: 'colony.error.dig_busy',
      progress: Math.min(1, Math.max(0, 1 - state.dig.remaining / next.minutes)),
    };
  }
  if (sectionLock(state) !== null) return null;
  const r = canPerform(state, { type: 'dig', forward: true }, state.minute);
  return { ...base, enabled: r.ok, ...(r.error ? { reasonKey: r.error } : {}) };
}

/**
 * Which spot a tap on cell (layer, cx) means when the room is `width` cells wide and `decks` tall: the valid spot that
 * covers the cell and sits closest to the tap being at the room's middle. Null when no spot covers it.
 */
export function pickSpot<T extends { layer: number; x: number }>(
  spots: readonly T[],
  width: number,
  layer: number,
  cx: number,
  decks = 1,
): T | null {
  const ideal = cx - Math.floor((width - 1) / 2);
  const idealDeck = layer - Math.floor((decks - 1) / 2);
  const off = (s: T): number => Math.abs(s.x - ideal) * 10 + Math.abs(s.layer - idealDeck);
  let best: T | null = null;
  for (const s of spots) {
    if (layer < s.layer || layer >= s.layer + decks || cx < s.x || cx >= s.x + width) continue;
    if (best === null || off(s) < off(best)) best = s;
  }
  return best;
}
