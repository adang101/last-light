/**
 * Mission type registry (bible: "Mission types"). A new mission type is one definition here, plus the
 * engine rule for its objective kind (src/shared/battle/objective.ts) if it needs a new one.
 */
import type { MissionObjective, MissionTypeDef, Poi } from '../../shared/mapgen/types';

function need(pois: readonly Poi[], tag: string): Poi {
  const p = pois.find((q) => q.tag === tag);
  if (!p) throw new Error(`mission layer left no '${tag}' POI`);
  return p;
}

/** Every Vael unit dead. The only POI is the evac zone on the landing zone (every map has one). */
export const ELIMINATE: MissionTypeDef = {
  id: 'eliminate',
  nameKey: 'mission.eliminate.name',
  objectiveKey: 'battle.objective',
  pois: [{ tag: 'extraction', count: 1, atLz: true }],
  pods: { budgetScale: 1, minPods: 5, maxPods: 8, patrolShare: 0.25 },
  objective: (): MissionObjective => ({ kind: 'eliminate' }),
};

/**
 * Hack relay: a terminal deep in the map (26+ walking tiles from the LZ), guarded by two pods. A soldier
 * spends 1 AP next to it; then the squad wins by evacuating every soldier still standing (the evac zone
 * is the landing zone, the dropship: `atLz`) or by killing every Vael unit. No turn limit.
 */
export const HACK_RELAY: MissionTypeDef = {
  id: 'hack_relay',
  nameKey: 'mission.hack_relay.name',
  objectiveKey: 'mission.hack_relay.objective',
  pois: [
    { tag: 'terminal', count: 1, minDistFromLz: 26, guards: 2, guardRadius: 9 },
    { tag: 'extraction', count: 1, atLz: true },
  ],
  pods: { budgetScale: 1.4, minPods: 5, maxPods: 8, patrolShare: 0.5 },
  objective: (pois): MissionObjective => ({
    kind: 'interact',
    poiId: need(pois, 'terminal').id,
    thenExtract: true,
    extractionPoiId: need(pois, 'extraction').id,
  }),
};

/**
 * Capture node (the Capture mission, M3c): a precursor node console deep in the map, guarded by two pods. One
 * soldier spends 1 AP beside it and the node is captured on the spot: the objective wins the battle without an
 * evacuation. (The bible's two-turn hack that can be interrupted comes with the class abilities in M4.)
 */
export const CAPTURE_NODE: MissionTypeDef = {
  id: 'capture_node',
  nameKey: 'mission.capture_node.name',
  objectiveKey: 'mission.capture_node.objective',
  pois: [
    { tag: 'terminal', count: 1, minDistFromLz: 22, guards: 2, guardRadius: 9 },
    { tag: 'extraction', count: 1, atLz: true },
  ],
  pods: { budgetScale: 1.2, minPods: 5, maxPods: 8, patrolShare: 0.4 },
  objective: (pois): MissionObjective => ({
    kind: 'interact',
    poiId: need(pois, 'terminal').id,
    thenExtract: false,
    extractionPoiId: need(pois, 'extraction').id,
  }),
};

export const MISSIONS: readonly MissionTypeDef[] = [ELIMINATE, HACK_RELAY, CAPTURE_NODE];

export function getMissionType(id: string): MissionTypeDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
