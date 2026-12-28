import Phaser from 'phaser';
import type { BattleState } from '../../shared/battle';
import { CLASSES, ENEMIES, WEAPONS } from '../../data';
import { LOCALES, getLocale, onLocaleChange, setLocale, t, type Locale } from '../../i18n';
import type { Backend } from '../../services/backend';
import { createColonySync } from '../../services/colonySync';
import { cachedCanBeginActTwo, getLastSlot } from '../colony/colonySlots';
import { SlotPicker } from './SlotPicker';
import { loadBattle } from '../battle/battleSave';
import { getBattleMap } from '../battle/battleMap';
import { isBattleArtReady, prepareBattleArt } from '../battle/battleArt';
import { DEMO_SLOT, seedMissionDemo } from '../battle/missionDemo';
import { onSettingsChange } from '../settings';
import { reducedMotion } from '../motion';
import { PickList } from '../colony/PickList';
import { settingsPickRows, settingsSheetOptions } from '../ui/settingsSheet';
import { applyFontChoice } from '../ui/fonts';
import { Button } from '../ui/Button';
import { beginActTwoStart, latestEnding } from '../story/storyMemory';
import { BACKEND_KEY } from './BootScene';
import { getArt } from '../art/provider';
import { renderTitleArt } from '../art/titleArt';
import { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import {
  TITLE_DEPTH,
  TITLE_SHIP_STRIP,
  titleArtScale,
  titleLayers,
  type TitleLayerName,
} from '../pixel/title';
import { renderSky } from '../art/envArt';
import { coverFit } from '../ui/backdrop';
import { Ambience } from '../battle/Ambience';
import { backdropDpr, setBackdropCanvas } from '../ui/backdrop';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, textPx, textScale } from '../ui/theme';
import { isTouchPrimary } from '../settings';

/** Art px the parallax layers may slide (the nearest layer; farther ones less). */
const PARALLAX_PX = 3;

/** The title's key art is pixel art (P5) unless the URL asks for the legacy 3D (`?art=3d`) or 2D (`?art=2d`) one. */
function pixelTitleWanted(): boolean {
  const art = new URLSearchParams(location.search).get('art');
  return art !== '3d' && art !== '2d';
}

/** Title screen: game name, Start, and the runtime language switcher. */
export class TitleScene extends Phaser.Scene {
  private title!: Phaser.GameObjects.Text;
  private tagline!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private footer!: Phaser.GameObjects.Text;
  private languageLabel!: Phaser.GameObjects.Text;
  private colonyButton!: Button;
  private coloniesButton!: Button;
  private picker?: SlotPicker;
  private startButton!: Button;
  private continueButton!: Button;
  private endingButton!: Button;
  private actTwoButton!: Button;
  private settingsButton!: Button;
  private settingsList!: PickList;
  private langButtons = new Map<Locale, Button>();
  private savedBattle: BattleState | null = null;
  private artSize = { w: 0, h: 0 };
  private ambience!: Ambience;
  private scrim!: Phaser.GameObjects.Graphics;
  /** P5 pixel key art: its layers (with a parallax margin), art px size and the current parallax shift. */
  private pixelArt: {
    layers: Map<TitleLayerName, PixelBuffer>;
    scale: number;
    w: number;
    h: number;
    shift: number;
  } | null = null;

  constructor() {
    super('Title');
  }

  create(data?: { settingsAt?: number }): void {
    setupCamera(this);
    const dpr = DPR;
    const text = (color: string) =>
      this.add
        .text(0, 0, '', { fontFamily: FONT_MONO, color, align: 'center' })
        .setOrigin(0.5)
        .setResolution(dpr);

    this.ambience = new Ambience(this, 30);
    // Dark holographic scrim behind the UI so the key art's squad stays clear of text.
    this.scrim = this.add.graphics().setDepth(-1);
    this.title = text('#ecebe6');
    this.title.setFontFamily(FONT_DISPLAY).setFontStyle('bold').setOrigin(0.5, 0);
    this.title.setLetterSpacing(14).setShadow(0, 3, '#000000', 8, false, true);
    this.title.setPadding(30, 10, 30, 10);
    this.tagline = text('#c4cacf').setOrigin(0.5, 0);
    this.tagline.setFontFamily(FONT_DISPLAY).setFontStyle('500').setLetterSpacing(1.5);
    this.tagline.setShadow(0, 2, '#000000', 6, false, true);
    this.status = text(COLORS.textDim);
    this.footer = text(COLORS.textDim);
    this.languageLabel = text(COLORS.textDim);

    this.colonyButton = new Button(this, 0, 0, {
      labelKey: 'ui.title.new_colony',
      primary: true,
      fontSize: 26,
      minWidth: 200,
      minHeight: 64,
      onClick: () => this.scene.start('Colony', { slot: getLastSlot() ?? 0 }),
    });
    this.coloniesButton = new Button(this, 0, 0, {
      labelKey: 'ui.title.colonies',
      fontSize: 20,
      minWidth: 200,
      minHeight: 52,
      onClick: () => this.picker?.open(),
    });
    this.startButton = new Button(this, 0, 0, {
      labelKey: 'ui.title.skirmish',
      fontSize: 20,
      minWidth: 200,
      minHeight: 52,
      onClick: () => void this.startSkirmish({}),
    });
    this.continueButton = new Button(this, 0, 0, {
      labelKey: 'ui.title.continue',
      fontSize: 20,
      minWidth: 200,
      minHeight: 52,
      onClick: () => {
        if (this.savedBattle) void this.startSkirmish({ saved: this.savedBattle });
      },
    });
    this.continueButton.setVisible(false);
    this.endingButton = new Button(this, 0, 0, {
      labelKey: 'ui.story.replay_ending',
      fontSize: 16,
      minWidth: 200,
      minHeight: 44,
      onClick: () => {
        const act = latestEnding() ?? 1;
        this.scene.start('Ending', {
          from: 'Title',
          slot: getLastSlot() ?? 0,
          act,
          canBegin: act === 1 && cachedCanBeginActTwo(getLastSlot() ?? 0),
        });
      },
    });
    this.endingButton.setVisible(latestEnding() !== null);
    this.actTwoButton = new Button(this, 0, 0, {
      labelKey: 'ui.act2.title.begin',
      fontSize: 18,
      minWidth: 200,
      minHeight: 48,
      primary: true,
      onClick: () => {
        const to = beginActTwoStart(getLastSlot() ?? 0);
        this.scene.start(to.scene, to.data);
      },
    });
    this.actTwoButton.setVisible(cachedCanBeginActTwo(getLastSlot() ?? 0));
    // one story door at a time (a short screen has room for no more): the replay stays in Wren's panel
    if (this.actTwoButton.visible) this.endingButton.setVisible(false);
    this.settingsButton = new Button(this, 0, 0, {
      labelKey: 'ui.settings.open',
      fontSize: 15,
      minWidth: 160,
      onClick: () => this.openSettings(),
    });
    this.settingsList = new PickList(this);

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

    const backend = this.registry.get(BACKEND_KEY) as Backend | undefined;
    if (backend) {
      const sync = createColonySync(backend);
      this.picker = new SlotPicker({
        scene: this,
        sync,
        signIn: () => backend.signInGuest(),
        onPlay: (slot) => this.scene.start('Colony', { slot }),
        onChange: () => {
          this.renderText();
          this.layout();
        },
      });
    }
    this.input.keyboard?.on('keydown-ESC', () => {
      this.picker?.close();
      this.settingsList.close_();
    });
    // Dev: ?missionBattle=demo seeds a local colony with a mission at contact and goes straight to its battle;
    // ?missionBattle=resume opens that colony again as it is (a reload mid-battle offers "Continue battle").
    const demo = import.meta.env.DEV
      ? new URLSearchParams(location.search).get('missionBattle')
      : null;
    if (demo === 'demo' && backend) {
      void seedMissionDemo(backend, location.search).then((missionId) => {
        if (missionId === null) this.status.setText(t('ui.title.dev_needs_local'));
        else if (this.sys.isActive())
          this.scene.start('Colony', { slot: DEMO_SLOT, autoBattle: missionId });
      });
    } else if (demo === 'resume') {
      this.scene.start('Colony', { slot: DEMO_SLOT });
    }
    this.renderText();
    this.layout();
    if (data?.settingsAt !== undefined) {
      this.openSettings();
      this.settingsList.scrolled = data.settingsAt;
    }

    if (backend) {
      void loadBattle(backend).then((saved) => {
        if (!this.sys.isActive()) return;
        this.savedBattle = saved;
        this.continueButton.setVisible(saved !== null);
        this.layout();
      });
    }

    this.scale.on('resize', this.layout, this);
    // P5 parallax: the key art's layers slide a few art px against each other as the pointer moves
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.pixelArt || reducedMotion()) return;
      const { w } = viewSize(this);
      const shift = Math.round(((p.x / Math.max(1, w)) * 2 - 1) * -PARALLAX_PX);
      if (shift !== this.pixelArt.shift) {
        this.pixelArt.shift = shift;
        this.drawPixelArt();
      }
    });
    this.events.on(Phaser.Scenes.Events.UPDATE, () => this.ambience.update(this.time.now));
    const unsubscribe = onLocaleChange(() => {
      this.renderText();
      this.layout();
    });
    // the title's own effects follow a changed setting at once
    const unheard = onSettingsChange(() => {
      if (!reducedMotion() || !this.pixelArt) return;
      this.pixelArt.shift = 0; // the parallax comes to rest
      this.drawPixelArt();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      unsubscribe();
      unheard();
      this.picker?.destroy();
      this.scale.off('resize', this.layout, this);
    });
  }

  private settingsPlace() {
    const { w, h } = viewSize(this);
    return { w, h, top: 0, bottom: 0, wide: false };
  }

  private openSettings(): void {
    this.picker?.close();
    const restart = (): void =>
      void applyFontChoice().then(() => {
        if (this.sys.isActive()) this.scene.restart({ settingsAt: this.settingsList.scrolled });
      });
    const keyboard = !isTouchPrimary();
    const rebuild = (): void =>
      this.settingsList.setRows(settingsPickRows({ keyboard }, rebuild, restart));
    this.settingsList.open(
      settingsSheetOptions({ keyboard }, rebuild, restart),
      this.settingsPlace(),
    );
  }

  /** The skirmish's art is the default map's: after a mission battle it is baked again first. */
  private async startSkirmish(data: { saved?: BattleState }): Promise<void> {
    const map = getBattleMap();
    if (!isBattleArtReady(map)) {
      this.status.setText(t('ui.boot.forging'));
      await prepareBattleArt({ scene: this, map });
    }
    if (this.sys.isActive()) this.scene.start('Battle', data);
  }

  /** All user-visible text is (re)set here from string keys. */
  private renderText(): void {
    this.title.setText(t('name.game').toUpperCase());
    this.tagline.setText(t('ui.title.tagline').toUpperCase());
    this.status.setText('');
    this.footer.setText(
      t('ui.title.version', {
        count: CLASSES.length,
        enemies: ENEMIES.length,
        weapons: WEAPONS.length,
      }),
    );
    this.languageLabel.setText(t('ui.title.language'));
    this.colonyButton
      .setLabel(getLastSlot() === null ? 'ui.title.new_colony' : 'ui.title.continue_colony')
      .refresh();
    this.coloniesButton.refresh();
    this.startButton.refresh();
    this.continueButton.refresh();
    this.endingButton.refresh();
    this.actTwoButton.refresh();
    this.settingsButton.refresh();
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
      const key = pixelTitleWanted() ? null : (getArt().title?.() ?? null);
      if (pixelTitleWanted()) this.makePixelArt(w, h);
      else if (key) {
        // Key art renders on a transparent background: composite it over the plain dusk sky.
        const dpr = backdropDpr();
        const out = renderSky(w, h, dpr, 'dusk');
        const octx = out.getContext('2d');
        if (octx) {
          // coverFit output is already in device pixels; renderSky leaves a dpr scale applied.
          octx.setTransform(1, 0, 0, 1, 0, 0);
          octx.drawImage(coverFit(key, w, h, dpr), 0, 0);
        }
        setBackdropCanvas(out);
      } else setBackdropCanvas(renderTitleArt(w, h, backdropDpr(), sheet));
    }
    this.ambience.resize(w, h);
    this.picker?.refresh();
    this.settingsList.layout(this.settingsPlace());
    const portrait = h > w;
    const unit = Math.min(w, h);
    const hasArt = pixelTitleWanted() || !!getArt().title?.();
    // With 3D key art the UI lives in a panel (left on landscape, upper on portrait); the squad owns the rest.
    const panelW = hasArt && !portrait ? Phaser.Math.Clamp(w * 0.4, 340, 640) : w;
    const cx = hasArt && !portrait ? panelW / 2 + Math.max(16, w * 0.02) : w / 2;
    const wrap = Math.min(panelW * 0.92, 680);
    this.drawScrim(w, h, portrait, hasArt, panelW);

    // the wordmark is a display size already: large text does not grow it, small text shrinks it
    const mark = Math.round(Phaser.Math.Clamp(unit * (portrait ? 0.17 : 0.14), 44, 120));
    this.title.setFontSize(Math.min(mark, textPx(mark)));
    this.title.setWordWrapWidth(wrap);
    this.tagline.setFontSize(
      textPx(Math.round(Phaser.Math.Clamp(unit * (portrait ? 0.03 : 0.036), 13, 22))),
    );
    this.tagline.setWordWrapWidth(wrap);
    this.status.setFontSize(textPx(16)).setWordWrapWidth(wrap);
    // the footer sits under the panel, so it wraps to the panel (it ran off the left edge on wide screens)
    this.footer
      .setFontSize(textPx(12))
      .setWordWrapWidth(hasArt && !portrait ? panelW * 0.92 : w * 0.94);
    this.languageLabel.setFontSize(textPx(12));

    const top = portrait ? h * 0.05 : h * (hasArt ? 0.14 : 0.06);
    if (textScale() > 1)
      return this.layoutLarge(cx, h, Math.min(panelW, w) - 16, !(hasArt && portrait));
    this.title.setPosition(cx, top);
    this.tagline.setPosition(cx, this.title.y + this.title.height - 4);
    const hasContinue = this.continueButton.visible;
    const pair = panelW >= 440;
    const startY = hasArt ? this.tagline.y + this.tagline.height + (portrait ? 56 : 70) : h * 0.68;
    // The colony is the primary entry; the picker and the M1 skirmish (and its saved battle) sit below it.
    this.colonyButton.setPosition(cx, startY);
    const rowTwoY = startY + 62;
    this.coloniesButton.setPosition(pair ? cx - 108 : cx, rowTwoY);
    const skirmishY = pair ? rowTwoY : rowTwoY + 58;
    this.startButton.setPosition(pair ? cx + 108 : cx, skirmishY);
    this.continueButton.setPosition(cx, skirmishY + 58);
    const lastY = hasContinue ? skirmishY + 58 : skirmishY;
    const endY = this.endingButton.visible ? lastY + 52 : lastY;
    this.endingButton.setPosition(cx, endY);
    // Act II waits for a finished Act I colony: its door stands where the replay would
    const actY = this.actTwoButton.visible ? lastY + 54 : endY;
    this.actTwoButton.setPosition(cx, actY);
    this.status.setPosition(cx, actY + 40);
    this.settingsButton.setPosition(cx, actY + 68);

    const rowY = hasArt
      ? this.settingsButton.y + 76
      : Math.max(h * 0.89, this.settingsButton.y + 70);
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

  /** Large text: everything one under another by its own height, so nothing meets on a short screen. */
  private layoutLarge(cx: number, h: number, width: number, footer: boolean): void {
    // the wordmark gives up size before it takes a third line
    this.title.setWordWrapWidth(width - 60).setLetterSpacing(8);
    for (let size = 48; size >= 28; size -= 4) {
      this.title.setFontSize(size).setPosition(cx, 4);
      if (this.title.height <= size * 2.8 && this.title.width <= width + 16) break;
    }
    this.tagline.setPosition(cx, this.title.y + this.title.height);
    let y = this.tagline.y + this.tagline.height + 8;
    const gap = 6;
    const column = [
      this.colonyButton,
      this.coloniesButton,
      this.startButton,
      this.continueButton,
      this.endingButton,
      this.actTwoButton,
      this.settingsButton,
    ].filter((b) => b.visible);
    for (const b of column) {
      b.setMinHeight(48);
      b.setPosition(cx, y + b.height / 2);
      y += b.height + gap;
    }
    this.status.setPosition(cx, y + this.status.height / 2);
    if (this.status.text) y += this.status.height + gap;
    // the languages in as many rows as they need
    this.languageLabel.setPosition(cx, y + this.languageLabel.height / 2);
    y += this.languageLabel.height + gap;
    const rows: Button[][] = [[]];
    let used = 0;
    for (const b of this.langButtons.values()) {
      if (used > 0 && used + b.width > width) {
        rows.push([]);
        used = 0;
      }
      rows[rows.length - 1]!.push(b);
      used += b.width + gap;
    }
    for (const row of rows) {
      const total = row.reduce((sum, b) => sum + b.width, 0) + gap * (row.length - 1);
      let x = cx - total / 2;
      const tall = Math.max(...row.map((b) => b.height));
      for (const b of row) {
        b.setPosition(x + b.width / 2, y + tall / 2);
        x += b.width + gap;
      }
      y += tall + gap;
    }
    this.footer.setPosition(cx, h - 4 - this.footer.height / 2);
    // the footer gives way when there is no room left for it
    this.footer.setVisible(footer && y <= h - 4 - this.footer.height);
  }

  /** P5: paint the pixel key art's layers for this viewport (whole device px per art px), then show it. */
  private makePixelArt(w: number, h: number): void {
    const dpr = backdropDpr();
    const scale = titleArtScale(w * dpr, h * dpr);
    const aw = Math.ceil((w * dpr) / scale);
    const ah = Math.ceil((h * dpr) / scale);
    this.pixelArt = {
      layers: titleLayers(aw + 2 * PARALLAX_PX, ah),
      scale,
      w: aw,
      h: ah,
      shift: this.pixelArt?.shift ?? 0,
    };
    this.drawPixelArt();
  }

  private drawPixelArt(): void {
    const a = this.pixelArt;
    if (!a) return;
    const flat = new PixelBuffer(a.w, a.h);
    for (const [name, layer] of a.layers)
      flat.blit(layer, -PARALLAX_PX + Math.round(a.shift * TITLE_DEPTH[name]), 0);
    const big = toCanvas(flat, a.scale);
    const { w, h } = viewSize(this);
    const dpr = backdropDpr();
    const out = document.createElement('canvas');
    out.width = Math.round(w * dpr);
    out.height = Math.round(h * dpr);
    out.getContext('2d')?.drawImage(big, 0, 0);
    setBackdropCanvas(out);
  }

  /** Left (landscape) or top (portrait) soft, plain dark gradient behind the UI. */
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
      // the ship flies over the wordmark, in the clear; large text starts at the top and needs the dark there too
      const clear = pixelTitleWanted() && textScale() <= 1 ? h * TITLE_SHIP_STRIP : 0;
      const veil = (i: number): number =>
        (ph * i) / steps < clear ? 0 : 0.82 * (1 - i / steps) ** 1.6;
      for (let i = 0; i < steps; i++) {
        // Exactly adjacent bands (no overlap, so no stacked-alpha seams), each a smooth gradient.
        const a0 = veil(i);
        const a1 = veil(i + 1);
        g.fillGradientStyle(0x080a0e, 0x080a0e, 0x080a0e, 0x080a0e, a0, a0, a1, a1).fillRect(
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
        g.fillGradientStyle(0x080a0e, 0x080a0e, 0x080a0e, 0x080a0e, a0, a1, a0, a1).fillRect(
          (pw * i) / steps,
          0,
          pw / steps,
          h,
        );
      }
    }
  }
}
