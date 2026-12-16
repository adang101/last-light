/** Shared helpers for the Eden tests. States are plain data, so tests set up terrain and people directly. */
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  EdenHex,
  TerrainId,
} from '../../src/shared/colony/types';
import { hexKey, neighbours } from '../../src/shared/eden/hex';
import { aegisZoneKeys } from '../../src/shared/eden/rules';
import { runningColony, uniformColony } from '../colony/helpers';

export const LANDING = '0,0';
/** The six hexes around the landing hex, as keys (always revealed, never a feature; one may lie in an Aegis zone). */
export const RING1: readonly string[] = neighbours({ q: 0, r: 0 }).map((h) => hexKey(h.q, h.r));

/** The ring hexes outside every Aegis zone (a Foundry's zone can cover one or two of them). */
export function openRing(s: ColonyState): string[] {
  const zone = aegisZoneKeys(s.eden.hexes);
  return RING1.filter((k) => !zone.has(k));
}

export function hexOf(s: ColonyState, key: string): EdenHex {
  const h = s.eden.hexes.find((x) => hexKey(x.q, x.r) === key);
  if (!h) throw new Error(`no hex ${key}`);
  return h;
}

export function setTerrain(s: ColonyState, key: string, terrain: TerrainId): void {
  const h = hexOf(s, key);
  h.terrain = terrain;
  h.river = false;
  delete h.feature;
}

/** Apply an action that must succeed. */
export function must(s: ColonyState, action: ColonyAction, minute = s.minute): ColonyState {
  const r = applyAction(s, action, minute);
  if (!r.ok) throw new Error(`${action.type} failed: ${r.error}`);
  return r.state;
}

/** The error an action fails with (and the simulated state is returned unchanged by it). */
export function errorOf(
  s: ColonyState,
  action: ColonyAction,
  minute = s.minute,
): ColonyErrorKey | undefined {
  const r = applyAction(s, action, minute);
  return r.ok ? undefined : r.error;
}

/** A uniform colony with the Landfall Base founded; returns the state and the settlement id. */
export function founded(seed = 1, minute = 0): { s: ColonyState; id: string } {
  const s = must(uniformColony(seed, minute), { type: 'found', q: 0, r: 0 });
  return { s, id: (s.eden.settlements[0] as { id: string }).id };
}

/** Put the first `n` colonists on Eden in a settlement (test setup: no shuttle). Returns their ids. */
export function settle(s: ColonyState, id: string, n: number): string[] {
  const ids: string[] = [];
  for (const c of s.colonists) {
    if (ids.length >= n) break;
    if (c.settlementId !== null) continue;
    c.settlementId = id;
    c.roomId = null;
    ids.push(c.id);
  }
  return ids;
}

export function reveal(s: ColonyState, ...keys: string[]): void {
  for (const k of keys) hexOf(s, k).revealed = true;
}

/** Simulate minute by minute (what a client ticking once a minute does). */
export function stepTo(
  s: ColonyState,
  minute: number,
): { state: ColonyState; events: ColonyEvent[] } {
  let state = s;
  const events: ColonyEvent[] = [];
  while (state.minute < minute) {
    const r = simulate(state, state.minute + 1);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

/**
 * A busy Eden: the Landfall Base founded, 8 colonists landed by the first shuttle run (minute 180), a farm under construction, three more colonists queued to go down and one queued to come up.
 */
export function busyEden(seed = 3): ColonyState {
  let s = must(runningColony(seed, 0), { type: 'found', q: 0, r: 0 });
  const id = (s.eden.settlements[0] as { id: string }).id;
  s.resources.alloys = 3000;
  const ship = s.colonists.filter((c) => c.roomId === null).map((c) => c.id);
  s = must(s, { type: 'sendDown', colonistIds: ship.slice(0, 8), settlementId: id });
  s = simulate(s, 180).state;
  const zone = aegisZoneKeys(s.eden.hexes);
  const safe = RING1.filter((k) => !zone.has(k)); // nothing is built inside an Aegis zone
  const flats = safe.find((k) => hexOf(s, k).terrain === 'flats') ?? (safe[0] as string);
  setTerrain(s, flats, 'flats');
  s = must(s, { type: 'improve', settlementId: id, hex: flats, improvement: 'farm' });
  s = must(s, { type: 'sendDown', colonistIds: ship.slice(8, 11), settlementId: id });
  const landed = s.colonists.find((c) => c.settlementId === id) as { id: string };
  s = must(s, { type: 'recall', colonistIds: [landed.id] });
  return s;
}
