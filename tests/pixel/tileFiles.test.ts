import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PIXEL_TILES_VERSION,
  SHEET_W,
  TILE_SETS,
  bakeTileSet,
  setFrameNames,
  type TileAtlasFile,
} from '../../src/game/pixel/tileAtlas';
import { PALETTE, rgba } from '../../src/game/pixel/palette';
import { decodeIndexedPng } from '../../src/game/pixel/png';
// @ts-expect-error plain .mjs build script
import { encodeIndexedPng } from '../../scripts/build-pixel.mjs';

const dir = 'public/pixel/tiles/';
const read = (set: string): TileAtlasFile =>
  JSON.parse(readFileSync(`${dir}${set}.json`, 'utf8')) as TileAtlasFile;

describe('committed pixel board tile sets (npm run build:pixel)', () => {
  it('index and every set file exist at the current PIXEL_TILES_VERSION with every frame', () => {
    const index = JSON.parse(readFileSync(`${dir}index.json`, 'utf8')) as {
      version: number;
      sets: string[];
    };
    expect(index.version).toBe(PIXEL_TILES_VERSION);
    expect(index.sets).toEqual([...TILE_SETS]);
    for (const set of TILE_SETS) {
      expect(existsSync(`${dir}${set}.png`), `${set}.png`).toBe(true);
      const f = read(set);
      expect(f.version, `${set} version`).toBe(PIXEL_TILES_VERSION);
      expect(f.set).toBe(set);
      expect(f.w).toBe(SHEET_W);
      expect(Object.keys(f.frames).sort()).toEqual(setFrameNames(set).sort());
      for (const [name, [x, y, w, h]] of Object.entries(f.frames)) {
        expect(x + w, name).toBeLessThanOrEqual(f.w);
        expect(y + h, name).toBeLessThanOrEqual(f.h);
      }
    }
  });

  it('the canyon set is identical to a fresh bake, and its PNG decodes back to the same indices', async () => {
    const { sheet, file } = bakeTileSet('canyon');
    expect(read('canyon')).toEqual(file);
    const png = encodeIndexedPng(
      sheet.w,
      sheet.h,
      sheet.px,
      PALETTE.map((_, i) => rgba(i)),
    ) as Buffer;
    const committed = readFileSync(`${dir}canyon.png`);
    expect(committed.equals(png)).toBe(true);
    const back = await decodeIndexedPng(new Uint8Array(committed));
    expect([back.w, back.h]).toEqual([sheet.w, sheet.h]);
    expect(Buffer.from(back.px).equals(Buffer.from(sheet.px))).toBe(true);
  }, 60_000);
});
