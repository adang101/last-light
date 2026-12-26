/**
 * The Ember round the colony's rooms (bible: "The Ember (redesign, M4j)", "Every day"): where her hull lies in the
 * cutaway's world, what stands on it and where, how she is seen whole, and which of her wounds are still open. Pure:
 * shape from src/game/pixel/ember/cutawayShape.ts, painted by src/game/pixel/ember/everyday.ts, shown by ./HullView.ts.
 *
 * All seven decks lie inside her, open or sealed, so she never changes her outline: opening a deck clears wreckage out of rooms
 * that were hers all along.
 */
import { MAX_LAYERS, START_LAYERS_OPEN } from '../../data/colony/balance';
import type { ColonyState } from '../../shared/colony';
import { isWrecked } from '../../shared/vault/rooms';
import {
  CITADEL,
  gunScale,
  hullShape,
  hullWounds,
  type HullShape,
  type HullWound,
} from '../pixel/ember/cutawayShape';
import { GRID_X0, HULL_BAYS } from './art';
import { GRID_W, LAYER_PITCH, layerTop, type Rect, type View, type Viewport } from './layout';

/** The lift and the grid: the box of rooms she is built round. */
export const HULL_IW = GRID_X0 + GRID_W;
export const HULL_IH = MAX_LAYERS * LAYER_PITCH + 136;
/** World y of the rooms' corner; its x is 0 (the lift's left edge). */
export const HULL_Y = layerTop(0);

export const shipShape = (): HullShape => hullShape(HULL_IW, HULL_IH);

// --- what stands on her ------------------------------------------------------------------------------------
/** World y of her back at a world x: Skiffs clamp on here, and turrets and bays stand on it. */
export const deckY = (x: number): number => HULL_Y + Math.round(shipShape().dorsal(x));

export type HullBayId = 'cryo' | 'shuttle';
/** The left edge of a bay's module: the shuttle's lies on the flat back before the citadel, the sleepers' right ahead of it. */
export function bayX(id: HullBayId): number {
  const s = shipShape();
  const foot = Math.round(12 * s.k);
  return id === 'shuttle'
    ? s.X(CITADEL.x0) - foot - HULL_BAYS.shuttle.w - 60
    : s.X(CITADEL.x1) + foot;
}

/**
 * x of a Point Defense room's mount on her back: over the room, on a flat place (the citadel's roofs are such) and off
 * whatever stands there already.
 */
export function mountX(roomX: number): number {
  const s = shipShape();
  const gk = gunScale(s.k);
  const taken: [number, number][] = [
    ...(['shuttle', 'cryo'] as const).map((id): [number, number] => [
      bayX(id) - 6,
      bayX(id) + HULL_BAYS[id].w + 6,
    ]),
    ...s.guns.map((g): [number, number] => [g.x - 110 * gk, g.x + 8]),
    ...s.masts.map((m): [number, number] => [m.x - 8, m.x + 8]),
  ];
  const half = 26;
  const free = (x: number): boolean =>
    taken.every(([a, b]) => x + half < a || x - half > b) &&
    s.dorsal(x - half) === s.dorsal(x) &&
    s.dorsal(x + half) === s.dorsal(x);
  for (let d = 0; d < 400; d += 4)
    for (const x of [roomX - d, roomX + d])
      if (x > 30 && x < HULL_IW + 90 && free(x)) return Math.round(x);
  return Math.round(roomX);
}

// --- how she looks -----------------------------------------------------------------------------------------
export interface HullLook {
  /** Half built, as the yard left her. */
  half: boolean;
  /** The wounds still open: indices into `hullWounds`. */
  open: readonly number[];
}
/** The two pictures there are of her: as the yard left her, and whole. */
export const hullKey = (l: { half: boolean }): string => (l.half ? 'half' : 'whole');

export const shipWounds = (): readonly HullWound[] => hullWounds(shipShape());

/**
 * Which wounds are open, from what the save already holds.
 * - In the slip and until the fight over Eden is done she is half built and has none.
 * - The big ones close with the decks: two with each deck restored below the two she starts with.
 * - The small ones over the rooms are open while rooms lie Wrecked: one for each, three at most.
 */
export function hullLook(s: Pick<ColonyState, 'layersOpen' | 'rooms' | 'campaign'>): HullLook {
  const step = s.campaign.opening?.step;
  const slip = s.campaign.mode === 'unstarted' && step === undefined;
  if (slip || step === 'slip' || step === 'escape' || step === 'eden')
    return { half: true, open: [] };
  const wrecked = s.rooms.filter(isWrecked).length;
  const open = shipWounds().flatMap((w, i) =>
    (w.deck === null ? w.nth < wrecked : s.layersOpen < w.deck) ? [i] : [],
  );
  return { half: false, open };
}
/** The first deck a big wound can wait for. */
export const FIRST_RESTORED = START_LAYERS_OPEN + 1;

// --- how far one may look ----------------------------------------------------------------------------------
/** What shows of her beyond the rooms while they are worked: aft, over, ahead and under. */
const APRON = { aft: 84, ahead: 118, under: 36, over: 24 };

/** The part of the world the camera keeps to at the rooms' zooms: they, and the plate right round them. */
export function roomsBounds(): Rect {
  const s = shipShape();
  const x = -APRON.aft;
  const y = Math.min(0, HULL_Y + s.y0 - APRON.over);
  return { x, y, w: HULL_IW + APRON.ahead - x, h: HULL_Y + s.y1 + APRON.under - y };
}

/** What of her is ever seen close to, round the rooms' corner: the bounds above, and a little for a camera that springs. */
export function nearPart(wide = 0): Rect {
  const b = roomsBounds();
  const m = 60;
  // a screen wider than the rooms sees more of her on both sides (`wide`: what it shows at the rooms' least zoom)
  const x = m + Math.max(0, (wide - b.w) / 2);
  return { x: Math.floor(b.x - x), y: b.y - HULL_Y - m, w: Math.ceil(b.w + x * 2), h: b.h + m * 2 };
}

/** All of her, world px. */
export function shipBox(): Rect {
  const s = shipShape();
  return { x: s.x0, y: HULL_Y + s.y0, w: s.x1 - s.x0, h: s.y1 - s.y0 };
}

/** She fits `free` (screen px, inside `vp`), with a little space round her. */
export function wholeView(vp: Viewport, free: Rect, nearest: number): View {
  const b = shipBox();
  const pad = Math.min(18, free.w * 0.03);
  const zoom = Math.max(
    0.02,
    Math.min((free.w - pad * 2) / b.w, (free.h - pad) / b.h, nearest * 0.8),
  );
  return {
    zoom,
    scrollX: b.x + b.w / 2 - (free.x + free.w / 2 - vp.x) / zoom,
    scrollY: b.y + b.h / 2 - (free.y + free.h / 2 - vp.y) / zoom,
  };
}

/**
 * The bounds at any zoom. At the rooms' own zooms they are the rooms' and never change; between them and the whole
 * ship they open evenly in 1/zoom, as what is seen does, so no flight between two allowed views meets an edge.
 */
export function boundsAt(zoom: number, rooms: Rect, near: number, whole: View, vp: Viewport): Rect {
  if (zoom >= near) return rooms;
  const all: Rect = {
    x: whole.scrollX,
    y: whole.scrollY,
    w: vp.w / whole.zoom,
    h: vp.h / whole.zoom,
  };
  const k = Math.min(1, (1 / zoom - 1 / near) / Math.max(1e-6, 1 / whole.zoom - 1 / near));
  const mix = (a: number, b: number): number => a + (b - a) * k;
  const x = mix(rooms.x, all.x);
  const y = mix(rooms.y, all.y);
  return {
    x,
    y,
    w: mix(rooms.x + rooms.w, all.x + all.w) - x,
    h: mix(rooms.y + rooms.h, all.y + all.h) - y,
  };
}

/** Is this the view of all of her (or on the way out to it)? */
export const seesWhole = (zoom: number, whole: number, near: number): boolean =>
  zoom < Math.sqrt(whole * near);
