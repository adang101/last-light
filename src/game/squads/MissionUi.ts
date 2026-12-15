/**
 * The mission banner, the result toast and the after-action sheet: the three things about missions that follow the
 * player across the Colony, Map and Squads tabs. The words come from `missionSheet.ts` and `afterAction.ts`; this
 * only places them. Tapping the banner goes to the mission; tapping the toast opens the after-action sheet.
 */
import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO } from '../ui/theme';
import { DetailPanel, HUD_DEPTH, TAB_H } from '../colony/ColonyHud';
import type { AfterAction } from './afterAction';
import type { StripLine } from './missionSheet';
import type { Tone } from './rosterText';

const BANNER_H = 36;
const TOAST_MS = 9000;
const SHEET_FRAC = 0.42;

export interface MissionUiHost {
  frame(): { w: number; h: number; top: number; bottom: number; wide: boolean };
  /** Go to a mission (the Map tab's mission sheet). */
  openMission(missionId: string): void;
}

const toneColour = (tone: Tone): number =>
  tone === 'bad'
    ? COLORS.danger
    : tone === 'warn'
      ? COLORS.amber
      : tone === 'ok'
        ? COLORS.holo
        : COLORS.steel;

export class MissionUi {
  private readonly bannerBox: Phaser.GameObjects.Rectangle;
  private readonly bannerText: Phaser.GameObjects.Text;
  private readonly toastBox: Phaser.GameObjects.Rectangle;
  private readonly toastText: Phaser.GameObjects.Text;
  private readonly panel: DetailPanel;
  private line: StripLine | null = null;
  private after: AfterAction | null = null;
  private toastAt = -1e9;
  private toastShown = false;
  bannerRect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly host: MissionUiHost,
  ) {
    this.bannerBox = scene.add
      .rectangle(0, 0, 10, BANNER_H, 0x2a1d08, 0.94)
      .setOrigin(0, 0)
      .setStrokeStyle(2, COLORS.amber, 0.95)
      .setDepth(HUD_DEPTH + 6)
      .setInteractive({ useHandCursor: true });
    this.bannerBox.on('pointerup', () => {
      if (this.line) this.host.openMission(this.line.missionId);
    });
    this.bannerText = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: '16px',
        fontStyle: 'bold',
        color: COLORS.amberCss,
      })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 7);
    this.toastBox = scene.add
      .rectangle(0, 0, 10, 40, COLORS.panel, 0.96)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 20)
      .setInteractive({ useHandCursor: true });
    this.toastBox.on('pointerup', () => this.openAfter());
    this.toastText = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: '12px', color: COLORS.text })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 21);
    this.panel = new DetailPanel(scene, () => this.closeAfter());
    this.setBanner(false);
    this.setToast(false);
  }

  // --- banner ---------------------------------------------------------------------------------------------
  private setBanner(v: boolean): void {
    this.bannerBox.setVisible(v);
    this.bannerText.setVisible(v);
    if (v) this.bannerBox.setInteractive();
    else this.bannerBox.disableInteractive();
  }

  /** Set (or clear) the banner's line. Returns true when its words changed. */
  setLine(line: StripLine | null): boolean {
    const changed =
      (line?.text ?? '') !== (this.line?.text ?? '') || line?.missionId !== this.line?.missionId;
    this.line = line;
    if (changed) this.bannerText.setText(line?.text ?? '');
    if (!line) this.setBanner(false);
    return changed;
  }

  get current(): StripLine | null {
    return this.line;
  }

  /** Put the banner at a top-left corner, `w` wide at most; it hides when there is no line or `visible` is false. */
  place(x: number, y: number, w: number, visible: boolean): void {
    if (!this.line || !visible) {
      this.setBanner(false);
      this.bannerRect = { x, y, w: 0, h: 0 };
      return;
    }
    this.setBanner(true);
    this.bannerText.setWordWrapWidth(Math.max(80, w - 20));
    const h = Math.max(BANNER_H, this.bannerText.height + 14);
    this.bannerBox.setPosition(x, y).setSize(w, h);
    this.bannerBox.input?.hitArea.setTo(0, 0, w, h);
    this.bannerText.setPosition(x + 10, y + (h - this.bannerText.height) / 2);
    this.bannerRect = { x, y, w, h };
  }

  // --- toast ----------------------------------------------------------------------------------------------
  private setToast(v: boolean): void {
    this.toastShown = v;
    this.toastBox.setVisible(v);
    this.toastText.setVisible(v);
    if (v) this.toastBox.setInteractive();
    else this.toastBox.disableInteractive();
  }

  /** A mission resolved: show its toast, and keep its after-action for the sheet. */
  announce(after: AfterAction, now: number): void {
    this.after = after;
    this.toastAt = now;
    this.toastText.setText(after.toast);
    this.toastBox.setStrokeStyle(2, toneColour(after.tone), 0.95);
    this.setToast(true);
    this.placeToast();
  }

  private placeToast(): void {
    if (!this.toastShown) return;
    const f = this.host.frame();
    const w = Math.min(f.w - 16, 460);
    this.toastText.setWordWrapWidth(w - 20);
    const h = this.toastText.height + 18;
    const x = (f.w - w) / 2;
    const y = f.h - f.bottom - h - 10 - (this.panel.visible && !f.wide ? this.panel.rect.h : 0);
    this.toastBox.setPosition(x, y).setSize(w, h);
    this.toastBox.input?.hitArea.setTo(0, 0, w, h);
    this.toastText.setPosition(x + 10, y + 9);
  }

  /** Per frame: the toast fades after a while. */
  update(now: number): void {
    if (!this.toastShown) return;
    const age = now - this.toastAt;
    if (age > TOAST_MS) {
      this.setToast(false);
      return;
    }
    const a = age > TOAST_MS - 1500 ? (TOAST_MS - age) / 1500 : 1;
    this.toastBox.setAlpha(a);
    this.toastText.setAlpha(a);
    this.placeToast();
  }

  get toastVisible(): boolean {
    return this.toastShown;
  }

  // --- after-action sheet ---------------------------------------------------------------------------------
  get afterOpen(): boolean {
    return this.panel.visible;
  }

  get pending(): AfterAction | null {
    return this.after;
  }

  openAfter(): void {
    if (!this.after) return;
    this.setToast(false);
    this.panel.setActions([], false);
    this.panel.resetScroll();
    this.showSheet();
  }

  private showSheet(): void {
    const a = this.after;
    if (!a) return;
    const f = this.host.frame();
    this.panel.show(a.rows, {
      mode: f.wide ? 'side' : 'sheet',
      screenW: f.w,
      screenH: f.h,
      top: f.top,
      bottom: TAB_H,
      sheetFrac: SHEET_FRAC,
    });
  }

  closeAfter(): void {
    this.panel.hide();
    this.after = null;
  }

  /** Lay the open sheet out again for a new screen size. */
  relayout(): void {
    if (this.panel.visible) this.showSheet();
    this.placeToast();
  }

  debug() {
    return {
      line: this.line?.text ?? null,
      toast: this.toastShown ? this.toastText.text : null,
      afterOpen: this.panel.visible,
      sheetRect: { ...this.panel.rect },
      banner: { ...this.bannerRect },
    };
  }
}
