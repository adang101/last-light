import { describe, expect, it } from 'vitest';
import { dawnAt, legAt, legs, skyFoot, type Sight } from '../../src/game/shipbattle/crossing';
import { battleLayout } from '../../src/game/shipbattle/layout';
import {
  enemyArea,
  roomsView,
  roomsZoom,
  shotView,
  wholeView,
} from '../../src/game/shipbattle/wholeView';
import { emberBattleLayout } from '../../src/game/pixel/shipbattle/emberHull';
import { ENEMY_ART_IDS, enemyDesign } from '../../src/game/pixel/shipbattle';
import { enemyPlace } from '../../src/game/shipbattle/enemyNames';
import { ATTACK_BEAT, WING, wingPlace, wingRun } from '../../src/game/pixel/shipbattle/wing';

const sizes = [[1440, 900], [1280, 720], [1920, 1080], [390, 844], [360, 740], [844, 390]] as const; // prettier-ignore
const hull = emberBattleLayout();
const seen = (w: number, h: number): { lay: ReturnType<typeof battleLayout>; sight: Sight } => {
  const lay = battleLayout(w, h);
  const window = enemyArea(hull, lay, roomsView(hull, lay, roomsZoom(hull, lay, 2), null));
  return { lay, sight: { view: lay.view, window } };
};

describe('a shot between two pictures', () => {
  it('leaves the Ember level to the right and comes into the window level from the left', () => {
    for (const [w, h] of sizes) {
      const { sight } = seen(w, h);
      const to = { x: sight.window.x + 120, y: sight.window.y + 60 };
      const s = legs('ember', 'dawnbreaker', { x: 100, y: 500 }, to, sight);
      expect(s.ship.to).toEqual({ x: sight.view.x + sight.view.w, y: 500 });
      expect(s.window.from).toEqual({ x: sight.window.x, y: to.y });
      expect(s.window.to).toEqual(to);
    }
  });
  it('brings the enemy in from ahead, under the window, and lands it in the room', () => {
    for (const [w, h] of sizes) {
      const { sight } = seen(w, h);
      const gun = { x: sight.window.x + 100, y: sight.window.y + 80 };
      const room = { x: 160, y: sight.view.y + sight.view.h - 60 };
      const s = legs('enemy', 'missile', gun, room, sight);
      expect(s.window.to).toEqual({ x: sight.window.x, y: gun.y });
      expect(s.ship.from.x).toBe(sight.view.x + sight.view.w);
      expect(s.ship.from.y).toBeGreaterThan(skyFoot(sight));
      expect(s.ship.from.y).toBeLessThanOrEqual(room.y);
      expect(s.ship.to).toEqual(room);
    }
  });
  it('is in one picture at a time, first where it was fired, and lands when the rules say', () => {
    for (const side of ['ember', 'enemy'] as const) {
      const first = side === 'ember' ? 'ship' : 'window';
      expect(legAt(side, 0)).toEqual({ in: first, k: 0 });
      const end = legAt(side, 1);
      expect(end.in).not.toBe(first);
      expect(end.k).toBe(1);
    }
    let was = dawnAt(0);
    expect(was).toEqual({ ship: 0, window: 0 });
    for (let p = 0; p <= 1; p += 0.01) {
      const now = dawnAt(p);
      expect(now.ship).toBeGreaterThanOrEqual(was.ship);
      // out of her view before it is in theirs
      if (now.window > 0) expect(now.ship).toBe(1);
      was = now;
    }
    expect(dawnAt(1)).toEqual({ ship: 1, window: 1 });
  });
});

describe('the window the enemy is seen in', () => {
  it('holds the whole ship with every room in it', () => {
    for (const [w, h] of sizes)
      for (const id of ENEMY_ART_IDS) {
        const d = enemyDesign(id);
        const a = seen(w, h).sight.window;
        const q = enemyPlace(d, a, 1);
        expect(q.x).toBeGreaterThanOrEqual(a.x);
        expect(q.y).toBeGreaterThanOrEqual(a.y);
        expect(q.x + d.w * q.k).toBeLessThanOrEqual(a.x + a.w);
        expect(q.y + d.h * q.k).toBeLessThanOrEqual(a.y + a.h);
        for (const r of d.rooms) {
          const cy = q.y + (r.y + r.h / 2) * q.k;
          expect(cy - 23, `${w} ${id}`).toBeGreaterThanOrEqual(a.y);
          expect(cy + 24, `${w} ${id}`).toBeLessThanOrEqual(a.y + a.h);
        }
      }
  });
  it('gives the Dawnbreaker sky ahead of its muzzle, and shows no less of her for it', () => {
    for (const [w, h] of sizes) {
      const { lay } = seen(w, h);
      const v = shotView(hull, lay);
      const x = (hull.dawnbreaker.x - v.scrollX) * v.zoom;
      expect(x).toBeLessThanOrEqual(lay.view.w * 0.85);
      expect(x).toBeGreaterThan(lay.view.w * 0.3);
      expect(v.zoom).toBeLessThanOrEqual(wholeView(hull, lay.view).zoom);
      const y = (hull.dawnbreaker.y - v.scrollY) * v.zoom;
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(lay.view.h);
    }
  });
});

describe('a run of the Kindlings', () => {
  const f = { berths: [], n: WING, long: 270, high: 57, x0: 14, x1: 760, y0: 70, y1: 260, left: 0, right: 1440, foot: 800 }; // prettier-ignore
  const run = { left: 780, right: 1260, y: 220, long: 90 };
  it('is never in both pictures, and ends on the station it left', () => {
    for (let i = 0; i < WING; i++) {
      let there = 0;
      for (let ms = 0; ms <= ATTACK_BEAT; ms += 16) {
        const a = wingPlace(i, 'attack', ms, f);
        const b = wingRun(i, ms, run);
        expect(a.shown && b.shown && a.x - f.long / 2 < f.right, `${i} at ${ms}`).toBe(false);
        if (b.shown) there += 16;
        // level across the frame
        if (b.shown) expect(Math.abs(b.y - run.y)).toBeLessThan(16);
      }
      expect(there).toBeGreaterThan(1000);
      expect(wingPlace(i, 'attack', ATTACK_BEAT, f)).toEqual(
        wingPlace(i, 'screen', ATTACK_BEAT, f),
      );
    }
  });
});
