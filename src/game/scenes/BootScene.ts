import Phaser from 'phaser';
import { t } from '../../i18n';
import { createBackend } from '../../services/backend';
import { loadBattleMap } from '../battle/battleMap';
import { prepareBattleArt } from '../battle/battleArt';
import { OPENING_SLOT, takeOpeningLink } from '../opening/devLink';
import { generateFx } from '../art/textures';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_FAMILY, fontPx } from '../ui/theme';

export const BACKEND_KEY = 'backend';
export const SESSION_KEY = 'session';
/** Creates the backend, bakes (or restores) the 3D art behind a holographic loading bar, then hands off to the title. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    setupCamera(this);
    const link = new URLSearchParams(location.search);
    // the ship battle's dev link (local backend only) needs none of the ground battle's art
    if (link.has('shipBattle') && link.get('backend') === 'local') {
      void import('../shipbattle/open').then(({ openShipBattle }) => {
        if (openShipBattle(this.game, location.search)) this.scene.stop();
        else this.scene.start('Title');
      });
      return;
    }
    const label = this.add
      .text(0, 0, t('ui.boot.loading'), {
        fontFamily: FONT_FAMILY,
        fontSize: fontPx(16),
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    const frame = new HoloRect(this, 'bar');
    const fill = this.add.graphics();
    let progress = 0;
    const BAR_W = 260;
    const BAR_H = 18;
    const center = () => {
      const v = viewSize(this);
      label.setPosition(v.w / 2, v.h / 2 - 22);
      frame.setPosition(v.w / 2 - BAR_W / 2, v.h / 2 + 2);
      frame.setSize(BAR_W, BAR_H);
      draw();
    };
    const draw = () => {
      const v = viewSize(this);
      fill.clear();
      fill.fillStyle(COLORS.holo, 0.85);
      fill.fillRect(v.w / 2 - BAR_W / 2 + 4, v.h / 2 + 6, (BAR_W - 8) * progress, BAR_H - 8);
      fill.fillStyle(0xffffff, 0.5);
      fill.fillRect(v.w / 2 - BAR_W / 2 + 4, v.h / 2 + 6, (BAR_W - 8) * progress, 2);
    };
    center();
    this.scale.on('resize', center);

    const backend = createBackend();
    this.registry.set(BACKEND_KEY, backend);
    const guest = backend
      .signInGuest()
      .then((session) => this.registry.set(SESSION_KEY, session))
      .catch((err: unknown) =>
        console.warn('[boot] guest sign-in failed, continuing offline', err),
      );

    generateFx(this);
    const q = new URLSearchParams(location.search);
    const want3d = q.get('art') !== '2d';
    // The map (hand-made, or generated from ?gen=) must be known before the 3D bake and the sky.
    const art = loadBattleMap(location.search)
      .catch((err: unknown) => {
        console.warn('[boot] map generation failed, using the default map', err);
        return loadBattleMap('');
      })
      .then((map) => {
        label.setText(want3d ? t('ui.boot.forging') : t('ui.boot.loading'));
        return prepareBattleArt({
          scene: this,
          map,
          onProgress: (f) => ((progress = f), draw()),
        });
      });
    void Promise.all([guest, art]).then(() => {
      this.scale.off('resize', center);
      const step = takeOpeningLink();
      if (step) this.scene.start('Colony', { slot: OPENING_SLOT, openingAt: step });
      else this.scene.start('Title');
    });
  }
}
