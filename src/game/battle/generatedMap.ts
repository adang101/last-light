/** Builds a procedural battle map for `?gen=` (loaded on demand by battleMap.ts, so it code-splits). */
import { MAPGEN_REGISTRY } from '../../data/mapgen';
import { MISSIONS } from '../../data/mapgen/missions';
import { POD_TEMPLATES } from '../../data/mapgen/podTemplates';
import type { MapDef } from '../../shared/battle';
import { generateMapReport } from '../../shared/mapgen/generate';
import { missionStage } from '../../shared/mapgen/mission';
import { podStage } from '../../shared/mapgen/pods';
import type { GenQuery } from './battleMap';

export function buildGeneratedMap(q: GenQuery): MapDef {
  const params = {
    seed: q.seed,
    biome: q.biome ?? MAPGEN_REGISTRY.biomes[0]?.id ?? 'outskirts',
    missionType: q.mission,
    difficulty: q.difficulty,
  };
  const report = generateMapReport(params, {
    registry: MAPGEN_REGISTRY,
    missions: MISSIONS,
    podTemplates: POD_TEMPLATES,
    missionStage,
    podStage,
  });
  const { map } = report;
  if (map.gen.fallback)
    console.warn('[mapgen] fell back to the hand-made map', report.failures.slice(-3));
  // Unique per seed, mission and difficulty: the 3D bake caches art by map id.
  const id = map.gen.fallback ? map.id : `${map.id}_${q.mission}_d${q.difficulty}`;
  return { ...map, id };
}
