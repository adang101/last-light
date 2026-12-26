import { describe, expect, it } from 'vitest';
import { crashSiteTheme } from '../../src/game/pixel/boardThemes';
import type { TileType } from '../../src/shared/battle/types';

describe('the board themes', () => {
  it('dresses the crash site round the cockpit and leaves the rest to the biome', () => {
    const rows = ['........', '.FFFF...', '..h.....', '........'];
    const tiles: TileType[][] = rows.map((r) =>
      [...r].map((c) => (c === 'F' ? 'full' : c === 'h' ? 'half' : 'open')),
    );
    const t = crashSiteTheme(tiles, { x: 5, y: 1 });
    for (let x = 1; x <= 4; x++) expect(t.piece!('full', x, 1, 0)?.frame).toMatch(/^r:wreck_hull:/);
    expect(t.piece!('half', 2, 2, 0)?.frame).toMatch(/^p:wreck_/);
    expect(t.surface!(2, 1)).toBe('scorch');
    expect(t.piece!('full', 7, 3, 0)).toBeNull();
  });
});
