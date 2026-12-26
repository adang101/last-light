/**
 * Layout math of the colony cutaway (pure, no Phaser): cell and room rectangles in world pixels, the
 * pan and zoom view, and clamping to the colony bounds. World space is the cutaway at zoom 1 in CSS
 * pixels: x grows right, y grows down, y 0 is the top of the backdrop.
 */
import { MAX_LAYERS } from '../../data/colony/balance';
import { AFT_COLUMNS } from '../../data/colony/shipGrid';
import {
  BACKDROP_H,
  BAY_INSET,
  CELL_H,
  CELL_W,
  COLONIST_H,
  GRID_X0,
  LIFT_CAR_H,
  LIFT_W,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  SIDE_MARGIN_R,
  SLAB_H,
} from './art';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Vertical distance between the tops of two neighbouring layers. */
export const LAYER_PITCH = CELL_H + SLAB_H;
/** Solid rock below the deepest layer. */
export const BOTTOM_MARGIN = 60;
/** Width of the 10-cell grid. */
export const GRID_W = AFT_COLUMNS * CELL_W;
/** The lift column, the grid and a margin on the right: the cutaway by itself, without the ship round it. */
export const WORLD_W = LIFT_W + GRID_W + SIDE_MARGIN_R;
export const WORLD_H = BACKDROP_H + MAX_LAYERS * LAYER_PITCH + CELL_H + BOTTOM_MARGIN;

/** The 3 snapping zoom levels (bible: "Perspective, camera and controls"). */
export const ZOOM_LEVELS: readonly [number, number, number] = [0.5, 0.8, 1.25];
export const DEFAULT_ZOOM_INDEX = 1;

/**
 * P6 pixel art: the three levels snapped to whole device px per art px (art is 1 px per world unit), each the
 * nearest whole step to ZOOM_LEVELS and a step apart: DPR 2 gives 0.5 / 1 / 1.5, DPR 1.5 gives 2/3 / 4/3 / 2.
 */
export function pixelZoomLevels(dpr: number): [number, number, number] {
  const out: number[] = [];
  let k = 0;
  for (const z of ZOOM_LEVELS) {
    k = Math.max(k + 1, Math.round(z * dpr));
    out.push(k / dpr);
  }
  return out as [number, number, number];
}

let levels: readonly number[] = ZOOM_LEVELS;
/** The zoom levels in use (ZOOM_LEVELS, or `pixelZoomLevels` once the pixel art is loaded). */
export function zoomLevels(): readonly number[] {
  return levels;
}
export function useZoomLevels(next: readonly number[]): void {
  levels = next;
}

export function layerTop(layer: number): number {
  return BACKDROP_H + layer * LAYER_PITCH;
}

/** The cell area of one grid cell. */
export function cellRect(layer: number, x: number): Rect {
  return { x: GRID_X0 + x * CELL_W, y: layerTop(layer), w: CELL_W, h: CELL_H };
}

interface Footprint {
  layer: number;
  x: number;
  cells: number;
}

/** The cell area a room occupies. */
export function roomRect(r: Footprint): Rect {
  return { x: GRID_X0 + r.x * CELL_W, y: layerTop(r.layer), w: r.cells * CELL_W, h: CELL_H };
}

/** Where a room texture is drawn: the cell area plus the art's padding (see ROOM_PAD_X in art.ts). */
export function roomArtRect(r: Footprint): Rect {
  const c = roomRect(r);
  return {
    x: c.x - ROOM_PAD_X,
    y: c.y - ROOM_PAD_TOP,
    w: c.w + 2 * ROOM_PAD_X,
    h: c.h + ROOM_PAD_TOP,
  };
}

/** The rock slab below a layer (between it and the next). */
export function slabRect(layer: number, x: number): Rect {
  return { x: GRID_X0 + x * CELL_W, y: layerTop(layer) + CELL_H, w: CELL_W, h: SLAB_H };
}

/** The y where colonists' feet rest in a layer, `depth` (0..1) pixels-band back from the front edge. */
export function floorY(layer: number, depth = 0): number {
  return layerTop(layer) + CELL_H - 8 - depth * 14;
}

/** The lift shaft's column on one layer (scenery: it is never a cell). */
export function liftRect(layer: number): Rect {
  return { x: 0, y: layerTop(layer), w: LIFT_W, h: CELL_H };
}

/** World y of the lift car's top when it stands at a layer, so its floor meets that layer's floor. */
export function liftStopY(layer: number): number {
  return layerTop(layer) + CELL_H - LIFT_CAR_H;
}

/** World x of the lift car's left edge, centred in the shaft. */
export function liftCarX(carW: number): number {
  return (LIFT_W - carW) / 2;
}

/** The x where colonists wait for and board the lift. */
export const LIFT_BOARD_X = LIFT_W / 2;

/** x of a room's bulkhead door at its left or right end (BAY_INSET in from the cell area's edge). */
export function doorX(r: Footprint, side: 'left' | 'right'): number {
  const c = roomRect(r);
  return side === 'left' ? c.x + BAY_INSET : c.x + c.w - BAY_INSET;
}

/** Grid cell under a world point, or null on a slab, the backdrop, the lift or the side margin. */
export function cellAt(wx: number, wy: number): { layer: number; x: number } | null {
  if (wx < GRID_X0 || wx >= GRID_X0 + GRID_W || wy < BACKDROP_H) return null;
  const rel = wy - BACKDROP_H;
  const layer = Math.floor(rel / LAYER_PITCH);
  if (layer > MAX_LAYERS || rel - layer * LAYER_PITCH >= CELL_H) return null;
  return { layer, x: Math.floor((wx - GRID_X0) / CELL_W) };
}

/** Smallest rectangle (in CSS pixels on screen) the world is shown in, between the bars and panels. */
export type Viewport = Rect;

/** The pan and zoom: `scroll` is the world point at the viewport's top-left corner. */
export interface View {
  scrollX: number;
  scrollY: number;
  zoom: number;
}

export function worldToScreen(view: View, vp: Viewport, wx: number, wy: number) {
  return { x: vp.x + (wx - view.scrollX) * view.zoom, y: vp.y + (wy - view.scrollY) * view.zoom };
}

export function screenToWorld(view: View, vp: Viewport, sx: number, sy: number) {
  return { x: (sx - vp.x) / view.zoom + view.scrollX, y: (sy - vp.y) / view.zoom + view.scrollY };
}

/** Allowed scroll along one axis: centred when the world is smaller than the viewport. */
function clampAxis(scroll: number, world: number, viewport: number, zoom: number): number {
  const visible = viewport / zoom;
  if (world <= visible) return -(visible - world) / 2;
  return Math.min(Math.max(scroll, 0), world - visible);
}

/** Keep the view inside the colony. */
export function clampView(view: View, vp: Viewport): View {
  const b = bounds(view.zoom, vp);
  return {
    zoom: view.zoom,
    scrollX: b.x + clampAxis(view.scrollX - b.x, b.w, vp.w, view.zoom),
    scrollY: b.y + clampAxis(view.scrollY - b.y, b.h, vp.h, view.zoom),
  };
}

/** What the view keeps to at a zoom: the cutaway, or what the scene says (the ship round it: ./shipHull.ts). */
export type BoundsAt = (zoom: number, vp: Viewport) => Rect;
const CUTAWAY: BoundsAt = () => ({ x: 0, y: 0, w: WORLD_W, h: WORLD_H });
let bounds: BoundsAt = CUTAWAY;
export function useBounds(next: BoundsAt | null): void {
  bounds = next ?? CUTAWAY;
}
export const boundsNow: BoundsAt = (zoom, vp) => bounds(zoom, vp);

/** Change the zoom while the world point under the screen point (sx, sy) stays where it is. */
export function zoomAround(view: View, vp: Viewport, zoom: number, sx: number, sy: number): View {
  const anchor = screenToWorld(view, vp, sx, sy);
  return clampView(
    {
      zoom,
      scrollX: anchor.x - (sx - vp.x) / zoom,
      scrollY: anchor.y - (sy - vp.y) / zoom,
    },
    vp,
  );
}

/** Scroll so a world point is at the viewport's centre. */
export function centerOn(view: View, vp: Viewport, wx: number, wy: number): View {
  return clampView(
    {
      zoom: view.zoom,
      scrollX: wx - vp.w / 2 / view.zoom,
      scrollY: wy - vp.h / 2 / view.zoom,
    },
    vp,
  );
}

/** The zoom level index nearest to a zoom value. */
export function nearestZoomIndex(zoom: number): number {
  let best = 0;
  for (let i = 1; i < levels.length; i++) {
    if (Math.abs(levels[i]! - zoom) < Math.abs(levels[best]! - zoom)) best = i;
  }
  return best;
}

/** Step the zoom index by `dir` (+1 closer), staying within the levels. */
export function stepZoomIndex(index: number, dir: number): number {
  return Math.min(levels.length - 1, Math.max(0, index + Math.sign(dir)));
}

/** World rectangle of a colonist standing at x with feet at y (the sprite's origin is bottom-centre). */
export function colonistBounds(x: number, y: number, w: number): Rect {
  return { x: x - w / 2, y: y - COLONIST_H, w, h: COLONIST_H };
}
