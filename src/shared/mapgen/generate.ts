/**
 * Procedural battle map generator (bible: "Procedural battle maps").
 *
 *   plot -> parcels -> lz -> mission -> pods -> dressing -> validation
 *
 * Each stage gets its own sub-seed, `subSeed(seed, stage, attempt)`, so a retry reshuffles every stage but a
 * change inside one stage never leaks into the others for the same attempt. The mission and pod stages are
 * injected through `deps` (they live in their own modules); a stage reports failure by throwing.
 */
import { validateMap } from '../battle/mapcheck';
import type { LightMood, MapDef } from '../battle/types';
import { Rng } from '../rng';
import { dress } from './dressing';
import { reinforcementSpawns } from './mission';
import { fillParcels, placeLandingZone } from './parcels';
import { runPlot } from './plot';
import type {
  BiomeDef,
  Blueprint,
  GeneratedMap,
  MapGenParams,
  MissionTypeDef,
  ParcelDef,
  PlotDef,
  PodTemplate,
  PoiTag,
} from './types';
import { subSeed } from './types';
import { validateBlueprint } from './validate';

/** Bumped when generator output changes for the same seed (stored with the map so old battles replay). */
export const GENERATOR_VERSION = 3;
export const DEFAULT_ATTEMPTS = 8;

/** Content registries the layout stages read. The data module `src/data/mapgen` provides the real ones. */
export interface MapGenRegistry {
  biomes: readonly BiomeDef[];
  plots: readonly PlotDef[];
  parcels: readonly ParcelDef[];
  /** Hand-made maps, looked up by `BiomeDef.fallbackMapId`. */
  maps: readonly MapDef[];
}

export interface MapGenDeps {
  registry: MapGenRegistry;
  /** Mission types by id (an array or an id-keyed record). */
  missions: readonly MissionTypeDef[] | Readonly<Record<string, MissionTypeDef>>;
  podTemplates: readonly PodTemplate[];
  /** Fills `bp.pois` and `bp.mission` (and may mark sockets `usedBy`). Throw if the mission cannot be placed. */
  missionStage: (bp: Blueprint, seed: number, def: MissionTypeDef) => void;
  /** Fills `bp.pods`. Throw if no valid placement exists. */
  podStage: (bp: Blueprint, seed: number, templates: readonly PodTemplate[]) => void;
  /** Retries before the hand-made fallback map is used (default 8). */
  maxAttempts?: number;
  /** Force a plot template by id (debugging, tests). */
  plotId?: string;
}

export interface GenerateReport {
  map: GeneratedMap;
  /** Failure messages of each failed attempt, in order. */
  failures: string[][];
  /** The blueprint of the accepted attempt (absent for the fallback). */
  blueprint?: Blueprint;
  plotId?: string;
}

function moodFor(params: MapGenParams, biome: BiomeDef): LightMood {
  const mods = (params.modifiers ?? []).map((m) => m.toLowerCase());
  if (mods.includes('night')) return 'night';
  if (mods.includes('dusk')) return 'dusk';
  return biome.defaultMood;
}

/** Sockets the mission wants, with one spare each so the mission stage has a choice. */
function poiNeeds(mission: MissionTypeDef, params: MapGenParams): Partial<Record<PoiTag, number>> {
  const needs: Partial<Record<PoiTag, number>> = {};
  for (const req of mission.poisFor?.(params) ?? mission.pois)
    if (!req.atLz && !req.near) needs[req.tag] = Math.max(needs[req.tag] ?? 0, req.count + 1);
  return needs;
}

function findMission(deps: MapGenDeps, id: string): MissionTypeDef | undefined {
  const m = deps.missions;
  return Array.isArray(m)
    ? (m as readonly MissionTypeDef[]).find((d) => d.id === id)
    : (m as Readonly<Record<string, MissionTypeDef>>)[id];
}

/** Assemble the engine map from a finished blueprint. */
export function blueprintToMap(bp: Blueprint, id: string, nameKey: string): MapDef {
  return {
    id,
    nameKey,
    mood: bp.mood,
    biome: bp.params.biome,
    width: bp.width,
    height: bp.height,
    rows: bp.terrain.map((r) => r.join('')),
    surfaces: bp.surfaces.map((r) => r.join('')),
    buildings: bp.buildings.map((b) => ({ ...b })),
    soldierSpawns: bp.soldierSpawns.map((p) => ({ ...p })),
    landingZone: bp.landingZone.map((p) => ({ ...p })),
    pods: bp.pods,
  };
}

export function generateMapReport(params: MapGenParams, deps: MapGenDeps): GenerateReport {
  const biome = deps.registry.biomes.find((b) => b.id === params.biome);
  if (!biome) throw new Error(`unknown biome "${params.biome}"`);
  const mission = findMission(deps, params.missionType);
  if (!mission) throw new Error(`unknown mission type "${params.missionType}"`);
  const mood = moodFor(params, biome);

  let plots = deps.registry.plots.filter((p) => biome.plots.includes(p.id));
  if (deps.plotId) plots = plots.filter((p) => p.id === deps.plotId);
  if (params.size) {
    const sized = plots.filter(
      (p) => p.width === params.size?.width && p.height === params.size?.height,
    );
    if (sized.length > 0) plots = sized;
  }
  if (plots.length === 0) throw new Error(`biome "${biome.id}" has no usable plot`);

  const attempts = deps.maxAttempts ?? DEFAULT_ATTEMPTS;
  const failures: string[][] = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    const stage = (name: Parameters<typeof subSeed>[1]) => subSeed(params.seed, name, attempt);
    const plot = new Rng(stage('plot')).pick(plots);
    let bp: Blueprint;
    let step = 'plot';
    try {
      bp = runPlot(plot, params, stage('plot'), mood);
      step = 'parcels';
      fillParcels(bp, biome, deps.registry.parcels, stage('parcels'), poiNeeds(mission, params));
      step = 'lz';
      placeLandingZone(bp);
      step = 'mission';
      deps.missionStage(bp, stage('mission'), mission);
      if (!bp.mission) throw new Error('mission stage set no mission');
      step = 'pods';
      deps.podStage(bp, stage('pods'), deps.podTemplates);
      step = 'dressing';
      dress(bp, stage('dressing'));
      step = 'validation';
      const problems = validateBlueprint(
        bp,
        biome.openShareBand ? { openShareBand: biome.openShareBand } : {},
      );
      if (problems.length === 0) {
        const def = blueprintToMap(bp, `gen_${biome.id}_${params.seed}`, biome.nameKey);
        problems.push(...validateMap(def));
        if (problems.length === 0) {
          const wave = bp.mission?.reinforce;
          const spawns = wave ? reinforcementSpawns(bp, wave.count + 3) : [];
          if (wave && spawns.length < wave.count) {
            failures.push([`[${plot.id}] reinforcements: only ${spawns.length} drop tiles`]);
            continue;
          }
          const map: GeneratedMap = {
            ...def,
            ...(wave
              ? {
                  reinforcements: {
                    firstTurn: wave.every,
                    every: wave.every,
                    maxWaves: wave.maxWaves,
                    defId: wave.defId,
                    count: wave.count,
                    spawns,
                  },
                }
              : {}),
            pois: bp.pois,
            mission: bp.mission,
            gen: {
              seed: params.seed,
              attempts: attempt + 1,
              fallback: false,
              version: GENERATOR_VERSION,
            },
          };
          return { map, failures, blueprint: bp, plotId: plot.id };
        }
      }
      failures.push(problems.map((p) => `[${plot.id}] ${p}`));
    } catch (e) {
      failures.push([`[${plot.id}] ${step}: ${(e as Error).message}`]);
    }
  }
  return { map: fallbackMap(params, deps, biome, attempts), failures };
}

function fallbackMap(
  params: MapGenParams,
  deps: MapGenDeps,
  biome: BiomeDef,
  attempts: number,
): GeneratedMap {
  const base = deps.registry.maps.find((m) => m.id === biome.fallbackMapId);
  if (!base) throw new Error(`fallback map "${biome.fallbackMapId}" is not registered`);
  const elim = findMission(deps, 'eliminate') ?? findMission(deps, params.missionType);
  return {
    ...base,
    pois: [],
    mission: {
      type: 'eliminate',
      objective: { kind: 'eliminate' },
      objectiveKey: elim?.objectiveKey ?? 'mission.eliminate.objective',
    },
    gen: { seed: params.seed, attempts, fallback: true, version: GENERATOR_VERSION },
  };
}

/** Generate a map: same params and registries always give the same map. */
export function generateMap(params: MapGenParams, deps: MapGenDeps): GeneratedMap {
  return generateMapReport(params, deps).map;
}
