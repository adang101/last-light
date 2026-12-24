/** A small Act II colony for the M4f rule tests: the Landfall Base founded and the board grown. */
import type { ColonyState } from '../../src/shared/colony/types';
import { hexDistance, hexKey } from '../../src/shared/eden/hex';
import { growBoard } from '../../src/shared/eden/regions';
import { founded, hexOf, must } from './helpers';

/** The base (on a uniform colony, so no story or wing) moved into Act II, with rich stores. */
export function actTwo(seed = 1): { s: ColonyState; base: string } {
  const { s, id } = founded(seed);
  s.aegis.act = 2;
  growBoard(s);
  s.resources.alloys = 3000;
  s.resources.salvage = 300;
  return { s, base: id };
}

/**
 * Found a second settlement in a straight line from the base through three hexes of Road, on ground made plain for it
 * (no features, river flats). Returns the state, its id and the road's hexes from the base outward.
 */
export function withSecond(seed = 1): {
  s: ColonyState;
  base: string;
  other: string;
  roads: string[];
} {
  const start = actTwo(seed);
  const base = start.base;
  let s = start.s;
  const line = [1, 2, 3, 4].map((q) => hexKey(q, 0));
  const onBoard = new Set(s.eden.hexes.map((h) => hexKey(h.q, h.r)));
  // Ashfall's own radius is 3: the fourth hex may be off this seed's board, so lay it.
  if (!onBoard.has(line[3]!)) {
    s.eden.hexes.push({
      q: 4,
      r: 0,
      region: 'ashfall_canyon',
      terrain: 'flats',
      river: false,
      revealed: true,
    });
  }
  for (const key of line) {
    const h = hexOf(s, key);
    delete h.feature;
    delete h.improvement;
    h.terrain = 'flats';
    h.river = false;
    h.revealed = true;
  }
  for (const h of s.eden.hexes) if (hexDistance(h, { q: 0, r: 0 }) <= 5) delete h.feature;
  s = must(s, { type: 'found', q: 4, r: 0 });
  const other = s.eden.settlements[1]!.id;
  return { s, base, other, roads: line.slice(0, 3) };
}

/** Put a finished Road on each hex, held by the settlement given (or whoever holds it already). */
export function layRoads(s: ColonyState, ids: string, keys: readonly string[]): void {
  const owner = s.eden.settlements.find((x) => x.id === ids)!;
  for (const key of keys) {
    const h = hexOf(s, key);
    if (h.improvement === undefined) h.improvement = 'road';
    else h.road = true;
    if (!s.eden.settlements.some((x) => x.held.includes(key))) owner.held.push(key);
  }
}
