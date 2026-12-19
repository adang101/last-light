import { beforeAll, describe, expect, it } from 'vitest';
import type { TileType } from '../../src/shared/battle';
import { planChunks } from '../../src/game/art3d/shared';
import { chunkFootprint } from '../../src/game/art/chunks';
import type { Rotation } from '../../src/game/battle/iso';
import { PixelBoard } from '../../src/game/pixel/board';
import { PixelBuffer } from '../../src/game/pixel/buffer';
import { PALETTE, TEAL, TRANSPARENT } from '../../src/game/pixel/palette';
import { decodeIndexedPng } from '../../src/game/pixel/png';
import { DARKER, FOGGED, moodTable } from '../../src/game/pixel/remap';
import { bakeTileSet, setsForBiome, type TileAtlas } from '../../src/game/pixel/tileAtlas';
// @ts-expect-error plain .mjs build script
import { encodeIndexedPng } from '../../scripts/build-pixel.mjs';

const N = 12;
/** A small outskirts board: low cover, a 2 x 2 solid block, a barrel, a raised ledge and a hazard. */
function testTiles(): TileType[][] {
  const t: TileType[][] = Array.from({ length: N }, () => Array<TileType>(N).fill('open'));
  const set = (x: number, y: number, v: TileType): void => {
    (t[y] as TileType[])[x] = v;
  };
  set(3, 3, 'half');
  set(4, 3, 'half');
  for (const [x, y] of [
    [6, 6],
    [7, 6],
    [6, 7],
    [7, 7],
  ] as const)
    set(x, y, 'full');
  set(2, 8, 'destructible');
  set(9, 2, 'high');
  set(10, 2, 'high');
  set(4, 9, 'hazard');
  return t;
}

const ROTS: Rotation[] = [0, 1, 2, 3];
let atlases: TileAtlas[];

describe('pixel board (P2)', () => {
  beforeAll(() => {
    atlases = setsForBiome('outskirts').map((s) => bakeTileSet(s));
  }, 60_000);

  it('every cover tile gets a piece that exists in the atlases, in every rotation', () => {
    const tiles = testTiles();
    const board = new PixelBoard(atlases, tiles, 'outskirts');
    for (const rot of ROTS)
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const type = tiles[y]?.[x] as TileType;
          const ref = board.pieceFor(type, x, y, rot);
          if (type === 'half' || type === 'full' || type === 'destructible') {
            expect(ref, `${type} at ${x},${y}`).not.toBeNull();
            expect(board.has(ref?.frame ?? ''), ref?.frame).toBe(true);
            const art = board.render(ref!);
            expect(art?.buf.px.some((c) => c !== TRANSPARENT)).toBe(true);
          } else expect(ref).toBeNull();
        }
  });

  it('ground chunks cover every tile, stay in the palette, and raise high ground', () => {
    const tiles = testTiles();
    const board = new PixelBoard(atlases, tiles, 'outskirts');
    const dims = { w: N, h: N };
    for (const rot of ROTS) {
      const seen = new Set<number>();
      for (const c of planChunks(N, N)) {
        const fp = chunkFootprint(rot, dims, c, 26);
        const rect = { x: fp.rect.x, y: fp.rect.y - 18, w: fp.rect.w, h: fp.rect.h + 18 };
        const { buf, tile } = board.composeChunk(tiles, rot, dims, c, rect);
        expect(buf.px.every((v) => v < PALETTE.length)).toBe(true);
        tile.forEach((t, k) => {
          if (t >= 0) seen.add(t);
          else expect(buf.px[k]).toBe(TRANSPARENT);
        });
      }
      expect(seen.size, `rotation ${rot}`).toBe(N * N);
    }
  }, 60_000);

  it('the fog darkens exactly the hidden tiles', () => {
    const tiles = testTiles();
    const board = new PixelBoard(atlases, tiles, 'outskirts');
    const dims = { w: N, h: N };
    const c = { cx: 0, cy: 0, x0: 0, y0: 0, x1: N, y1: N };
    const fp = chunkFootprint(0, dims, c, 26);
    const { buf, tile } = board.composeChunk(tiles, 0, dims, c, fp.rect);
    const visible = Array.from({ length: N }, (_, y) =>
      Array.from({ length: N }, (_, x) => x < 6 || y < 6),
    );
    const out = PixelBoard.fog(buf, tile, visible, N);
    tile.forEach((t, k) => {
      const hidden = t >= 0 && !visible[Math.floor(t / N)]?.[t % N];
      expect(out.px[k]).toBe(hidden ? FOGGED[buf.px[k] as number] : buf.px[k]);
    });
  }, 60_000);
});

describe('palette remaps', () => {
  it('stay in the palette; day is the art as painted; night keeps the emissives', () => {
    for (const t of [DARKER, FOGGED, moodTable('dusk'), moodTable('night')])
      for (let i = 0; i < PALETTE.length; i++) expect(t[i]).toBeLessThan(PALETTE.length);
    const day = moodTable('day');
    for (let i = 0; i < PALETTE.length; i++) expect(day[i]).toBe(i);
    const night = moodTable('night');
    for (const c of TEAL) expect(night[c]).toBe(c);
    expect(DARKER[TRANSPARENT]).toBe(TRANSPARENT);
  });
});

describe('indexed PNG decoding', () => {
  it('round-trips what the build script writes', async () => {
    const b = new PixelBuffer(37, 11);
    for (let i = 0; i < b.px.length; i++) b.px[i] = (i * 7 + (i >> 3)) % PALETTE.length;
    const png = encodeIndexedPng(
      b.w,
      b.h,
      b.px,
      PALETTE.map(() => [0, 0, 0, 255]),
    ) as Buffer;
    const back = await decodeIndexedPng(new Uint8Array(png));
    expect([back.w, back.h]).toEqual([37, 11]);
    expect(Array.from(back.px)).toEqual(Array.from(b.px));
  });
});
