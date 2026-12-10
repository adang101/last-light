import Phaser from 'phaser';
import { t } from '../../i18n';
import { createBackend } from '../../services/backend';
import { COLORS, FONT_FAMILY } from '../ui/theme';

export const BACKEND_KEY = 'backend';
export const SESSION_KEY = 'session';

/** Creates the backend, signs in a guest, then hands off to the title screen. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    const loading = this.add
      .text(0, 0, t('ui.boot.loading'), {
        fontFamily: FONT_FAMILY,
        fontSize: '20px',
        color: COLORS.textDim,
      })
      .setOrigin(0.5);
    const center = () => loading.setPosition(this.scale.width / 2, this.scale.height / 2);
    center();
    this.scale.on('resize', center);

    const backend = createBackend();
    this.registry.set(BACKEND_KEY, backend);
    backend
      .signInGuest()
      .then((session) => this.registry.set(SESSION_KEY, session))
      .catch((err: unknown) => console.warn('[boot] guest sign-in failed, continuing offline', err))
      .finally(() => {
        this.scale.off('resize', center);
        this.scene.start('Title');
      });
  }
}
