export * from './types';
export * from './constants';
export {
  buildingIndexAt,
  buildingRole,
  buildingRoles,
  buildingNeighbourMask,
  roofsCutAway,
  roofAlphaTarget,
  stepRoofAlpha,
  ROOF_FAINT,
} from './buildings';
export type { BuildingRole } from './buildings';
export { resolveMood, isLightMood } from './mood';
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
export { isConcealed } from './visibility';
export { getVisibleTiles, getVisibleEnemies, getShootTargets, isTileVisible } from './visibility';
export {
  createSoldier,
  createEnemy,
  createTurret,
  isTurret,
  TURRET_DEF_ID,
  TURRET_HP,
  getUnit,
  activeSoldiers,
  activeRoster,
  isOnBoard,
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
  availableAbilities,
  serializeBattle,
  deserializeBattle,
} from './engine';
export type { BattleSetup } from './engine';
export {
  getPoi,
  objectiveOf,
  interactPoi,
  evacZone,
  inArea,
  isAtPoi,
  objectivePhase,
  needsHack,
  missionVictory,
} from './objective';
export type { ObjectivePhase } from './objective';
export { describeEvent, unitLabel } from './describe';
export { validateMap } from './mapcheck';
export { defenseFortify } from './fortify';
export type { FortifySpec } from './fortify';

export { sightOf, hasAbility, mobilityOf, auraBonus, effectiveArmor } from './modifiers';
export type { AbilityOption } from './abilities';
export {
  SURVIVOR_NOTICE,
  SURVIVOR_SPEED,
  stepSurvivors,
  survivorsFrom,
  survivorsSaved,
} from './survivors';
export * from './plough';
