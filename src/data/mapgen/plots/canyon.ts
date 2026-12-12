import { Rng } from '../../../shared/rng';
import { PlotCanvas } from '../../../shared/mapgen/plot';
import type { Blueprint, PlotDef, Zone } from '../../../shared/mapgen/types';
import { GRID, fillRock, inGrid, linkZones, newGrid, tileClass, touches, zoneClass } from './cells';
import type { CellGrid, Shape } from './cells';

const FLOOR_SHAPES: readonly Shape[] = [
  [2, 2, 6],
  [2, 1, 3],
  [1, 2, 3],
  [1, 1, 1],
];
const MESA_SHAPES: readonly Shape[] = [
  [2, 2, 3],
  [2, 1, 3],
  [1, 2, 3],
  [1, 1, 1],
];
const CLIFF_SHAPES: readonly Shape[] = [
  [2, 1, 3],
  [1, 2, 3],
  [1, 1, 2],
];
const PASSABLE = ['floor', 'wash'];

/** Turn a classified cell grid into zones (solid rock cells get none) and link them to the floor. */
function zonesFromGrid(
  c: PlotCanvas,
  rng: Rng,
  grid: CellGrid,
  lz: { x: number; y: number; w: number; h: number },
): Zone[] {
  const taken = Array.from({ length: GRID }, () => Array<boolean>(GRID).fill(false));
  for (let j = 0; j < lz.h; j++)
    for (let i = 0; i < lz.w; i++) {
      (taken[lz.y + j] as boolean[])[lz.x + i] = true;
      (grid[lz.y + j] as string[])[lz.x + i] = 'lz';
    }
  c.zone('lz', { x: lz.x * 8, y: lz.y * 8, w: lz.w * 8, h: lz.h * 8 }, ['zone:floor', 'lz-ok']);
  const shapes: Record<string, readonly Shape[]> = {
    floor: FLOOR_SHAPES,
    wash: FLOOR_SHAPES,
    mesa: MESA_SHAPES,
    cliff: CLIFF_SHAPES,
  };
  for (const cls of ['floor', 'wash', 'mesa', 'cliff'])
    tileClass(rng, grid, cls, shapes[cls] as readonly Shape[], taken).forEach((r, i) =>
      c.zone(`${cls}${i}`, r, [`zone:${cls}`]),
    );
  const linked = linkZones(c.finish(), (z, o) => {
    const mine = zoneClass(z);
    const toFloor = PASSABLE.includes(zoneClass(o)) && !o.tags.includes('lz-ok');
    // Floor opens onto everything round it (relief needs its ramps and fringes reached, the landing pocket its
    // way in); relief and the landing pocket only onto floor.
    if (z.tags.includes('lz-ok')) return toFloor;
    return PASSABLE.includes(mine) ? true : toFloor;
  });
  // Relief with no floor to open onto is just more rock.
  return linked.filter((z) => PASSABLE.includes(zoneClass(z)) || z.roadSides.length > 0);
}

/** Carve a 2x2 chamber off the path where four free cells touch it. */
function addChambers(rng: Rng, g: CellGrid, count: number, cls: string): void {
  const spots: [number, number][] = [];
  for (let y = 0; y < GRID - 1; y++) for (let x = 0; x < GRID - 1; x++) spots.push([x, y]);
  for (const [x, y] of rng.shuffle(spots)) {
    if (count <= 0) break;
    const cells: [number, number][] = [
      [x, y],
      [x + 1, y],
      [x, y + 1],
      [x + 1, y + 1],
    ];
    if (!cells.every(([cx, cy]) => g[cy]?.[cx] === 'rock')) continue;
    if (!cells.some(([cx, cy]) => touches(g, cx, cy, PASSABLE))) continue;
    for (const [cx, cy] of cells) (g[cy] as string[])[cx] = cls;
    count--;
  }
}

function addPockets(rng: Rng, g: CellGrid, count: number): void {
  const spots: [number, number][] = [];
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) spots.push([x, y]);
  for (const [x, y] of rng.shuffle(spots)) {
    if (count <= 0) break;
    if (g[y]?.[x] === 'rock' && touches(g, x, y, PASSABLE)) {
      (g[y] as string[])[x] = 'floor';
      count--;
    }
  }
}

/** Fringe cells next to passable ground become mesas (high ground) or cliffs (rock with a walkable foot). */
function addRelief(rng: Rng, g: CellGrid, mesaPct: number, cliffPct: number): void {
  const next = g.map((r) => [...r]);
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) {
      if (g[y]?.[x] !== 'rock' || !touches(g, x, y, PASSABLE)) continue;
      const roll = rng.int(1, 100);
      if (roll <= mesaPct) (next[y] as string[])[x] = 'mesa';
      else if (roll <= mesaPct + cliffPct) (next[y] as string[])[x] = 'cliff';
    }
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) (g[y] as string[])[x] = next[y]?.[x] as string;
}

/** Mesas run deeper than one cell: rock behind a mesa rises with it (it merges into the mesa's zone). */
function addDepth(rng: Rng, g: CellGrid, pct: number): void {
  const next = g.map((r) => [...r]);
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++)
      if (g[y]?.[x] === 'rock' && touches(g, x, y, ['mesa']) && rng.chance(pct))
        (next[y] as string[])[x] = 'mesa';
  for (let y = 0; y < GRID; y++)
    for (let x = 0; x < GRID; x++) (g[y] as string[])[x] = next[y]?.[x] as string;
}

/**
 * A winding canyon floor: a staircase path of floor cells from one edge to the other, widened by two or three
 * side pockets (2x2 chambers) and a few single-cell nooks, flanked by mesas and cliffs; the rest is solid
 * rock. The landing pocket sits at the open end.
 */
export const CANYON_FLOOR: PlotDef = {
  id: 'canyon_floor',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp: Blueprint, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    fillRock(c);
    const g = newGrid('rock');
    let row = rng.int(1, 5);
    const startRow = row;
    for (let col = 0; col < GRID; col++) {
      (g[row] as string[])[col] = 'floor';
      if (col === GRID - 1) break;
      if (col >= 2) {
        const target = Math.max(
          0,
          Math.min(GRID - 1, row + rng.pick([-3, -2, -1, -1, 0, 1, 1, 2, 3])),
        );
        const [a, b] = [Math.min(row, target), Math.max(row, target)];
        for (let r = a; r <= b; r++) (g[r] as string[])[col] = 'floor';
        row = target;
      }
    }
    // Nothing but the path leaves the landing pocket: keep the cells beside it free of pockets.
    const hold: [number, number][] = [
      [0, startRow - 1],
      [1, startRow - 1],
      [0, startRow + 1],
      [1, startRow + 1],
    ];
    for (const [x, y] of hold) if (inGrid(x, y)) (g[y] as string[])[x] = 'hold';
    addChambers(rng, g, 2, 'floor');
    addPockets(rng, g, 2);
    for (const [x, y] of hold) if (inGrid(x, y)) (g[y] as string[])[x] = 'rock';
    addRelief(rng, g, 55, 35);
    addDepth(rng, g, 60);
    // The landing pocket: the first two path cells.
    return zonesFromGrid(c, rng, g, { x: 0, y: startRow, w: 2, h: 1 });
  },
};

/**
 * A dry wash between two mesas: a two-cell-wide river bed meanders across the map, mesas rise on both sides
 * with side gullies cut into them, and the landing pocket sits where the wash leaves the map.
 */
export const DRY_WASH: PlotDef = {
  id: 'dry_wash',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp: Blueprint, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    fillRock(c);
    const g = newGrid('rock');
    let a = rng.int(2, 3);
    const startA = a;
    for (let col = 0; col < GRID; col++) {
      if (col >= 2 && rng.chance(35)) a = Math.max(1, Math.min(4, a + rng.pick([-1, 1])));
      (g[a] as string[])[col] = 'wash';
      (g[a + 1] as string[])[col] = 'wash';
    }
    // Ring one: mesas, side gullies, the odd cliff.
    const ring: [number, number][] = [];
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++)
        if (g[y]?.[x] === 'rock' && touches(g, x, y, ['wash'])) ring.push([x, y]);
    for (const [x, y] of ring) {
      const roll = rng.int(1, 100);
      (g[y] as string[])[x] = roll <= 60 ? 'mesa' : roll <= 82 && x >= 2 ? 'floor' : 'cliff';
    }
    addChambers(rng, g, 1, 'floor');
    // Ring two: mesas and cliffs round the gullies.
    const ring2: [number, number][] = [];
    for (let y = 0; y < GRID; y++)
      for (let x = 0; x < GRID; x++)
        if (g[y]?.[x] === 'rock' && touches(g, x, y, ['floor'])) ring2.push([x, y]);
    for (const [x, y] of ring2) {
      const roll = rng.int(1, 100);
      if (roll <= 45) (g[y] as string[])[x] = 'mesa';
      else if (roll <= 80) (g[y] as string[])[x] = 'cliff';
    }
    addDepth(rng, g, 80);
    return zonesFromGrid(c, rng, g, { x: 0, y: startA, w: 2, h: 2 });
  },
};
