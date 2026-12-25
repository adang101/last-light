import { Mirror } from './access/mirror';
import Phaser from 'phaser';
import { getLocale, isLocale, onLocaleChange, setLocale, t } from '../i18n';
import { BattleScene } from './battle/BattleScene';
import { ColonyScene } from './colony/ColonyScene';
import { EndingScene } from './story/EndingScene';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { DPR } from './ui/display';
import { loadFonts } from './ui/fonts';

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

async function start(): Promise<void> {
  // Phaser text is measured at creation, so the HUD fonts must be ready before the first scene.
  await loadFonts();
  const parent = document.getElementById('game') as HTMLElement;
  const cssSize = () => ({
    w: Math.max(1, Math.round(parent.clientWidth || window.innerWidth)),
    h: Math.max(1, Math.round(parent.clientHeight || window.innerHeight)),
  });
  const { w, h } = cssSize();
  // ?renderer=canvas forces the Canvas renderer (the fallback path) for testing.
  const forceCanvas = new URLSearchParams(location.search).get('renderer') === 'canvas';
  const game = new Phaser.Game({
    type: forceCanvas ? Phaser.CANVAS : Phaser.AUTO, // WebGL, falling back to Canvas
    parent: 'game',
    transparent: true, // the sky is a static layer behind the canvas (ui/backdrop.ts)
    scale: {
      mode: Phaser.Scale.NONE, // sized by hand below: canvas = CSS size x DPR, shown at 1/DPR
      width: w * DPR,
      height: h * DPR,
      zoom: 1 / DPR,
    },
    input: { activePointers: 2 },
    scene: [BootScene, TitleScene, BattleScene, ColonyScene, EndingScene],
  });
  const fit = () => {
    const s = cssSize();
    game.scale.resize(s.w * DPR, s.h * DPR);
  };
  // dev only: scripted browser checks find the on-screen buttons through this
  if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
  // the screen reader mirror and the keyboard (M4h)
  const mirror = new Mirror(game);
  if (import.meta.env.DEV) (window as unknown as { __mirror: Mirror }).__mirror = mirror;
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 200));
}

void start();

registerServiceWorker();
