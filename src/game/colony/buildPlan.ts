/**
 * Build and move planning for the colony view (pure, no Phaser): who builds, which cells accept a room, and
 * what the Build menu offers. Every answer comes from the shared rules (`canPerform`); nothing here changes
 * a rule.
 */
import { DIG_COST_PER_LAYER, DIG_MINUTES_PER_LAYER, MAX_LAYERS } from '../../data/colony/balance';
import { AFT_COLUMNS } from '../../data/colony/shipGrid';
import { getRoomDef, ROOMS } from '../../data/colony/rooms';
import { buildCost, canPerform, isCrew, isStriking } from '../../shared/colony';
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

/** Whether `cells` at (layer, x) would touch a complete same-type tier-1 room on the same layer. */
function touchesSame(
  state: ColonyState,
  type: RoomTypeId,
  layer: number,
  x: number,
  cells: number,
) {
  return state.rooms.some(
    (r) =>
      r.type === type &&
      r.tier === 1 &&
      !r.construction &&
      r.layer === layer &&
      (r.x + r.cells === x || x + cells === r.x),
  );
}

/** Every (layer, x) where `canPerform` would accept a `build` of this type and width with the auto-picked builder. */
export function validBuildSpots(
  state: ColonyState,
  roomType: RoomTypeId,
  cells: number,
): BuildSpot[] {
  const builderId = pickBuilder(state);
  if (builderId === null) return [];
  const spots: BuildSpot[] = [];
  for (let layer = 0; layer <= state.layersOpen; layer++) {
    for (let x = 0; x + cells <= AFT_COLUMNS; x++) {
      const r = canPerform(
        state,
        { type: 'build', roomType, layer, x, cells, builderId },
        state.minute,
      );
      if (r.ok) spots.push({ layer, x, merges: touchesSame(state, roomType, layer, x, cells) });
    }
  }
  return spots;
}

/** Every (layer, x) where `canPerform` would accept moving this room. Empty when the room cannot move at all. */
export function validMoveSpots(state: ColonyState, roomId: string): { layer: number; x: number }[] {
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room) return [];
  const spots: { layer: number; x: number }[] = [];
  for (let layer = 0; layer <= state.layersOpen; layer++) {
    for (let x = 0; x + room.cells <= AFT_COLUMNS; x++) {
      if (layer === room.layer && x === room.x) continue;
      if (canPerform(state, { type: 'move', roomId, layer, x }, state.minute).ok) {
        spots.push({ layer, x });
      }
    }
  }
  return spots;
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
    let reasonKey: ColonyErrorKey | string | undefined;
    if (builder === null) reasonKey = 'ui.colony.build.no_builder';
    else if (state.resources.alloys < cost) reasonKey = 'colony.error.cannot_afford';
    else if (validBuildSpots(state, def.id, cells).length === 0) {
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

/**
 * Which spot a tap on cell (layer, cx) means when the room is `width` cells wide: the valid spot that covers
 * the cell and sits closest to the tap being at the room's middle. Null when no spot covers it.
 */
export function pickSpot<T extends { layer: number; x: number }>(
  spots: readonly T[],
  width: number,
  layer: number,
  cx: number,
): T | null {
  const ideal = cx - Math.floor((width - 1) / 2);
  let best: T | null = null;
  for (const s of spots) {
    if (s.layer !== layer || cx < s.x || cx >= s.x + width) continue;
    if (best === null || Math.abs(s.x - ideal) < Math.abs(best.x - ideal)) best = s;
  }
  return best;
}
