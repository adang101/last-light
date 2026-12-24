/**
 * The war table's regions (M4f, pure): which region is the player's, the camera that shows one region or the whole
 * continent, the words and crest beside each region, and where those labels go so that no two overlap. Act I's
 * board has one region and none of this: every function that would show something returns nothing there.
 */
import { MIN_TAP } from '../ui/theme';
import { HEX_H, HEX_W } from './art';
import { REGIONS } from '../../data/eden/regions';
import { t } from '../../i18n';
import type { ColonyState, EdenHex, RegionId } from '../../shared/colony';
import { hexKey } from '../../shared/eden/hex';
import { regionsView } from '../../shared/eden/views';
import { actOfState } from '../../shared/signal/state';
import { colonyKeys } from '../colony/art';
import { clampView, fitView, mapBounds, openBounds } from './mapView';
import type { MapView, Rect, ZoomLimits } from './mapView';
import type { SheetModel } from './sheetModel';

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

/**
 * A region's own view: what is surveyed of it and a ring of fog (all of it while nothing is), centred on the
 * player's `held` land there if any. With pixel art (`step` > 0) the zoom is a whole step, and always at least one
 * step closer than the continent's: on a phone both would otherwise round to the same step.
 */
export function regionMapView(
  hexes: readonly EdenHex[],
  region: RegionId,
  whole: Rect,
  vp: Rect,
  limits: ZoomLimits,
  step = 0,
  held: ReadonlySet<string> = new Set(),
): MapView {
  const mine = regionHexes(hexes, region);
  const fit = fitView(openBounds(mine), vp);
  const zoom =
    step > 0
      ? Math.max(Math.round(fit.zoom / step) * step, continentZoom(whole, vp, step) + step)
      : fit.zoom;
  const land = mine.filter((h) => held.has(hexKey(h.q, h.r)));
  const b = land.length > 0 ? mapBounds(land) : null;
  const at = b ? { cx: b.x + b.w / 2, cy: b.y + b.h / 2 } : { cx: fit.cx, cy: fit.cy };
  return clampView({ zoom, ...at }, whole, vp, limits);
}

/** Is the camera far enough out to be reading the continent (nearer its zoom than a region's)? */
export const isContinent = (zoom: number, continent: number, region: number): boolean =>
  region > continent && zoom < Math.sqrt(continent * region);

/**
 * Does a tap on a hex go to its region instead of selecting it? Only out on the continent, and only while a hex is
 * smaller on screen than a finger (on a wide screen the continent's hexes can be tapped).
 */
export const tapGoesToRegion = (continent: boolean, zoom: number): boolean =>
  continent && Math.min(HEX_W, HEX_H) * zoom < MIN_TAP;

/** The table point in the middle of a region (of its hexes' centres). */
export function regionCentre(
  hexes: readonly EdenHex[],
  region: RegionId,
): { x: number; y: number } {
  const b = mapBounds(regionHexes(hexes, region));
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
}

/** A label's room beyond a region's edge, in table px. */
const LABEL_OFF = 40;

/**
 * Where a region's name wants to be on the continent view: over its middle, or, where the player holds land there,
 * just past its edge on the side away from the rest of the board, so the name does not hide what is theirs.
 */
export function labelPoint(
  s: ColonyState,
  region: RegionId,
  whole: Rect,
): { x: number; y: number } {
  const c = regionCentre(s.eden.hexes, region);
  const held = new Set(s.eden.settlements.flatMap((x) => x.held));
  const mine = regionHexes(s.eden.hexes, region);
  if (!mine.some((h) => held.has(hexKey(h.q, h.r)))) return c;
  const b = mapBounds(mine);
  const below = c.y >= whole.y + whole.h / 2;
  return { x: c.x, y: below ? b.y + b.h + LABEL_OFF : b.y - LABEL_OFF };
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

/** The one-time notice that Act II has grown the board: the new regions by name and crest. Null in Act I. */
export function grownSheetModel(s: ColonyState): SheetModel | null {
  if (!hasRegions(s)) return null;
  const home = homeRegion(s);
  return {
    rows: [
      { kind: 'title', text: t('ui.eden.grown.title') },
      { kind: 'text', text: t('ui.eden.grown.text') },
      ...regionLabels(s)
        .filter((l) => l.id !== home)
        .map((l): SheetModel['rows'][number] => ({
          kind: 'head',
          text: l.name,
          art: { key: l.icon },
        })),
    ],
    actions: [
      {
        id: 'grown_see',
        labelKey: 'ui.eden.grown.see',
        enabled: true,
        primary: true,
        command: { kind: 'ui', id: 'grown_see' },
      },
    ],
  };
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
