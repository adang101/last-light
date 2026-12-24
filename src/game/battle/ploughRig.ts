/**
 * How the board holds the Plough together (M4g). The rules move and hurt four separate units, a core and three legs
 * (src/shared/battle/plough.ts); this module says what makes them one machine on screen. Pure, no Phaser.
 */
import {
  PLOUGH_CORE,
  PLOUGH_LEG,
  isPlough,
  isShielded,
  legsDown,
} from '../../shared/battle/plough';
import { PLOUGH_LEGS_TO_OPEN } from '../../shared/battle/constants';
import { getUnit, type BattleEvent, type BattleState, type Pos } from '../../shared/battle';

export { PLOUGH_CORE, PLOUGH_LEG, isPlough };

/** Two legs are down and the core stands open to fire. */
export const coreExposed = (state: BattleState): boolean =>
  state.units.some((u) => u.defId === PLOUGH_CORE && !isShielded(state, u));

/** The HUD's line on the machine: legs down of those needed to open the core. Null with no Plough standing. */
export function ploughStatus(
  state: BattleState,
): { down: number; need: number; exposed: boolean } | null {
  if (!state.units.some((u) => u.defId === PLOUGH_CORE && u.status !== 'dead')) return null;
  const down = Math.min(legsDown(state), PLOUGH_LEGS_TO_OPEN);
  return { down, need: PLOUGH_LEGS_TO_OPEN, exposed: coreExposed(state) };
}

/** Milliseconds the machine takes over one tile. */
export const PLOUGH_STEP_MS = 420;
/** Milliseconds the mortar lays before it fires. */
export const PLOUGH_WINDUP_MS = 560;
/** The machine's animation runs this much slower than a soldier's. */
export const PLOUGH_PACE = 2.4;
/** The hull hangs this many px above the core's feet: from `bottom` to `top`, `half` px either side. */
export const HULL_BOX = { top: 152, bottom: 62, half: 50 } as const;
/** A soldier is about this big on the board, for the see-through test. */
const SOLDIER = { h: 50, half: 12 } as const;

type Moved = Extract<BattleEvent, { type: 'moved' }>;

/** Every step of the machine's stride that `first` begins: its parts walk as one. */
export function strideOf(
  state: BattleState,
  events: readonly BattleEvent[],
  first: BattleEvent,
): Moved[] {
  const out: Moved[] = [];
  for (let i = events.indexOf(first); i >= 0 && i < events.length; i++) {
    const e = events[i] as BattleEvent;
    const u = e.type === 'moved' ? getUnit(state, e.unitId) : undefined;
    if (e.type !== 'moved' || !u || !isPlough(u)) break;
    out.push(e);
  }
  return out;
}

/** The soldier the mortar fell on: the one caught whose 3 by 3 area holds everyone caught and all the cover torn up. */
export function mortarMark(
  state: BattleState,
  targetIds: readonly string[],
  erased: readonly Pos[] = [],
): string | null {
  const caught = targetIds.map((id) => getUnit(state, id)).filter((u) => u !== undefined);
  const near = (a: Pos, b: Pos): boolean => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
  const whole = caught.find(
    (u) => caught.every((o) => near(u.pos, o.pos)) && erased.every((p) => near(u.pos, p)),
  );
  return (whole ?? caught[0])?.id ?? null;
}

interface At {
  x: number;
  y: number;
}

/** Does the hull (core's feet at `core`) hide a soldier standing at `man`? Both in board px. */
export const hullHides = (core: At, man: At): boolean =>
  man.y < core.y &&
  Math.abs(man.x - core.x) < HULL_BOX.half + SOLDIER.half &&
  man.y - SOLDIER.h < core.y - HULL_BOX.bottom &&
  man.y > core.y - HULL_BOX.top;

/**
 * Whole-pixel links from a leg's hip to the hull when the leg stands further out than the thigh reaches (the leg's
 * art ends at the hull one tile away). Empty when the parts already meet.
 */
export function ploughLinks(hip: At, hull: At, tiles: number): At[] {
  if (tiles <= 1) return [];
  const n = Math.max(1, Math.round(Math.hypot(hull.x - hip.x, hull.y - hip.y) / 6));
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: Math.round(hip.x + ((hull.x - hip.x) * i) / n),
    y: Math.round(hip.y + ((hull.y - hip.y) * i) / n),
  }));
}
