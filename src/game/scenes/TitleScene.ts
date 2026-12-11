import Phaser from 'phaser';
import type { BattleState } from '../../shared/battle';
import { CLASSES, ENEMIES, WEAPONS } from '../../data';
import { LOCALES, getLocale, onLocaleChange, setLocale, t, type Locale } from '../../i18n';
import type { Backend } from '../../services/backend';
import { loadBattle } from '../battle/battleSave';
import { getReduceMotion, setReduceMotion } from '../settings';
import { Button } from '../ui/Button';
import { BACKEND_KEY } from './BootScene';
import { getArt } from '../art/provider';
import { renderTitleArt } from '../art/titleArt';
import { coverFit } from '../ui/backdrop';
import { Ambience } from '../battle/Ambience';
import { backdropDpr, setBackdropCanvas } from '../ui/backdrop';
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
  private artSize = { w: 0, h: 0 };
  private ambience!: Ambience;
  private scrim!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Title');
  }

  create(): void {
    setupCamera(this);
    const dpr = DPR;
    const text = (color: string) =>
      this.add
        .text(0, 0, '', { fontFamily: FONT_MONO, color, align: 'center' })
        .setOrigin(0.5)
        .setResolution(dpr);

    this.ambience = new Ambience(this, getReduceMotion(), 30);
    // Dark holographic scrim behind the UI so the key art's squad stays clear of text.
    this.scrim = this.add.graphics().setDepth(-1);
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
      const key = getArt().title?.() ?? null;
      setBackdropCanvas(
        key ? coverFit(key, w, h, backdropDpr()) : renderTitleArt(w, h, backdropDpr(), sheet),
      );
    }
    this.ambience.resize(w, h);
    const portrait = h > w;
    const unit = Math.min(w, h);
    const hasArt = !!getArt().title?.();
    // With 3D key art the UI lives in a panel (left on landscape, upper on portrait); the squad owns the rest.
    const panelW = hasArt && !portrait ? Phaser.Math.Clamp(w * 0.4, 340, 640) : w;
    const cx = hasArt && !portrait ? panelW / 2 + Math.max(16, w * 0.02) : w / 2;
    const wrap = Math.min(panelW * 0.92, 680);
    this.drawScrim(w, h, portrait, hasArt, panelW);

    this.title.setFontSize(Math.round(Phaser.Math.Clamp(unit * (portrait ? 0.16 : 0.13), 40, 104)));
    this.title.setWordWrapWidth(wrap);
    this.tagline.setFontSize(Math.round(Phaser.Math.Clamp(unit * 0.04, 14, 20)));
    this.tagline.setWordWrapWidth(wrap);
    this.status.setFontSize(16).setWordWrapWidth(wrap);
    this.footer.setFontSize(12).setWordWrapWidth(w * 0.94);
    this.languageLabel.setFontSize(12);

    const top = portrait ? h * 0.05 : h * (hasArt ? 0.14 : 0.06);
    this.title.setPosition(cx, top);
    this.tagline.setPosition(cx, this.title.y + this.title.height - 14);
    const hasContinue = this.continueButton.visible;
    const side = hasContinue && panelW >= 560;
    const startY = hasArt ? this.tagline.y + this.tagline.height + (portrait ? 56 : 70) : h * 0.68;
    this.startButton.setPosition(side ? cx - 120 : cx, startY);
    this.continueButton.setPosition(side ? cx + 120 : cx, side ? startY : startY + 62);
    const lastY = hasContinue && !side ? startY + 62 : startY;
    this.status.setPosition(cx, lastY + 40);
    this.motionButton.setPosition(cx, lastY + 68);

    const rowY = hasArt ? this.motionButton.y + 76 : Math.max(h * 0.89, this.motionButton.y + 70);
    this.languageLabel.setPosition(cx, rowY - 32);
    const gap = 10;
    const buttons = [...this.langButtons.values()];
    const total = buttons.reduce((sum, b) => sum + b.width, 0) + gap * (buttons.length - 1);
    let x = cx - total / 2;
    for (const b of buttons) {
      b.setPosition(x + b.width / 2, rowY);
      x += b.width + gap;
    }
    this.footer.setPosition(cx, h - 12 - this.footer.height / 2);
    if (hasArt && portrait) this.footer.setVisible(false);
    else this.footer.setVisible(true);
  }

  /** Left (landscape) or top (portrait) dark gradient with thin cyan corner brackets. */
  private drawScrim(
    w: number,
    h: number,
    portrait: boolean,
    hasArt: boolean,
    panelW: number,
  ): void {
    const g = this.scrim.clear();
    if (!hasArt) return;
    const steps = 40;
    if (portrait) {
      const ph = h * 0.62;
      for (let i = 0; i < steps; i++) {
        // Exactly adjacent bands (no overlap, so no stacked-alpha seams), each a smooth gradient.
        const a0 = 0.82 * (1 - i / steps) ** 1.6;
        const a1 = 0.82 * (1 - (i + 1) / steps) ** 1.6;
        g.fillGradientStyle(0x07060d, 0x07060d, 0x07060d, 0x07060d, a0, a0, a1, a1).fillRect(
          0,
          (ph * i) / steps,
          w,
          ph / steps,
        );
      }
    } else {
      const pw = panelW + w * 0.16;
      for (let i = 0; i < steps; i++) {
        const a0 = 0.8 * (1 - i / steps) ** 1.5;
        const a1 = 0.8 * (1 - (i + 1) / steps) ** 1.5;
        g.fillGradientStyle(0x07060d, 0x07060d, 0x07060d, 0x07060d, a0, a1, a0, a1).fillRect(
          (pw * i) / steps,
          0,
          pw / steps,
          h,
        );
      }
      const x0 = w * 0.02;
      const y0 = h * 0.08;
      const x1 = panelW + x0 - 8;
      const y1 = h * 0.92;
      const L = 26;
      g.lineStyle(2, 0x5fe8ff, 0.7);
      for (const [x, y, sx, sy] of [
        [x0, y0, 1, 1],
        [x1, y0, -1, 1],
        [x0, y1, 1, -1],
        [x1, y1, -1, -1],
      ] as const) {
        g.beginPath()
          .moveTo(x + sx * L, y)
          .lineTo(x, y)
          .lineTo(x, y + sy * L)
          .strokePath();
      }
    }
  }
}
