/**
 * The static board: one lit image of the whole ground per camera rotation (terrain, high ground,
 * hazards, clutter, soft contact AO, and the real cast shadows of every cover object across tiles),
 * plus one sprite per cover object (type x variant x rotation) lit by the same rig, so units can be
 * depth-sorted against cover. The camera matches iso.ts exactly (see camera.ts).
 */
import { Group, Mesh, MeshBasicMaterial, Scene, type Texture } from 'three';
import type { TileType } from '../../shared/battle';
import { groundBounds } from '../art/envArt';
import type { GridDims, Rotation } from '../battle/iso';
import { chunkFootprint, maskToFootprint } from '../art/chunks';
import { PX_PER_UNIT_V, boardTarget, type WorldRect } from './camera';
import { boardLight, createRig, makeIsoCamera, type Foundry } from './foundry';
import { MaterialLib, blobTexture } from './materials';
import { buildCover } from './models/props';
import {
  CHUNK_MARGIN,
  alongOf,
  highMask,
  variantFor,
  type ArtBiome,
  type ChunkRect,
} from './shared';
import {
  SLAB_DEPTH,
  buildAoBlob,
  buildGroundTiles,
  buildHazard,
  buildHighGround,
} from './models/terrain';
import { buildingTag, resolveSurfaces, type Surface } from './shared';

export interface GroundImage {
  canvas: HTMLCanvasElement;
  /** Canvas pixels per world pixel. */
  scale: number;
  /** World-pixel position of the canvas' top-left corner. */
  x: number;
  y: number;
}

export interface ObjectImage {
  canvas: HTMLCanvasElement;
  scale: number;
  /** Footprint centre (tile centre at ground level), in canvas px. */
  ox: number;
  oy: number;
}

/** Frame of a cover-object sprite, in world px relative to the tile centre. */
export const OBJECT_FRAME: WorldRect = { x: -58, y: -92, w: 116, h: 116 };

/** Ambient occlusion for the baked ground: tight enough for contact shadows under props and kerbs. */
/** Sky-light strength for the board (the sun does the rest). */
/** Environment (sky) light on the board. The Vael site takes less of it: the day sky is blue, and the floor would read navy. */
const boardEnv = (biome: ArtBiome): number => (biome === 'vael_site' ? 0.35 : 0.85);
const AO_GROUND = { radius: 0.45, intensity: 0.9 };

/** Render the ground layer of a grid for one camera rotation. */
export function bakeGround(
  f: Foundry,
  lib: MaterialLib,
  tiles: readonly (readonly TileType[])[],
  rot: Rotation,
  dims: GridDims,
  scale: number,
  surf: readonly (readonly Surface[])[] = resolveSurfaces(tiles),
  biome: ArtBiome = 'outskirts',
): GroundImage {
  const scene = new Scene();
  const rig = createRig(rot, boardLight());
  scene.add(rig.group);
  const cx = dims.w / 2;
  const cz = dims.h / 2;
  rig.fitShadow(cx, 0, cz, Math.hypot(dims.w, dims.h) / 2 + 1.5, 2048);
  scene.add(
    buildGroundTiles(
      { tiles: tiles as TileType[][], surf, dims, biome },
      { cx: 0, cy: 0, x0: 0, y0: 0, x1: dims.w, y1: dims.h },
    ),
  );
  const blobTex = blobTexture();
  const ghost = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const shadowOnly = new Group();
  const open = new Group();
  const hazards = new Group();
  scene.add(open, shadowOnly, hazards);
  for (let y = 0; y < dims.h; y++) {
    for (let x = 0; x < dims.w; x++) {
      const type = (tiles[y] as readonly TileType[])[x] as TileType;
      const cxp = x + 0.5;
      const czp = y + 0.5;
      if (type === 'open') {
        // Dressing (furniture, decals) is part of the ground meshes.
      } else if (type === 'high') {
        const hgt = buildHighGround(lib, biome, highMask(tiles, x, y), x, y);
        hgt.position.set(cxp, 0, czp);
        open.add(hgt);
        const ao = buildAoBlob(blobTex, 1.5);
        ao.position.set(cxp, 0.005, czp);
        open.add(ao);
      } else if (type === 'hazard') {
        const hz = buildHazard(lib, x, y, biome);
        hz.position.set(cxp, 0, czp);
        hazards.add(hz);
      } else {
        // Cover: only its shadow lands on the ground layer; the object itself is a separate sprite.
        const obj = buildCover(
          type,
          variantFor(x, y),
          lib,
          alongOf(x, y),
          surf[y]?.[x] === 'road',
          buildingTag(surf, type, x, y, tiles, biome),
          biome,
        );
        obj.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) {
            m.material = ghost;
            m.castShadow = true;
            m.receiveShadow = false;
          }
        });
        obj.position.set(cxp, 0, czp);
        shadowOnly.add(obj);
        const ao = buildAoBlob(blobTex, type === 'full' ? 1.7 : 1.45);
        ao.position.set(cxp, 0.005, czp);
        open.add(ao);
      }
    }
  }
  // The ground rect in world px, from the same helper the 2D art used, so layers line up.
  const gb = groundBounds(rot, dims, 1);
  const rect: WorldRect = { x: gb.minX, y: gb.minY, w: gb.maxX - gb.minX, h: gb.maxY - gb.minY };
  const { camera, width, height } = makeIsoCamera(rot, rect, scale, boardTarget(dims));
  const canvas = f.render(scene, camera, {
    width,
    height,
    ss: 1,
    bloom: { strength: 0.3, radius: 0.4, threshold: 0.6 },
    exposure: 1.0,
    grain: 0.012,
    shadows: true,
    envIntensity: boardEnv(biome),
    ao: AO_GROUND,
  });
  ghost.dispose();
  rig.key.shadow.map?.dispose();
  return { canvas, scale: canvas.width / rect.w, x: rect.x, y: rect.y };
}

/**
 * Render one chunk of the ground (tiles [x0,x1) x [y0,y1)) for one camera rotation. The image covers
 * exactly the chunk's own footprint (plus the slab walls on outer map edges): everything is lit with the
 * same rig as its neighbours and clipped to the footprint, so adjacent chunks tile without seams and the
 * cover shadows and ambient-occlusion blobs of nearby tiles still land correctly across the borders.
 */
export function bakeGroundChunk(
  f: Foundry,
  lib: MaterialLib,
  tiles: readonly (readonly TileType[])[],
  rot: Rotation,
  dims: GridDims,
  scale: number,
  c: ChunkRect,
  surf: readonly (readonly Surface[])[] = resolveSurfaces(tiles),
  biome: ArtBiome = 'outskirts',
): GroundImage {
  const scene = new Scene();
  const rig = createRig(rot, boardLight());
  scene.add(rig.group);
  const cw = c.x1 - c.x0;
  const ch = c.y1 - c.y0;
  rig.fitShadow(c.x0 + cw / 2, 0, c.y0 + ch / 2, Math.hypot(cw, ch) / 2 + CHUNK_MARGIN, 1024);
  scene.add(buildGroundTiles({ tiles: tiles as TileType[][], surf, dims, biome }, c));
  const blobTex = blobTexture();
  const ghost = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const shadowOnly = new Group();
  const open = new Group();
  const hazards = new Group();
  scene.add(open, shadowOnly, hazards);
  const tileAt = (x: number, y: number): TileType | null =>
    x < 0 || y < 0 || x >= dims.w || y >= dims.h
      ? null
      : (((tiles[y] as readonly TileType[])[x] as TileType | undefined) ?? null);
  for (let y = c.y0 - CHUNK_MARGIN; y < c.y1 + CHUNK_MARGIN; y++) {
    for (let x = c.x0 - CHUNK_MARGIN; x < c.x1 + CHUNK_MARGIN; x++) {
      const type = tileAt(x, y);
      if (type === null) continue;
      const near = x >= c.x0 - 1 && x < c.x1 + 1 && y >= c.y0 - 1 && y < c.y1 + 1;
      const cxp = x + 0.5;
      const czp = y + 0.5;
      if (type === 'half' || type === 'full' || type === 'destructible') {
        const obj = buildCover(
          type,
          variantFor(x, y),
          lib,
          alongOf(x, y),
          surf[y]?.[x] === 'road',
          buildingTag(surf, type, x, y, tiles, biome),
          biome,
        );
        obj.traverse((o) => {
          const m = o as Mesh;
          if (m.isMesh) {
            m.material = ghost;
            m.castShadow = true;
            m.receiveShadow = false;
          }
        });
        obj.position.set(cxp, 0, czp);
        shadowOnly.add(obj);
        if (near) {
          const ao = buildAoBlob(blobTex, type === 'full' ? 1.7 : 1.45);
          ao.position.set(cxp, 0.005, czp);
          open.add(ao);
        }
        continue;
      }
      if (!near) continue;
      if (type === 'open') {
        // Dressing is part of the ground meshes.
      } else if (type === 'high') {
        const hgt = buildHighGround(lib, biome, highMask(tiles, x, y), x, y);
        hgt.position.set(cxp, 0, czp);
        open.add(hgt);
        const ao = buildAoBlob(blobTex, 1.5);
        ao.position.set(cxp, 0.005, czp);
        open.add(ao);
      } else if (type === 'hazard') {
        const hz = buildHazard(lib, x, y, biome);
        hz.position.set(cxp, 0, czp);
        hazards.add(hz);
      }
    }
  }
  // Footprint in world px, with room below for the slab walls.
  const fp = chunkFootprint(rot, dims, c, SLAB_DEPTH * PX_PER_UNIT_V + 2);
  const rect = fp.rect;
  const { camera, width, height } = makeIsoCamera(rot, rect, scale, boardTarget(dims));
  const raw = f.render(scene, camera, {
    width,
    height,
    ss: 1,
    bloom: { strength: 0.3, radius: 0.4, threshold: 0.6 },
    exposure: 1.0,
    grain: 0.012,
    shadows: true,
    envIntensity: boardEnv(biome),
    ao: AO_GROUND,
    seed: c.cx * 7 + c.cy * 13 + rot,
  });
  ghost.dispose();
  rig.key.shadow.map?.dispose();
  maskToFootprint(raw, fp);
  const k = raw.width / rect.w;
  return { canvas: raw, scale: k, x: rect.x, y: rect.y };
}

/** Render one cover object (lit like the board) as a sprite around its tile centre. */
export function bakeObject(
  f: Foundry,
  lib: MaterialLib,
  type: TileType,
  variant: number,
  along: boolean,
  rot: Rotation,
  scale: number,
  road = false,
  tag = '',
  biome: ArtBiome = 'outskirts',
): ObjectImage {
  const scene = new Scene();
  const rig = createRig(rot, boardLight());
  scene.add(rig.group);
  rig.fitShadow(0, 0.4, 0, 2.2, 1024);
  const obj = buildCover(type, variant, lib, along, road, tag, biome);
  scene.add(obj);
  const { camera, width, height } = makeIsoCamera(rot, OBJECT_FRAME, scale, { x: 0, y: 0, z: 0 });
  const canvas = f.render(scene, camera, {
    width,
    height,
    ss: 1,
    // Warm windows and tail lights glow a little.
    bloom: { strength: 0.3, radius: 0.4, threshold: 0.6 },
    exposure: 1.0,
    grain: 0.012,
    shadows: true,
    envIntensity: boardEnv(biome),
    ao: { radius: 0.25, intensity: 0.7 },
  });
  rig.key.shadow.map?.dispose();
  const s = canvas.width / OBJECT_FRAME.w;
  return { canvas, scale: s, ox: -OBJECT_FRAME.x * s, oy: -OBJECT_FRAME.y * s };
}

export { alongOf, variantFor };
export type { Texture };
