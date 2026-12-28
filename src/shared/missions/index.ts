/** Public API of the mission rules (pure, deterministic; part of the colony bundle). */
export { alertTier } from './alert';
export { intelOf } from './intel';
export {
  fighting,
  isWounded,
  promotedRank,
  rankForXp,
  soldierStrength,
  squadStrength,
} from './squad';
export { departureFor, groundMinutes, groundRoute, hexTravelMinutes } from './travel';
export type { Departure, GroundRoute } from './travel';
export { casualtyRisk, classifyRoll, isSuccess, missionOdds, rollMission } from './autoresolve';
export type { Odds, OddsInput, Roll } from './autoresolve';
export { briefingOdds, fieldOdds, garrisonOf, oddsFor } from './plan';
export type { FieldOdds, MissionOdds } from './plan';
export { autoXp, lootFor } from './resolve';
export { missionBattleSpec } from './battle';
export type { BattleSpec } from './battle';
export { MISSION_ACTION_TYPES, MISSION_KINDS, isMissionAction, performMission } from './actions';
export type { MissionAction } from './actions';
export { stepMissions } from './sim';
export { timeoutResolveAt } from './timeout';
