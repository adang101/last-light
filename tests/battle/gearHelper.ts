/** Shared by the gear balance test and its probes: the six-class squads with the same gear on every soldier. */
import { M1_SKIRMISH } from '../../src/data';
import { applyAction, createBattle } from '../../src/shared/battle';
import type { BattleState, SquadMember } from '../../src/shared/battle';
import { squadFor } from './classSquads';
import { nextBotAction } from './bot';
import { nextTacticalAction } from './tacticalBot';
import { withAbilities } from './abilityBot';

export interface Gear {
  weaponMark: number;
  armorMark: number;
  attachments: string[];
  utility?: string;
}
/** Everything Mk II: weapon, armor and a Scope. */
export const MK2: Gear = { weaponMark: 2, armorMark: 2, attachments: ['scope'] };
/** Everything Mk III: weapon, armor, three attachments and Plating. */
export const MK3: Gear = {
  weaponMark: 3,
  armorMark: 3,
  attachments: ['scope', 'laser_sight', 'stock'],
  utility: 'plating',
};

export const carelessBot = nextBotAction;
export const competentBot = withAbilities(nextTacticalAction);

export function winsWith(
  bot: (s: BattleState) => ReturnType<typeof nextBotAction>,
  seeds: readonly number[],
  gear: Gear,
): number {
  let won = 0;
  for (const seed of seeds) {
    const squad: SquadMember[] = squadFor(seed).map((m) => ({ ...m, ...gear }));
    let state = createBattle({ seed, map: M1_SKIRMISH, squad });
    let guard = 0;
    while (state.outcome === 'ongoing' && state.turn <= 90 && guard++ < 3000) {
      const r = applyAction(state, bot(state) ?? { type: 'endTurn' });
      if (!r.ok) throw new Error(`bot made an illegal move: ${r.error?.key}`);
      state = r.state;
    }
    if (state.outcome === 'victory') won++;
  }
  return won / seeds.length;
}

/** No gear at all (Mk I, nothing carried). */
export const NONE: Gear = { weaponMark: 1, armorMark: 1, attachments: [] };
