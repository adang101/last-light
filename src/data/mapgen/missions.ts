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

/** Every Vael unit dead. No POIs: the map's landmarks are for navigation only. */
export const ELIMINATE: MissionTypeDef = {
  id: 'eliminate',
  nameKey: 'mission.eliminate.name',
  objectiveKey: 'battle.objective',
  pois: [],
  pods: { budgetScale: 1, minPods: 5, maxPods: 8, patrolShare: 0.25 },
  objective: (): MissionObjective => ({ kind: 'eliminate' }),
};

/**
 * Hack relay: a terminal deep in the map (26+ walking tiles from the LZ), guarded by two pods. A soldier
 * spends 1 AP next to it; then the squad wins by gathering every active soldier on the landing zone
 * (the extraction point is the dropship: `atLz`) or by killing every Vael unit. No turn limit.
 */
export const HACK_RELAY: MissionTypeDef = {
  id: 'hack_relay',
  nameKey: 'mission.hack_relay.name',
  objectiveKey: 'mission.hack_relay.objective',
  pois: [
    { tag: 'terminal', count: 1, minDistFromLz: 26, guards: 2, guardRadius: 9 },
    { tag: 'extraction', count: 1, atLz: true },
  ],
  pods: { budgetScale: 1.5, minPods: 5, maxPods: 8, patrolShare: 0.5 },
  objective: (pois): MissionObjective => ({
    kind: 'interact',
    poiId: need(pois, 'terminal').id,
    thenExtract: true,
    extractionPoiId: need(pois, 'extraction').id,
  }),
};

export const MISSIONS: readonly MissionTypeDef[] = [ELIMINATE, HACK_RELAY];

export function getMissionType(id: string): MissionTypeDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
