// Writes tests/accessibility/fontWidths.json: each shipped UI face's advance widths, as shares of the font size, read
// from the woff2 files themselves, so the layout tests under node measure words as a browser does.
import { readFileSync, writeFileSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { format, resolveConfig } from 'prettier';

const root = new URL('../', import.meta.url);
const barlow = 'node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-';
const plex = 'node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-';
const legible = 'src/game/ui/fonts/atkinson-hyperlegible-next-latin-';

/** The first family of each stack in theme.ts, with the weights it is drawn in (the widest of them counts). */
const FACES = {
  'IBM Plex Mono': { files: [`${plex}400-normal.woff2`], scale: 1 },
  'Barlow Condensed': { files: [`${barlow}700-normal.woff2`], scale: 1 },
  'Legible Text': {
    files: [`${legible}400-normal.woff2`, `${legible}700-normal.woff2`],
    scale: 1,
  },
  // legible.css sets size-adjust: 92% on this one
  'Legible Display': {
    files: [`${legible}400-normal.woff2`, `${legible}700-normal.woff2`],
    scale: 0.92,
  },
};

const CHARS = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ...'·×–—‘’“”…•‹›−éü',
];

// the known-table tags of the WOFF2 directory, in its own order
const TAGS = (
  'cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT ' +
  'VDMX vhea vmtx BASE GDEF GPOS GSUB'
).split(' ');

/** The tables of a WOFF2 file (only untransformed ones and `hmtx` are read here). */
function tables(path) {
  const file = readFileSync(new URL(path, root));
  const count = file.readUInt16BE(12);
  const packed = file.readUInt32BE(20);
  let at = 48;
  const base128 = () => {
    let n = 0;
    for (;;) {
      const byte = file[at++];
      n = n * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return n;
    }
  };
  const list = [];
  for (let i = 0; i < count; i++) {
    const flags = file[at++];
    let tag = TAGS[flags & 0x3f];
    if ((flags & 0x3f) === 63) {
      tag = file.toString('latin1', at, at + 4);
      at += 4;
    }
    const version = flags >> 6;
    let length = base128();
    // glyf and loca are transformed at version 0, every other table at a version above 0
    const outlines = tag === 'glyf' || tag === 'loca';
    const transformed = outlines ? version === 0 : version !== 0;
    if (transformed) length = base128();
    list.push({ tag, length, transformed });
  }
  const data = brotliDecompressSync(file.subarray(at, at + packed));
  const out = {};
  let offset = 0;
  for (const t of list) {
    out[t.tag] = { data: data.subarray(offset, offset + t.length), transformed: t.transformed };
    offset += t.length;
  }
  return out;
}

/** Code point to glyph, from a format 4 `cmap` subtable (all these Latin faces have one). */
function glyphOf(cmap) {
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const sub = cmap.readUInt32BE(4 + i * 8 + 4);
    if (cmap.readUInt16BE(sub) !== 4) continue;
    const segs = cmap.readUInt16BE(sub + 6) / 2;
    const ends = sub + 14;
    const starts = ends + segs * 2 + 2;
    const deltas = starts + segs * 2;
    const ranges = deltas + segs * 2;
    return (code) => {
      for (let s = 0; s < segs; s++) {
        if (code > cmap.readUInt16BE(ends + s * 2)) continue;
        const start = cmap.readUInt16BE(starts + s * 2);
        if (code < start) return 0;
        const delta = cmap.readUInt16BE(deltas + s * 2);
        const range = cmap.readUInt16BE(ranges + s * 2);
        if (range === 0) return (code + delta) & 0xffff;
        const id = cmap.readUInt16BE(ranges + s * 2 + range + (code - start) * 2);
        return id === 0 ? 0 : (id + delta) & 0xffff;
      }
      return 0;
    };
  }
  throw new Error('no format 4 cmap');
}

function advances(path) {
  const t = tables(path);
  const unitsPerEm = t.head.data.readUInt16BE(18);
  const metrics = t.hhea.data.readUInt16BE(34);
  const glyph = glyphOf(t.cmap.data);
  const { data, transformed } = t.hmtx;
  const width = (g) => {
    const i = Math.min(g, metrics - 1);
    // the transformed table is a flags byte and then the advances alone
    return data.readUInt16BE(transformed ? 1 + i * 2 : i * 4);
  };
  return (ch) => {
    const g = glyph(ch.codePointAt(0));
    return g === 0 ? null : width(g) / unitsPerEm;
  };
}

const out = {};
for (const [family, { files, scale }] of Object.entries(FACES)) {
  const faces = files.map(advances);
  const widths = {};
  for (const ch of CHARS) {
    const got = faces.map((f) => f(ch)).filter((w) => w !== null);
    if (got.length) widths[ch] = Math.round(Math.max(...got) * scale * 1000) / 1000;
  }
  out[family] = widths;
}
const target = new URL('tests/accessibility/fontWidths.json', root);
const config = await resolveConfig(target.pathname);
writeFileSync(target, await format(JSON.stringify(out), { ...config, filepath: target.pathname }));
for (const [family, w] of Object.entries(out))
  console.log(family, Object.keys(w).length, 'glyphs, a =', w.a, 'M =', w.M);
