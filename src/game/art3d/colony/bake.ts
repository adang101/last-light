/**
 * The colony bake: a flat list of image jobs (rooms, scaffolds, cells, backdrop, tray icons, colonist
 * sheets). Each job has a stable key and cache id; the runner reads the IndexedDB cache first and bakes
 * only what is missing.
 */
import { ROOMS } from '../../../data/colony/rooms';
import { RESOURCE_IDS } from '../../../shared/colony/types';
import {
  COLONIST_VARIANTS,
  colonyKeys,
  defenseTextures,
  signalTextures,
  groundTextures,
  regionTextures,
  incidentTextures,
  labActiveTextures,
  roomArtTiers,
  stockTextures,
  CELL_H,
  CELL_W,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  BACKDROP_H,
  LIFT_CAR_H,
  LIFT_CAR_W,
  LIFT_HEAD_H,
  LIFT_W,
  ROCK_VARIANTS,
  SLAB_H,
} from '../../colony/art';
import { artKey, dprTier } from '../cache';
import type { Foundry } from '../foundry';
import { BACKDROP_W, bakeBackdrop, bakeEmpty, bakeRock, bakeSlab, bakeSurface } from './cells';
import { bakeLiftCar, bakeLiftHead, bakeLiftPit, bakeLiftShaft } from './lift';
import { colonistFrameNames, makeColonistSheet } from '../../art2d/chibi/sheet';
import { TRAY_ICON, bakeStockIcon, bakeTrayIcon } from './icons';
import type { Mats } from './mats';
import { bakeRoomImage } from './bakeRoom';
import { bakeScaffold } from './scaffold';
import { bakeRepair } from './repair';
import { paintIncidentKey } from '../../colony/incidentArt';
import { paintResearchRoomKey } from '../../colony/researchArt';

/** A 2D job (the incident overlays and markers, the Lab's research overlay): the shared painter at the bake scale. */
function flatJob(key: string, w: number, h: number): ColonyJob {
  return {
    key,
    what: key.replace(/^colony\./, '').replace(/\./g, ':'),
    w,
    h,
    run: (_f, _M, s) => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * s);
      c.height = Math.round(h * s);
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      g.scale(c.width / w, c.height / h);
      if (!paintIncidentKey(g, key)) paintResearchRoomKey(g, key);
      return c;
    },
  };
}

/** Bump when the colony art changes (the shared ART_VERSION only moves with the shared foundry, kit and materials). */
export const COLONY_ART_VERSION = 22;

/** Bake pixels per layout pixel for a device pixel ratio. */
export function colonyScale(dpr: number): number {
  const t = dprTier(dpr);
  return t === 2 ? 2.5 : t === 1.5 ? 2 : 1.5;
}

export interface ColonyJob {
  key: string;
  /** Cache id inside the 'colony' namespace. */
  what: string;
  /** Layout size in px at zoom 1 (before the bake scale). */
  w: number;
  h: number;
  /** Sheet frames (name per COLONIST_W-wide cell, in order) when the image is a spritesheet. */
  frames?: { names: string[]; fw: number; fh: number };
  run(f: Foundry, M: Mats, scale: number): HTMLCanvasElement;
}

export function roomSize(cells: number): { w: number; h: number } {
  return { w: cells * CELL_W + 2 * ROOM_PAD_X, h: CELL_H + ROOM_PAD_TOP };
}

/** Every texture the colony scene uses, in bake order (rooms first). */
export function colonyJobs(): ColonyJob[] {
  const jobs: ColonyJob[] = [];
  for (const r of ROOMS)
    for (const tier of roomArtTiers(r))
      for (let n = r.minCells; n <= r.maxCells; n++)
        jobs.push({
          key: colonyKeys.room(r.id, tier, n),
          what: `room:${r.id}:${tier}:${n}`,
          ...roomSize(n),
          run: (f, M, s) => bakeRoomImage(f, M, r.id, tier, n, s),
        });
  for (let n = 1; n <= 3; n++)
    jobs.push({
      key: colonyKeys.construction(n),
      what: `scaffold:${n}`,
      ...roomSize(n),
      run: (f, M, s) => bakeScaffold(f, M, n, s),
    });
  for (let v = 0; v < ROCK_VARIANTS; v++)
    jobs.push({
      key: colonyKeys.rock(v),
      what: `rock:${v}`,
      w: CELL_W,
      h: CELL_H,
      run: bakeRock(v),
    });
  jobs.push(
    {
      key: colonyKeys.liftShaft,
      what: 'lift:shaft',
      w: LIFT_W,
      h: CELL_H + SLAB_H,
      run: bakeLiftShaft,
    },
    { key: colonyKeys.liftPit, what: 'lift:pit', w: LIFT_W, h: SLAB_H, run: bakeLiftPit },
    { key: colonyKeys.liftCar, what: 'lift:car', w: LIFT_CAR_W, h: LIFT_CAR_H, run: bakeLiftCar },
    {
      key: colonyKeys.liftHead,
      what: 'lift:head',
      w: LIFT_W,
      h: LIFT_HEAD_H,
      run: bakeLiftHead,
    },
    { key: colonyKeys.empty, what: 'empty', w: CELL_W, h: CELL_H, run: bakeEmpty },
    { key: colonyKeys.surface, what: 'surface', w: CELL_W, h: CELL_H, run: bakeSurface },
    { key: colonyKeys.slab, what: 'slab', w: CELL_W, h: SLAB_H, run: bakeSlab },
    {
      key: colonyKeys.backdrop,
      what: 'backdrop',
      w: BACKDROP_W,
      h: BACKDROP_H + CELL_H,
      run: bakeBackdrop,
    },
  );
  for (const res of RESOURCE_IDS)
    jobs.push({
      key: colonyKeys.tray(res),
      what: `tray:${res}`,
      w: TRAY_ICON,
      h: TRAY_ICON,
      run: (f, M, s) => bakeTrayIcon(f, M, res, s),
    });
  // Vault incidents (M3e): the repair scaffold is 3D, the rest are painted overlays and markers.
  for (const t of incidentTextures()) {
    const m = /^colony\.repair\.(\d)$/.exec(t.key);
    if (m) {
      const n = Number(m[1]);
      jobs.push({
        key: t.key,
        what: `repair:${n}`,
        ...roomSize(n),
        run: (f, M, s) => bakeRepair(f, M, n, s),
      });
    } else jobs.push(flatJob(t.key, t.w, t.h));
  }
  // M4a: the Lab's research overlay (2D) and the stock icons (3D, the tray icons' family).
  for (const t of labActiveTextures()) jobs.push(flatJob(t.key, t.w, t.h));
  // M4c: the ship defense textures, painted from the pixel art (src/game/colony/defenseArt.ts).
  for (const t of defenseTextures()) jobs.push(flatJob(t.key, t.w, t.h));
  // M4d: the Signal's overlays and icons, painted from the pixel art (src/game/colony/signalArt.ts).
  for (const t of signalTextures()) jobs.push(flatJob(t.key, t.w, t.h));
  // M4e: the ground war's overlays and icons (src/game/colony/groundArt.ts).
  for (const t of groundTextures()) jobs.push(flatJob(t.key, t.w, t.h));
  // M4f: the Act II regions' overlays, hull bays and icons (src/game/colony/regionArt.ts).
  for (const t of regionTextures()) jobs.push(flatJob(t.key, t.w, t.h));
  for (const t of stockTextures())
    jobs.push({
      key: t.key,
      what: `stock:${t.id}:${t.size}`,
      w: t.w,
      h: t.h,
      run: (f, M, s) => bakeStockIcon(f, M, t.id, t.w, s),
    });
  const names = colonistFrameNames();
  for (let v = 0; v < COLONIST_VARIANTS; v++)
    jobs.push({
      key: colonyKeys.colonist(v),
      what: `colonist:${v}`,
      w: 0,
      h: 0,
      frames: { names, fw: 0, fh: 0 },
      // Colonists are 2D chibi figures (src/game/art2d/chibi); no foundry or materials needed.
      run: (_f, _M, s) => makeColonistSheet(v, s),
    });
  return jobs;
}

/** Cache key of a job (namespace 'colony', versioned separately from the battle art). */
export function colonyCacheKey(job: ColonyJob, dpr: number): string {
  return artKey({ map: `colony${COLONY_ART_VERSION}`, dpr, what: job.what });
}
