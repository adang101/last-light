/** Minimum touch target in CSS pixels (WCAG / platform guidance). */
export const MIN_TAP = 44;

/** System font stack with CJK and Cyrillic fallbacks, so no font files are needed for M0. */
export const FONT_FAMILY =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "PingFang SC", "Hiragino Sans", "Malgun Gothic", sans-serif';

export const COLORS = {
  background: 0x0b0f1a,
  panel: 0x1b2438,
  panelActive: 0x2f6f9f,
  accent: 0xf2b84b,
  text: '#e8eef8',
  textDim: '#8fa0bd',
  textOnAccent: '#14110a',
} as const;

export function cssColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}
