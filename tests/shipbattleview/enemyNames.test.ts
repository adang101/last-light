import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/data/shipbattle/enemies';
import { enemyDesign } from '../../src/game/pixel/shipbattle';
import { emberBattleLayout } from '../../src/game/pixel/shipbattle/emberHull';
import {
  enemyNameSpot,
  enemyPlace,
  namesAnother,
  type NameSpot,
} from '../../src/game/shipbattle/enemyNames';
import { battleLayout } from '../../src/game/shipbattle/layout';
import { enemyArea, roomsView, roomsZoom } from '../../src/game/shipbattle/wholeView';

const SCREENS = [
  [1440, 900],
  [1280, 720],
  [1280, 800],
  [1920, 1080],
  [1024, 640],
  [390, 844],
  [360, 640],
  [844, 390],
  [667, 375],
] as const;
const NAMES = { screen: 'Screen', guns: 'Guns', core: 'Core', drive: 'Drive', bays: 'Bays' };

describe("the names on the enemy's rooms", () => {
  it('never stand on or nearer to another room, for any enemy on any screen', () => {
    const wrong: string[] = [];
    for (const id of Object.keys(ENEMIES) as (keyof typeof ENEMIES)[])
      for (const [w, h] of SCREENS)
        for (const grid of [
          { cells: 4, layers: 2 },
          { cells: 8, layers: 3 },
        ])
          for (const text of [1, 1.5]) {
            const hull = emberBattleLayout(grid);
            const lay = battleLayout(w, h);
            const area = enemyArea(hull, lay, roomsView(hull, lay, roomsZoom(hull, lay, grid.layers), null)); // prettier-ignore
            const d = enemyDesign(id);
            const p = enemyPlace(d, area, 2);
            const rooms = d.rooms.map((r) => ({ x: p.x + r.x * p.k, y: p.y + r.y * p.k, w: r.w * p.k, h: r.h * p.k })); // prettier-ignore
            const placed: NameSpot[] = [];
            const tall = 17 * text + 8;
            d.rooms.forEach((r, i) => {
              const wide = (NAMES[r.kind].length * 6.2 + 6) * text;
              const c = enemyNameSpot(rooms, i, wide, tall, placed, area);
              placed.push(c);
              if (namesAnother(rooms, i, c, tall))
                wrong.push(`${id} ${w}x${h} ${grid.layers} decks, text ${text}: ${r.kind}`);
            });
          }
    expect(wrong).toEqual([]);
  });
});
