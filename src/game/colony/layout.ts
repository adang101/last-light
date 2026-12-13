/**
 * Layout math of the colony cutaway (pure, no Phaser): cell and room rectangles in world pixels, the
 * pan and zoom view, and clamping to the colony bounds. World space is the cutaway at zoom 1 in CSS
 * pixels: x grows right, y grows down, y 0 is the top of the backdrop.
 */
import { GRID_WIDTH, MAX_LAYERS } from '../../data/colony/balance';
import { BACKDROP_H, CELL_H, CELL_W, COLONIST_H, ROOM_PAD_TOP, ROOM_PAD_X, SLAB_H } from './art';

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
export const WORLD_W = GRID_WIDTH * CELL_W;
export const WORLD_H = BACKDROP_H + MAX_LAYERS * LAYER_PITCH + CELL_H + BOTTOM_MARGIN;

/** The 3 snapping zoom levels (bible: "Perspective, camera and controls"). */
export const ZOOM_LEVELS: readonly [number, number, number] = [0.5, 0.8, 1.25];
export const DEFAULT_ZOOM_INDEX = 1;

export function layerTop(layer: number): number {
  return BACKDROP_H + layer * LAYER_PITCH;
}

/** The cell area of one grid cell. */
export function cellRect(layer: number, x: number): Rect {
  return { x: x * CELL_W, y: layerTop(layer), w: CELL_W, h: CELL_H };
}

interface Footprint {
  layer: number;
  x: number;
  cells: number;
}

/** The cell area a room occupies. */
export function roomRect(r: Footprint): Rect {
  return { x: r.x * CELL_W, y: layerTop(r.layer), w: r.cells * CELL_W, h: CELL_H };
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
  return { x: x * CELL_W, y: layerTop(layer) + CELL_H, w: CELL_W, h: SLAB_H };
}

/** The y where colonists' feet rest in a layer, `depth` (0..1) pixels-band back from the front edge. */
export function floorY(layer: number, depth = 0): number {
  return layerTop(layer) + CELL_H - 8 - depth * 14;
}

/** Grid cell under a world point, or null on a slab, the backdrop or outside the grid. */
export function cellAt(wx: number, wy: number): { layer: number; x: number } | null {
  if (wx < 0 || wx >= WORLD_W || wy < BACKDROP_H) return null;
  const rel = wy - BACKDROP_H;
  const layer = Math.floor(rel / LAYER_PITCH);
  if (layer > MAX_LAYERS || rel - layer * LAYER_PITCH >= CELL_H) return null;
  return { layer, x: Math.floor(wx / CELL_W) };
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
  return {
    zoom: view.zoom,
    scrollX: clampAxis(view.scrollX, WORLD_W, vp.w, view.zoom),
    scrollY: clampAxis(view.scrollY, WORLD_H, vp.h, view.zoom),
  };
}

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
  for (let i = 1; i < ZOOM_LEVELS.length; i++) {
    if (Math.abs(ZOOM_LEVELS[i]! - zoom) < Math.abs(ZOOM_LEVELS[best]! - zoom)) best = i;
  }
  return best;
}

/** Step the zoom index by `dir` (+1 closer), staying within the levels. */
export function stepZoomIndex(index: number, dir: number): number {
  return Math.min(ZOOM_LEVELS.length - 1, Math.max(0, index + Math.sign(dir)));
}

/** World rectangle of a colonist standing at x with feet at y (the sprite's origin is bottom-centre). */
export function colonistBounds(x: number, y: number, w: number): Rect {
  return { x: x - w / 2, y: y - COLONIST_H, w, h: COLONIST_H };
}
