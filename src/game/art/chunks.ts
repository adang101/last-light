/**
 * Ground chunks: big boards are baked and drawn as a grid of small images (at most ~8x8 tiles each)
 * so no texture exceeds a phone's limit and a map of any size boots in bounded time. Pure geometry
 * and canvas helpers, shared by the 3D baker and the 2D fallback.
 */
import { gridToScreen, type GridDims, type Rotation } from '../battle/iso';
import { planChunks, type ChunkRect } from '../art3d/shared';
import type { GroundArt } from './envArt';

export type { ChunkRect };
export { planChunks };

export interface GroundChunk extends ChunkRect {
  id: string;
  /** The baked image once it exists. */
  art: GroundArt | null;
}

/** A grid's ground as chunks. `art` fills in as chunks bake; `onReady` fires for each one. */
export interface GroundChunkSet {
  chunks: GroundChunk[];
  /** Hint: the world-pixel point the camera looks at. Chunks near it bake first. */
  want(centre: { x: number; y: number }): void;
  onReady(cb: (c: GroundChunk) => void): () => void;
  dispose(): void;
}

interface Pt {
  x: number;
  y: number;
}

export interface Footprint {
  /** World-pixel rectangle of the chunk's image. */
  rect: { x: number; y: number; w: number; h: number };
  corners: Pt[];
  /** Extra strips (slab walls) under edges that are the edge of the map. */
  strips: Pt[][];
}

/** Where a chunk lands in world pixels: its diamond plus room under it for the slab walls. */
export function chunkFootprint(
  rot: Rotation,
  dims: GridDims,
  c: ChunkRect,
  down: number,
): Footprint {
  const P = (x: number, y: number): Pt => gridToScreen(x, y, 0, rot, dims);
  const corners = [P(c.x0, c.y0), P(c.x1, c.y0), P(c.x1, c.y1), P(c.x0, c.y1)];
  const x = Math.floor(Math.min(...corners.map((p) => p.x))) - 2;
  const y = Math.floor(Math.min(...corners.map((p) => p.y))) - 2;
  const w = Math.ceil(Math.max(...corners.map((p) => p.x))) + 2 - x;
  const h = Math.ceil(Math.max(...corners.map((p) => p.y)) + down) + 2 - y;
  const edges: [number, number, boolean][] = [
    [0, 1, c.y0 === 0],
    [1, 2, c.x1 >= dims.w],
    [2, 3, c.y1 >= dims.h],
    [3, 0, c.x0 === 0],
  ];
  const strips: Pt[][] = [];
  for (const [a, b, boundary] of edges) {
    if (!boundary) continue;
    const p = corners[a] as Pt;
    const q = corners[b] as Pt;
    strips.push([p, q, { x: q.x, y: q.y + down }, { x: p.x, y: p.y + down }]);
  }
  return { rect: { x, y, w, h }, corners, strips };
}

/** Keep only the pixels inside the footprint (so neighbouring chunks never overlap). */
export function maskToFootprint(canvas: HTMLCanvasElement, fp: Footprint): void {
  const k = canvas.width / fp.rect.w;
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  const mg = mask.getContext('2d') as CanvasRenderingContext2D;
  mg.fillStyle = '#000';
  for (const poly of [fp.corners, ...fp.strips]) {
    mg.beginPath();
    poly.forEach((p, i) => {
      const px = (p.x - fp.rect.x) * k;
      const py = (p.y - fp.rect.y) * k;
      if (i === 0) mg.moveTo(px, py);
      else mg.lineTo(px, py);
    });
    mg.closePath();
    mg.fill();
  }
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';
}

/** Ordering key: chunks nearer the camera (larger screen y) draw later. */
export function chunkCentre(rot: Rotation, dims: GridDims, c: ChunkRect): Pt {
  return gridToScreen((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, 0, rot, dims);
}

/** A set whose images are already all there (the 2D fallback and tests). */
export function readySet(chunks: GroundChunk[]): GroundChunkSet {
  return {
    chunks,
    want: () => undefined,
    onReady: () => () => undefined,
    dispose: () => undefined,
  };
}

/** Cut a whole-board ground image into chunks (2D fallback). */
export function sliceGround(
  art: GroundArt,
  rot: Rotation,
  dims: GridDims,
  down: number,
): GroundChunkSet {
  const chunks: GroundChunk[] = planChunks(dims.w, dims.h).map((c) => {
    const fp = chunkFootprint(rot, dims, c, down);
    const k = art.scale;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.ceil(fp.rect.w * k));
    out.height = Math.max(1, Math.ceil(fp.rect.h * k));
    const g = out.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(
      art.canvas,
      (fp.rect.x - art.x) * k,
      (fp.rect.y - art.y) * k,
      out.width,
      out.height,
      0,
      0,
      out.width,
      out.height,
    );
    maskToFootprint(out, { ...fp, rect: { ...fp.rect, w: out.width / k, h: out.height / k } });
    return {
      ...c,
      id: `${c.cx},${c.cy}`,
      art: { canvas: out, scale: k, x: fp.rect.x, y: fp.rect.y },
    };
  });
  return readySet(chunks);
}
