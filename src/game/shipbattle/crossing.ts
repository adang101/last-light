/**
 * How a shot goes from one ship to the other (no Phaser). The Ember is seen from her side and the enemy lies far ahead of
 * her, in a window of its own that shows what her sensors see. So a shot is seen twice: it leaves the Ember's view over its
 * right edge, level, and comes into the window level from the left, the side the enemy faces; the enemy's go the other way.
 * `p` is always the rules' own progress of the shot, 0 fired to 1 landed.
 */
import type { Rect } from '../colony/layout';

export interface Point {
  x: number;
  y: number;
}
export interface Leg {
  from: Point;
  to: Point;
}
export interface Sight {
  /** The Ember's view, and the enemy's window, screen px. */
  view: Rect;
  window: Rect;
}
export type Side = 'ember' | 'enemy';
export type ShotKind = 'deck' | 'missile' | 'dawnbreaker' | 'pod';

/** Where in its flight a shot is out of the first picture, and in the second. */
const OUT = 0.4;
/** The Dawnbreaker gathers, crosses her view at once, and a moment later is in the window. */
export const DAWN = { fire: 0.45, out: 0.58, enter: 0.68, land: 0.92 } as const;
/** How steep an enemy's shot comes down on the Ember, and how far under the window it keeps. */
const DESCENT = 0.16;
const UNDER = 14;

/** The lowest the window reaches into the Ember's view, or the view's own top. */
export function skyFoot({ view, window: w }: Sight): number {
  const over = w.x < view.x + view.w && w.x + w.w > view.x && w.y + w.h > view.y;
  return over ? w.y + w.h : view.y;
}

/** The two legs of a shot: in the Ember's view and in the window. */
export function legs(
  side: Side,
  kind: ShotKind,
  from: Point,
  to: Point,
  sight: Sight,
): { ship: Leg; window: Leg } {
  // prettier-ignore
  const right = sight.view.x + sight.view.w;
  const left = sight.window.x;
  if (side === 'ember')
    return {
      ship: { from, to: { x: right, y: from.y } },
      window: { from: { x: left, y: to.y }, to },
    };
  const over = Math.max(0, right - to.x) * DESCENT * (kind === 'deck' ? 1 : 1.4);
  const y = Math.min(to.y, Math.max(skyFoot(sight) + UNDER, to.y - over));
  return { window: { from, to: { x: left, y: from.y } }, ship: { from: { x: right, y }, to } };
}

/** Which picture a shot is in, and how far along its leg there. */
export function legAt(side: Side, p: number): { in: 'ship' | 'window'; k: number } {
  const first = p < OUT;
  const k = first ? p / OUT : (p - OUT) / (1 - OUT);
  return { in: first === (side === 'ember') ? 'ship' : 'window', k: Math.min(1, k) };
}

/** The Dawnbreaker's beam: how far it reaches along each leg, 0 while it is not there. */
export function dawnAt(p: number): { ship: number; window: number } {
  const part = (a: number, b: number): number => Math.max(0, Math.min(1, (p - a) / (b - a)));
  return { ship: part(DAWN.fire, DAWN.out), window: part(DAWN.enter, DAWN.land) };
}
