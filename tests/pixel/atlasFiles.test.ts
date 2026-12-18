import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  PIXEL_ATLAS_VERSION,
  PIXEL_UNIT_KINDS,
  bakeAtlas,
  frameTable,
  PIXEL_UNITS,
} from '../../src/game/pixel/atlas';
import { SHADOW_FRAME, buildAtlasFile, type AtlasFile } from '../../src/game/pixel/atlasFiles';
import { PALETTE, rgba } from '../../src/game/pixel/palette';
// @ts-expect-error plain .mjs build script
import { encodeIndexedPng } from '../../scripts/build-pixel.mjs';

const dir = 'public/pixel/units/';
const read = (kind: string): AtlasFile =>
  JSON.parse(readFileSync(`${dir}${kind}.json`, 'utf8')) as AtlasFile;

describe('committed pixel unit atlases (npm run build:pixel)', () => {
  it('index and every kind file exist at the current PIXEL_ATLAS_VERSION', () => {
    const index = JSON.parse(readFileSync(`${dir}index.json`, 'utf8')) as {
      version: number;
      kinds: string[];
    };
    expect(index.version).toBe(PIXEL_ATLAS_VERSION);
    expect(index.kinds).toEqual([...PIXEL_UNIT_KINDS]);
    for (const k of PIXEL_UNIT_KINDS) {
      expect(existsSync(`${dir}${k}.png`), `${k}.png`).toBe(true);
      const f = read(k);
      expect(f.version, `${k} version`).toBe(PIXEL_ATLAS_VERSION);
      expect(f.kind).toBe(k);
      expect(f.cell).toEqual(PIXEL_UNITS[k].cell);
      expect(f.anchor).toEqual(PIXEL_UNITS[k].anchor);
      for (const fr of frameTable(PIXEL_UNITS[k]))
        expect(f.frames[fr.name]).toEqual([fr.x, fr.y, fr.w, fr.h]);
      expect(f.frames[SHADOW_FRAME]).toBeDefined();
      expect(f.headTop).toBeGreaterThan(8);
      expect(f.chest).toBeLessThan(f.headTop);
    }
  });

  it('the mote file is identical to a fresh bake', () => {
    const { sheet, file } = buildAtlasFile(bakeAtlas('mote'));
    expect(read('mote')).toEqual(file);
    const png = encodeIndexedPng(
      sheet.w,
      sheet.h,
      sheet.px,
      PALETTE.map((_, i) => rgba(i)),
    ) as Buffer;
    expect(readFileSync(`${dir}mote.png`).equals(png)).toBe(true);
  }, 60_000);
});
