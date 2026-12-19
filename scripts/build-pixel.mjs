// Bakes every pixel battle unit (src/game/pixel) into public/pixel/units/<kind>.png (indexed PNG) and
// <kind>.json (frame table, anchors, PIXEL_ATLAS_VERSION), plus index.json, and the battle board's tile sets
// (ground textures, faces, hazards, props, walls, roofs: src/game/pixel/tileAtlas.ts) into
// public/pixel/tiles/<set>.png + .json + index.json (PIXEL_TILES_VERSION). The battle loads these instead of
// ray-marching sprites at runtime. Run after changing any unit's or tile's look (and bump the version):
//   npm run build:pixel                 all kinds and all tile sets
//   npm run build:pixel -- mote         only the named unit kinds
//   npm run build:pixel -- tiles        only the tile sets (or name sets: tiles:ground,props)
// `npm test` checks the committed files are current (version, every kind/set present, one small one's bytes).
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

export const OUT_DIR = 'public/pixel/units';
export const TILE_DIR = 'public/pixel/tiles';

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** An 8-bit indexed PNG: palette in PLTE, per-entry alpha in tRNS, filter 0, deflate level 9. Deterministic. */
export function encodeIndexedPng(w, h, px, palette) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // colour type: indexed
  const plte = Buffer.alloc(palette.length * 3);
  const trns = Buffer.alloc(palette.length);
  palette.forEach(([r, g, b, a], i) => {
    plte[i * 3] = r;
    plte[i * 3 + 1] = g;
    plte[i * 3 + 2] = b;
    trns[i] = a;
  });
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;
    Buffer.from(px.buffer, px.byteOffset + y * w, w).copy(raw, y * (w + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('PLTE', plte),
    chunk('tRNS', trns),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Load the TypeScript pixel modules (esbuild bundles them in memory; they are DOM-free). */
export async function loadPixel() {
  const res = await build({
    stdin: {
      contents: `export * from './src/game/pixel/atlas.ts'; export * from './src/game/pixel/atlasFiles.ts'; export * from './src/game/pixel/tileAtlas.ts'; export { PALETTE, rgba } from './src/game/pixel/palette.ts';`,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    write: false,
    logLevel: 'silent',
  });
  const url =
    'data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].text).toString('base64');
  return import(url);
}

/** The PNG and JSON text a kind bakes to. */
export function bakeFiles(px, kind) {
  const a = px.bakeAtlas(kind);
  const { sheet, file } = px.buildAtlasFile(a);
  const palette = px.PALETTE.map((_, i) => px.rgba(i));
  return {
    png: encodeIndexedPng(sheet.w, sheet.h, sheet.px, palette),
    json: JSON.stringify(file) + '\n',
    ms: a.ms,
  };
}

/** The PNG and JSON text a board tile set bakes to. */
export function bakeTileFiles(px, set) {
  const t0 = performance.now();
  const { sheet, file } = px.bakeTileSet(set);
  const palette = px.PALETTE.map((_, i) => px.rgba(i));
  return {
    png: encodeIndexedPng(sheet.w, sheet.h, sheet.px, palette),
    json: JSON.stringify(file) + '\n',
    ms: performance.now() - t0,
  };
}

function buildTiles(px, sets) {
  mkdirSync(TILE_DIR, { recursive: true });
  let total = 0;
  for (const set of sets) {
    const { png, json, ms } = bakeTileFiles(px, set);
    writeFileSync(`${TILE_DIR}/${set}.png`, png);
    writeFileSync(`${TILE_DIR}/${set}.json`, json);
    total += png.length;
    console.log(`tiles ${set}: ${(png.length / 1024).toFixed(1)} KB png, ${Math.round(ms)} ms`);
  }
  writeFileSync(
    `${TILE_DIR}/index.json`,
    JSON.stringify({ version: px.PIXEL_TILES_VERSION, sets: [...px.TILE_SETS] }) + '\n',
  );
  console.log(`wrote ${sets.length} tile sets (${(total / 1024).toFixed(0)} KB) to ${TILE_DIR}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const px = await loadPixel();
  const args = process.argv.slice(2);
  const tileArg = args.find((a) => a === 'tiles' || a.startsWith('tiles:'));
  if (tileArg || !args.length)
    buildTiles(px, tileArg?.startsWith('tiles:') ? tileArg.slice(6).split(',') : px.TILE_SETS);
  const only = args.filter((a) => a !== tileArg);
  if (tileArg && !only.length) process.exit(0);
  const kinds = only.length ? only : px.PIXEL_UNIT_KINDS;
  mkdirSync(OUT_DIR, { recursive: true });
  let total = 0;
  for (const kind of kinds) {
    const { png, json, ms } = bakeFiles(px, kind);
    writeFileSync(`${OUT_DIR}/${kind}.png`, png);
    writeFileSync(`${OUT_DIR}/${kind}.json`, json);
    total += png.length;
    console.log(`${kind}: ${(png.length / 1024).toFixed(1)} KB png, ${Math.round(ms)} ms`);
  }
  if (!only.length)
    writeFileSync(
      `${OUT_DIR}/index.json`,
      JSON.stringify({ version: px.PIXEL_ATLAS_VERSION, kinds: [...px.PIXEL_UNIT_KINDS] }) + '\n',
    );
  console.log(`wrote ${kinds.length} atlases (${(total / 1024).toFixed(0)} KB) to ${OUT_DIR}`);
}
