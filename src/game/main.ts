import Phaser from 'phaser';
import { getLocale, isLocale, onLocaleChange, setLocale, t } from '../i18n';
import { BattleScene } from './battle/BattleScene';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { COLORS } from './ui/theme';

const LOCALE_STORAGE_KEY = 'lastlight.locale';

function restoreLocale(): void {
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
  if (saved && isLocale(saved)) setLocale(saved);
  onLocaleChange((locale) => localStorage.setItem(LOCALE_STORAGE_KEY, locale));
}

function syncDocument(): void {
  document.title = t('name.game');
  document.documentElement.lang = getLocale() === 'en-XA' ? 'en' : getLocale();
}

function registerServiceWorker(): void {
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`)
        .catch((err: unknown) => console.warn('[pwa] service worker registration failed', err));
    });
  }
}

restoreLocale();
syncDocument();
onLocaleChange(syncDocument);

new Phaser.Game({
  type: Phaser.AUTO, // WebGL, falling back to Canvas
  parent: 'game',
  backgroundColor: COLORS.background,
  scale: {
    mode: Phaser.Scale.RESIZE, // canvas always fills the window; scenes lay out from scale size
    width: '100%',
    height: '100%',
  },
  input: { activePointers: 2 },
  scene: [BootScene, TitleScene, BattleScene],
});

registerServiceWorker();
