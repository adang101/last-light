/** Taps on the two bays on the outer hull (M4f, pure): the module drawn there opens its sheet. */
import type { ColonyState } from '../../shared/colony';
import { actTwoOn } from '../eden/actTwoSheet';
import { HULL_BAYS, HULL_BAY_SINK, HULL_TOP_ABOVE } from './art';
import type { Rect } from './layout';
import { layerTop } from './layout';
import { MIN_TAP } from '../ui/theme';

export type HullBayId = 'cryo' | 'shuttle';

/** World rectangle of a bay's art. */
export function hullBayRect(id: HullBayId): Rect {
  const b = HULL_BAYS[id];
  return { x: b.x, y: layerTop(0) - HULL_TOP_ABOVE + HULL_BAY_SINK - b.h, w: b.w, h: b.h };
}

/** The bays answer in every act once the prologue (which guides its own taps) is over. */
export const hullBaysOpen = (state: ColonyState): boolean =>
  actTwoOn(state) || state.campaign.phase !== 'prologue';

/** The bay under a world point at a zoom; its hit area is at least a finger tall and wide on screen. */
export function hullBayAt(
  state: ColonyState,
  wx: number,
  wy: number,
  zoom: number,
): HullBayId | null {
  if (!hullBaysOpen(state)) return null;
  for (const id of ['cryo', 'shuttle'] as const) {
    const r = hullBayRect(id);
    const gx = Math.max(0, MIN_TAP / zoom - r.w) / 2;
    const gy = Math.max(0, MIN_TAP / zoom - r.h) / 2;
    if (wx >= r.x - gx && wx <= r.x + r.w + gx && wy >= r.y - gy && wy <= r.y + r.h + gy) return id;
  }
  return null;
}
