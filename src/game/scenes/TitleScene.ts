import Phaser from 'phaser';
import type { BattleState } from '../../shared/battle';
import { CLASSES, ENEMIES, WEAPONS } from '../../data';
import { LOCALES, getLocale, onLocaleChange, setLocale, t, type Locale } from '../../i18n';
import type { Backend } from '../../services/backend';
import { loadBattle } from '../battle/battleSave';
import { getReduceMotion, setReduceMotion } from '../settings';
import { Button } from '../ui/Button';
import { BACKEND_KEY } from './BootScene';
import { renderTitleArt } from '../art/titleArt';
import { putCanvas } from '../art/textures';
import { Ambience } from '../battle/Ambience';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_MONO, FONT_STENCIL } from '../ui/theme';

/** Title screen: game name, Start, and the runtime language switcher. */
export class TitleScene extends Phaser.Scene {
  private title!: Phaser.GameObjects.Text;
  private tagline!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private footer!: Phaser.GameObjects.Text;
  private languageLabel!: Phaser.GameObjects.Text;
  private startButton!: Button;
  private continueButton!: Button;
  private motionButton!: Button;
  private langButtons = new Map<Locale, Button>();
  private savedBattle: BattleState | null = null;
  private art: Phaser.GameObjects.Image | null = null;
  private artKey = '';
  private artSize = { w: 0, h: 0 };
  private ambience!: Ambience;

  constructor() {
    super('Title');
  }

  create(): void {
    setupCamera(this);
    this.cameras.main.setBackgroundColor(COLORS.background);
    const dpr = DPR;
    const text = (color: string) =>
      this.add
        .text(0, 0, '', { fontFamily: FONT_MONO, color, align: 'center' })
        .setOrigin(0.5)
        .setResolution(dpr);

    this.art = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(-10);
    this.ambience = new Ambience(this, getReduceMotion(), 30);
    this.title = text('#ffe2a8');
    this.title.setFontFamily(FONT_STENCIL).setOrigin(0.5, 0);
    this.title
      .setStroke('#2a1206', 5)
      .setShadow(0, 0, '#ff8a3a', 18, true, true)
      .setPadding(30, 20, 30, 20);
    this.tagline = text('#f2e6d2').setOrigin(0.5, 0);
    this.tagline.setShadow(0, 2, '#05030a', 6, false, true);
    this.status = text(COLORS.textDim);
    this.footer = text(COLORS.textDim);
    this.languageLabel = text(COLORS.textDim);

    this.startButton = new Button(this, 0, 0, {
      labelKey: 'ui.title.start',
      primary: true,
      fontSize: 26,
      minWidth: 200,
      minHeight: 64,
      onClick: () => this.scene.start('Battle', {}),
    });
    this.continueButton = new Button(this, 0, 0, {
      labelKey: 'ui.title.continue',
      fontSize: 20,
      minWidth: 200,
      minHeight: 52,
      onClick: () => {
        if (this.savedBattle) this.scene.start('Battle', { saved: this.savedBattle });
      },
    });
    this.continueButton.setVisible(false);
    this.motionButton = new Button(this, 0, 0, {
      labelKey: getReduceMotion() ? 'ui.title.reduce_motion_on' : 'ui.title.reduce_motion_off',
      fontSize: 15,
      onClick: () => {
        setReduceMotion(!getReduceMotion());
        this.renderText();
        this.layout();
      },
    });

    for (const locale of LOCALES) {
      this.langButtons.set(
        locale,
        new Button(this, 0, 0, {
          labelKey: `locale.${locale}`,
          fontSize: 16,
          onClick: () => setLocale(locale),
        }),
      );
    }

    this.renderText();
    this.layout();

    const backend = this.registry.get(BACKEND_KEY) as Backend | undefined;
    if (backend) {
      void loadBattle(backend).then((saved) => {
        if (!this.sys.isActive()) return;
        this.savedBattle = saved;
        this.continueButton.setVisible(saved !== null);
        this.layout();
      });
    }

    this.scale.on('resize', this.layout, this);
    this.events.on(Phaser.Scenes.Events.UPDATE, () => this.ambience.update(this.time.now));
    const unsubscribe = onLocaleChange(() => {
      this.renderText();
      this.layout();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      this.scale.off('resize', this.layout, this);
    });
  }

  /** All user-visible text is (re)set here from string keys. */
  private renderText(): void {
    this.title.setText(t('name.game'));
    this.tagline.setText(t('ui.title.tagline'));
    this.status.setText('');
    this.footer.setText(
      t('ui.title.version', {
        count: CLASSES.length,
        enemies: ENEMIES.length,
        weapons: WEAPONS.length,
      }),
    );
    this.languageLabel.setText(t('ui.title.language'));
    this.startButton.refresh();
    this.continueButton.refresh();
    this.motionButton
      .setLabel(getReduceMotion() ? 'ui.title.reduce_motion_on' : 'ui.title.reduce_motion_off')
      .setActive(getReduceMotion());
    for (const [locale, button] of this.langButtons) {
      button.refresh().setActive(locale === getLocale());
    }
  }

  private layout(): void {
    const { w, h } = viewSize(this);
    if (w !== this.artSize.w || h !== this.artSize.h) {
      this.artSize = { w, h };
      const sheet = (kind: string): HTMLCanvasElement | null => {
        const key = `unit_${kind}`;
        return this.textures.exists(key)
          ? (this.textures.get(key).getSourceImage() as HTMLCanvasElement)
          : null;
      };
      const key = `title_art_${w}x${h}`;
      putCanvas(this, key, renderTitleArt(w, h, DPR, sheet));
      this.art?.setTexture(key).setDisplaySize(w, h);
      if (this.artKey) this.textures.remove(this.artKey);
      this.artKey = key;
    }
    this.ambience.resize(w, h);
    const portrait = h > w;
    const unit = Math.min(w, h);
    const wrap = Math.min(w * 0.9, 680);

    this.title.setFontSize(Math.round(Phaser.Math.Clamp(unit * 0.16, 40, 104)));
    this.title.setWordWrapWidth(wrap);
    this.tagline.setFontSize(Math.round(Phaser.Math.Clamp(unit * 0.04, 14, 20)));
    this.tagline.setWordWrapWidth(wrap);
    this.status.setFontSize(16).setWordWrapWidth(wrap);
    this.footer.setFontSize(12).setWordWrapWidth(w * 0.94);
    this.languageLabel.setFontSize(12);

    const top = portrait ? h * 0.07 : h * 0.06;
    this.title.setPosition(w / 2, top);
    this.tagline.setPosition(w / 2, this.title.y + this.title.height - 14);
    const hasContinue = this.continueButton.visible;
    const side = hasContinue && w >= 640;
    const startY = h * (portrait ? 0.68 : 0.68);
    this.startButton.setPosition(side ? w / 2 - 120 : w / 2, startY);
    this.continueButton.setPosition(side ? w / 2 + 120 : w / 2, side ? startY : startY + 62);
    const lastY = hasContinue && !side ? startY + 62 : startY;
    this.status.setPosition(w / 2, lastY + 40);
    this.motionButton.setPosition(w / 2, lastY + 68);

    const rowY = Math.max(h * 0.89, this.motionButton.y + 70);
    this.languageLabel.setPosition(w / 2, rowY - 32);
    const gap = 10;
    const buttons = [...this.langButtons.values()];
    const total = buttons.reduce((sum, b) => sum + b.width, 0) + gap * (buttons.length - 1);
    let x = w / 2 - total / 2;
    for (const b of buttons) {
      b.setPosition(x + b.width / 2, rowY);
      x += b.width + gap;
    }
    this.footer.setPosition(w / 2, h - 12 - this.footer.height / 2);
  }
}
