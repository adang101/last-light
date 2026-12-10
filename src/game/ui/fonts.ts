// Self-hosted through Vite (@fontsource, both SIL Open Font License 1.1). Latin subset only (about
// 34 KB in total); CJK, Cyrillic and other scripts fall through to the system stack in theme.ts.
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource/saira-stencil-one/latin-400.css';

/** Resolves once the HUD fonts are usable (or after a short timeout), so Phaser text measures correctly. */
export async function loadFonts(timeoutMs = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loading = Promise.all([
    document.fonts.load('16px "Share Tech Mono"', 'Aa0'),
    document.fonts.load('16px "Saira Stencil One"', 'Aa0'),
  ])
    .then(() => document.fonts.ready)
    .then(() => undefined)
    .catch(() => undefined);
  await Promise.race([loading, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}
