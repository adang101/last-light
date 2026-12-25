/**
 * The semantic colours and their accessibility variants (M4h), pure: one set for each colour-vision type, and a high
 * contrast version of each. Only meanings change colour (the odds and health bands, the sides, the Alert's tiers, the
 * war table's overlays); the pixel art's own palette never does. `theme.ts` puts the chosen set into effect.
 *
 * The three variants were searched for within each role's own hue family (the enemy stays warm, the squad stays blue),
 * so that the colours of a group stay apart for the matching vision; tests/accessibility/palettes.test.ts holds them.
 */
import type { PaletteId } from '../settings';
import { composite, contrast } from './colourVision';

export interface Semantics {
  /** Bands: odds, health, Detection, trust, room lights. `mid` is also the UI's warning, `bad` its danger. */
  good: number;
  mid: number;
  bad: number;
  /** The mid and low steps of a health readout. */
  hpMid: number;
  hpLow: number;
  /** The two sides, what waits for the player, and healing or extraction. */
  squad: number;
  vael: number;
  attention: number;
  heal: number;
  /** The strike lane's tint: the enemy's colour, lighter in the variants, so it reads on the terrain. */
  strike: number;
  /** The Aegis Alert, tiers 1 to 5. */
  tiers: readonly [number, number, number, number, number];
  /** The war table's overlays. */
  held: number;
  zone: number;
  signature: number;
  contested: number;
  intelPartial: number;
  intelFull: number;
  /** The bands as text. */
  goodCss: number;
  midCss: number;
  badCss: number;
}

const INTEL = { intelPartial: 0x74a8de, intelFull: 0xe2f6ff } as const;

/** A variant also names its high contrast text: lightening its own would bring the hues back together. */
interface Variant extends Semantics {
  high: Pick<Semantics, 'tiers' | 'goodCss' | 'midCss' | 'badCss'>;
}

/** What the game has always used; the war table's five name the pixel art's own tones. */
const DEFAULT: Semantics = {
  good: 0x7bd36b,
  mid: 0xd89a3c,
  bad: 0xd8473b,
  hpMid: 0xffb23e,
  hpLow: 0xff4a3d,
  squad: 0x5cc8ff,
  vael: 0xff5a4d,
  strike: 0xff5a4d,
  attention: 0xffb23e,
  heal: 0x4ade80,
  tiers: [0x5fc9c0, 0x9fb7d8, 0xc08cff, 0xff8a4a, 0xff4a3a],
  held: 0x68a9ef,
  zone: 0x9670d8,
  signature: 0xd4ec7a,
  contested: 0xff4a3a,
  intelPartial: 0x68a9ef,
  intelFull: 0x68a9ef,
  goodCss: 0x8fdc84,
  midCss: 0xe0a64a,
  badCss: 0xef7063,
};

const VARIANTS: Readonly<Record<Exclude<PaletteId, 'off'>, Variant>> = {
  deuteranopia: {
    good: 0x68cba8,
    mid: 0xfdb90b,
    bad: 0xc7432f,
    hpMid: 0xfdb90b,
    hpLow: 0xc7432f,
    squad: 0x5fc7fb,
    vael: 0xcf6157,
    strike: 0xf2b3ab,
    attention: 0xffb006,
    heal: 0x4befb7,
    tiers: [0x24a897, 0xccdef9, 0xbe87ff, 0xfca168, 0xd92720],
    held: 0x93cafa,
    zone: 0x9364d6,
    signature: 0xd7ef7d,
    contested: 0xf34133,
    ...INTEL,
    goodCss: 0x8cfcf3,
    midCss: 0xfbc70d,
    badCss: 0xcb8687,
    high: {
      tiers: [0x30b194, 0xd1e3f7, 0xba87f9, 0xffdecc, 0xf96f4d],
      goodCss: 0x61fff2,
      midCss: 0xffd22d,
      badCss: 0xeb979c,
    },
  },
  protanopia: {
    good: 0xa7f7d2,
    mid: 0xe7a326,
    bad: 0xe84e53,
    hpMid: 0xe7a326,
    hpLow: 0xe84e53,
    squad: 0x67c8fa,
    vael: 0xfd5b50,
    strike: 0xffb0a8,
    attention: 0xfcad30,
    heal: 0x88ddbc,
    tiers: [0x6bd1bd, 0xb1c9ee, 0xc472fb, 0xfc8d3d, 0xdd5d5b],
    held: 0x6cabf9,
    zone: 0xa04bd3,
    signature: 0xd8ed7b,
    contested: 0xfd4b3c,
    ...INTEL,
    goodCss: 0xb3f9db,
    midCss: 0xecaa35,
    badCss: 0xed717e,
    high: {
      tiers: [0x10e0be, 0xbdd5f2, 0xc57dfe, 0xfa8643, 0xf96b84],
      goodCss: 0xb2fec8,
      midCss: 0xeaaa16,
      badCss: 0xfd8e98,
    },
  },
  tritanopia: {
    good: 0x7fcf6b,
    mid: 0xf6b53a,
    bad: 0xd43f37,
    hpMid: 0xf6b53a,
    hpLow: 0xd43f37,
    squad: 0x589ae1,
    vael: 0xfe524b,
    strike: 0xff8f88,
    attention: 0xf8b649,
    heal: 0x96ffa8,
    tiers: [0x40dddc, 0xc0c5e2, 0xbe8cff, 0xf3a479, 0xfb4a39],
    held: 0x65aaf6,
    zone: 0x9c6cd8,
    signature: 0xd3ec77,
    contested: 0xf54e3c,
    ...INTEL,
    goodCss: 0x95dc83,
    midCss: 0xf6d28c,
    badCss: 0xfe665f,
    high: {
      tiers: [0x5accc3, 0xd4d9eb, 0xaf85f6, 0xfbc9a9, 0xf86d6e],
      goodCss: 0x8bdc82,
      midCss: 0xf9e776,
      badCss: 0xff8e81,
    },
  },
};

/** The UI's own colours: surfaces, text and lines. */
export interface Chrome {
  background: number;
  panel: number;
  panelActive: number;
  text: number;
  textDim: number;
  textOnAccent: number;
  accent: number;
  holo: number;
  holoDim: number;
  steel: number;
}

const CHROME: Chrome = {
  background: 0x0b0e12,
  panel: 0x12171d,
  panelActive: 0x1d2a35,
  text: 0xe6e8ea,
  textDim: 0x93a0aa,
  textOnAccent: 0x14100a,
  accent: 0xd89a3c,
  holo: 0x4fb4e0,
  holoDim: 0x3a5a6c,
  steel: 0x8a96a0,
};

const HIGH_CHROME: Chrome = {
  background: 0x000000,
  panel: 0x04070a,
  panelActive: 0x0c2436,
  text: 0xffffff,
  textDim: 0xd2dae0,
  textOnAccent: 0x000000,
  accent: 0xffc05a,
  holo: 0x8ad8ff,
  holoDim: 0x9cc2d6,
  steel: 0xd6dee4,
};

/** WCAG AA for normal text, and AAA in high contrast; lines and fills need 3:1, and get 4.5:1 in high contrast. */
export const TEXT_RATIO = { normal: 4.5, high: 7 } as const;
export const FILL_RATIO = { normal: 3, high: 4.5 } as const;

/** `hex` lightened, no more than needed, until it has `ratio` contrast on `surface`. */
export function readable(hex: number, ratio: number, surface: number): number {
  for (let k = 0; k < 1; k += 0.02) {
    const c = composite(0xffffff, k, hex);
    if (contrast(c, surface) >= ratio) return c;
  }
  return 0xffffff;
}

export const chrome = (highContrast: boolean): Chrome => (highContrast ? HIGH_CHROME : CHROME);

export function semantics(palette: PaletteId, highContrast: boolean): Semantics {
  const base: Semantics = palette === 'off' ? DEFAULT : VARIANTS[palette];
  if (!highContrast) return base;
  const { panel, panelActive } = HIGH_CHROME;
  const fill = (c: number): number => readable(c, FILL_RATIO.high, panel);
  // words sit on every surface, the lit row included: that one asks for the most
  const word = (c: number): number => readable(c, TEXT_RATIO.high, panelActive);
  const [a, b, c, d, e] = base.tiers;
  const words =
    palette === 'off'
      ? {
          tiers: [word(a), word(b), word(c), word(d), word(e)] as const,
          goodCss: word(base.goodCss),
          midCss: word(base.midCss),
          badCss: word(base.badCss),
        }
      : VARIANTS[palette].high;
  return {
    ...base,
    good: fill(base.good),
    mid: fill(base.mid),
    bad: fill(base.bad),
    hpMid: fill(base.hpMid),
    hpLow: fill(base.hpLow),
    squad: fill(base.squad),
    vael: fill(base.vael),
    attention: fill(base.attention),
    heal: fill(base.heal),
    ...words,
  };
}

/** Look of a panel. */
export type PanelVariant = 'panel' | 'bar' | 'button' | 'active' | 'primary' | 'alert' | 'danger';
export interface PanelScheme {
  fill: string;
  edge: string;
  /** Edge width, CSS px. */
  line: number;
  bar?: string;
  barW?: number;
}

/** Flat dark slate panels: a thin steel border, an optional solid accent bar on the left edge. */
const SCHEMES: Readonly<Record<PanelVariant, PanelScheme>> = {
  panel: { fill: 'rgba(14,18,23,0.88)', edge: 'rgba(150,162,172,0.45)', line: 1 },
  bar: { fill: 'rgba(10,13,17,0.92)', edge: 'rgba(150,162,172,0.35)', line: 1 },
  button: { fill: 'rgba(24,30,37,0.94)', edge: 'rgba(160,172,182,0.6)', line: 1 },
  active: {
    fill: 'rgba(30,44,56,0.96)',
    edge: 'rgba(214,228,238,0.95)',
    line: 1,
    bar: '#4fb4e0',
    barW: 5,
  },
  primary: { fill: '#d89a3c', edge: '#f0c27a', line: 1 },
  alert: {
    fill: 'rgba(20,16,10,0.92)',
    edge: 'rgba(216,154,60,0.7)',
    line: 1,
    bar: '#d89a3c',
    barW: 3,
  },
  danger: {
    fill: 'rgba(24,12,12,0.92)',
    edge: 'rgba(216,71,59,0.75)',
    line: 1,
    bar: '#d8473b',
    barW: 3,
  },
};

const css = (c: number, a = 1): string =>
  `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** A panel's look for the theme in effect. High contrast: solid black, bright 2 px edges, wider accent bars. */
export function panelScheme(v: PanelVariant, s: Semantics, highContrast: boolean): PanelScheme {
  const base = SCHEMES[v];
  if (highContrast) {
    const c = HIGH_CHROME;
    const black = css(c.panel);
    switch (v) {
      case 'panel':
        return { fill: black, edge: css(c.steel), line: 1.5 };
      case 'bar':
        return { fill: css(c.background), edge: css(c.steel), line: 1.5 };
      case 'button':
        return { fill: css(0x101a22), edge: css(c.text), line: 2 };
      case 'active':
        return { fill: css(c.panelActive), edge: css(c.text), line: 3, bar: css(c.holo), barW: 7 };
      case 'primary':
        return { fill: css(c.accent), edge: css(c.text), line: 2 };
      case 'alert':
        return { fill: black, edge: css(s.mid), line: 2, bar: css(s.mid), barW: 6 };
      case 'danger':
        return { fill: black, edge: css(s.bad), line: 2.5, bar: css(s.bad), barW: 8 };
    }
  }
  if (v === 'danger') return { ...base, edge: css(s.bad, 0.75), bar: css(s.bad) };
  if (v === 'alert') return { ...base, edge: css(s.mid, 0.7), bar: css(s.mid) };
  return base;
}
