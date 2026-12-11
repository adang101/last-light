// Self-hosted through Vite (@fontsource, both SIL Open Font License 1.1): Barlow Condensed for
// headings and buttons, IBM Plex Mono for data. Latin subset only; CJK, Cyrillic and other scripts
// fall through to the system stack in theme.ts.
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';

/** Resolves once the HUD fonts are usable (or after a short timeout), so Phaser text measures correctly. */
export async function loadFonts(timeoutMs = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loading = Promise.all([
    document.fonts.load('16px "IBM Plex Mono"', 'Aa0'),
    document.fonts.load('500 16px "Barlow Condensed"', 'Aa0'),
    document.fonts.load('700 16px "Barlow Condensed"', 'Aa0'),
  ])
    .then(() => document.fonts.ready)
    .then(() => undefined)
    .catch(() => undefined);
  await Promise.race([loading, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}
