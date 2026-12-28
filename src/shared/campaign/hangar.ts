/**
 * The hangar deck (M4k part 3, step 4): three Marines hold the Ember's own hangar against an Aegis boarding party, the
 * ordinary ground battle on a hand-made map. Nobody dies: a Marine who goes down is injured.
 */
import { HANGAR_CLASSES } from '../../data/campaign/opening';
import { HANGAR_DECK } from '../../data/maps/hangar_deck';
import type { BattleSetup } from '../battle/engine';
import type { SquadMember } from '../battle/types';
import { isAboard } from '../colony/colonists';
import type { ColonyState, Colonist } from '../colony/types';
import { seedFromString } from '../rng';
import { HALE } from './people';

const numeric = (id: string): number => Number(id.slice(1));

/** The three Marines: the best fighters aboard (Combat, then id), well and not at a build. Hale has flown. */
export function hangarSquad(s: ColonyState): string[] {
  const ready = (c: Colonist): boolean =>
    isAboard(s, c) && !c.building && c.named !== HALE && (c.injuredUntil ?? 0) <= s.minute;
  return s.colonists
    .filter(ready)
    .sort((a, b) => b.skills.combat - a.skills.combat || numeric(a.id) - numeric(b.id))
    .slice(0, HANGAR_CLASSES.length)
    .map((c) => c.id);
}

export const hangarSeed = (s: Pick<ColonyState, 'seed'>): number =>
  seedFromString(`${s.seed}:opening:hangar`);

/** The hangar's battle. A callsign is the colonist's id: the screen names them. */
export function hangarSetup(s: ColonyState): BattleSetup {
  const squad: SquadMember[] = hangarSquad(s).map((id, i) => ({
    id,
    callsign: id,
    classId: HANGAR_CLASSES[i] ?? 'rifleman',
  }));
  return { seed: hangarSeed(s), map: HANGAR_DECK, squad };
}
