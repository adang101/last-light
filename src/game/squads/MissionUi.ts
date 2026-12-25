/**
 * The mission banner, the result toast and the after-action sheet: the three things about missions that follow the
 * player across the Colony, Map and Squads tabs. The words come from `missionSheet.ts` and `afterAction.ts`; this
 * only places them. Tapping the banner fights the waiting battle at once (or goes to the mission when a result is
 * still to be filed); its small button always goes to the mission. Tapping the toast opens the after-action sheet.
 * The toast keeps clear of whatever sheet the host has open, and the after-action sheet is the only sheet at a time
 * (the host closes it when another opens, and closes the others when the toast opens it).
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, lineAlpha, fontPx, textScale } from '../ui/theme';
import { DetailPanel, HUD_DEPTH, TAB_H } from '../colony/ColonyHud';
import type { AfterAction } from './afterAction';
import type { StripLine } from './missionSheet';
import type { Tone } from './rosterText';
import { objectRect, speaks, spokenText } from '../access/model';
import { announce as say } from '../access/announce';

const BANNER_H = 36;
const OPEN_W = 96;
const TOAST_MS = 9000;
const SHEET_FRAC = 0.42;

export interface MissionUiHost {
  frame(): { w: number; h: number; top: number; bottom: number; wide: boolean };
  /** Go to a mission (the Map tab's mission sheet). */
  openMission(missionId: string): void;
  /** Start (or resume) the hand-played battle of a mission. */
  fight(missionId: string): void;
  /** Open a mission's mid-mission decision card (M4e). */
  openEvent(missionId: string): void;
  /** What the toast must stay clear of: the box of the open sheet, and whether a full-screen list is open. */
  avoid(): { sheet: { x: number; y: number; w: number; h: number } | null; overlay: boolean };
  /** The other sheets are about to give way to the after-action sheet. */
  closeOthers(): void;
  /** A toast that opens the Alert sheet was tapped. */
  openAlert(): void;
}

const toneColour = (tone: Tone): number =>
  tone === 'bad'
    ? COLORS.danger
    : tone === 'warn'
      ? COLORS.amber
      : tone === 'ok'
        ? COLORS.holo
        : COLORS.steel;

/**
 * How much of a phone the sheet may take. A decision card with large text takes the screen under the header, so its
 * choices are in view.
 */
export const sheetFracFor = (opens: AfterAction['opens']): number =>
  opens === 'store' || (opens === 'event' && textScale() > 1) ? 1 : SHEET_FRAC;

/** Height kept clear above the bottom bar for the Goals and story chips when the toast has no sheet to sit on. */
const CHIP_CLEAR = 56;

export class MissionUi {
  private readonly bannerBox: Phaser.GameObjects.Rectangle;
  private readonly bannerText: Phaser.GameObjects.Text;
  private readonly openBox: Phaser.GameObjects.Rectangle;
  private readonly openText: Phaser.GameObjects.Text;
  private readonly toastBox: Phaser.GameObjects.Rectangle;
  private readonly toastText: Phaser.GameObjects.Text;
  private readonly panel: DetailPanel;
  private line: StripLine | null = null;
  /** What the open sheet shows. */
  private after: AfterAction | null = null;
  /** What the toast on screen opens when tapped (a toast can arrive while another sheet is open). */
  private toastAfter: AfterAction | null = null;
  private toastAt = -1e9;
  private toastShown = false;
  private toastSig = '';
  private bannerSig = '';
  bannerRect = { x: 0, y: 0, w: 0, h: 0 };
  /** Height taken at the top by banners above this one (the strike cards): the overlay toast sits below them. */
  extraTop = 0;
  private liveSig = '';
  /** Every toast as it is shown (M4h: the bell's history). */
  onAnnounce?: (after: AfterAction) => void;

  constructor(
    scene: Phaser.Scene,
    private readonly host: MissionUiHost,
  ) {
    this.bannerBox = scene.add
      .rectangle(0, 0, 10, BANNER_H, COLORS.alertPanel, lineAlpha(0.94))
      .setOrigin(0, 0)
      .setStrokeStyle(2, COLORS.amber, 0.95)
      .setDepth(HUD_DEPTH + 6)
      .setInteractive({ useHandCursor: true });
    this.bannerBox.on('pointerup', () => {
      const line = this.line;
      if (!line) return;
      if (line.event) this.host.openEvent(line.missionId);
      else if (line.fight) this.host.fight(line.missionId);
      else this.host.openMission(line.missionId);
    });
    this.speakBox(this.bannerBox, () => this.bannerText.text);
    this.bannerText = scene.add
      .text(0, 0, '', {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(15),
        fontStyle: 'bold',
        color: COLORS.amberCss,
      })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 7);
    this.openBox = scene.add
      .rectangle(0, 0, OPEN_W, 28, COLORS.panel, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(1, COLORS.amber, 0.8)
      .setDepth(HUD_DEPTH + 8)
      .setInteractive({ useHandCursor: true });
    this.openBox.on('pointerup', () => {
      if (this.line) this.host.openMission(this.line.missionId);
    });
    this.speakBox(this.openBox, () => this.openText.text);
    this.openText = scene.add
      .text(0, 0, t('ui.squads.banner.open'), {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(13),
        color: COLORS.amberCss,
      })
      .setResolution(DPR)
      .setOrigin(0.5)
      .setDepth(HUD_DEPTH + 9);
    this.toastBox = scene.add
      .rectangle(0, 0, 10, 40, COLORS.panel, 0.96)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 20)
      .setInteractive({ useHandCursor: true });
    this.toastBox.on('pointerup', () => {
      if (this.toastAfter?.opens === 'alert') this.host.openAlert();
      else this.openAfter();
    });
    this.speakBox(this.toastBox, () => this.toastText.text);
    this.toastText = scene.add
      .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: fontPx(12), color: COLORS.text })
      .setResolution(DPR)
      .setDepth(HUD_DEPTH + 21);
    this.panel = new DetailPanel(scene, () => this.closeAfter());
    this.setBanner(false);
    this.setToast(false);
  }

  // --- banner ---------------------------------------------------------------------------------------------
  /** A box that opens something: called what is written on it, and pressed as a tap would. */
  private speakBox(box: Phaser.GameObjects.Rectangle, words: () => string): void {
    speaks(box, () => ({
      id: box,
      label: spokenText(words()),
      enabled: true,
      press: () => void box.emit('pointerup'),
      rect: () => objectRect(box),
    }));
  }

  private setBanner(v: boolean): void {
    this.bannerBox.setVisible(v);
    this.bannerText.setVisible(v);
    if (v) this.bannerBox.setInteractive();
    else this.bannerBox.disableInteractive();
    this.setOpenButton(v && !!this.line?.fight);
  }

  /** The small "Open mission" button sits on the banner while the banner itself fights. */
  private setOpenButton(v: boolean): void {
    this.openBox.setVisible(v);
    this.openText.setVisible(v);
    if (v) this.openBox.setInteractive();
    else this.openBox.disableInteractive();
  }

  /** Set (or clear) the banner's line. Returns true when its words changed. */
  setLine(line: StripLine | null): boolean {
    // a squad that needs the player: said once (the count in it moving does not say it again)
    if (line && line.missionId !== this.line?.missionId) say(line.text, 'assertive');
    const changed =
      (line?.text ?? '') !== (this.line?.text ?? '') ||
      line?.missionId !== this.line?.missionId ||
      line?.fight !== this.line?.fight;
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
      this.bannerSig = '';
      return;
    }
    this.setBanner(true);
    const fight = this.line.fight;
    // large text: the small button is as large as its words
    const openW = Math.max(OPEN_W, this.openText.width + 12);
    const openH = Math.max(28, this.openText.height + 6);
    const textW = Math.max(80, w - 20 - (fight ? openW + 8 : 0));
    const sig = `${this.line.text}|${textW}`;
    // re-wrapping redraws the text's texture: only when the words or the width changed
    if (sig !== this.bannerSig) {
      this.bannerSig = sig;
      this.bannerText.setWordWrapWidth(textW);
    }
    const h = Math.max(BANNER_H, this.bannerText.height + 14, fight ? openH + 14 : 0);
    if (w !== this.bannerRect.w || h !== this.bannerRect.h) {
      this.bannerBox.setSize(w, h);
      this.bannerBox.input?.hitArea.setTo(0, 0, w, h);
    }
    this.bannerBox.setPosition(x, y);
    this.bannerText.setPosition(x + 10, y + (h - this.bannerText.height) / 2);
    if (fight) {
      this.openBox.setPosition(x + w - openW - 8, y + (h - openH) / 2).setSize(openW, openH);
      this.openBox.input?.hitArea.setTo(0, 0, openW, openH);
      this.openText.setPosition(x + w - openW / 2 - 8, y + h / 2);
    }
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
    this.onAnnounce?.(after);
    this.toastAfter = after;
    if (!this.panel.visible) this.after = after;
    this.toastAt = now;
    this.toastText.setText(after.toast);
    this.toastSig = '';
    this.toastBox.setStrokeStyle(2, toneColour(after.tone), 0.95);
    this.setToast(true);
    say(this.toastText.text);
    this.placeToast();
  }

  private placeToast(): void {
    if (!this.toastShown) return;
    const f = this.host.frame();
    const own = this.panel.visible ? { ...this.panel.rect } : null;
    const av = this.host.avoid();
    // the after-action sheet is a sheet too (a toast that arrives while it is open stays clear of it)
    if (own && !av.sheet) av.sheet = own;
    // beside a side panel, above a bottom sheet, at the top (under the banner) over a full-screen list
    const side = av.sheet && f.wide ? av.sheet.x : f.w;
    const w = Math.min(side - 16, 460);
    const x = (side - w) / 2;
    const sig = `${w}`;
    if (sig !== this.toastSig) {
      this.toastSig = sig;
      this.toastText.setWordWrapWidth(w - 20);
    }
    const h = this.toastText.height + 18;
    const floor = av.sheet && !f.wide ? av.sheet.y : f.h - f.bottom;
    const y = av.overlay
      ? f.top + 8 + this.extraTop + (this.bannerRect.h > 0 ? this.bannerRect.h + 6 : 0)
      : floor - h - 10 - (av.sheet ? 0 : CHIP_CLEAR); // with no sheet, above the story chips and Goals at the bottom left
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
    const next = this.toastAfter ?? this.after;
    if (!next) return;
    const before = this.after;
    this.after = next;
    this.toastAfter = null;
    if (before && before !== next) before.onClose?.();
    this.host.closeOthers();
    this.setToast(false);
    this.panel.setActions([], false);
    this.panel.resetScroll();
    this.showSheet();
  }

  /** Open a sheet that is not a mission result (the Alert sheet): the same panel, no toast. */
  openInfo(after: AfterAction): void {
    const next = after;
    const before = this.after;
    this.after = after;
    if (before && before !== next) before.onClose?.();
    this.host.closeOthers();
    this.setToast(false);
    this.panel.setActions(next.actions?.() ?? [], false);
    this.panel.resetScroll();
    this.liveSig = '';
    this.showSheet();
  }

  /** Per second: a live sheet (the Alert sheet's countdowns) is worded again when its rows changed. */
  refreshLive(): void {
    const a = this.after;
    if (!a?.live || !this.panel.visible) return;
    const rows = a.live();
    // a mid-mission card whose decision was settled (answered, or taken by the leader) closes itself, and a store
    // sheet closes once there is no store to show
    if ((a.opens === 'event' || a.opens === 'store') && rows.length === 0) {
      this.closeAfter();
      return;
    }
    const actions = a.actions?.() ?? [];
    const sig =
      rows.map((r) => `${r.kind}|${r.text}|${r.value ?? ''}`).join('\n') +
      '\n#\n' +
      actions
        .map(
          (x) =>
            `${x.id}|${x.labelKey}|${JSON.stringify(x.vars ?? {})}|${x.enabled}|${x.reasonKey ?? ''}`,
        )
        .join('\n');
    if (sig === this.liveSig) return;
    this.liveSig = sig;
    a.rows = rows;
    this.panel.setActions(actions, false);
    this.showSheet();
  }

  /** Is this open sheet a mid-mission decision card (and for which mission)? */
  get eventOpenFor(): string | null {
    return this.panel.visible && this.after?.opens === 'event' ? this.after.missionId : null;
  }

  /** Is this open sheet the Signal sheet? */
  get signalOpen(): boolean {
    return this.panel.visible && this.after?.opens === 'signal';
  }

  /** The sheet on screen: its mission's id, `''` for any other sheet of this panel, null when closed. */
  get openResultFor(): string | null {
    if (!this.panel.visible) return null;
    return this.after && this.after.opens === undefined ? this.after.missionId : '';
  }

  /** Screen centre of the open sheet's action button `i` (dev hook and tests). */
  actionPoint(i: number): { x: number; y: number } | null {
    return this.panel.actionPoint(i);
  }

  /** Is this open sheet the Alert sheet? */
  get alertOpen(): boolean {
    return this.panel.visible && this.after?.opens === 'alert' && !!this.after.live;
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
      sheetFrac: sheetFracFor(a.opens),
      ...(a.actionsFirst ? { actionsFirst: true } : {}),
    });
  }

  closeAfter(): void {
    this.panel.hide();
    const gone = this.after;
    this.after = null;
    gone?.onClose?.();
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
      toastRect: this.toastShown
        ? {
            x: this.toastBox.x,
            y: this.toastBox.y,
            w: this.toastBox.width,
            h: this.toastBox.height,
          }
        : null,
      afterOpen: this.panel.visible,
      sheetRect: { ...this.panel.rect },
      banner: { ...this.bannerRect },
      alertOpen: this.alertOpen,
      eventOpen: this.eventOpenFor,
      signalOpen: this.signalOpen,
    };
  }
}
