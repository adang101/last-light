/** Minimum touch target in CSS pixels (WCAG / platform guidance). */
export const MIN_TAP = 44;

const CJK_FALLBACK =
  '"Noto Sans Mono CJK SC", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "PingFang SC", "Hiragino Sans", "Malgun Gothic"';

/** Monospace HUD data text: IBM Plex Mono first, then system monospace, then CJK / Cyrillic-capable system fonts. */
export const FONT_MONO = `"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Noto Sans Mono", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Plain condensed sans-serif for headings, buttons and big numbers (Barlow Condensed). */
export const FONT_DISPLAY = `"Barlow Condensed", "Arial Narrow", "Roboto Condensed", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Default UI font (kept under its M0 name). */
export const FONT_FAMILY = FONT_MONO;

/** Flat, restrained palette: slate panels, off-white text, cyan selection, amber warnings, red enemies. */
export const COLORS = {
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
  dangerCss: '#ee6a5c',
} as const;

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
} as const;

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
