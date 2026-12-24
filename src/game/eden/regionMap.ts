/**
 * The war table's regions (M4f, pure): which region is the player's, the camera that shows one region or the whole
 * continent, the words and crest beside each region, and where those labels go so that no two overlap. Act I's
 * board has one region and none of this: every function that would show something returns nothing there.
 */
import { REGIONS } from '../../data/eden/regions';
import { t } from '../../i18n';
import type { ColonyState, EdenHex, RegionId } from '../../shared/colony';
import { hexKey } from '../../shared/eden/hex';
import { regionsView } from '../../shared/eden/views';
import { actOfState } from '../../shared/signal/state';
import { colonyKeys } from '../colony/art';
import { clampView, fitView, mapBounds, openBounds } from './mapView';
import type { MapView, Rect, ZoomLimits } from './mapView';

/** The board has its Act II regions: the zoom, the names and the crests show. */
export function hasRegions(s: ColonyState): boolean {
  return actOfState(s) >= 2 && s.eden.hexes.some((h) => h.region !== s.eden.hexes[0]?.region);
}

/** The player's region: the one the Landfall hex stands in. */
export function homeRegion(s: ColonyState): RegionId {
  const h = s.eden.hexes.find((x) => hexKey(x.q, x.r) === s.eden.landing);
  return h?.region ?? 'ashfall_canyon';
}

export const regionHexes = (hexes: readonly EdenHex[], region: RegionId): EdenHex[] =>
  hexes.filter((h) => h.region === region);

/** A region filling the viewport: what is surveyed of it and a ring of fog (all of it while nothing is). */
export function regionMapView(
  hexes: readonly EdenHex[],
  region: RegionId,
  whole: Rect,
  vp: Rect,
  limits: ZoomLimits,
): MapView {
  return clampView(fitView(openBounds(regionHexes(hexes, region)), vp), whole, vp, limits);
}

/**
 * The zoom that shows the whole continent. With pixel art (`step` > 0) it is the next whole step down, so that
 * nothing is cut off, and never under one step.
 */
export function continentZoom(whole: Rect, vp: Rect, step = 0): number {
  const fit = fitView(whole, vp).zoom;
  return step > 0 ? Math.max(1, Math.floor(fit / step + 1e-6)) * step : fit;
}

export function continentView(whole: Rect, vp: Rect, step = 0): MapView {
  const v = fitView(whole, vp);
  return { ...v, zoom: continentZoom(whole, vp, step) };
}

/** Is the camera far enough out to be reading the continent (nearer its zoom than a region's)? */
export const isContinent = (zoom: number, continent: number, region: number): boolean =>
  region > continent && zoom < Math.sqrt(continent * region);

/** The table point in the middle of a region (of its hexes' centres). */
export function regionCentre(
  hexes: readonly EdenHex[],
  region: RegionId,
): { x: number; y: number } {
  const b = mapBounds(regionHexes(hexes, region));
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** The region whose middle is nearest a table point. */
export function nearestRegion(hexes: readonly EdenHex[], at: { x: number; y: number }): RegionId {
  let best: RegionId = 'ashfall_canyon';
  let d = Infinity;
  for (const r of REGIONS) {
    if (!hexes.some((h) => h.region === r.id)) continue;
    const c = regionCentre(hexes, r.id);
    const e = Math.hypot(c.x - at.x, c.y - at.y);
    if (e < d) {
      d = e;
      best = r.id;
    }
  }
  return best;
}

export interface RegionLabel {
  id: RegionId;
  name: string;
  /** "Unexplored", "4 held" or "Vigil overhead": one short line under the name. */
  note: string;
  icon: string;
}

export const regionCrest = (id: RegionId): string => colonyKeys.regionIcon(`region.${id}`);

/** The names and crests of the regions on the board; empty in Act I. */
export function regionLabels(s: ColonyState): RegionLabel[] {
  if (!hasRegions(s)) return [];
  return regionsView(s)
    .filter((r) => r.open)
    .map((r) => {
      const parts: string[] = [];
      if (r.revealed === 0) parts.push(t('ui.eden.region.unexplored'));
      else parts.push(t('ui.eden.region.held', { count: r.held }));
      if (r.vigil === 'active') parts.push(t('ui.eden.region.vigil'));
      if (r.vigil === 'silenced') parts.push(t('ui.eden.region.vigil_silenced'));
      return { id: r.id, name: t(r.nameKey), note: parts.join(' · '), icon: regionCrest(r.id) };
    });
}

/** A label to place: where it would like its middle to be, and its size. */
export interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const GAP = 4;
const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + b.h + GAP && b.y < a.y + a.h + GAP;

/**
 * Place labels inside the viewport, none over another: each as near its wish as it can be, moved down past the ones
 * already placed (or up, where there is no room below). Returns the rectangles in the order given.
 */
export function placeLabels(boxes: readonly LabelBox[], vp: Rect): Rect[] {
  const out: Rect[] = new Array<Rect>(boxes.length);
  const placed: Rect[] = [];
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a]!.y - boxes[b]!.y || a - b);
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  for (const i of order) {
    const b = boxes[i]!;
    const x = clamp(b.x - b.w / 2, vp.x, vp.x + vp.w - b.w);
    const wish = clamp(b.y - b.h / 2, vp.y, vp.y + vp.h - b.h);
    const tries = [wish, ...placed.flatMap((p) => [p.y + p.h + GAP, p.y - b.h - GAP])].filter(
      (y) => y >= vp.y && y + b.h <= vp.y + vp.h,
    );
    const free = tries
      .filter((y) => !placed.some((p) => overlaps({ x, y, w: b.w, h: b.h }, p)))
      .sort((a, c) => Math.abs(a - wish) - Math.abs(c - wish));
    const rect = { x, y: free[0] ?? wish, w: b.w, h: b.h };
    out[i] = rect;
    placed.push(rect);
  }
  return out;
}
