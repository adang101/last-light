import { describe, expect, it } from 'vitest';
import {
  createShipBattle,
  giveOrder,
  shipBattleSetup,
  shipBattleView,
} from '../../src/shared/shipbattle';
import { MAX_TICKS } from '../../src/data/shipbattle/balance';
import { ENEMIES } from '../../src/data/shipbattle/enemies';
import { driveAdvice, powerTakers } from '../../src/game/shipbattle/advice';
import {
  BRACE_IDLE,
  BRACE_POSTED,
  COVER_MS,
  HURRY_MS,
  bearing,
} from '../../src/game/shipbattle/underFire';
import { devColony } from '../../src/game/shipbattle/devShips';
import {
  emberGeometry,
  slotOffset,
  spotX,
  spotY,
  cellBox,
  columnLeft,
} from '../../src/game/shipbattle/geometry';
import { roomSpot } from '../../src/shared/shipbattle/ship';
import { LIFT_X } from '../../src/data/shipbattle/balance';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { battleLayout } from '../../src/game/shipbattle/layout';
import {
  between,
  enemyArea,
  roomsView,
  roomsZoom,
  wholeView,
  battleWorld,
  herTop,
} from '../../src/game/shipbattle/wholeView';
import { emberBattleLayout } from '../../src/game/pixel/shipbattle/emberHull';
import { BARK_GAP_MS, LINE_MS, Teach } from '../../src/game/shipbattle/teach';
import type { Rect, View } from '../../src/game/colony/layout';
import { clampScroll } from '../../src/game/colony/feel/camera';

const apart = (a: Rect, b: Rect) =>
  a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

describe('the battle screen layout', () => {
  const sizes = [
    [1440, 900],
    [1024, 640],
    [390, 844],
    [360, 640],
    [844, 390],
    [667, 375],
  ] as const;
  it('keeps the weapons and Power clear of the Ember and each other, on screen', () => {
    for (const [w, h] of sizes)
      for (const scale of [1, 1.3, 1.5]) {
        const l = battleLayout(w, h, scale);
        for (const r of [l.top, l.enemy, l.ember, l.weapons, l.power]) {
          expect(r.x).toBeGreaterThanOrEqual(0);
          expect(r.y).toBeGreaterThanOrEqual(0);
          expect(r.x + r.w).toBeLessThanOrEqual(w);
          expect(r.y + r.h).toBeLessThanOrEqual(h);
          expect(r.w).toBeGreaterThan(40);
          expect(r.h).toBeGreaterThan(30);
        }
        expect(apart(l.weapons, l.power), `${w}x${h}`).toBe(true);
        expect(apart(l.ember, l.weapons), `${w}x${h}`).toBe(true);
        expect(apart(l.ember, l.power), `${w}x${h}`).toBe(true);
        expect(apart(l.top, l.ember), `${w}x${h}`).toBe(true);
        // the player's own ship is never squeezed to a sliver
        expect(l.ember.h, `${w}x${h} at ${scale}`).toBeGreaterThanOrEqual(h * 0.25);
      }
  });
});

describe('the Ember in battle', () => {
  it('stands people on the decks of the rooms the rules put them in', () => {
    const setup = shipBattleSetup(devColony('strong'), 'aegis_harrier');
    const g = emberGeometry(setup.rooms);
    for (const r of setup.rooms) {
      const box = cellBox(g, r.layer, r.x, r.cells);
      const x = spotX(g, roomSpot(r).px);
      const y = spotY(g, roomSpot(r).py);
      expect(x).toBe(box.x + box.w / 2);
      expect(y).toBeGreaterThan(box.y);
      expect(y).toBeLessThanOrEqual(box.y + box.h);
    }
    // the lift stands between columns 9 and 10
    expect(spotX(g, LIFT_X)).toBe(columnLeft(g, AFT_COLUMNS) - 88);
    expect(columnLeft(g, AFT_COLUMNS) - columnLeft(g, AFT_COLUMNS - 1)).toBe(176 + 176);
  });

  it('spreads a crowded room so that nobody stands on anybody', () => {
    for (const n of [2, 5, 7, 11]) {
      const spots = Array.from({ length: n }, (_, i) => slotOffset(i, n, 176));
      for (let i = 1; i < n; i++) {
        const a = spots[i - 1]!;
        const b = spots[i]!;
        expect(Math.hypot(b.dx - a.dx, b.dy - a.dy)).toBeGreaterThan(10);
      }
      for (const s of spots) expect(Math.abs(s.dx)).toBeLessThan(88);
    }
  });
});

describe('the views of the Ember', () => {
  const sizes = [[1440, 900], [1280, 720], [1920, 1080], [390, 844], [844, 390]] as const; // prettier-ignore
  const grids = [{ cells: 4, layers: 2 }, { cells: 8, layers: 3 }, { cells: 10, layers: 5 }]; // prettier-ignore
  it('shows her whole length from afar, and works her rooms from nearer', () => {
    for (const [w, h] of sizes)
      for (const g of grids) {
        const hull = emberBattleLayout(g);
        const lay = battleLayout(w, h);
        const all = wholeView(hull, lay.view);
        expect(hull.w * all.zoom).toBeLessThanOrEqual(lay.view.w + 1);
        const zoom = roomsZoom(hull, lay, g.layers);
        expect(zoom).toBeGreaterThanOrEqual(all.zoom - 1e-9);
        const v = roomsView(hull, lay, zoom, null);
        // the last deck stands over the foot of the view
        const foot = (hull.work.y + hull.work.h - v.scrollY) * zoom;
        expect(foot).toBeLessThanOrEqual(lay.view.h - 19);
      }
  });
  it('keeps the enemy off her bridge and guns on a desktop, and large enough to aim at', () => {
    for (const [w, h] of sizes.slice(0, 3))
      for (const g of [...grids.slice(0, 2), { cells: 8, layers: 2 }]) {
        const hull = emberBattleLayout(g);
        const lay = battleLayout(w, h);
        const zoom = roomsZoom(hull, lay, g.layers);
        const at = (v: View): View => clampScroll(v, battleWorld(hull, lay, g.layers, v.zoom), lay.view); // prettier-ignore
        const v = at(roomsView(hull, lay, zoom, null));
        const e = enemyArea(hull, lay, v);
        expect(e.h).toBeGreaterThanOrEqual(176);
        for (const seen of [v, at(wholeView(hull, lay.view))]) {
          const top =
            lay.view.y +
            (herTop(hull, seen.scrollX + (e.x - lay.view.x) / seen.zoom) - seen.scrollY) *
              seen.zoom;
          expect(e.y + e.h, `${w}x${h}, ${g.cells} by ${g.layers}`).toBeLessThanOrEqual(top + 10);
        }
      }
  });
  it('goes from one view to the other without a jump', () => {
    const hull = emberBattleLayout({ cells: 4, layers: 2 });
    const lay = battleLayout(390, 844);
    const a = wholeView(hull, lay.view);
    const b = roomsView(hull, lay, roomsZoom(hull, lay, 2), null);
    for (const [k, end] of [
      [0, a],
      [1, b],
    ] as const)
      // prettier-ignore
      for (const p of ['zoom', 'scrollX', 'scrollY'] as const)
        expect(between(a, b, k)[p]).toBeCloseTo(end[p], 6);
  });
});

describe('the teaching hooks', () => {
  it('lights a control until the thing is done', () => {
    const teach = new Teach();
    let done = 0;
    teach.show({
      textKey: 'a',
      target: 'pause',
      until: (d) => d.type === 'pause',
      done: () => done++,
    });
    teach.did({ type: 'resume' });
    expect(teach.hint).not.toBeNull();
    teach.did({ type: 'pause' });
    expect(teach.hint).toBeNull();
    expect(done).toBe(1);
  });

  it('keeps at most two lines waiting and drops the older', () => {
    const teach = new Teach();
    for (const k of ['a', 'b', 'c', 'd']) teach.say({ textKey: k });
    const heard: string[] = [];
    for (let i = 0; i < 6 && teach.line; i++) {
      heard.push(teach.line.textKey);
      teach.update(LINE_MS);
    }
    expect(heard).toEqual(['a', 'c', 'd']);
  });

  it('spaces barks, never repeats one, and never talks over a line', () => {
    const teach = new Teach();
    teach.say({ textKey: 'x', bark: true });
    teach.update(3000);
    teach.say({ textKey: 'y', bark: true });
    expect(teach.line).toBeNull();
    teach.update(BARK_GAP_MS);
    teach.say({ textKey: 'x', bark: true });
    expect(teach.line).toBeNull();
    teach.say({ textKey: 'line' });
    teach.say({ textKey: 'y', bark: true });
    expect(teach.line?.textKey).toBe('line');
  });
});

describe('what the screen advises', () => {
  const battle = (enemy: 'pale_cutter' | 'aegis_harrier' = 'pale_cutter') =>
    createShipBattle(shipBattleSetup(devColony('normal'), enemy), 3);

  it('lights only the systems a free pip would change, and none when nothing is free', () => {
    const s = battle();
    // the escape opens with a pip to spare
    const view = shipBattleView(s);
    expect(view.ember.power.free).toBe(1);
    expect(powerTakers(view)).toEqual(['guns', 'engines', 'dawnbreaker']);
    // one pip more makes no layer of Flak out of two
    expect(powerTakers(view)).not.toContain('flak');
    giveOrder(s, { type: 'power', system: 'flak', pips: 3 });
    expect(powerTakers(shipBattleView(s))).toEqual([]);
    giveOrder(s, { type: 'power', system: 'flak', pips: 1 });
    expect(powerTakers(shipBattleView(s))).toContain('flak');
  });

  it('says what holds the drive back and what would help, and never a time past the fight itself', () => {
    const s = battle();
    const opening = driveAdvice(shipBattleView(s));
    expect(opening.cause).toBe('reactor');
    expect(opening.help).toBe('bridge');
    const bridge = s.rooms.find((r) => r.role === 'bridge')!;
    for (const p of s.crew.filter((c) => c.roomId === bridge.id))
      giveOrder(s, { type: 'move', personId: p.id, roomId: s.rooms[1]!.id });
    expect(driveAdvice(shipBattleView(s)).cause).toBe('empty');
    s.tick = MAX_TICKS - 100;
    const late = driveAdvice(shipBattleView(s));
    expect(late.timeUp).toBe(10);
    s.tick = 0;
    s.jump = ENEMIES.pale_cutter.jump - 1;
    expect(driveAdvice(shipBattleView(s)).timeUp).toBeNull();
  });

  it('sends people to the deck under a warning, and keeps those at a post working until the last', () => {
    const calm = { warned: null, posted: false, underFire: false, time: 0, seed: 0 };
    expect(bearing(calm)).toBeNull();
    expect(bearing({ ...calm, warned: BRACE_IDLE })).toBe('brace');
    expect(bearing({ ...calm, warned: BRACE_IDLE, posted: true })).toBeNull();
    expect(bearing({ ...calm, warned: BRACE_POSTED, posted: true })).toBe('brace');
    expect(bearing({ ...calm, underFire: true, posted: true })).toBeNull();
    const beat = [0, HURRY_MS, COVER_MS].map((time) => bearing({ ...calm, underFire: true, time }));
    expect(beat).toEqual(['hurry', 'cover', 'watch']);
  });
});
