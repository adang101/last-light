/** Health strips keep off the faces of the units beside and behind, and stay off one another (the board's own pass). */
import { describe, expect, it, vi } from 'vitest';
import { IsoRenderer } from '../../src/game/battle/IsoRenderer';
import { pickPlace, type Box } from '../../src/game/battle/stripCover';
import { UnitSprite } from '../../src/game/battle/UnitSprite';
import { TILE_H, TILE_W } from '../../src/game/battle/iso';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

const meets = (a: Box, b: Box) =>
  Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0;

interface Placed {
  strip: Box;
  face: Box;
  label: boolean;
}

/** The real strip and face geometry on a soldier standing `u`, `v` tiles along the board's two ways. */
function soldier(id: string, u: number, v: number) {
  const out = {} as Placed;
  const s = Object.create(UnitSprite.prototype) as UnitSprite;
  const x = ((u - v) * TILE_W) / 2;
  const y = ((u + v) * TILE_H) / 2;
  Object.defineProperties(s, {
    headTopPx: { get: () => 51 },
    ...Object.fromEntries(
      Object.entries({
        unitId: id,
        x,
        y,
        depth: y,
        visible: true,
        silhouette: false,
        status: 'active',
        team: 'player',
        maxHp: 6,
        maxShield: 0,
        shield: 0,
        overwatch: false,
        hunkered: false,
        panicked: false,
        setOverlayShift: () => {},
        setOverlayCovered: () => {},
        setOverlayLayout: (label: boolean, k: number, dy: number, dx: number) => {
          out.label = label;
          out.strip = s.overlayRect(label, k, dy, dx);
          out.face = s.faceBox();
        },
      }).map(([key, value]) => [key, { value }]),
    ),
  });
  return { s, out };
}

function declutter(units: ReturnType<typeof soldier>[], selected: string, scale: number) {
  const board = {
    sprites: new Map(units.map((u) => [u.s.unitId, u.s])),
    emphasis: new Set([selected]),
    scale,
    world: { x: 0, y: 0 },
    area: { x: -500, y: -500, w: 1000, h: 1000 },
    covered: [],
    toScreenBox: (IsoRenderer.prototype as unknown as { toScreenBox: unknown }).toScreenBox,
  };
  (IsoRenderer.prototype as unknown as { declutter(): void }).declutter.call(board);
}

describe('health strips and faces', () => {
  // the squad as it lands: two by two, and a fifth beside them
  const squad = () => [
    soldier('a', 1, 1),
    soldier('b', 0, 1),
    soldier('c', 1, 0),
    soldier('d', 0, 0),
    soldier('e', 2, 1),
  ];

  it.each([1, 0.8, 0.6])(
    'cover no other face and no other strip, at scale %s, whoever is chosen',
    (scale) => {
      for (const chosen of ['a', 'b', 'c', 'd', 'e']) {
        const units = squad();
        declutter(units, chosen, scale);
        for (const [i, a] of units.entries()) {
          expect(a.out.label).toBe(a.s.unitId === chosen);
          for (const [j, b] of units.entries()) {
            if (i === j) continue;
            const where = `${chosen}: ${a.s.unitId}'s strip and ${b.s.unitId}`;
            expect(meets(a.out.strip, b.out.face), `${where}'s face`).toBe(false);
            expect(meets(a.out.strip, b.out.strip), `${where}'s strip`).toBe(false);
          }
        }
      }
    },
  );

  it('leaves a soldier on their own with the strip over the head', () => {
    const units = [soldier('a', 1, 1)];
    declutter(units, '', 1);
    expect(units[0]!.out.strip.b).toBeLessThan(units[0]!.out.face.t);
  });

  it('would rather cover a face than another strip', () => {
    const box = (l: number): Box => ({ l, r: l + 10, t: 0, b: 5 });
    expect(pickPlace([box(0), box(20)], [box(0)], [box(20)])).toBe(1);
    expect(pickPlace([box(0), box(20), box(40)], [box(0)], [box(20)])).toBe(2);
  });
});
