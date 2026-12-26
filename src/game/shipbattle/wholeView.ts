/**
 * How the battle looks at the Ember (no Phaser): all of her, tower to jaws, and near enough to work her rooms. A battle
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
/** The least height the enemy is given over her guns, px. */
const ENEMY = 176;

export const wholeZoom = (hull: EmberBattleLayout, view: Rect): number =>
  Math.min(1.5, view.w / hull.w, view.h / (hull.h - MASTS));

/** The top of the deck gun that stands highest. */
const gunsTop = (hull: EmberBattleLayout): number => Math.min(...hull.guns.map((q) => q.y)) - 20;

/** The zoom the rooms are worked at. */
export function roomsZoom(hull: EmberBattleLayout, lay: BattleLayout, layers: number): number {
  const { ember: vp } = lay;
  const g = hull.inner;
  const fit = Math.min(vp.w / (g.w + 80), vp.h / (g.h + 100));
  // the rooms whole where that stays readable, else near enough to read, and panned;
  // three decks on a short screen are seen whole rather than large
  const floor = lay.kind === 'desktop' ? (layers > 2 ? 0.5 : 0.62) : layers > 2 ? 0.48 : 0.55;
  const near = Math.min(1.5, Math.max(floor, fit));
  if (lay.kind !== 'desktop') return near;
  // her whole length; on a low screen the tower's head may stand off the top for it
  const whole = lay.view.w / hull.w;
  const zoom = whole >= near * FOR_ALL ? Math.min(near, whole) : near * FOR_MORE;
  // on a low screen a little more, so that the enemy over her guns stays large enough to aim at
  const { view, enemy } = lay;
  const open = view.y + view.h - enemy.y - ENEMY - 50;
  return Math.min(zoom, Math.max(0.55, open / (g.h + g.y - gunsTop(hull))));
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

/** Where the enemy is drawn: on a desktop over the Ember's deck guns, and never on them, as the rooms are seen. */
export function enemyArea(hull: EmberBattleLayout, lay: BattleLayout, rooms: View): Rect {
  if (lay.kind !== 'desktop') return lay.enemy;
  const guns = lay.view.y + (gunsTop(hull) - rooms.scrollY) * rooms.zoom;
  return { ...lay.enemy, h: Math.max(ENEMY, Math.min(lay.enemy.h, guns - lay.enemy.y)) };
}

/** The rooms, with as much of the ship round them as there is place for. `focus` is the Bridge's middle. */
export function roomsView(
  hull: EmberBattleLayout,
  lay: BattleLayout,
  zoom: number,
  focus: number | null,
): View {
  const { view, ember } = lay;
  const g = hull.inner;
  const sees = view.w / zoom;
  let scrollX: number;
  if (g.w + 30 > sees) {
    // too wide to show whole: open on the Bridge and what is beside it
    scrollX = Math.max(g.x - 10, (focus ?? g.x + g.w / 2) - sees / 2);
  } else if (sees >= hull.w * 0.86) {
    // all but a strip of her: the jaws are worth more than the bells
    scrollX = Math.min(hull.w - sees, g.x - 10);
  } else {
    // the rooms, and the engines and the tower behind them rather than the empty flank ahead
    scrollX = Math.min(g.x - 10, Math.max(0, g.x + g.w + 24 - sees));
  }
  // the keel shows under the rooms as far as they stay clear of what is over them, and on a desktop as far as her deck guns
  // stay clear of the enemy; the gallery is always in sight
  const foot = view.y + view.h;
  const desktop = lay.kind === 'desktop';
  const clear = Math.max(
    ember.y + (desktop ? 40 : 26),
    desktop ? lay.enemy.y + lay.enemy.h + (g.y - gunsTop(hull)) * zoom : 0,
  );
  const least = desktop ? Math.min(56, (hull.doors[0]!.y + 14 - g.y - g.h) * zoom) : PROMPT;
  const under = Math.max(least, Math.min((hull.keel - g.y - g.h) * zoom + 6, foot - clear - g.h * zoom)); // prettier-ignore
  return { zoom, scrollX, scrollY: g.y + g.h - (view.h - under) / zoom };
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
