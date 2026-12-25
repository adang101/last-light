/**
 * The Eden bake: one job per texture of the contract (`edenTextures()`), each with a stable cache id. The
 * runner reads the IndexedDB cache first and bakes only what is missing. Terrain and models are rendered in
 * 3D by the foundry; the flat pieces (fog, arms, edges, rings, backdrop) are painted in 2D with the same
 * painters as the placeholder.
 */
import type { FeatureId, ImprovementId, TerrainId } from '../../../shared/colony/types';
import {
  EDEN_FEATURES,
  EDEN_TERRAINS,
  ALERT_TIERS,
  CONTESTED_FRAMES,
  COVERING_FRAMES,
  FOG_VARIANTS,
  FRAMES,
  INTERCEPT_OUTCOMES,
  RUN_ORDER_ICONS,
  UPGRADE_ICONS,
  HEX_DIRS,
  INTEL_OVERLAYS,
  MISSION_TARGETS,
  MODEL_IMPROVEMENTS,
  POD_MARKS,
  SETTLEMENT_TIERS,
  STORY_SITES,
  KINDLING_PULSE_FRAMES,
  KINDLING_WRECKS,
  LOOK_VARIANTS,
  TERRAIN_LOOKS,
  TERRAIN_VARIANTS,
  edenKeys,
  type EdenFrameName,
  edenTextures,
} from '../../eden/art';
import {
  paintBackdrop,
  paintBorder,
  paintBorderFill,
  paintFog,
  paintHover,
  paintPulse,
  paintRiverArm,
  paintRoadArm,
  paintRoadHub,
  paintSelect,
  paintZone,
  paintZoneFill,
} from '../../eden/decals';
import {
  paintBattleBeacon,
  paintIntel,
  paintPod,
  paintRouteArm,
  paintTarget,
} from '../../eden/missionDecals';
import { isSignalPiece, paintSignalPiece } from '../../eden/signalDecals';
import { isGroundPiece, paintGroundPiece } from '../../eden/groundDecals';
import { LOOK_TERRAIN, isRegionPiece, paintRegionPiece } from '../../eden/regionDecals';
import {
  paintAegisLaunch,
  paintAlertTier,
  paintAttackWarning,
  paintContested,
  paintLockIcon,
  paintRunOrderIcon,
  paintUpgradeIcon,
} from '../../eden/aegisDecals';
import { artKey, dprTier } from '../cache';
import { bakeAegisForce, bakeAegisInbound, bakeInterceptCard } from './aegis';
import type { Foundry } from '../foundry';
import { bakeFeature } from './features';
import {
  bakeConstruction,
  bakeDropship,
  bakeImprovement,
  bakeSettlement,
  bakeShuttle,
  bakeSquad,
  bakeWallCore,
  bakeWallSegment,
} from './human';
import type { EdenMats } from './mats';
import { bakeTerrain } from './terrain';
import { bakeStorySite } from './story';
import { paintStoryBeacon } from '../../eden/storyDecals';
import { paintCoveringFire } from '../../eden/placeholderArt';
import { paintSalvagePickup, paintSalvageSite } from '../../eden/salvageDecals';
import { paintKindlingFix, paintKindlingWreck } from '../../eden/kindlingDecals';

/** Bump when the Eden art changes (independent of the shared ART_VERSION and the colony's). */
export const EDEN_ART_VERSION = 9;

/** Bake pixels per nominal pixel for a device pixel ratio (kept modest: the map has many tiles). */
export function edenScale(dpr: number): number {
  const t = dprTier(dpr);
  return t === 2 ? 2 : t === 1.5 ? 1.5 : 1.25;
}

/** The backdrop is soft: it never needs more than this many pixels per nominal pixel. */
const BACKDROP_SCALE = 1;

export interface EdenJob {
  key: string;
  /** Cache id inside the Eden namespace. */
  what: string;
  frame: EdenFrameName;
  /** True for 3D renders (they need the foundry). */
  gpu: boolean;
  run(f: Foundry | null, M: EdenMats | null, scale: number): HTMLCanvasElement;
}

function canvas(
  frame: EdenFrameName,
  scale: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const fr = FRAMES[frame];
  const c = document.createElement('canvas');
  c.width = Math.round(fr.w * scale);
  c.height = Math.round(fr.h * scale);
  return [c, c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D];
}

/** A 2D job: `paint(g, s)` draws the whole frame. */
function flat(
  key: string,
  what: string,
  frame: EdenFrameName,
  paint: (g: CanvasRenderingContext2D, s: number) => void,
): EdenJob {
  return {
    key,
    what,
    frame,
    gpu: false,
    run: (_f, _M, scale) => {
      const s = frame === 'backdrop' ? Math.min(scale, BACKDROP_SCALE) : scale;
      const [c, g] = canvas(frame, s);
      paint(g, s);
      return c;
    },
  };
}

function gpu(
  key: string,
  what: string,
  frame: EdenFrameName,
  bake: (f: Foundry, M: EdenMats, s: number) => HTMLCanvasElement,
): EdenJob {
  return {
    key,
    what,
    frame,
    gpu: true,
    run: (f, M, s) => {
      if (!f || !M) throw new Error(`eden art: ${what} needs the foundry`);
      return bake(f, M, s);
    },
  };
}

/** Every texture the Eden scene uses, in bake order. */
export function edenJobs(): EdenJob[] {
  const jobs: EdenJob[] = [];
  for (const t of EDEN_TERRAINS as TerrainId[]) {
    for (let v = 0; v < TERRAIN_VARIANTS; v++)
      jobs.push(
        gpu(edenKeys.terrain(t, v), `terrain:${t}:${v}`, 'tile', (f, M, s) =>
          bakeTerrain(f, M, t, v, s),
        ),
      );
    jobs.push(
      gpu(edenKeys.site(t), `terrain:${t}:site`, 'tile', (f, M, s) => bakeTerrain(f, M, t, -1, s)),
    );
  }
  for (const id of EDEN_FEATURES as FeatureId[]) {
    // M4f: the probe wreck is the pixel model (with the other region pieces below)
    if (isRegionPiece(edenKeys.feature(id))) continue;
    jobs.push(
      // M4e: the Aegis pylon has no 3D model: the pixel model, scaled (../../eden/groundDecals)
      isGroundPiece(edenKeys.feature(id))
        ? flat(edenKeys.feature(id), `feature:${id}`, 'model', (g, s) =>
            paintGroundPiece(g, s, edenKeys.feature(id)),
          )
        : gpu(edenKeys.feature(id), `feature:${id}`, 'model', (f, M, s) =>
            bakeFeature(f, M, id, s),
          ),
    );
  }
  for (const id of MODEL_IMPROVEMENTS as ImprovementId[])
    jobs.push(
      // M4d: the Dampener Pylon has no 3D model: the pixel model, scaled (./signalDecals)
      id === 'dampener_pylon'
        ? flat(edenKeys.improvement(id), `improvement:${id}`, 'model', (g, s) =>
            paintSignalPiece(g, s, edenKeys.improvement(id)),
          )
        : gpu(edenKeys.improvement(id), `improvement:${id}`, 'model', (f, M, s) =>
            bakeImprovement(f, M, id, s),
          ),
    );
  jobs.push(gpu(edenKeys.construction, 'construction', 'model', bakeConstruction));
  for (const tier of SETTLEMENT_TIERS)
    jobs.push(
      gpu(edenKeys.settlement(tier), `settlement:${tier}`, 'model', (f, M, s) =>
        bakeSettlement(f, M, tier, s),
      ),
    );
  jobs.push(gpu(edenKeys.shuttle, 'shuttle', 'shuttle', bakeShuttle));
  jobs.push(gpu(edenKeys.squad, 'squad', 'marker', bakeSquad));
  jobs.push(gpu(edenKeys.dropship, 'dropship', 'shuttle', bakeDropship));
  for (let f = 0; f < COVERING_FRAMES; f++)
    jobs.push(
      flat(edenKeys.covering(f), `covering:${f}`, 'shuttle', (g, s) => paintCoveringFire(g, s, f)),
    );
  for (let v = 0; v < FOG_VARIANTS; v++)
    jobs.push(flat(edenKeys.fog(v), `fog:${v}`, 'tile', (g, s) => paintFog(g, s, v)));
  for (let d = 0; d < HEX_DIRS; d++) {
    jobs.push(flat(edenKeys.river(d), `river:${d}`, 'decal', (g, s) => paintRiverArm(g, s, d)));
    jobs.push(flat(edenKeys.road(d), `road:${d}`, 'decal', (g, s) => paintRoadArm(g, s, d)));
    jobs.push(flat(edenKeys.border(d), `border:${d}`, 'decal', (g, s) => paintBorder(g, s, d)));
    jobs.push(flat(edenKeys.zone(d), `zone:${d}`, 'decal', (g, s) => paintZone(g, s, d)));
  }
  jobs.push(
    flat(edenKeys.roadHub, 'road:hub', 'decal', paintRoadHub),
    flat(edenKeys.borderFill, 'border:fill', 'decal', paintBorderFill),
    flat(edenKeys.zoneFill, 'zone:fill', 'decal', paintZoneFill),
    flat(edenKeys.select, 'select', 'decal', paintSelect),
    flat(edenKeys.hover, 'hover', 'decal', paintHover),
    flat(edenKeys.pulse, 'pulse', 'decal', paintPulse),
    flat(edenKeys.battleBeacon, 'beacon:battle', 'model', paintBattleBeacon),
  );
  for (const k of MISSION_TARGETS)
    jobs.push(flat(edenKeys.target(k), `target:${k}`, 'decal', (g, s) => paintTarget(g, s, k)));
  for (const l of INTEL_OVERLAYS)
    jobs.push(flat(edenKeys.intel(l), `intel:${l}`, 'decal', (g, s) => paintIntel(g, s, l)));
  for (let d = 0; d < HEX_DIRS; d++) {
    jobs.push(flat(edenKeys.route(d), `route:${d}`, 'decal', (g, s) => paintRouteArm(g, s, d)));
    jobs.push(
      flat(edenKeys.strikeRoute(d), `strike:${d}`, 'decal', (g, s) => paintRouteArm(g, s, d, true)),
    );
  }
  for (const p of POD_MARKS)
    jobs.push(flat(edenKeys.pod(p), `pod:${p}`, 'glyph', (g, s) => paintPod(g, s, p)));
  // The Aegis answers (M3d).
  for (let d = 0; d < HEX_DIRS; d++)
    jobs.push(
      gpu(edenKeys.wallSegment(d), `wall:${d}`, 'model', (f, M, s) => bakeWallSegment(f, M, d, s)),
    );
  jobs.push(gpu(edenKeys.wallCore, 'wall:core', 'model', bakeWallCore));
  jobs.push(gpu(edenKeys.aegisInbound, 'aegis:inbound', 'shuttle', bakeAegisInbound));
  jobs.push(gpu(edenKeys.aegisForce, 'aegis:force', 'marker', bakeAegisForce));
  for (const o of INTERCEPT_OUTCOMES)
    jobs.push(
      gpu(edenKeys.intercept(o), `intercept:${o}`, 'card', (f, M, s) =>
        bakeInterceptCard(f, M, o, s),
      ),
    );
  for (let i = 0; i < CONTESTED_FRAMES; i++)
    jobs.push(
      flat(edenKeys.contested(i), `contested:${i}`, 'decal', (g, s) => paintContested(g, s, i)),
    );
  jobs.push(
    flat(edenKeys.attackWarning, 'attack:warning', 'model', paintAttackWarning),
    flat(edenKeys.aegisLaunch, 'aegis:launch', 'model', paintAegisLaunch),
    flat(edenKeys.lock, 'icon:lock', 'icon', paintLockIcon),
  );
  for (const o of RUN_ORDER_ICONS)
    jobs.push(
      flat(edenKeys.runOrder(o), `order:${o}`, 'icon', (g, s) => paintRunOrderIcon(g, s, o)),
    );
  for (const u of UPGRADE_ICONS) {
    if (isRegionPiece(edenKeys.upgrade(u))) continue;
    jobs.push(
      flat(edenKeys.upgrade(u), `upgrade:${u}`, 'icon', (g, s) => paintUpgradeIcon(g, s, u)),
    );
  }
  for (const t of ALERT_TIERS)
    jobs.push(flat(edenKeys.alertTier(t), `alert:${t}`, 'icon', (g, s) => paintAlertTier(g, s, t)));
  // Act I story (M3e).
  for (const id of STORY_SITES)
    jobs.push(
      gpu(edenKeys.storySite(id), `story:${id}`, 'model', (f, M, s) => bakeStorySite(f, M, id, s)),
    );
  jobs.push(flat(edenKeys.storyBeacon, 'beacon:story', 'model', paintStoryBeacon));
  // Precursor salvage (M4a).
  jobs.push(
    flat(edenKeys.salvageSite, 'salvage:site', 'decal', paintSalvageSite),
    flat(edenKeys.salvagePickup, 'salvage:pickup', 'model', paintSalvagePickup),
  );
  // The Kindlings (M4j): the pixel marker and fix, scaled.
  for (let n = 1; n <= KINDLING_WRECKS; n++)
    for (let f = 0; f < KINDLING_PULSE_FRAMES; f++)
      jobs.push(
        flat(edenKeys.kindlingWreck(n, f), `kindling:${n}:${f}`, 'model', (g, s) =>
          paintKindlingWreck(g, s, n, f),
        ),
      );
  jobs.push(flat(edenKeys.kindlingFix, 'kindling:fix', 'decal', paintKindlingFix));
  // The Signal (M4d): the pixel pieces, scaled.
  for (const t of edenTextures())
    if (isSignalPiece(t.key) && !t.key.startsWith('eden.improvement.'))
      jobs.push(
        flat(t.key, `signal:${t.key.slice(5).replace(/\./g, ':')}`, t.frame, (g, s) =>
          paintSignalPiece(g, s, t.key),
        ),
      );
  // The ground war (M4e): the pixel pieces, scaled.
  for (const t of edenTextures())
    if (t.key.startsWith('eden.ground.'))
      jobs.push(
        flat(t.key, `ground:${t.key.slice(12).replace(/\./g, ':')}`, t.frame, (g, s) =>
          paintGroundPiece(g, s, t.key),
        ),
      );
  // The Act II regions (M4f): each look is the 3D terrain it dresses, the rest the pixel pieces, scaled.
  for (const l of TERRAIN_LOOKS) {
    const t = LOOK_TERRAIN[l];
    for (let v = 0; v < LOOK_VARIANTS[l]; v++)
      jobs.push(
        gpu(edenKeys.look(l, v), `look:${l}:${v}`, 'tile', (f, M, s) =>
          bakeTerrain(f, M, t, v % TERRAIN_VARIANTS, s),
        ),
      );
    jobs.push(
      gpu(edenKeys.lookSite(l), `look:${l}:site`, 'tile', (f, M, s) => bakeTerrain(f, M, t, -1, s)),
    );
  }
  for (let d = 0; d < HEX_DIRS; d++)
    jobs.push(
      flat(edenKeys.broadRiver(d), `river:broad:${d}`, 'decal', (g, s) => paintRiverArm(g, s, d)),
    );
  for (const t of edenTextures())
    if (isRegionPiece(t.key))
      jobs.push(
        flat(t.key, `region:${t.key.slice(5).replace(/\./g, ':')}`, t.frame, (g, s) =>
          paintRegionPiece(g, s, t.key),
        ),
      );
  jobs.push(
    flat(edenKeys.backdrop, 'backdrop', 'backdrop', (g, s) =>
      paintBackdrop(g, s, FRAMES.backdrop.w, FRAMES.backdrop.h),
    ),
  );
  return jobs;
}

/** Cache key of a job (namespace 'eden', versioned by EDEN_ART_VERSION). */
export function edenCacheKey(job: EdenJob, dpr: number): string {
  return artKey({ map: `eden${EDEN_ART_VERSION}`, dpr, what: job.what });
}
