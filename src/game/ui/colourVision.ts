/**
 * Colour vision for the accessibility palettes (M4h), pure: what a colour looks like with a colour-vision deficiency
 * (Machado, Oliveira and Fernandes 2009, severity 1.0, applied in linear RGB), how far apart two colours look
 * (CIEDE2000) and their WCAG 2 contrast. The tests and the lab page simulate with it; the game
 * itself uses only the contrast and mixing.
 */
import type { PaletteId } from '../settings';

export type Vision = Exclude<PaletteId, 'off'>;
type Triple = readonly [number, number, number];

const MACHADO: Readonly<Record<Vision, readonly [Triple, Triple, Triple]>> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function linear(hex: number): Triple {
  return [
    toLinear(((hex >> 16) & 255) / 255),
    toLinear(((hex >> 8) & 255) / 255),
    toLinear((hex & 255) / 255),
  ];
}

const dot = (a: Triple, b: Triple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** `hex` as someone with `vision` sees it (`null`: normal vision, unchanged). */
export function simulate(hex: number, vision: Vision | null): number {
  if (!vision) return hex;
  const rgb = linear(hex);
  const [r, g, b] = MACHADO[vision].map((row) =>
    Math.round(255 * toSrgb(Math.max(0, Math.min(1, dot(row, rgb))))),
  ) as [number, number, number];
  return (r << 16) | (g << 8) | b;
}

/** CIE L*a*b* (D65). */
export function lab(hex: number): Triple {
  const rgb = linear(hex);
  const f = (v: number): number => (v > 216 / 24389 ? Math.cbrt(v) : (v * (24389 / 27) + 16) / 116);
  const x = f(dot([0.4124564, 0.3575761, 0.1804375], rgb) / 0.95047);
  const y = f(dot([0.2126729, 0.7151522, 0.072175], rgb));
  const z = f(dot([0.0193339, 0.119192, 0.9503041], rgb) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIEDE2000 of two L*a*b* colours: about 1 is just noticeable side by side, 10 and up reads as another colour. */
export function deltaE(a: Triple, b: Triple): number {
  const rad = Math.PI / 180;
  const [l1, a1, b1] = a;
  const [l2, a2, b2] = b;
  const cm = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(cm ** 7 / (cm ** 7 + 25 ** 7)));
  const ap1 = a1 * (1 + g);
  const ap2 = a2 * (1 + g);
  const c1 = Math.hypot(ap1, b1);
  const c2 = Math.hypot(ap2, b2);
  const hue = (x: number, y: number): number =>
    x === 0 && y === 0 ? 0 : (Math.atan2(y, x) / rad + 360) % 360;
  const h1 = hue(ap1, b1);
  const h2 = hue(ap2, b2);
  let dh = h2 - h1;
  if (c1 * c2 === 0) dh = 0;
  else if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * rad);
  const lm = (l1 + l2) / 2;
  const cpm = (c1 + c2) / 2;
  let hm = h1 + h2;
  if (c1 * c2 !== 0) {
    if (Math.abs(h1 - h2) <= 180) hm /= 2;
    else hm = hm < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
  }
  const t =
    1 -
    0.17 * Math.cos((hm - 30) * rad) +
    0.24 * Math.cos(2 * hm * rad) +
    0.32 * Math.cos((3 * hm + 6) * rad) -
    0.2 * Math.cos((4 * hm - 63) * rad);
  const sl = 1 + (0.015 * (lm - 50) ** 2) / Math.sqrt(20 + (lm - 50) ** 2);
  const sc = 1 + 0.045 * cpm;
  const sh = 1 + 0.015 * cpm * t;
  const rt =
    -2 *
    Math.sqrt(cpm ** 7 / (cpm ** 7 + 25 ** 7)) *
    Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  const L = (l2 - l1) / sl;
  const C = (c2 - c1) / sc;
  const H = dH / sh;
  return Math.sqrt(L * L + C * C + H * H + rt * C * H);
}

/** How far apart two colours look to `vision`. */
export const distance = (a: number, b: number, vision: Vision | null = null): number =>
  deltaE(lab(simulate(a, vision)), lab(simulate(b, vision)));

const luminance = (hex: number): number => dot([0.2126, 0.7152, 0.0722], linear(hex));

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrast(a: number, b: number): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `over` at opacity `alpha` on `under`. */
export function composite(over: number, alpha: number, under: number): number {
  const mix = (s: number): number =>
    Math.round(((over >> s) & 255) * alpha + ((under >> s) & 255) * (1 - alpha));
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}
