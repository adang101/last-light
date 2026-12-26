/**
 * The Ember round the colony's rooms (bible: "The Ember (redesign, M4j)", "Every day"): where her hull lies in the
 * cutaway's world, what stands on it and where, how she is seen whole, and which of her wounds are still open. Pure:
 * shape from src/game/pixel/ember/cutawayShape.ts, painted by src/game/pixel/ember/everyday.ts, shown by ./HullView.ts.
 *
 * She is always as deep as all her decks. The lowest two lie in her belly while they are sealed, so she changes her
 * outline only when one of those is opened.
 */
import { MAX_LAYERS, START_LAYERS_OPEN } from '../../data/colony/balance';
import type { ColonyState } from '../../shared/colony';
import { isWrecked } from '../../shared/vault/rooms';
import {
  gunScale,
  hullShape,
  hullWounds,
  type HullShape,
  type HullWound,
} from '../pixel/ember/cutawayShape';
import { GRID_X0 } from './art';
import { GRID_W, LAYER_PITCH, layerTop, type Rect, type View, type Viewport } from './layout';

/** The lift and the grid: the box of rooms she is built round. */
export const HULL_IW = GRID_X0 + GRID_W;
const TOTAL = MAX_LAYERS * LAYER_PITCH + 136;
/** World y of the rooms' corner; its x is 0 (the lift's left edge). */
export const HULL_Y = layerTop(0);

/** How many of the lowest decks lie sealed in her belly. */
export const sealedDecks = (layersOpen: number): number =>
  Math.max(0, Math.min(2, MAX_LAYERS - layersOpen));

const shapes = new Map<number, HullShape>();
export function shipShape(layersOpen: number): HullShape {
  const sealed = sealedDecks(layersOpen);
  let s = shapes.get(sealed);
  if (!s) shapes.set(sealed, (s = hullShape(HULL_IW, TOTAL, sealed)));
  return s;
}

// --- what stands on her ------------------------------------------------------------------------------------
/** World y of her back at a world x: Skiffs clamp on here, and turrets and bays stand on it. */
export function deckY(x: number, layersOpen: number): number {
  return HULL_Y + Math.round(shipShape(layersOpen).dorsal(x));
}

/** Her two deck guns, x along the rooms: clear of the bays between the tower and the prow. */
export const DECK_GUNS = [0.745, 0.985] as const;
/** The gallery's doors, x along the rooms. */
export const galleryDoors = (): number[] => {
  const from = HULL_IW * 0.05 + 70;
  const to = HULL_IW - 60;
  return Array.from({ length: 8 }, (_, i) => Math.round(from + ((to - from) * (i + 0.5)) / 8));
};

export type HullBayId = 'cryo' | 'shuttle';
/** The left edge of a bay's module: the shuttle's lies before the tower's foot, the sleepers' on the terrace after it. */
export function bayX(id: HullBayId, layersOpen: number): number {
  const s = shipShape(layersOpen);
  if (id === 'shuttle') return Math.round((s.decks[0]![3] as readonly number[])[0]!) + 22;
  return Math.round(s.terraces[0]!.x + (s.terraces[1]!.y - s.terraces[0]!.y) * 1.4) + 6;
}

/** x of a Point Defense room's mount on her back: over the room, moved off whatever stands there already. */
export function mountX(roomX: number, layersOpen: number): number {
  const s = shipShape(layersOpen);
  const gk = gunScale(s.k);
  const taken: [number, number][] = [
    [bayX('shuttle', layersOpen) - 6, bayX('shuttle', layersOpen) + 270],
    [bayX('cryo', layersOpen) - 6, bayX('cryo', layersOpen) + 206],
    ...DECK_GUNS.map((f): [number, number] => [HULL_IW * f - 92 * gk, HULL_IW * f + 8]),
  ];
  // the tower: a mount before it stands on the terrace all the same
  const half = 26;
  const free = (x: number): boolean => taken.every(([a, b]) => x + half < a || x - half > b);
  for (let d = 0; d < 400; d += 8)
    for (const x of [roomX - d, roomX + d])
      if (x > 40 && x < HULL_IW + 60 && free(x)) return Math.round(x);
  return Math.round(roomX);
}

// --- how she looks -----------------------------------------------------------------------------------------
export interface HullLook {
  sealed: number;
  /** Half built, as the yard left her. */
  half: boolean;
  /** The wounds still open: indices into `hullWounds`. */
  open: readonly number[];
}
export const hullKey = (l: { sealed: number; half: boolean }): string =>
  `${l.sealed}${l.half ? 'h' : ''}`;

export const shipWounds = (sealed: number): readonly HullWound[] =>
  hullWounds(shipShape(MAX_LAYERS - sealed));

/**
 * Which wounds are open, from what the save already holds.
 * - In the slip and until the fight over Eden is done she is half built and has none.
 * - The big ones close with the decks: two with each deck restored below the two she starts with.
 * - The small ones over the rooms are open while rooms lie Wrecked: one for each, three at most.
 */
export function hullLook(s: Pick<ColonyState, 'layersOpen' | 'rooms' | 'campaign'>): HullLook {
  const sealed = sealedDecks(s.layersOpen);
  const step = s.campaign.opening?.step;
  const slip = s.campaign.mode === 'unstarted' && step === undefined;
  if (slip || step === 'slip' || step === 'escape' || step === 'eden')
    return { sealed, half: true, open: [] };
  const wrecked = s.rooms.filter(isWrecked).length;
  const open = shipWounds(sealed).flatMap((w, i) =>
    (w.deck === null ? w.nth < wrecked : s.layersOpen < w.deck) ? [i] : [],
  );
  return { sealed, half: false, open };
}
/** The first deck a big wound can wait for. */
export const FIRST_RESTORED = START_LAYERS_OPEN + 1;

// --- how far one may look ----------------------------------------------------------------------------------
/** What shows of her beyond the rooms while they are worked: aft, over, ahead and under. */
const APRON = { aft: 84, ahead: 118, under: 36, over: 24 };

/** The part of the world the camera keeps to at the rooms' zooms: they, and the plate right round them. */
export function roomsBounds(layersOpen: number): Rect {
  const s = shipShape(layersOpen);
  const x = -APRON.aft;
  const y = Math.min(0, HULL_Y + s.y0 - APRON.over);
  const foot = Math.max(...s.keel.map((p) => p[1]));
  return { x, y, w: HULL_IW + APRON.ahead - x, h: HULL_Y + foot + APRON.under - y };
}

/** All of her, world px. */
export function shipBox(layersOpen: number): Rect {
  const s = shipShape(layersOpen);
  return { x: s.x0, y: HULL_Y + s.y0, w: s.x1 - s.x0, h: s.y1 - s.y0 };
}

/** She fits `free` (screen px, inside `vp`), with a little space round her. */
export function wholeView(layersOpen: number, vp: Viewport, free: Rect, nearest: number): View {
  const b = shipBox(layersOpen);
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
