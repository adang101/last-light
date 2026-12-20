/** Shared helpers for the Kindling tests: a story colony, wrecks revealed by hand and a squad that can go. */
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import type {
  ColonyAction,
  ColonyEvent,
  ColonyState,
  Kindling,
} from '../../src/shared/colony/types';
import { parseHexKey } from '../../src/shared/eden/hex';
import { markSeen } from '../../src/shared/aegis/online';
import { generateKindlings, kindlingById } from '../../src/shared/kindlings';
import { baseWithSquad, launch } from '../missions/helpers';

/** A new colony whose story has begun: the wing is made at once (until the prologue slice moves it). */
export function storyColony(seed: number, minute = 0): ColonyState {
  const s = createColony(seed, minute);
  const r = applyAction(s, { type: 'beginStory' }, minute);
  if (!r.ok) throw new Error(`beginStory refused: ${r.error}`);
  return r.state;
}

export const wingOf = (s: ColonyState): Kindling[] => s.kindlings.wing;
export const kindling = (s: ColonyState, no: number): Kindling =>
  kindlingById(s, `K-${String(no).padStart(2, '0')}`) as Kindling;

/** Ashfall's wrecks, nearest first. */
export const ashfall = (s: ColonyState): Kindling[] =>
  s.kindlings.wing.filter((k) => k.place === 'ashfall_canyon');

/** Reveal a hex (as a scout, a mast or cleared fog would) and step one minute so the wing notices. */
export function reveal(s: ColonyState, key: string): ColonyState {
  const h = s.eden.hexes.find((x) => x.q === parseHexKey(key)?.q && x.r === parseHexKey(key)?.r);
  if (!h) throw new Error(`no hex ${key}`);
  h.revealed = true;
  return simulate(s, s.minute + 1).state;
}

/** The Act I start with missions open and a squad aboard: the mission tests' base, with a story wing made. */
export function missionColony(seed = 1): { s: ColonyState; ids: string[] } {
  const { s, ids } = baseWithSquad(seed);
  s.kindlings = generateKindlings(s.seed, s.eden, s.minute);
  return { s, ids };
}

export function must(s: ColonyState, a: ColonyAction, minute = s.minute): ColonyState {
  const r = applyAction(s, a, minute);
  if (!r.ok) throw new Error(`${a.type} refused: ${r.error}`);
  return r.state;
}

export { applyAction, launch, markSeen, simulate };
export type { ColonyEvent };
