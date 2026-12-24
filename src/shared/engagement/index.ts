/** Public API of the prologue's ship engagements (pure, deterministic; part of the colony bundle). */
export {
  answerMinute,
  chargeStep,
  clearEngagementIncidents,
  launchWing,
  newEngagement,
  nextVolley,
  nextVolleyRooms,
  openingNow,
  playExchange,
  playableCards,
  reactorOnline,
  reactorStaffed,
} from './engagement';
export type { EngageResult } from './engagement';
export { engagementView } from './view';
export type { ContactView, EngagementView } from './view';
