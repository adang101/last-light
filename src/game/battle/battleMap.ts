/**
 * Which map the battle is played on. The hand-made M1 skirmish is the default; `?gen=SEED` builds a
 * procedural map (`&mission=eliminate|hack_relay`, `&difficulty=1..5`, `&biome=ID`). BootScene resolves
 * it once (the 3D bake needs the map) and BattleScene reads the same object, so both always agree.
 * The generator is loaded on demand so plain battles never pay for it.
 */
import { M1_SKIRMISH } from '../../data/maps';
import type { MapDef } from '../../shared/battle';

export interface GenQuery {
  seed: number;
  mission: string;
  difficulty: number;
  biome: string | null;
}

/** The `?gen=` query, or null when the URL asks for the default map. */
export function parseGenQuery(search: string): GenQuery | null {
  const q = new URLSearchParams(search);
  const gen = q.get('gen');
  if (gen === null) return null;
  const seed = Number(gen);
  const diff = Number(q.get('difficulty'));
  return {
    seed: Number.isFinite(seed) && gen !== '' ? seed >>> 0 : 1,
    mission: q.get('mission') ?? 'eliminate',
    difficulty: Number.isFinite(diff) && diff >= 1 ? Math.min(5, Math.floor(diff)) : 1,
    biome: q.get('biome'),
  };
}

let current: MapDef = M1_SKIRMISH;

/** The map of this page load (M1 until `loadBattleMap` has run). */
export function getBattleMap(): MapDef {
  return current;
}

/** Resolve (and remember) the battle map for a URL query string. */
export async function loadBattleMap(search: string): Promise<MapDef> {
  const query = parseGenQuery(search);
  if (!query) {
    current = M1_SKIRMISH;
    return current;
  }
  const { buildGeneratedMap } = await import('./generatedMap');
  current = buildGeneratedMap(query);
  return current;
}
