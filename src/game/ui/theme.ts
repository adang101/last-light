/** Minimum touch target in CSS pixels (WCAG / platform guidance). */
export const MIN_TAP = 44;

const CJK_FALLBACK =
  '"Noto Sans Mono CJK SC", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "PingFang SC", "Hiragino Sans", "Malgun Gothic"';

/** Monospace HUD data text: IBM Plex Mono first, then system monospace, then CJK / Cyrillic-capable system fonts. */
export const FONT_MONO = `"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Noto Sans Mono", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Plain condensed sans-serif for headings, buttons and big numbers (Barlow Condensed). */
export const FONT_DISPLAY = `"Barlow Condensed", "Arial Narrow", "Roboto Condensed", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Old name for FONT_DISPLAY, kept so other modules keep compiling. */
export const FONT_STENCIL = FONT_DISPLAY;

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

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
