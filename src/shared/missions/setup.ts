/**
 * The setup of a hand-played battle, mission or counterattack, as it stands when the battle is opened. `openBattle`
 * keeps it on the colony, the client plays it and the server replays the action log on it.
 */
import { defenseBattleSpec } from '../aegis/battle';
import type { ColonyState } from '../colony/types';
import { missionBattleSpec, type BattleSpec } from './battle';

/** `id`: a mission or a counterattack waiting at contact. Null when there is no battle to set up. */
export function battleSetupOf(s: ColonyState, id: string): BattleSpec | null {
  if (!s.aegis.attacks.some((a) => a.id === id)) return missionBattleSpec(s, id);
  const d = defenseBattleSpec(s, id);
  if (!d) return null;
  // The defender knows the ground: the force's size is marked (Partial), nothing else.
  return {
    missionId: d.missionId,
    kind: 'defense',
    battleSeed: d.battleSeed,
    biome: d.biome,
    missionType: d.missionType,
    mapSize: d.mapSize,
    pods: d.pods,
    intel: 'partial',
    marks: { objective: false, podCount: true, podDetail: false },
    squad: d.squad,
    alertTier: d.alertTier,
    supportId: null,
    defense: { turrets: d.turrets, walls: d.walls },
    bonuses: d.bonuses,
    ...(d.cinders ? { cinders: d.cinders } : {}),
  };
}
