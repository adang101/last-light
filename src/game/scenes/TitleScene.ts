import Phaser from 'phaser';
import type { BattleState } from '../../shared/battle';
import { CLASSES, ENEMIES, WEAPONS } from '../../data';
import { LOCALES, getLocale, onLocaleChange, setLocale, t, type Locale } from '../../i18n';
import type { Backend } from '../../services/backend';
import { loadBattle } from '../battle/battleSave';
import { getReduceMotion, setReduceMotion } from '../settings';
import { Button } from '../ui/Button';
import { BACKEND_KEY } from './BootScene';
import { COLORS, FONT_FAMILY, cssColor } from '../ui/theme';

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

  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    const dpr = Math.max(1, window.devicePixelRatio);
    const text = (color: string) =>
      this.add
        .text(0, 0, '', { fontFamily: FONT_FAMILY, color, align: 'center' })
        .setOrigin(0.5)
        .setResolution(dpr);

    this.title = text(cssColor(COLORS.accent));
    this.title.setFontStyle('bold').setOrigin(0.5, 0);
    this.tagline = text(COLORS.text).setOrigin(0.5, 0);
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
    const { width: w, height: h } = this.scale;
    const portrait = h > w;
    const unit = Math.min(w, h);
    const wrap = Math.min(w * 0.88, 640);

    this.title.setFontSize(Math.round(Phaser.Math.Clamp(unit * 0.14, 32, 96)));
    this.title.setWordWrapWidth(wrap);
    this.tagline.setFontSize(Math.round(Phaser.Math.Clamp(unit * 0.045, 16, 24)));
    this.tagline.setWordWrapWidth(wrap);
    this.status.setFontSize(16).setWordWrapWidth(wrap);
    this.footer.setFontSize(13).setWordWrapWidth(w * 0.94);
    this.languageLabel.setFontSize(14);

    const top = portrait ? h * 0.14 : h * 0.1;
    this.title.setPosition(w / 2, top);
    this.tagline.setPosition(w / 2, this.title.y + this.title.height + 16);
    const startY = Math.max(h * (portrait ? 0.5 : 0.55), this.tagline.y + this.tagline.height + 60);
    this.startButton.setPosition(w / 2, startY);
    const hasContinue = this.continueButton.visible;
    this.continueButton.setPosition(w / 2, this.startButton.y + 70);
    this.status.setPosition(w / 2, this.startButton.y + (hasContinue ? 130 : 64));
    this.motionButton.setPosition(w / 2, this.startButton.y + (hasContinue ? 150 : 90) + 24);

    // Language switcher: a row of buttons, centered under a small label.
    const rowY = Math.max(h * (portrait ? 0.76 : 0.8), this.motionButton.y + 90);
    this.languageLabel.setPosition(w / 2, rowY - 38);
    const gap = 12;
    const buttons = [...this.langButtons.values()];
    const total = buttons.reduce((sum, b) => sum + b.width, 0) + gap * (buttons.length - 1);
    let x = w / 2 - total / 2;
    for (const b of buttons) {
      b.setPosition(x + b.width / 2, rowY);
      x += b.width + gap;
    }
    this.footer.setPosition(w / 2, h - 24 - this.footer.height / 2);
  }
}
