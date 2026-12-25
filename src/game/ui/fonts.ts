// Self-hosted through Vite (@fontsource, both SIL Open Font License 1.1): Barlow Condensed for
// headings and buttons, IBM Plex Mono for data. Latin subset only; CJK, Cyrillic and other scripts
// fall through to the system stack in theme.ts. The legible option (M4h, ./fonts/legible.css) is
// fetched only when the player chooses it.
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import { onSettingsChange, readSetting } from '../settings';
import { useLegibleFonts } from './theme';

const STANDARD = [
  '16px "IBM Plex Mono"',
  '500 16px "Barlow Condensed"',
  '700 16px "Barlow Condensed"',
];
const LEGIBLE = [
  '16px "Legible Text"',
  '700 16px "Legible Text"',
  '16px "Legible Display"',
  '700 16px "Legible Display"',
];

const loadAll = async (faces: readonly string[]): Promise<boolean> => {
  const got = await Promise.all(faces.map((f) => document.fonts.load(f, 'Aa0')));
  return got.every((list) => list.length > 0);
};

/**
 * Put the stored font choice into effect: scenes that start after this resolves use it. The legible files are fetched
 * the first time; if they cannot be had (offline) the standard fonts stay. Safe to call at any time.
 */
export async function applyFontChoice(): Promise<void> {
  if (!readSetting('legibleFont')) return useLegibleFonts(false);
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await import('./fonts/legible.css');
    const ok = await loadAll(LEGIBLE);
    // the choice may have changed while the files were on their way
    if (ok) useLegibleFonts(readSetting('legibleFont'));
  } catch {
    /* the standard fonts stay */
  }
}

/** Resolves once the HUD fonts are usable (or after a short timeout), so Phaser text measures correctly. */
export async function loadFonts(timeoutMs = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loading = Promise.all([loadAll(STANDARD), applyFontChoice()])
    .then(() => document.fonts.ready)
    .then(() => undefined)
    .catch(() => undefined);
  await Promise.race([loading, new Promise<void>((r) => setTimeout(r, timeoutMs))]);
}

onSettingsChange((key) => {
  if (key === 'legibleFont') void applyFontChoice();
});
