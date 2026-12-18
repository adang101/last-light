/**
 * Gets the art ready for one battle map: the light mood and art biome, and the 3D bake (or the 2D sheets when
 * WebGL or the bake is unavailable). The boot screen does it for the default map; a mission battle does it for
 * its generated map, because the biome and the board differ. Asking again for the map that is ready is free.
 */
import type Phaser from 'phaser';
import {
  DEFAULT_SQUAD,
  parseMap,
  resolveMood,
  type MapDef,
  type TileType,
} from '../../shared/battle';
import { Art2D, getArt, setArt } from '../art/provider';
import { biomeMapId, getArtBiome, resolveArtBiome, setArtBiome } from '../art/biome';
import { getLightMood, moodMapId, setLightMood } from '../art/lightMood';
import { generateFx } from '../art/textures';
import { artKindFor, withVariants, type ArtKind } from '../art/unitArt';
import { pixelKindFor, withPixelVariants, type PixelUnitKind } from '../pixel/atlas';
import { DPR } from '../ui/display';
import { ensurePixelKinds } from './pixelUnits';

/** Longest the bake may take before the 2D art is used instead. */
const BAKE_TIMEOUT_MS = 90_000;
/** Registry key: 3D bake report ({ ms, fromCache, baked, frames }) or null when the 2D art path is in use. */
export const BAKE_KEY = 'bakeReport';

let readyMapId: string | null = null;

/** Unit kinds a battle needs: the squad's classes (the default squad's when none given) plus every enemy on the map. */
export function battleKinds(
  map: MapDef,
  squadClasses: readonly string[] = DEFAULT_SQUAD.map((m) => m.classId),
): ArtKind[] {
  const kinds = new Set<ArtKind>();
  for (const c of squadClasses) kinds.add(artKindFor(c, 'player'));
  for (const pod of map.pods) for (const u of pod.units) kinds.add(artKindFor(u.defId, 'enemy'));
  // a Stalker's cloak, an enraged Bulwark and a crippled Breaker are their own atlases: bake them with the unit
  return withVariants(kinds);
}

/**
 * Pixel unit kinds a battle needs: the squad's classes, every enemy on the map (and the state looks that go with
 * them), plus the Field Turret and the Motes Kel-Vas calls. Only these atlases are fetched.
 */
export function pixelBattleKinds(
  map: MapDef,
  squadClasses: readonly string[] = DEFAULT_SQUAD.map((m) => m.classId),
): PixelUnitKind[] {
  const kinds = new Set<PixelUnitKind>(['turret']);
  for (const c of squadClasses) kinds.add(pixelKindFor(c, 'player'));
  for (const pod of map.pods)
    for (const u of pod.units) {
      kinds.add(pixelKindFor(u.defId, 'enemy'));
      if (u.defId === 'kel_vas') kinds.add('mote');
    }
  return withPixelVariants(kinds);
}

/** Mean of the squad's spawn tiles: the 3D bake renders the ground chunks around it first. */
function spawnCentre(spawns: readonly { x: number; y: number }[]): { x: number; y: number } {
  const n = Math.max(1, spawns.length);
  return {
    x: spawns.reduce((a, p) => a + p.x, 0) / n,
    y: spawns.reduce((a, p) => a + p.y, 0) / n,
  };
}

export interface PrepareOptions {
  scene: Phaser.Scene;
  map: MapDef;
  squadClasses?: readonly string[];
  search?: string;
  onProgress?: (fraction: number) => void;
}

/** Make the art match `map`. Resolves true when the 3D art is in use, false for the 2D fallback. */
export async function prepareBattleArt(o: PrepareOptions): Promise<boolean> {
  const search = o.search ?? location.search;
  const { scene, map } = o;
  setLightMood(resolveMood(map, search));
  setArtBiome(resolveArtBiome(map, search));
  // The unit sprites are pixel atlases (prebuilt files), independent of the board art and fetched in parallel.
  const units = ensurePixelKinds(scene, pixelBattleKinds(map, o.squadClasses));
  // The art for this very map is in use already (the battle was left and resumed): nothing to bake again.
  if (isBattleArtReady(map)) {
    await units;
    return getArt().mode === '3d';
  }
  const want3d = new URLSearchParams(search).get('art') !== '2d';
  const ok = want3d ? await bake3d(scene.game, o) : false;
  if (!ok) {
    generateFx(scene);
    setArt(new Art2D());
    scene.registry.set(BAKE_KEY, null);
  }
  await units;
  readyMapId = map.id;
  return ok;
}

/** True when the art was prepared for this map already. */
export const isBattleArtReady = (map: MapDef): boolean => readyMapId === map.id;

async function bake3d(game: Phaser.Game, o: PrepareOptions): Promise<boolean> {
  const { map } = o;
  try {
    let cancelled = false;
    const mod = await import('../art3d/provider3d');
    const mood = getLightMood();
    const biome = getArtBiome();
    const grid = parseMap(map);
    // A bake that hangs or crawls must never trap the player on the loading bar: after the budget
    // the 2D art takes over and the late bake result (if any) is discarded.
    let timer = 0;
    const timeout = new Promise<null>((resolve) => {
      timer = window.setTimeout(() => {
        cancelled = true;
        console.warn('[art] 3D bake timed out, using the 2D art');
        resolve(null);
      }, BAKE_TIMEOUT_MS);
    });
    const bake = mod.init3d(game, {
      cancelled: () => cancelled,
      mapId: biomeMapId(moodMapId(map.id, mood), biome),
      biome,
      tiles: grid.tiles as TileType[][],
      ...(map.surfaces ? { surfaces: map.surfaces } : {}),
      ...(map.buildings ? { buildings: map.buildings } : {}),
      dims: { w: grid.width, h: grid.height },
      kinds: battleKinds(map, o.squadClasses),
      units: false,
      focus: spawnCentre(map.soldierSpawns),
      dpr: DPR,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      ...(o.onProgress ? { onProgress: o.onProgress } : {}),
    });
    bake.catch(() => undefined);
    const res = await Promise.race([bake, timeout]);
    window.clearTimeout(timer);
    if (!res || cancelled) return false;
    setArt(res.provider);
    o.scene.registry.set(BAKE_KEY, res.report);
    (window as unknown as Record<string, unknown>).__bake = res.report;
    return true;
  } catch (err) {
    console.warn('[art] 3D bake failed, using the 2D art', err);
    return false;
  }
}
