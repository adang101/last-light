/** Public API of the lost wing's rules (pure, deterministic; part of the colony bundle). */
export { generateKindlings, placeKindlings } from './generate';
export { cloneKindlings, emptyKindlings } from './state';
export {
  allPods,
  bankedWakes,
  boxesHome,
  crewHome,
  hearDueKindlings,
  hearKindlings,
  isLocated,
  kindlingAtHex,
  kindlingById,
  locateRevealed,
  officersHome,
  stepKindlings,
  swarmPoints,
} from './states';
export {
  applyPickup,
  applyRecovery,
  bringHome,
  bringPodsHome,
  freeTakenAt,
  kindlingLoot,
  loadShare,
  pickUpNear,
  podsAt,
  recoverStoryKindling,
  recoveryTarget,
} from './recover';
export { flightRating, pilotIntercept, shuttlePeriod, shuttlePilot, spotterBlock } from './pilots';
export { KINDLING_ACTION_TYPES, isKindlingAction, performKindling } from './actions';
export type { KindlingAction } from './actions';
export { kindlingLog } from './log';
export type { KindlingLogView, KindlingRowView } from './log';
