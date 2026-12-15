/** Public API of the Eden rules (pure, deterministic; part of the colony bundle). */
export { generateEden, nextRunOf, nextShuttleRun } from './generate';
export { stepEden } from './sim';
export { performEden, isEdenAction, EDEN_ACTION_TYPES } from './actions';
export type { EdenAction } from './actions';
export {
  effectiveOrder,
  interceptionOdds,
  planShuttleRun,
  rollRun,
  rollRunDetail,
} from './shuttle';
export type { InterceptionOdds, RunOutcome, RunRoll, ShuttlePlan } from './shuttle';
export {
  aegisZoneKeys,
  crewOf,
  crewPriority,
  crewSummary,
  crewedHexes,
  edenIndex,
  emberRationsShort,
  farmsFirst,
  foundingLand,
  hexAt,
  hexYield,
  heldKeys,
  housingOf,
  isCentre,
  isEdgeOf,
  nearestSettlement,
  ownerOf,
  revealAll,
  settlementPops,
  settlementYield,
  terrainYield,
} from './rules';
export type { HexIndex, Yield } from './rules';
export {
  HEX_DIRECTIONS,
  hex,
  hexDistance,
  hexKey,
  neighbours,
  parseHexKey,
  range,
  ring,
} from './hex';
export type { Axial } from './hex';
