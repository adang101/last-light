/** Public API of the soldier rules (M4b): ranks and abilities, readiness, gear and the soldier actions. */
export { newMilitary, cloneMilitary } from './state';
export {
  abilitiesFor,
  applyPick,
  branchOf,
  choicesFor,
  hasAbility,
  pendingPicks,
  pickRefusal,
  rankLevelOf,
  respecCost,
} from './ranks';
export {
  bridgeTier,
  fatigueMinutes,
  hasLeader,
  isFatigued,
  isLeader,
  isResting,
  needsLeader,
  notReady,
  presetSquad,
  rosterCap,
  roomTier,
  squadSlots,
  tire,
} from './readiness';
export {
  armoryCount,
  armorIdOf,
  attachmentSlots,
  baseWeaponId,
  craftRefusal,
  equipRefusal,
  isRunning,
  jobCost,
  queuesOf,
  returnGear,
  stockEntries,
} from './gear';
export {
  SOLDIER_ACTION_TYPES,
  fixedUpgrade,
  isSoldierAction,
  performSoldier,
  rangeCapacity,
} from './actions';
export type { SoldierAction, SoldierOutcome } from './actions';
export { stepSoldiers } from './step';
