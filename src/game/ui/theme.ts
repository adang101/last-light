/** Minimum touch target in CSS pixels (WCAG / platform guidance). */
export const MIN_TAP = 44;

const CJK_FALLBACK =
  '"Noto Sans Mono CJK SC", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "PingFang SC", "Hiragino Sans", "Malgun Gothic"';

/** Monospace HUD text. Share Tech Mono first, then system monospace, then CJK / Cyrillic-capable system fonts. */
export const FONT_MONO = `"Share Tech Mono", ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Noto Sans Mono", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Stencil / condensed military headings. */
export const FONT_STENCIL = `"Saira Stencil One", Impact, "Haettenschweiler", "Arial Narrow Bold", ${CJK_FALLBACK}, "Segoe UI", Roboto, "Noto Sans", system-ui, sans-serif`;

/** Default UI font (kept under its M0 name). */
export const FONT_FAMILY = FONT_MONO;

export const COLORS = {
  background: 0x0a0d18,
  panel: 0x0c1824,
  panelActive: 0x12485e,
  accent: 0xffb23e,
  text: '#dff3f7',
  textDim: '#7fa3b0',
  textOnAccent: '#1a1204',
  // Holographic HUD palette
  holo: 0x6fe9ff,
  holoDim: 0x2f7f93,
  holoCss: '#6fe9ff',
  amber: 0xffb23e,
  amberCss: '#ffb23e',
  danger: 0xff4a3d,
  dangerCss: '#ff6a5a',
} as const;

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
