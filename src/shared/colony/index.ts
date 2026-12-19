/** Public API of the colony rules (pure, deterministic; safe to run on a server). */
export * from './types';
export { createColony, serializeColony, deserializeColony, cloneState, dayOf } from './state';
export { powerStatus } from './power';
export { simulate } from './sim';
export type { SimResult } from './sim';
export { applyAction, canPerform, buildCost, upgradeCost, paidFor, tier3Cost } from './actions';
export * from '../research';
export * from '../soldiers';
export { generateColonists, isAboard, isCrew, workerContribution } from './colonists';
export {
  fullRatePerHour,
  buildRuntime,
  bedCount,
  storageCap,
  moraleFactor,
  isStriking,
} from './core';
export { migrateColony, MIGRATIONS } from './migrate';
export {
  alertTier,
  autoXp,
  briefingOdds,
  fieldOdds,
  timeoutResolveAt,
  casualtyRisk,
  classifyRoll,
  departureFor,
  garrisonOf,
  groundMinutes,
  groundRoute,
  hexTravelMinutes,
  intelOf,
  isSuccess,
  isWounded,
  lootFor,
  missionBattleSpec,
  missionOdds,
  oddsFor,
  promotedRank,
  rankForXp,
  rollMission,
  soldierStrength,
  squadStrength,
  MISSION_KINDS,
} from '../missions';
export type {
  BattleSpec,
  Departure,
  FieldOdds,
  GroundRoute,
  MissionOdds,
  Odds,
  OddsInput,
  Roll,
} from '../missions';
export {
  generateEden,
  nextShuttleRun,
  stepEden,
  rollRun,
  rollRunDetail,
  interceptionOdds,
  effectiveOrder,
  nextRunOf,
  aegisZoneKeys,
  crewOf,
  crewPriority,
  crewSummary,
  crewedHexes,
  edenIndex,
  emberRationsShort,
  farmsFirst,
  hexAt,
  hexYield,
  heldKeys,
  housingOf,
  isCentre,
  isEdgeOf,
  nearestSettlement,
  ownerOf,
  settlementPops,
  settlementYield,
  terrainYield,
  HEX_DIRECTIONS,
  hexDistance,
  hexKey,
  neighbours,
  parseHexKey,
  range,
  ring,
} from '../eden';
export type { Axial, EdenAction, HexIndex, InterceptionOdds, RunRoll, Yield } from '../eden';
export {
  MAX_BATCH,
  SyncError,
  dropUnknownActions,
  minuteOf,
  parseSyncRequest,
  processSync,
  reconcile,
} from './sync';
export type { ColonyRow, RejectedAction, SyncAction, SyncRequest, SyncResponse } from './sync';
export {
  actOf,
  alertSummary,
  alertTierOf,
  attackPods,
  defenseBattleSpec,
  defenseOdds,
  footprintBreakdown,
  footprintOf,
  hexGarrison,
  isOnline,
  localPressure,
  markSeen,
  stationedAt,
  warningMinutes,
  weakestHexes,
} from '../aegis';
export type {
  AlertSummary,
  DefenseBattleSpec,
  DefenseOdds,
  FootprintBreakdown,
  GarrisonParts,
  Weakness,
} from '../aegis';
export { REPORT_MIN_MINUTES, buildColonyReport, shouldReport } from './report';
export type { ColonyReport, ReportEntry } from './report';
export { SLOT_COUNT, listSlots, parseColonyRequest, summarizeRow } from './slots';
export type { ColonyRequest, DeleteResponse, ListResponse, SlotSummary, StoredRow } from './slots';
export {
  VAULT_ACTION_TYPES,
  activateVigil,
  answerPerMinute,
  bridgeBonus,
  canRepair,
  incidentView,
  integrityOf,
  isWrecked,
  lanceChance,
  medbayStatus,
  repairCost,
  roomIncidentView,
  sensorLead,
  shieldCapacity,
  silenceVigil,
  strikePrologue,
  unlockRoom,
} from '../vault';
export type { IncidentView, MedbayStatus, RoomIncidentView, VaultAction } from '../vault';
export {
  CAMPAIGN_ACTION_TYPES,
  campaignView,
  canHoldRearguard,
  killableImprovement,
  holdView,
  isCampaignAction,
  isUnlocked,
  objectives,
  openSiteAt,
  pendingEvent,
  storySites,
  wakeView,
} from '../campaign';
export type {
  CampaignAction,
  CampaignView,
  EventChoiceView,
  HoldView,
  ObjectiveView,
  PendingEventView,
  StorySiteView,
  WakeView,
} from '../campaign';
