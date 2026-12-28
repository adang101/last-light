/**
 * How the battle looks at the Ember (no Phaser): all of her, bells to prow, and near enough to work her rooms. A battle
 * opens on the first and closes in on the second; the F key goes back and forth between them.
 */
import type { Rect, View } from '../colony/layout';
import type { EmberBattleLayout } from '../pixel/shipbattle/emberHull';
import type { BattleLayout } from './layout';

/** The masts may stand off the top of the view: what has to be seen whole is the ship under them. */
const MASTS = 60;
/** Give up this much of the rooms' size to have all of her on screen for good, and never more than the second. */
const FOR_ALL = 0.74;
const FOR_MORE = 0.92;
/** What a phone keeps under the rooms for a line of words, so that it does not lie on the lowest deck, px. */
const PROMPT = 34;
/** Her plate aft of the rooms that shows beside them on a desktop, art px. */
const AFT = 40;
/** How much of the view's width she fills when the Dawnbreaker fires. */
const SHOT = 0.84;
/** The least height the enemy is given over her guns, px. */
const ENEMY = 176;

export const wholeZoom = (hull: EmberBattleLayout, view: Rect): number =>
  Math.min(1.5, view.w / hull.w, view.h / (hull.h - MASTS));

/** The top of what stands highest on her from `x` forward, but for the masts: her back, the citadel's steps, a deck gun. */
export const herTop = (hull: EmberBattleLayout, x: number): number =>
  Math.min(
    hull.back,
    ...hull.steps.filter((s) => s.to > x).map((s) => s.y),
    ...hull.guns.filter((q) => q.x > x).map((q) => q.y - 20),
  );
/** No enemy is wider for its height than this, with its names and shots round it: on a desktop it keeps to the right. */
const ENEMY_WIDE = 2.15;
const enemyLeft = (lay: BattleLayout, h: number): number =>
  lay.enemy.x + Math.max(0, lay.enemy.w - h * ENEMY_WIDE);
/** Where on her, in a view of her, begins what an enemy of that height hangs over. */
const underEnemy = (lay: BattleLayout, zoom: number, scrollX: number, h: number): number =>
  scrollX + (enemyLeft(lay, h) - lay.view.x) / zoom;

/** The zoom the rooms are worked at. */
export function roomsZoom(hull: EmberBattleLayout, lay: BattleLayout, layers: number): number {
  const { ember: vp } = lay;
  const g = hull.work;
  const fit = Math.min(vp.w / (g.w + 80), vp.h / (g.h + 100));
  // the rooms whole where that stays readable, else near enough to read, and panned;
  // three decks on a short screen are seen whole rather than large
  const floor = lay.kind === 'desktop' ? (layers > 2 ? 0.5 : 0.62) : layers > 2 ? 0.48 : 0.55;
  const near = Math.min(1.5, Math.max(floor, fit));
  if (lay.kind !== 'desktop') return near;
  // her whole length; on a low screen the citadel's head may stand off the top for it
  const whole = lay.view.w / hull.w;
  const zoom = whole >= near * FOR_ALL ? Math.min(near, whole) : near * FOR_MORE;
  // on a low screen a little more, so that the enemy over her stays large enough to aim at
  const { view, enemy } = lay;
  const open = view.y + view.h - enemy.y - ENEMY - 50;
  return Math.min(
    zoom,
    Math.max(
      layers > 2 ? 0.46 : 0.52,
      open / (g.h + g.y - herTop(hull, underEnemy(lay, zoom, g.x - AFT, ENEMY))),
    ),
  );
}

/** All of her in the middle of the view. */
export function wholeView(hull: EmberBattleLayout, view: Rect): View {
  const zoom = wholeZoom(hull, view);
  return {
    zoom,
    scrollX: hull.w / 2 - view.w / zoom / 2,
    scrollY: Math.max(0, hull.h - view.h / zoom) - Math.max(0, view.h / zoom - hull.h) / 2,
  };
}

/** All of her with open sky ahead of the muzzle, for a shot of the Dawnbreaker: a sixth of the view. */
export function shotView(hull: EmberBattleLayout, lay: BattleLayout): View {
  const all = wholeView(hull, lay.view);
  const zoom = Math.min(all.zoom, (lay.view.w * SHOT) / hull.dawnbreaker.x);
  const spare = lay.view.h / zoom - hull.h;
  // as deep in the view as she lies when all of her is seen
  const scrollY = lay.kind === 'desktop' ? -spare + 10 / zoom : -spare / 2;
  return { zoom, scrollX: 0, scrollY };
}

/** The wing's four hangars, and her back over them, clear of the enemy. */
export function hangarsView(hull: EmberBattleLayout, lay: BattleLayout): View {
  const { view, ember, enemy } = lay;
  const xs = hull.berths.map((b) => b.x);
  const [a, b] = [Math.min(...xs) - 300, Math.max(...xs) + 300];
  const top = lay.kind === 'desktop' ? enemy.y + enemy.h : ember.y;
  const foot = hull.inner.y + hull.inner.h + 60;
  const words = lay.kind === 'desktop' ? 0 : PROMPT;
  const high = view.y + view.h - top - words;
  const zoom = Math.min(0.6, view.w / (b - a), high / (foot - hull.back + 60));
  return {
    zoom,
    scrollX: (a + b) / 2 - view.w / zoom / 2,
    scrollY: foot + (words - view.h) / zoom,
  };
}

/** Where the enemy is drawn: on a desktop over the Ember's bridge and deck guns, and never on them, as the rooms are seen. */
export function enemyArea(hull: EmberBattleLayout, lay: BattleLayout, rooms: View): Rect {
  if (lay.kind !== 'desktop') return lay.enemy;
  const top = (h: number): number =>
    lay.view.y +
    (herTop(hull, underEnemy(lay, rooms.zoom, rooms.scrollX, h)) - rooms.scrollY) * rooms.zoom;
  const { x, y, w } = lay.enemy;
  const h = Math.max(ENEMY, Math.min(lay.enemy.h, top(lay.enemy.h) - y));
  const left = Math.round(enemyLeft(lay, h));
  return { x: left, y, w: w - (left - x), h: Math.round(h) };
}

/** The rooms, with as much of the ship round them as there is place for. `focus` is the Bridge's middle. */
export function roomsView(
  hull: EmberBattleLayout,
  lay: BattleLayout,
  zoom: number,
  focus: number | null,
): View {
  const { view, ember } = lay;
  const g = hull.work;
  const sees = view.w / zoom;
  let scrollX: number;
  if (g.w + 30 > sees) {
    // too wide to show whole: open on the Bridge and what is beside it
    scrollX = Math.max(g.x - 10, (focus ?? g.x + g.w / 2) - sees / 2);
  } else if (sees >= hull.w * 0.86) {
    // all but a strip of her: the prow is worth more than the bells
    scrollX = Math.min(hull.w - sees, g.x - 10);
  } else if (lay.kind === 'desktop') {
    // the rooms, and as much ahead of them as goes in: the gun, and the hangars the wing flies from
    scrollX = g.x - AFT;
  } else {
    // the rooms, and as much of the engines behind them as goes in
    scrollX = Math.min(g.x - 10, Math.max(0, g.x + g.w + 24 - sees));
  }
  // the keel shows under the rooms as far as they stay clear of what is over them, and on a desktop as far as her bridge
  // stays clear of the enemy; her lowest belt is always in sight
  const foot = view.y + view.h;
  const desktop = lay.kind === 'desktop';
  const clear = Math.max(
    ember.y + (desktop ? 40 : 26),
    desktop
      ? lay.enemy.y +
          lay.enemy.h +
          (g.y - herTop(hull, underEnemy(lay, zoom, scrollX, ENEMY))) * zoom
      : 0,
  );
  const least = desktop ? Math.min(38, (hull.push.y - g.y - g.h) * zoom) : PROMPT;
  const under = Math.max(least, Math.min((hull.keel - g.y - g.h) * zoom + 6, foot - clear - g.h * zoom)); // prettier-ignore
  return { zoom, scrollX, scrollY: g.y + g.h - (view.h - under) / zoom };
}

/**
 * What the camera keeps to at a zoom. On a desktop the enemy hangs over her, so there is as much sky above her as the rooms'
 * view needs, and seen whole she lies at the foot of the view.
 */
export function battleWorld(
  hull: EmberBattleLayout,
  lay: BattleLayout,
  layers: number,
  zoom: number,
): { x: number; y: number; w: number; h: number } {
  if (lay.kind !== 'desktop') return { x: 0, y: 0, w: hull.w, h: hull.h };
  const foot = hull.h + 10 / zoom;
  const sky = roomsView(hull, lay, roomsZoom(hull, lay, layers), null).scrollY;
  const y = Math.min(0, sky, foot - lay.view.h / zoom);
  return { x: 0, y, w: hull.w, h: foot - y };
}

/** Part of the way from one view to another, `k` 0..1: one screen point stands still, as under a hand. */
export function between(a: View, b: View, k: number): View {
  const e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * e);
  const span = 1 / b.zoom - 1 / a.zoom;
  const f = Math.abs(span) < 1e-6 ? e : (1 / zoom - 1 / a.zoom) / span;
  return {
    zoom,
    scrollX: a.scrollX + (b.scrollX - a.scrollX) * f,
    scrollY: a.scrollY + (b.scrollY - a.scrollY) * f,
  };
}
