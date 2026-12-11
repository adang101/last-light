export * from './types';
export * from './constants';
export {
  parseMap,
  getCoverEdges,
  getCoverAgainst,
  hasLineOfSight,
  lineTiles,
  tileAt,
  inBounds,
  isWalkable,
  neighbors8,
  stepNeighbors,
  chebyshev,
} from './grid';
export { getReachableTiles, findPath, moveApCost, moveBudget } from './movement';
export { computeShot, previewShot, calculateDamage, rangeModifier, canSeeFrom } from './combat';
export type { DamageInput, DamageResult } from './combat';
export {
  createExplored,
  isExplored,
  markExploredFrom,
  refreshExplored,
  getExploredTiles,
  exploredCount,
  knownTile,
  knownGrid,
  getKnownCoverEdges,
  allPodsRevealed,
  knownEnemyCount,
} from './explore';
export { getVisibleTiles, getVisibleEnemies, getShootTargets, isTileVisible } from './visibility';
export {
  createSoldier,
  createEnemy,
  getUnit,
  activeSoldiers,
  livingEnemies,
  unitAt,
} from './units';
export {
  DEFAULT_SQUAD,
  createBattle,
  replayBattle,
  applyAction,
  canPerform,
  getAvailableActions,
  serializeBattle,
  deserializeBattle,
} from './engine';
export type { BattleSetup } from './engine';
export { describeEvent, unitLabel } from './describe';
export { validateMap } from './mapcheck';
