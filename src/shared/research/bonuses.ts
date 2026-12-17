/**
 * What research and officer trust hand to a hand-played battle (M4a): the numbers the battle spec carries, so the
 * battle layer applies them without knowing where they come from. Soldiers' own gear and abilities arrive in M4b.
 */
import { aimBonus, haleWill } from '../campaign/trust';
import type { ColonyState } from '../colony/types';
import { hackTurns } from './effects';

export interface BattleBonuses {
  /** Okafor-Reyes's trust (High): added to every soldier's aim. */
  aim: number;
  /** Hale's trust (High): added to every soldier's Will, when she is in the squad. */
  will: number;
  /** Turns an Engineer needs to capture an Aegis node: 2, or 1 with Node Hacking. */
  hackTurns: number;
}

export function battleBonuses(
  s: Pick<ColonyState, 'research' | 'campaign' | 'colonists'>,
  soldierIds: readonly string[],
): BattleBonuses {
  const haleAlong = s.colonists.some((c) => c.named === 'hale' && soldierIds.includes(c.id));
  return { aim: aimBonus(s), will: haleAlong ? haleWill(s) : 0, hackTurns: hackTurns(s) };
}
