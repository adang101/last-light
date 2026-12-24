/**
 * The Plough (M4g; bible: "Act II (M4g)"): a Breaker on three legs round a core. The core cannot be hit until two legs
 * are down. Each enemy turn it takes one soldier, erases every cover tile in the 3 by 3 area around them and drops
 * its mortar on that area, then walks on over whatever stands in its way. Pure helpers; the engine runs them.
 */
import {
  PLOUGH_AREA,
  PLOUGH_CLOSE,
  PLOUGH_LEGS_TO_OPEN,
  PLOUGH_REACH,
  PLOUGH_STEPS,
} from './constants';
import { chebyshev, inBounds, tileAt } from './grid';
import { activeSoldiers, isTurret } from './units';
import type { BattleState, BattleUnit, Pos, TileType } from './types';

export const PLOUGH_CORE = 'plough_core';
export const PLOUGH_LEG = 'plough_leg';

export const isPlough = (u: Pick<BattleUnit, 'defId'>): boolean =>
  u.defId === PLOUGH_CORE || u.defId === PLOUGH_LEG;

export const legsDown = (state: Pick<BattleState, 'units'>): number =>
  state.units.filter((u) => u.defId === PLOUGH_LEG && u.status === 'dead').length;

/** Is this unit the Plough's core with too many legs still under it? Nothing can touch it then. */
export const isShielded = (
  state: Pick<BattleState, 'units'>,
  u: Pick<BattleUnit, 'defId'>,
): boolean => u.defId === PLOUGH_CORE && legsDown(state) < PLOUGH_LEGS_TO_OPEN;

/**
 * What the squad knows of a thing it has not seen (M4g). The Plough is hangar-sized and awake, so where its core
 * stands is always known: to the screens and to anyone playing from the player's side. Known is not seen: nothing
 * here lets it be targeted, and it says nothing about the legs or about cover.
 */
export interface Landmark {
  unitId: string;
  defId: string;
  pos: Pos;
}

export const knownLandmarks = (state: Pick<BattleState, 'units'>): Landmark[] =>
  state.units
    .filter((u) => u.defId === PLOUGH_CORE && u.status !== 'dead')
    .map((u) => ({ unitId: u.id, defId: u.defId, pos: { ...u.pos } }));

const isCover = (t: TileType | null): boolean =>
  t === 'half' || t === 'full' || t === 'destructible';

/** The tiles of the 3 by 3 area round `at`, on the map. */
export function areaTiles(state: BattleState, at: Pos): Pos[] {
  const out: Pos[] = [];
  for (let dy = -PLOUGH_AREA; dy <= PLOUGH_AREA; dy++) {
    for (let dx = -PLOUGH_AREA; dx <= PLOUGH_AREA; dx++) {
      const p = { x: at.x + dx, y: at.y + dy };
      if (inBounds(state.grid, p)) out.push(p);
    }
  }
  return out;
}

/** Soldiers (and turrets) standing in the area. */
export const caughtIn = (state: BattleState, at: Pos): BattleUnit[] =>
  state.units.filter(
    (u) => u.team === 'player' && u.status === 'active' && chebyshev(u.pos, at) <= PLOUGH_AREA,
  );

/**
 * The soldier the Plough takes: the one whose area holds the most soldiers, then the most cover, then the first on
 * the roll. None within reach: null.
 */
export function pickMark(state: BattleState, core: BattleUnit): BattleUnit | null {
  let best: { u: BattleUnit; score: number } | null = null;
  for (const u of activeSoldiers(state)) {
    if (isTurret(u) || chebyshev(core.pos, u.pos) > PLOUGH_REACH) continue;
    const cover = areaTiles(state, u.pos).filter((p) => isCover(tileAt(state.grid, p))).length;
    const score = caughtIn(state, u.pos).length * 10 + cover;
    if (!best || score > best.score) best = { u, score };
  }
  return best?.u ?? null;
}

/** Erase the cover in the area round `at`. Returns the tiles that were cover. */
export function plough(state: BattleState, at: Pos): Pos[] {
  const erased: Pos[] = [];
  for (const p of areaTiles(state, at)) {
    const was = tileAt(state.grid, p);
    if (!isCover(was)) continue;
    (state.ruins ??= []).push({ pos: { ...p }, tile: was as TileType });
    (state.grid.tiles[p.y] as TileType[])[p.x] = 'open';
    erased.push(p);
  }
  return erased;
}

export interface Stride {
  unit: BattleUnit;
  from: Pos;
  to: Pos;
}

/**
 * Walk the whole machine up to `PLOUGH_STEPS` tiles toward the nearest soldier, keeping its shape and stopping
 * short of them. Returns the moves made and the cover it rolled over.
 */
export function stride(state: BattleState, core: BattleUnit): { moves: Stride[]; erased: Pos[] } {
  const soldiers = activeSoldiers(state).filter((u) => !isTurret(u));
  const parts = state.units.filter((u) => isPlough(u) && u.status !== 'dead');
  const from = new Map(parts.map((u) => [u.id, { ...u.pos }]));
  const erased: Pos[] = [];
  for (let step = 0; step < PLOUGH_STEPS; step++) {
    const near = [...soldiers].sort(
      (a, b) => chebyshev(core.pos, a.pos) - chebyshev(core.pos, b.pos) || (a.id < b.id ? -1 : 1),
    )[0];
    if (!near || chebyshev(core.pos, near.pos) <= PLOUGH_CLOSE) break;
    const dx = Math.sign(near.pos.x - core.pos.x);
    const dy = Math.sign(near.pos.y - core.pos.y);
    const free = (p: Pos): boolean =>
      inBounds(state.grid, p) &&
      !state.units.some(
        (u) => !isPlough(u) && u.status !== 'dead' && u.pos.x === p.x && u.pos.y === p.y,
      );
    const way = (
      [
        [dx, dy],
        [dx, 0],
        [0, dy],
      ] as const
    ).find(
      ([x, y]) =>
        (x !== 0 || y !== 0) && parts.every((u) => free({ x: u.pos.x + x, y: u.pos.y + y })),
    );
    if (!way) break;
    for (const u of parts) {
      u.pos = { x: u.pos.x + way[0], y: u.pos.y + way[1] };
      const was = tileAt(state.grid, u.pos);
      if (!isCover(was)) continue;
      (state.ruins ??= []).push({ pos: { ...u.pos }, tile: was as TileType });
      (state.grid.tiles[u.pos.y] as TileType[])[u.pos.x] = 'open';
      erased.push({ ...u.pos });
    }
  }
  const moves = parts.flatMap((u) => {
    const was = from.get(u.id) as Pos;
    return was.x === u.pos.x && was.y === u.pos.y ? [] : [{ unit: u, from: was, to: { ...u.pos } }];
  });
  return { moves, erased };
}
