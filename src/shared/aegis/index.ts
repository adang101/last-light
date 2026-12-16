/** Public API of the Aegis rules (pure, deterministic; part of the colony bundle). */
export {
  actOf,
  alertTierOf,
  extraAttacksFor,
  footprintBreakdown,
  footprintOf,
  nextTier,
  pressureFor,
  pressureOf,
  tierCap,
  tierForFootprint,
} from './footprint';
export type { FootprintBreakdown } from './footprint';
export {
  defendersAt,
  hasArrived,
  hexGarrison,
  localPressure,
  stationShare,
  stationedAt,
  strikeAt,
  weakestHexes,
} from './garrison';
export type { GarrisonParts, Weakness } from './garrison';
export {
  attackPods,
  attackStrength,
  attackUnits,
  defenseMinMinutes,
  stepAegis,
  warningMinutes,
} from './counterattack';
export { cadenceOf, newAegis, scheduleAfter } from './schedule';
export { isOnline, markSeen } from './online';
export { AEGIS_ACTION_TYPES, isAegisAction, performAegis } from './actions';
export type { AegisAction } from './actions';
export { defenseBattleSpec, defenseOdds } from './battle';
export type { DefenseBattleSpec, DefenseOdds } from './battle';
export { alertSummary } from './summary';
export type { AlertSummary } from './summary';
