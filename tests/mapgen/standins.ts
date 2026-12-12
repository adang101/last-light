/** Stand-ins for the mission and pod stages (the real ones live in their own modules). */
import { canSeeFrom, parseMap } from '../../src/shared/battle';
import type { BattleState, MapPodDef } from '../../src/shared/battle';
import { socketCentre, walkDistances } from '../../src/shared/mapgen/blueprint';
import { MAPGEN_REGISTRY } from '../../src/data/mapgen';
import type { MapGenDeps } from '../../src/shared/mapgen/generate';
import type { Blueprint, MissionTypeDef } from '../../src/shared/mapgen/types';

export const ELIMINATE: MissionTypeDef = {
  id: 'eliminate',
  nameKey: 'mission.eliminate.name',
  objectiveKey: 'mission.eliminate.objective',
  pois: [],
  objective: () => ({ kind: 'eliminate' }),
};

export function eliminateStage(bp: Blueprint, _seed: number, def: MissionTypeDef): void {
  bp.mission = { type: def.id, objective: def.objective([]), objectiveKey: def.objectiveKey };
}

/** One Mote on each pod socket that is far from the landing zone and out of its sight, 10+ apart. */
export function motePodStage(bp: Blueprint): void {
  const dist = walkDistances(bp, bp.soldierSpawns.slice(0, 1));
  const grid = parseMap({
    id: 'x',
    nameKey: 'x',
    width: bp.width,
    height: bp.height,
    rows: bp.terrain.map((r) => r.join('')),
    soldierSpawns: [],
    pods: [],
  });
  const probe = { grid, units: [] } as unknown as BattleState;
  const pods: MapPodDef[] = [];
  for (const s of bp.sockets) {
    if (s.kind !== 'pod') continue;
    const c = socketCentre(s);
    if ((dist[c.y * bp.width + c.x] ?? -1) < 22) continue;
    if (
      pods.some(
        (p) => Math.hypot((p.units[0]?.pos.x ?? 0) - c.x, (p.units[0]?.pos.y ?? 0) - c.y) < 10,
      )
    )
      continue;
    if (bp.landingZone.some((p) => canSeeFrom(probe, p, c, 12))) continue;
    pods.push({ id: `mote_${pods.length}`, units: [{ defId: 'mote', pos: c }] });
    s.usedBy = 'pod';
  }
  if (pods.length < 3) throw new Error(`only ${pods.length} pods placed`);
  bp.pods = pods;
}

export const TEST_DEPS: MapGenDeps = {
  registry: MAPGEN_REGISTRY,
  missions: [ELIMINATE],
  podTemplates: [],
  missionStage: eliminateStage,
  podStage: motePodStage,
};
