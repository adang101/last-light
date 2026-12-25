/**
 * Camera math of the war table (pure, no Phaser). The map is laid out in table pixels (`hexToScreen`, hex (0,0)
 * at the origin). A `MapView` is a zoom and the table point that sits at the viewport's centre; the viewport
 * is the screen rectangle left between the bars and panels. Zoom is clamped between a bit under "fit the
 * whole map" and a close-up; the pan keeps the map on screen.
 */
import { HEX_H, HEX_W, FRAMES, hexToScreen, screenToHex } from './art';
import { hexKey, neighbours } from '../../shared/eden/hex';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapView {
  zoom: number;
  /** The table point at the centre of the viewport. */
  cx: number;
  cy: number;
}

export interface ZoomLimits {
  min: number;
  max: number;
}

/** Breathing room around the fitted map, in screen px. */
export const FIT_MARGIN = 10;
/** The map may be zoomed out to this share of the fit, and in to this many times it (at most `HARD_MAX`). */
export const MIN_ZOOM_OF_FIT = 0.8;
export const MAX_ZOOM_OF_FIT = 3.2;
export const HARD_MAX_ZOOM = 2.4;
/** Wheel zoom: one notch of 100 delta changes the zoom by this factor. */
export const WHEEL_FACTOR = 1.12;

/** Table rectangle of the map: every hex's terrain tile (relief included). */
export function mapBounds(hexes: readonly { q: number; r: number }[]): Rect {
  const T = FRAMES.tile;
  if (hexes.length === 0) return { x: -T.anchor.x, y: -T.anchor.y, w: T.w, h: T.h };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const h of hexes) {
    const p = hexToScreen(h.q, h.r);
    x0 = Math.min(x0, p.x - T.anchor.x);
    y0 = Math.min(y0, p.y - T.anchor.y);
    x1 = Math.max(x1, p.x + (T.w - T.anchor.x));
    y1 = Math.max(y1, p.y + (T.h - T.anchor.y));
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The zoom that shows the whole map inside the viewport. On a phone this is set by the width. */
export function fitZoom(bounds: Rect, vp: Rect, margin = FIT_MARGIN): number {
  return Math.max(0.05, Math.min((vp.w - 2 * margin) / bounds.w, (vp.h - 2 * margin) / bounds.h));
}

export function zoomLimits(bounds: Rect, vp: Rect): ZoomLimits {
  const fit = fitZoom(bounds, vp);
  const max = Math.min(HARD_MAX_ZOOM, Math.max(fit * MAX_ZOOM_OF_FIT, 1.1));
  return { min: Math.min(fit * MIN_ZOOM_OF_FIT, max), max };
}

/**
 * The part of the map worth looking at on open: every revealed hex plus one ring of fog around them (the
 * whole map when nothing is revealed). Zooming out still reaches the whole map (`zoomLimits`).
 */
export function openBounds(hexes: readonly { q: number; r: number; revealed: boolean }[]): Rect {
  const seen = hexes.filter((h) => h.revealed);
  if (seen.length === 0) return mapBounds(hexes);
  const have = new Map(hexes.map((h) => [hexKey(h.q, h.r), h]));
  const keep = new Map<string, { q: number; r: number }>();
  for (const h of seen) {
    keep.set(hexKey(h.q, h.r), h);
    for (const n of neighbours(h)) {
      const k = hexKey(n.q, n.r);
      const real = have.get(k);
      if (real) keep.set(k, real);
    }
  }
  return mapBounds([...keep.values()]);
}

/** The camera a fresh open starts from: the revealed hexes and a ring of fog, centred and fitted. */
export function openView(
  hexes: readonly { q: number; r: number; revealed: boolean }[],
  whole: Rect,
  vp: Rect,
): MapView {
  const v = fitView(openBounds(hexes), vp);
  return clampView(v, whole, vp, zoomLimits(whole, vp));
}

/** The map centred and fitted to the viewport. */
export function fitView(bounds: Rect, vp: Rect): MapView {
  return { zoom: fitZoom(bounds, vp), cx: bounds.x + bounds.w / 2, cy: bounds.y + bounds.h / 2 };
}

/** One axis of the pan clamp: centred while the map fits, else the edge may not pass `pad` inside the view. */
function clampAxis(c: number, lo: number, hi: number, visible: number, pad: number): number {
  if (hi - lo + 2 * pad <= visible) return (lo + hi) / 2;
  return Math.min(Math.max(c, lo - pad + visible / 2), hi + pad - visible / 2);
}

/** Zoom within the limits and keep the map on screen. */
export function clampView(view: MapView, bounds: Rect, vp: Rect, limits: ZoomLimits): MapView {
  const zoom = Math.min(limits.max, Math.max(limits.min, view.zoom));
  const pad = HEX_W / 2;
  return {
    zoom,
    cx: clampAxis(view.cx, bounds.x, bounds.x + bounds.w, vp.w / zoom, pad),
    cy: clampAxis(view.cy, bounds.y, bounds.y + bounds.h, vp.h / zoom, pad),
  };
}

/** Screen point of a table point. */
export function tableToScreen(view: MapView, vp: Rect, tx: number, ty: number) {
  return {
    x: vp.x + vp.w / 2 + (tx - view.cx) * view.zoom,
    y: vp.y + vp.h / 2 + (ty - view.cy) * view.zoom,
  };
}

/** Table point under a screen point. */
export function screenToTable(view: MapView, vp: Rect, sx: number, sy: number) {
  return {
    x: view.cx + (sx - vp.x - vp.w / 2) / view.zoom,
    y: view.cy + (sy - vp.y - vp.h / 2) / view.zoom,
  };
}

/** Drag the map by a screen delta. */
export function panBy(view: MapView, dx: number, dy: number): MapView {
  return { ...view, cx: view.cx - dx / view.zoom, cy: view.cy - dy / view.zoom };
}

/** Change the zoom while the table point under the screen point stays put (unclamped). */
export function zoomAt(view: MapView, vp: Rect, zoom: number, sx: number, sy: number): MapView {
  const anchor = screenToTable(view, vp, sx, sy);
  return {
    zoom,
    cx: anchor.x - (sx - vp.x - vp.w / 2) / zoom,
    cy: anchor.y - (sy - vp.y - vp.h / 2) / zoom,
  };
}

/** Wheel zoom factor for a wheel delta (positive delta zooms out). */
export const wheelFactor = (deltaY: number): number => Math.pow(WHEEL_FACTOR, -deltaY / 100);

/** Move the view the least that brings a table point inside the viewport (with a margin on every side). */
export function keepInView(view: MapView, vp: Rect, tx: number, ty: number, margin = 60): MapView {
  const p = tableToScreen(view, vp, tx, ty);
  let dx = 0;
  let dy = 0;
  const m = Math.min(margin, vp.w / 3, vp.h / 3);
  if (p.x < vp.x + m) dx = vp.x + m - p.x;
  else if (p.x > vp.x + vp.w - m) dx = vp.x + vp.w - m - p.x;
  if (p.y < vp.y + m) dy = vp.y + m - p.y;
  else if (p.y > vp.y + vp.h - m) dy = vp.y + vp.h - m - p.y;
  return dx === 0 && dy === 0 ? view : panBy(view, dx, dy);
}

/** A model's body, in table px around its hex centre: how far up it reaches and how wide it is. */
export const MODEL_REACH = 76;
export const MODEL_HALF_W = 34;

/**
 * The hex under a screen point, if it is on the map. A tall model (`tall`) stands over the hex behind it, so
 * a tap on its upper body belongs to the model: the hexes below the tapped one are checked first.
 */
export function pickHex(
  view: MapView,
  vp: Rect,
  sx: number,
  sy: number,
  has: (q: number, r: number) => boolean,
  tall?: (q: number, r: number) => boolean,
): { q: number; r: number } | null {
  if (sx < vp.x || sx > vp.x + vp.w || sy < vp.y || sy > vp.y + vp.h) return null;
  const t = screenToTable(view, vp, sx, sy);
  const h = screenToHex(t.x, t.y);
  if (tall) {
    // the two hexes in the next row down, nearest first
    const front = [
      { q: h.q - 1, r: h.r + 1 },
      { q: h.q, r: h.r + 1 },
    ]
      .map((c) => ({ c, p: hexToScreen(c.q, c.r) }))
      .sort((a, b) => Math.abs(a.p.x - t.x) - Math.abs(b.p.x - t.x));
    for (const { c, p } of front) {
      if (!has(c.q, c.r) || !tall(c.q, c.r)) continue;
      const dy = t.y - p.y;
      if (Math.abs(t.x - p.x) <= MODEL_HALF_W && dy >= -MODEL_REACH && dy < -HEX_H / 2) return c;
    }
  }
  return has(h.q, h.r) ? h : null;
}

/**
 * Pixel art (P4): zoom limits on whole steps (one step = one device px per art px), at least one step, so that the
 * zoom-out that fits the map is still reachable at the smallest whole scale.
 */
export function snapLimits(l: ZoomLimits, step: number): ZoomLimits {
  const lo = Math.max(1, Math.floor(l.min / step + 1e-6));
  const hi = Math.max(lo, Math.floor(l.max / step + 1e-6));
  return { min: lo * step, max: hi * step };
}

/** The whole step nearest a zoom, inside snapped limits. */
export function snapZoom(zoom: number, step: number, l: ZoomLimits): number {
  const k = Math.round(zoom / step);
  return Math.min(l.max, Math.max(l.min, k * step));
}

/**
 * The zoom the war table's Zoom button goes to: the farthest, one between and the closest, in turn. `step` is the pixel
 * art's whole step (0: none to snap to).
 */
export function cycleZoom(zoom: number, step: number, l: ZoomLimits): number {
  const between = Math.sqrt(l.min * l.max);
  const stops = [l.min, step > 0 ? snapZoom(between, step, l) : between, l.max];
  return stops.find((z) => z > zoom + 1e-6) ?? l.min;
}

/** The next whole step up (dir 1) or down (dir -1) from a zoom, inside snapped limits. */
export function stepZoom(zoom: number, step: number, dir: 1 | -1, l: ZoomLimits): number {
  return snapZoom(Math.round(zoom / step) * step + dir * step, step, l);
}
