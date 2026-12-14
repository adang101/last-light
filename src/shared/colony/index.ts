/** Public API of the colony rules (pure, deterministic; safe to run on a server). */
export * from './types';
export { createColony, serializeColony, deserializeColony, cloneState, dayOf } from './state';
export { powerStatus } from './power';
export { simulate } from './sim';
export type { SimResult } from './sim';
export { applyAction, canPerform, buildCost, upgradeCost, paidFor } from './actions';
export { generateColonists, workerContribution } from './colonists';
export {
  fullRatePerHour,
  buildRuntime,
  bedCount,
  storageCap,
  moraleFactor,
  isStriking,
} from './core';
export { migrateColony, MIGRATIONS } from './migrate';
export { MAX_BATCH, SyncError, minuteOf, parseSyncRequest, processSync, reconcile } from './sync';
export type { ColonyRow, RejectedAction, SyncAction, SyncRequest, SyncResponse } from './sync';
export { REPORT_MIN_MINUTES, buildColonyReport, shouldReport } from './report';
export type { ColonyReport, ReportEntry } from './report';
export { SLOT_COUNT, listSlots, parseColonyRequest, summarizeRow } from './slots';
export type { ColonyRequest, DeleteResponse, ListResponse, SlotSummary, StoredRow } from './slots';
