/**
 * The UI's colours and fonts. `COLORS`, `PALETTE` and `THEME` are read where something is drawn: choosing an
 * accessibility option (M4h: palette, high contrast, legible font) changes their values in place, so whatever is drawn
 * after that uses them, and every scene is right from its next start. Do not copy a value into a module constant.
 */
import { onSettingsChange, readSetting, type PaletteId } from '../settings';
import { chrome, semantics, type Semantics } from './palettes';

/** Minimum touch target in CSS pixels (WCAG / platform guidance). */
export const MIN_TAP = 44;

const CJK_FALLBACK =
  '"Noto Sans Mono CJK SC", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "PingFang SC", "Hiragino Sans", "Malgun Gothic"';

/** Data text: IBM Plex Mono first, then system monospace, then CJK / Cyrillic-capable system fonts. */
const PLEX = `"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Noto Sans Mono", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Plain condensed sans-serif for headings, buttons and big numbers (Barlow Condensed). */
const BARLOW = `"Barlow Condensed", "Arial Narrow", "Roboto Condensed", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** The legible option's two faces (fonts.ts): one typeface, sized to stand in for each of the two above. */
const LEGIBLE_MONO = `"Legible Text", ${PLEX}`;
const LEGIBLE_DISPLAY = `"Legible Display", ${BARLOW}`;

/** Monospace data text, headings and buttons, and the default font (kept under its M0 name): live bindings. */
export let FONT_MONO = PLEX;
export let FONT_DISPLAY = BARLOW;
export let FONT_FAMILY = PLEX;

export interface UiColors {
  background: number;
  panel: number;
  panelActive: number;
  accent: number;
  text: string;
  textDim: string;
  textOnAccent: string;
  holo: number;
  holoDim: number;
  holoCss: string;
  steel: number;
  amber: number;
  amberCss: string;
  danger: number;
  dangerCss: string;
  goodCss: string;
  /** Backings of the cards that call for the player: a strike, a waiting mission. */
  dangerPanel: number;
  alertPanel: number;
}

/** Flat, restrained palette: slate panels, off-white text, cyan selection, amber warnings, red enemies. */
export const COLORS: UiColors = {
  background: 0x0b0e12,
  panel: 0x12171d,
  panelActive: 0x1d2a35,
  accent: 0xd89a3c,
  text: '#e6e8ea',
  textDim: '#93a0aa',
  textOnAccent: '#14100a',
  // Selection / state colours
  holo: 0x4fb4e0,
  holoDim: 0x3a5a6c,
  holoCss: '#4fb4e0',
  steel: 0x8a96a0,
  amber: 0xd89a3c,
  amberCss: '#e0a64a',
  danger: 0xd8473b,
  dangerCss: '#ef7063',
  goodCss: '#8fdc84',
  dangerPanel: 0x2a0f0c,
  alertPanel: 0x2a1d08,
};

/**
 * The shared accent palette: actors and UI take their colours from here, and the map's muted tones are
 * chosen to sit under it (design bible, Art direction: colour hierarchy). Squad blue and Vael red are
 * the two sides; amber is the primary action; the class accents tint squad lenses and visors.
 */
export const PALETTE = {
  /** Side colours: strips, rings, tracers, minimap. */
  squad: 0x5cc8ff,
  vael: 0xff5a4d,
  squadLight: 0xa8dcff,
  /** Primary action / selection, and the dash range. */
  amber: 0xffb23e,
  dash: 0xffd83a,
  /** Healing and revive targets. */
  heal: 0x4ade80,
  /** Vael seam light and energy shield. */
  vaelTeal: 0x2fe0cc,
  shieldPale: 0xaaf2e8,
  /** HP readout steps. */
  hpGood: 0x7bd36b,
  hpMid: 0xffb23e,
  hpLow: 0xff4a3d,
  /** Cover shield icons: full cover is a solid pale shield, half cover a hollow one filled below the midline. */
  coverFull: 0xe8f8ff,
  coverHalf: 0x7cc8f2,
  /** Near-black backing for strips and badges, and the silhouette outline tints per side. */
  backing: 0x05080d,
  outlineSquad: 0x08121d,
  outlineVael: 0x140a24,
  /** Squad class accents (lenses, visors, patches); scouts inherit the rifleman's. */
  classAccent: {
    rifleman: 0xffd23a,
    marksman: 0x4fd6ee,
    heavy: 0xff5238,
    medic: 0x3fe07c,
    engineer: 0xff7a1f,
  },
};

/** The semantic set in effect (palettes.ts), and what it was made from. */
export const THEME: { sem: Semantics; highContrast: boolean; palette: PaletteId; rev: number } = {
  sem: semantics('off', false),
  highContrast: false,
  /** While this is off, the pixel art keeps its own tones for the table's overlays. */
  palette: 'off',
  /** Counts the changes, for textures painted in theme colours. */
  rev: 0,
};

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/** The opacity of a thin line or frame: whole in high contrast. */
export const lineAlpha = (alpha: number): number => (THEME.highContrast ? 1 : alpha);

/** Put the stored palette and contrast into effect. */
export function applyTheme(): void {
  const palette = readSetting('palette');
  const highContrast = readSetting('highContrast');
  const c = chrome(highContrast);
  const s = semantics(palette, highContrast);
  Object.assign(COLORS, {
    background: c.background,
    panel: c.panel,
    panelActive: c.panelActive,
    accent: c.accent,
    text: cssColor(c.text),
    textDim: cssColor(c.textDim),
    textOnAccent: cssColor(c.textOnAccent),
    holo: c.holo,
    holoDim: c.holoDim,
    holoCss: cssColor(c.holo),
    steel: c.steel,
    amber: s.mid,
    amberCss: cssColor(s.midCss),
    danger: s.bad,
    dangerCss: cssColor(s.badCss),
    goodCss: cssColor(s.goodCss),
    dangerPanel: highContrast ? c.panel : 0x2a0f0c,
    alertPanel: highContrast ? c.panel : 0x2a1d08,
  } satisfies UiColors);
  Object.assign(PALETTE, {
    squad: s.squad,
    vael: s.vael,
    amber: s.attention,
    heal: s.heal,
    hpGood: s.good,
    hpMid: s.hpMid,
    hpLow: s.hpLow,
  } satisfies Partial<typeof PALETTE>);
  Object.assign(THEME, {
    sem: s,
    highContrast,
    palette,
    rev: THEME.rev + 1,
  });
}

/** Switch the two UI fonts; `fonts.ts` calls it once the legible files are there. */
export function useLegibleFonts(on: boolean): void {
  FONT_MONO = on ? LEGIBLE_MONO : PLEX;
  FONT_DISPLAY = on ? LEGIBLE_DISPLAY : BARLOW;
  FONT_FAMILY = FONT_MONO;
}

applyTheme();
onSettingsChange((key) => {
  if (key === 'palette' || key === 'highContrast') applyTheme();
});

/**
 * Text size (M4h): every font size the UI draws goes through `textPx` or `fontPx`, so the player's choice reaches all
 * of them from the next scene start. Buttons scale their own, so their `fontSize` option stays the designed size.
 * Labels on the pixel art keep their designed size. `tests/accessibility/textScale.test.ts` holds the sources to this.
 */
export const textScale = (): number => readSetting('textSize');
export const textPx = (designed: number): number => Math.round(designed * textScale());
export const fontPx = (designed: number): string => `${textPx(designed)}px`;
