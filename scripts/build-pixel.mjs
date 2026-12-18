// Bakes every pixel battle unit (src/game/pixel) into public/pixel/units/<kind>.png (indexed PNG) and
// <kind>.json (frame table, anchors, PIXEL_ATLAS_VERSION), plus index.json. The battle loads these instead
// of ray-marching ~15 s of sprites at runtime. Run after changing any unit's look (and bump
// PIXEL_ATLAS_VERSION in src/game/pixel/atlas.ts):
//   npm run build:pixel            all kinds
//   npm run build:pixel -- mote    only the named kinds
// `npm test` checks the committed files are current (version, every kind present, one small kind's bytes).
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

export const OUT_DIR = 'public/pixel/units';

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
      contents: `export * from './src/game/pixel/atlas.ts'; export * from './src/game/pixel/atlasFiles.ts'; export { PALETTE, rgba } from './src/game/pixel/palette.ts';`,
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const px = await loadPixel();
  const only = process.argv.slice(2);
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
