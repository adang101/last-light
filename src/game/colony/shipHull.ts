/**
 * The Ember round the colony's rooms (bible: "The Ember (redesign, M4j)", "The rooms follow the ship: 24 by 7 round the
 * gun"): where her hull lies in the cutaway's world, what stands on it and where, how she is seen whole, which of her wounds
 * are still open, how far her gun is mended and what stands in her forward half. Pure: shape from
 * src/game/pixel/ember/shipPlan.ts, painted by src/game/pixel/ember/everyday.ts, shown by ./HullView.ts.
 *
 * All her decks lie inside her, open or sealed, so she never changes her outline: opening one clears wreckage out of rooms
 * that were hers all along.
 */
import type { ForwardSectionId } from '../../data/colony/shipGrid';
import type { ColonyState } from '../../shared/colony';
import { forwardSectionsOpen } from '../../shared/colony/grid';
import { wrecksLying } from '../../shared/hangar/rules';
import { isWrecked } from '../../shared/vault/rooms';
import type { GunState } from '../pixel/ember/dawnbreaker';
import { TALL_HANGAR } from '../pixel/ship/tallHangar';
import type { SheetId } from '../pixel/ember/everyday';
import {
  BLOCK,
  BOX,
  CUT_X,
  CITADEL,
  MASTS,
  MOUNTS,
  TURRET,
  TURRETS,
  WING_HANGARS,
  WOUNDS,
  dorsal,
} from '../pixel/ember/shipPlan';
import { HULL_BAYS } from './art';
import { cellRect, layerTop, type Rect, type View, type Viewport } from './layout';

/** The world's corner of the rooms: column 0 of the top deck. Everything of the ship's plan is measured from here. */
export const HULL_X = cellRect(0, 0).x;
export const HULL_Y = layerTop(0);
/** How far the hull ring's wall reaches: to the bow's cut corner. */
export const RING_END = HULL_X + CUT_X;

// --- what stands on her ------------------------------------------------------------------------------------
/** World y of her back at a world x: Skiffs clamp on here, and turrets and bays stand on it. */
export const deckY = (x: number): number => HULL_Y + Math.round(dorsal(x - HULL_X));

export type HullBayId = 'cryo' | 'shuttle';
/** The left edge of a bay's module: the shuttle's lies on the flat back before the citadel, the sleepers' right ahead of it. */
export const bayX = (id: HullBayId): number =>
  HULL_X + (id === 'shuttle' ? CITADEL[0]!.a - 30 - HULL_BAYS.shuttle.w : CITADEL[0]!.b + 30);

/**
 * x of a Point Defense room's mount on her back: over the room, on a flat place (the citadel's roofs are such) and off
 * whatever stands there already.
 */
export function mountX(roomX: number): number {
  const taken: [number, number][] = [
    ...(['shuttle', 'cryo'] as const).map((id): [number, number] => [
      bayX(id) - HULL_X - 6,
      bayX(id) - HULL_X + HULL_BAYS[id].w + 6,
    ]),
    ...TURRETS.filter((g) => !g.down).map((g): [number, number] => [
      g.x - (TURRET.len + 12) * g.k,
      g.x + 8,
    ]),
    ...MASTS.map((m): [number, number] => [m.x - 8, m.x + 8]),
    ...MOUNTS.map(([x]): [number, number] => [x - 26, x + 26]),
  ];
  const half = 26;
  const free = (x: number): boolean =>
    taken.every(([a, b]) => x + half < a || x - half > b) &&
    dorsal(x - half) === dorsal(x) &&
    dorsal(x + half) === dorsal(x);
  const at = roomX - HULL_X;
  for (let d = 0; d < 400; d += 4)
    for (const x of [at - d, at + d])
      if (x > 30 && x < BLOCK.w + 90 && free(x)) return Math.round(x + HULL_X);
  return Math.round(roomX);
}

// --- how she looks -----------------------------------------------------------------------------------------
export interface HullLook {
  /** Half built, as the yard left her. */
  half: boolean;
  gun: GunState;
  /** What stands among the cells of her forward half: the wing's hangars, or the wrecks of those in sections still sealed. */
  covers: readonly SheetId[];
  /** The Kindlings (1, 2) that lie burnt in those hangars; the others' cradles are empty. */
  wrecks: readonly number[];
  /** The wounds still open: indices into `WOUNDS`. */
  open: readonly number[];
  /** A battle's own wounds are wanted too: painted now, shown as she takes them. */
  scars?: boolean;
}
/** As the yard left her, until the fight over Eden is done. */
export const YARD_LOOK: HullLook = {
  half: true,
  gun: 'new',
  covers: ['hangars'],
  wrecks: [],
  open: [],
};
/** Which of the wing's hangars (1 to 4) a cell lies in, before the Fall. */
export function wingHangarAt(deck: number, col: number): number | null {
  const r = cellRect(deck, col);
  const [x, y] = [r.x - HULL_X, r.y - HULL_Y];
  const { w, h } = TALL_HANGAR;
  return WING_HANGARS.find((q) => x >= q.x && x < q.x + w && y >= q.y && y < q.y + h)?.no ?? null;
}
/** The pictures a look is made of, the hull first. */
export const hullSheets = (l: HullLook): SheetId[] => [
  l.half ? 'hull.half' : 'hull.whole',
  ...(l.scars ? ([l.half ? 'scars.half' : 'scars.whole'] as const) : []),
  ...l.covers,
  `gun.${l.gun}`,
];

/**
 * How she looks, from what the save already holds.
 * - In the slip and until the fight over Eden is done she is half built: her forward decks unfinished, the wing's
 *   hangars among them, the gun new.
 * - Then her forward sections lie open to space, with what is left of the hangars in them until each is cleared.
 * - K-01 and K-02 lie in the first of them until their repair begins (`wrecksLying`): after that they are drawn where they are.
 * - Every section opened mends the gun a step.
 * - Her big wounds close two with each deck restored below the two she starts with, and with each section.
 * - The small ones over the rooms are open while rooms lie Wrecked: one for each, three at most.
 */
export function hullLook(
  s: Pick<ColonyState, 'layersOpen' | 'rooms' | 'campaign' | 'sectionsOpen' | 'hangar'>,
): HullLook {
  const step = s.campaign.opening?.step;
  const slip = s.campaign.mode === 'unstarted' && step === undefined;
  if (slip || step === 'slip' || step === 'escape' || step === 'eden') return YARD_LOOK;
  return lookAfter(s, s.rooms.filter(isWrecked).length, wrecksLying(s));
}
/** From the arrival on: by the decks and sections open, how many rooms lie Wrecked, and which Kindlings do. */
export function lookAfter(
  s: Pick<ColonyState, 'layersOpen' | 'sectionsOpen'>,
  wrecked: number,
  wrecks: readonly number[],
): HullLook {
  const cleared: readonly ForwardSectionId[] = forwardSectionsOpen(s);
  const isOpen = (w: (typeof WOUNDS)[number]): boolean =>
    w.by === null
      ? w.nth < wrecked
      : typeof w.by === 'number'
        ? s.layersOpen < w.by
        : !cleared.includes(w.by);
  return {
    half: false,
    gun: Math.min(4, cleared.length) as GunState,
    covers: WING_HANGARS.map((h) => h.section)
      .filter((id) => !cleared.includes(id))
      .map((id) => `wreck.${id}` as const),
    // K-01 and K-02 lie together in Hangar 1: they go from sight with its section
    wrecks: cleared.includes(WING_HANGARS[0]!.section) ? [] : [...wrecks],
    open: WOUNDS.flatMap((w, i) => (isOpen(w) ? [i] : [])),
  };
}

// --- how far one may look ----------------------------------------------------------------------------------
/** What shows of her beyond the rooms while they are worked: aft, over, ahead and under. */
const APRON = { aft: 84, ahead: 118, under: 60, over: 24 };

/** The part of the world the camera keeps to at the rooms' zooms: they, and the plate right round them. */
export function roomsBounds(): Rect {
  const x = HULL_X - APRON.aft;
  const y = Math.min(0, HULL_Y + BOX.y - APRON.over);
  return {
    x,
    y,
    w: BLOCK.w + APRON.aft + APRON.ahead,
    h: HULL_Y + BOX.y + BOX.h + APRON.under - y,
  };
}

/** What of her is ever seen close to, round the rooms' corner: the bounds above, and a little for a camera that springs. */
export function nearPart(wide = 0): Rect {
  const b = roomsBounds();
  const m = 32;
  // a screen wider than the rooms sees more of her on both sides (`wide`: what it shows at the rooms' least zoom)
  const x = m + Math.max(0, (wide - b.w) / 2);
  return {
    x: Math.floor(b.x - HULL_X - x),
    y: b.y - HULL_Y - m,
    w: Math.ceil(b.w + x * 2),
    h: b.h + m * 2,
  };
}

/** All of her, world px. */
export function shipBox(): Rect {
  return { x: HULL_X + BOX.x, y: HULL_Y + BOX.y, w: BOX.w, h: BOX.h };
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

/** The box of her rooms, by share of its height (world px over HULL_Y): what the colony's sky ends at. */
export const shipShape = (): { Y(f: number): number } => ({ Y: (f) => f * BLOCK.h });
