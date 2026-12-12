/**
 * Pseudo-localization: accents letters and pads ~30% so layout problems and hard-coded text are
 * obvious. ICU syntax (variable names, plural keywords) is left untouched; only literal text and
 * plural/select branch text are transformed.
 */
const MAP: Record<string, string> = {
  a: 'à',
  b: 'ƀ',
  c: 'ç',
  d: 'đ',
  e: 'é',
  f: 'ƒ',
  g: 'ĝ',
  h: 'ĥ',
  i: 'í',
  j: 'ĵ',
  k: 'ķ',
  l: 'ĺ',
  m: 'ɱ',
  n: 'ñ',
  o: 'ö',
  p: 'þ',
  q: 'ɋ',
  r: 'ŕ',
  s: 'š',
  t: 'ţ',
  u: 'ü',
  v: 'ṽ',
  w: 'ŵ',
  x: 'ẋ',
  y: 'ý',
  z: 'ž',
  A: 'À',
  B: 'Ɓ',
  C: 'Ç',
  D: 'Đ',
  E: 'É',
  F: 'Ƒ',
  G: 'Ĝ',
  H: 'Ĥ',
  I: 'Í',
  J: 'Ĵ',
  K: 'Ķ',
  L: 'Ĺ',
  M: 'Ṁ',
  N: 'Ñ',
  O: 'Ö',
  P: 'Þ',
  Q: 'Ɋ',
  R: 'Ŕ',
  S: 'Š',
  T: 'Ţ',
  U: 'Ü',
  V: 'Ṽ',
  W: 'Ŵ',
  X: 'Ẍ',
  Y: 'Ý',
  Z: 'Ž',
};

export function pseudoLocalize(message: string): string {
  let out = '';
  let depth = 0;
  let letters = 0;
  for (const ch of message) {
    if (ch === '{') depth++;
    const literal = depth === 0 || depth >= 2;
    if (literal && ch in MAP) {
      out += MAP[ch];
      letters++;
    } else {
      out += ch;
    }
    if (ch === '}') depth = Math.max(0, depth - 1);
  }
  const pad = '~'.repeat(Math.ceil(letters * 0.3));
  return `[${out}${pad}]`;
}

export function pseudoLocalizeTable(table: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(table)) {
    // Placeholder names (`name.*`) are injected into other messages; keep them raw and recognizable.
    out[key] = key.startsWith('name.') ? value : pseudoLocalize(value);
  }
  return out;
}
