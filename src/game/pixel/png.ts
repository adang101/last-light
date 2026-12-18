/**
 * Reads an 8-bit indexed PNG (what scripts/build-pixel.mjs writes) back into palette indices, so the browser can
 * compose and remap the board in index space. Uses the platform's DecompressionStream (browsers and Node 18+);
 * handles all five row filters, so any conforming 8-bit indexed PNG decodes, not only ours.
 */
import { PixelBuffer } from './buffer';

const be32 = (b: Uint8Array, o: number): number =>
  ((b[o] as number) << 24) |
  ((b[o + 1] as number) << 16) |
  ((b[o + 2] as number) << 8) |
  (b[o + 3] as number);

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Palette indices of an 8-bit indexed PNG. Throws on anything else. */
export async function decodeIndexedPng(bytes: Uint8Array): Promise<PixelBuffer> {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!sig.every((v, i) => bytes[i] === v)) throw new Error('not a PNG');
  let w = 0;
  let h = 0;
  const idat: Uint8Array[] = [];
  for (let o = 8; o + 8 <= bytes.length;) {
    const len = be32(bytes, o) >>> 0;
    const type = String.fromCharCode(...bytes.subarray(o + 4, o + 8));
    const data = bytes.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = be32(data, 0) >>> 0;
      h = be32(data, 4) >>> 0;
      if (data[8] !== 8 || data[9] !== 3 || data[12] !== 0)
        throw new Error('not an 8-bit indexed PNG');
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  const joined = new Uint8Array(idat.reduce((n, d) => n + d.length, 0));
  let at = 0;
  for (const d of idat) {
    joined.set(d, at);
    at += d.length;
  }
  const raw = await inflate(joined);
  if (raw.length < (w + 1) * h) throw new Error('truncated PNG');
  const out = new PixelBuffer(w, h);
  const px = out.px;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)] as number;
    const src = y * (w + 1) + 1;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const v = raw[src + x] as number;
      const a = x > 0 ? (px[row + x - 1] as number) : 0;
      const b = y > 0 ? (px[row - w + x] as number) : 0;
      const c = x > 0 && y > 0 ? (px[row - w + x - 1] as number) : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) {
        const q = a + b - c;
        const pa = Math.abs(q - a);
        const pb = Math.abs(q - b);
        const pc = Math.abs(q - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[row + x] = (v + p) & 255;
    }
  }
  return out;
}
