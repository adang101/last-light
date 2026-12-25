import { describe, expect, it } from 'vitest';
import { shipBattleSetup } from '../../src/shared/shipbattle';
import { devColony } from '../../src/game/shipbattle/devShips';
import {
  emberGeometry,
  slotOffset,
  spotX,
  spotY,
  cellBox,
} from '../../src/game/shipbattle/geometry';
import { battleLayout } from '../../src/game/shipbattle/layout';
import { BARK_GAP_MS, LINE_MS, Teach } from '../../src/game/shipbattle/teach';
import type { Rect } from '../../src/game/colony/layout';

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
      const x = spotX(g, r.x * 100 + r.cells * 50);
      const y = spotY(g, r.layer * 100);
      expect(x).toBe(box.x + box.w / 2);
      expect(y).toBeGreaterThan(box.y);
      expect(y).toBeLessThanOrEqual(box.y + box.h);
    }
    // the lift is left of the first cell
    expect(spotX(g, -50)).toBeLessThan(g.x0);
    expect(spotX(g, -50)).toBeGreaterThan(g.x0 - 112);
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
