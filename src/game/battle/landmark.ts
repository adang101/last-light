/**
 * How the player finds a landmark (M4g, pure: no Phaser): the compass line that names the Plough, the marker at the
 * screen's edge when it is out of view, the opening look at it, and the path its mortar is traced along.
 */
import { PLOUGH_LEGS_TO_OPEN } from '../../shared/battle/constants';
import { activeSoldiers, isTurret } from '../../shared/battle/units';
import { isShielded, knownLandmarks, legsDown, PLOUGH_CORE } from '../../shared/battle/plough';
import type { BattleState, Pos } from '../../shared/battle/types';
import type { Vec2 } from './iso';

export type Compass = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';
const POINTS: readonly Compass[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

/** The compass point from `from` to `to` on the grid: north is up the map (smaller y). */
export function compass(from: Pos, to: Pos): Compass {
  const turn = Math.atan2(to.x - from.x, from.y - to.y) / (Math.PI / 4);
  return POINTS[(Math.round(turn) + 8) % 8] as Compass;
}

export interface Bearing {
  pos: Pos;
  /** Tiles from the nearest soldier still standing (as the rules count range). */
  dist: number;
  dir: Compass;
  down: number;
  need: number;
  shielded: boolean;
}

/** Where the Plough's core stands, from the squad's side. Null with no Plough, or no soldier to measure from. */
export function ploughBearing(state: BattleState): Bearing | null {
  const mark = knownLandmarks(state).find((l) => l.defId === PLOUGH_CORE);
  if (!mark) return null;
  let near: { from: Pos; dist: number } | null = null;
  for (const s of activeSoldiers(state)) {
    if (isTurret(s)) continue;
    const dist = Math.max(Math.abs(s.pos.x - mark.pos.x), Math.abs(s.pos.y - mark.pos.y));
    if (!near || dist < near.dist) near = { from: s.pos, dist };
  }
  if (!near) return null;
  return {
    pos: mark.pos,
    dist: near.dist,
    dir: compass(near.from, mark.pos),
    down: Math.min(legsDown(state), PLOUGH_LEGS_TO_OPEN),
    need: PLOUGH_LEGS_TO_OPEN,
    shielded: isShielded(state, { defId: PLOUGH_CORE }),
  };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeMark {
  x: number;
  y: number;
  /** Radians, screen axes: the way the arrow points. */
  angle: number;
}

const inside = (p: Vec2, r: Rect, pad = 0): boolean =>
  p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

/**
 * Where an off-screen target's marker goes: on the border of `area` (inset by `inset`), on the line from its middle
 * to the target, moved along the border until no control is over it. Null when the target is on screen.
 */
export function edgeMarker(
  area: Rect,
  target: Vec2,
  inset: number,
  avoid: readonly Rect[] = [],
): EdgeMark | null {
  if (inside(target, area)) return null;
  const box = {
    x: area.x + inset,
    y: area.y + inset,
    w: area.w - 2 * inset,
    h: area.h - 2 * inset,
  };
  const cx = area.x + area.w / 2;
  const cy = area.y + area.h / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  const k = Math.min(
    dx === 0 ? Infinity : box.w / 2 / Math.abs(dx),
    dy === 0 ? Infinity : box.h / 2 / Math.abs(dy),
  );
  const at = { x: cx + dx * k, y: cy + dy * k };
  const angle = Math.atan2(dy, dx);
  const free = (p: Vec2): boolean => avoid.every((r) => !inside(p, r, inset / 2));
  if (free(at)) return { ...at, angle };
  // walk the border both ways from there to the first free spot
  const around = 2 * (box.w + box.h);
  const along = (d: number): Vec2 => {
    let u = ((d % around) + around) % around;
    if (u <= box.w) return { x: box.x + u, y: box.y };
    u -= box.w;
    if (u <= box.h) return { x: box.x + box.w, y: box.y + u };
    u -= box.h;
    if (u <= box.w) return { x: box.x + box.w - u, y: box.y + box.h };
    return { x: box.x, y: box.y + box.h - (u - box.w) };
  };
  const eps = 0.5;
  const start =
    at.y <= box.y + eps
      ? at.x - box.x
      : at.x >= box.x + box.w - eps
        ? box.w + (at.y - box.y)
        : at.y >= box.y + box.h - eps
          ? box.w + box.h + (box.x + box.w - at.x)
          : 2 * box.w + box.h + (box.y + box.h - at.y);
  for (let step = 8; step <= around / 2 + 8; step += 8) {
    for (const d of [start + step, start - step]) {
      const p = along(d);
      if (free(p)) return { ...p, angle: Math.atan2(target.y - p.y, target.x - p.x) };
    }
  }
  return { ...at, angle };
}

/** A point `k` (0..1) of the way along the mortar's arc from the machine to where it lands, `lift` px high. */
export const arcPoint = (from: Vec2, to: Vec2, k: number, lift: number): Vec2 => ({
  x: from.x + (to.x - from.x) * k,
  y: from.y + (to.y - from.y) * k - 4 * lift * k * (1 - k),
});

/** What the opening look needs of the scene. */
export interface IntroHost {
  /** The view now, and the view on the landmark. */
  home: Vec2;
  target: Vec2;
  panTo(p: Vec2): void;
  /** Run `step` from 0 to 1 over `ms`, then `done`. Returns a stopper. */
  animate(ms: number, step: (k: number) => void, done: () => void): () => void;
  /** Call `done` after `ms`. Returns a stopper. */
  wait(ms: number, done: () => void): () => void;
  reduceMotion: boolean;
}

export const INTRO_PAN_MS = 900;
export const INTRO_HOLD_MS = 1400;

/** The opening look: over to the machine, a moment on it, and back to the squad. A tap ends it at once. */
export class LandmarkIntro {
  private stop: (() => void) | null = null;
  private on = false;

  constructor(private readonly host: IntroHost) {}

  get running(): boolean {
    return this.on;
  }

  start(): void {
    const h = this.host;
    this.on = true;
    const pan = (from: Vec2, to: Vec2, done: () => void): void => {
      // Reduced motion: an instant cut.
      if (h.reduceMotion) {
        h.panTo(to);
        done();
        return;
      }
      this.stop = h.animate(
        INTRO_PAN_MS,
        (k) => {
          if (this.on)
            h.panTo({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k });
        },
        done,
      );
    };
    pan(h.home, h.target, () => {
      if (!this.on) return;
      this.stop = h.wait(INTRO_HOLD_MS, () => pan(h.target, h.home, () => this.end()));
    });
  }

  /** End it now, back on the squad. True when there was something to end. */
  skip(): boolean {
    if (!this.on) return false;
    this.stop?.();
    this.end();
    return true;
  }

  private end(): void {
    this.on = false;
    this.stop = null;
    this.host.panTo(this.host.home);
  }
}
