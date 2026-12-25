/**
 * The "While you were away" sheet (M2e): a modal over the colony, shown once after it first loads. The
 * header, the summary and the dismiss button stay put; the timeline scrolls (drag or wheel) when it is long.
 * On phones it is a bottom sheet with the button in thumb reach; in the wide layout it is a centred card.
 * Tapping outside the card, the button or Escape closes it. All words come from `reportText.ts`.
 */
import { TapScroll } from '../ui/TapScroll';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx } from '../ui/theme';
import { colonyKeys } from './art';
import { HUD_DEPTH } from './ColonyHud';
import { resourceName } from './colonyText';
import { REPORT_LIST_MIN, reportWindow, timeColumnWidth } from './reportLayout';
import { shuttleLines } from './reportText';
import type { ReportModel } from './reportText';
import { isModal, mute, speaksSheet, spokenText, type SpokenSheet } from '../access/model';

const DEPTH = HUD_DEPTH + 60;
const PAD = 14;
const GAP = 8;
const TAP_SLOP = 8;
const WIDE_CARD_W = 560;
const ICON_H = 20;
const ROW_MIN_H = 46;
const ROW_PAD = 8;
const RESOURCE_COLOR: Record<string, string> = {
  rations: '#b8d070',
  alloys: '#d3dae0',
  data: '#7fd3e6',
  cryo: '#b9e4ff',
};

export interface ReportPlace {
  w: number;
  h: number;
  /** Bottom of the top bar. */
  top: number;
  /** Height of the tab bar. */
  bottom: number;
  wide: boolean;
}

type Summary = Phaser.GameObjects.Text | Phaser.GameObjects.Image;

interface Slot {
  time: Phaser.GameObjects.Text;
  after: Phaser.GameObjects.Text;
  text: Phaser.GameObjects.Text;
}

const makeText = (
  scene: Phaser.Scene,
  font: string,
  size: number,
  color: string,
  bold = false,
): Phaser.GameObjects.Text =>
  scene.add
    .text(0, 0, '', {
      fontFamily: font,
      fontSize: fontPx(size),
      color,
      ...(bold ? { fontStyle: 'bold' } : {}),
    })
    .setResolution(DPR);

export class ReportPanel {
  private readonly scrim: Phaser.GameObjects.Rectangle;
  private readonly card: Phaser.GameObjects.Rectangle;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly listHit: Phaser.GameObjects.Rectangle;
  private readonly rowGfx: Phaser.GameObjects.Graphics;
  private readonly topCover: Phaser.GameObjects.Rectangle;
  private readonly bottomCover: Phaser.GameObjects.Rectangle;
  private readonly title: Phaser.GameObjects.Text;
  private readonly away: Phaser.GameObjects.Text;
  private readonly capped: Phaser.GameObjects.Text;
  private readonly eatenLabel: Phaser.GameObjects.Text;
  private readonly eatenValue: Phaser.GameObjects.Text;
  private readonly moraleLabel: Phaser.GameObjects.Text;
  private readonly moraleValue: Phaser.GameObjects.Text;
  /** Detection's change while away (M4d, Act II only). */
  private readonly detectionLabel: Phaser.GameObjects.Text;
  private readonly detectionValue: Phaser.GameObjects.Text;
  private readonly madeLabel: Phaser.GameObjects.Text;
  private readonly madeNone: Phaser.GameObjects.Text;
  private readonly head: Phaser.GameObjects.Text;
  private readonly shuttleHead: Phaser.GameObjects.Text;
  private readonly shuttleText: Phaser.GameObjects.Text;
  private readonly quiet: Phaser.GameObjects.Text;
  private readonly probe: Phaser.GameObjects.Text;
  private readonly dismiss: Button;
  private chips: { icon: Phaser.GameObjects.Image; amount: Phaser.GameObjects.Text }[] = [];
  private readonly slots: Slot[] = [];
  private model: ReportModel | null = null;
  private onClose: (() => void) | null = null;
  private opened = false;
  private scroll = 0;
  private listTop = 0;
  private listH = 0;
  private rowY: number[] = [];
  private rowH: number[] = [];
  private contentH = 0;
  private timeColW = 0;
  /** The summary that scrolls with the timeline on a short screen, at its unscrolled place. */
  private summary: { o: Summary; y: number; shown: boolean }[] = [];
  private summaryH = 0;
  private scrimPress = false;
  private card_ = { x: 0, y: 0, w: 0, h: 0 };
  private press: { y: number; scroll: number; moved: boolean } | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.scrim = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 0.7)
      .setOrigin(0, 0)
      .setDepth(DEPTH)
      .setInteractive();
    mute(this.scrim);
    isModal(this.scrim);
    speaksSheet(this.scrim, () => this.speech());
    // Only a tap that began outside closes: a drag of the timeline may well end out here.
    this.scrim.on('pointerdown', () => (this.scrimPress = true));
    this.scrim.on('pointerup', () => {
      if (this.scrimPress) this.close();
    });
    this.card = scene.add
      .rectangle(0, 0, 10, 10, COLORS.panel, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 1)
      .setInteractive();
    mute(this.card);
    this.frame = scene.add.graphics().setDepth(DEPTH + 9);
    this.listHit = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 3)
      .setInteractive();
    mute(this.listHit);
    this.rowGfx = scene.add.graphics().setDepth(DEPTH + 4);
    this.topCover = scene.add
      .rectangle(0, 0, 10, 10, COLORS.panel, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 6);
    this.bottomCover = scene.add
      .rectangle(0, 0, 10, 10, COLORS.panel, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 6);
    this.title = makeText(scene, FONT_DISPLAY, 26, COLORS.text, true).setDepth(DEPTH + 7);
    this.away = makeText(scene, FONT_MONO, 14, COLORS.holoCss, true).setDepth(DEPTH + 7);
    this.capped = makeText(scene, FONT_MONO, 12, COLORS.amberCss).setDepth(DEPTH + 7);
    this.madeLabel = makeText(scene, FONT_DISPLAY, 15, COLORS.textDim, true).setDepth(DEPTH + 7);
    this.madeNone = makeText(scene, FONT_MONO, 12, COLORS.textDim).setDepth(DEPTH + 7);
    this.eatenLabel = makeText(scene, FONT_DISPLAY, 15, COLORS.textDim, true).setDepth(DEPTH + 7);
    this.eatenValue = makeText(scene, FONT_MONO, 13, COLORS.text, true)
      .setOrigin(1, 0)
      .setDepth(DEPTH + 7);
    this.moraleLabel = makeText(scene, FONT_DISPLAY, 15, COLORS.textDim, true).setDepth(DEPTH + 7);
    this.moraleValue = makeText(scene, FONT_MONO, 13, COLORS.text, true)
      .setOrigin(1, 0)
      .setDepth(DEPTH + 7);
    this.detectionLabel = makeText(scene, FONT_DISPLAY, 15, COLORS.textDim, true).setDepth(
      DEPTH + 7,
    );
    this.detectionValue = makeText(scene, FONT_MONO, 13, COLORS.text, true)
      .setOrigin(1, 0)
      .setDepth(DEPTH + 7);
    this.head = makeText(scene, FONT_DISPLAY, 15, COLORS.textDim, true).setDepth(DEPTH + 7);
    this.shuttleHead = makeText(scene, FONT_DISPLAY, 15, COLORS.textDim, true).setDepth(DEPTH + 7);
    this.shuttleText = makeText(scene, FONT_MONO, 12, COLORS.text).setDepth(DEPTH + 7);
    this.quiet = makeText(scene, FONT_MONO, 12, COLORS.textDim).setDepth(DEPTH + 5);
    this.probe = makeText(scene, FONT_DISPLAY, 17, COLORS.text).setVisible(false);
    this.dismiss = new Button(scene, 0, 0, {
      labelKey: 'colony.report.dismiss',
      fontSize: 16,
      primary: true,
      minHeight: 52,
      onClick: () => this.close(),
    }).setDepth(DEPTH + 8);

    this.listHit.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.opened) this.press = { y: p.y / DPR, scroll: this.scroll, moved: false };
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const pr = this.press;
      if (!pr || !this.opened || !p.isDown) return;
      const dy = p.y / DPR - pr.y;
      if (!pr.moved && Math.abs(dy) > TAP_SLOP) pr.moved = true;
      if (pr.moved) this.scrollTo(pr.scroll - dy);
    });
    scene.input.on('pointerup', () => {
      this.scrimPress = false;
      this.press = null;
    });
    scene.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      if (this.opened) this.scrollTo(this.scroll + dy);
    });
    this.setShown(false);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  /** Dev hook and tests: what the open report shows. */
  snapshot(): ReportModel | null {
    return this.opened ? this.model : null;
  }

  /** The report as a screen reader has it: the whole timeline, not only the lines in view. */
  private speech(): SpokenSheet | null {
    const m = this.model;
    if (!this.opened || !m) return null;
    return {
      heading: t('ui.access.report', { time: m.away }),
      rows: m.lines.map((line) => spokenText(line.text)),
      actions: [],
      owns: [],
    };
  }

  open(model: ReportModel, place: ReportPlace, onClose?: () => void): void {
    this.model = model;
    this.onClose = onClose ?? null;
    this.scroll = 0;
    this.press = null;
    this.scrimPress = false;
    this.opened = true;
    this.buildChips(model);
    this.setShown(true);
    this.layout(place);
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.press = null;
    this.setShown(false);
    this.tap?.hide();
    const cb = this.onClose;
    this.onClose = null;
    cb?.();
  }

  /** Re-render the words after a locale change. */
  refreshText(): void {
    this.dismiss.refresh();
  }

  destroy(): void {
    this.opened = false;
  }

  private buildChips(model: ReportModel): void {
    for (const c of this.chips) {
      c.icon.destroy();
      c.amount.destroy();
    }
    this.chips = model.produced.map((p) => ({
      icon: this.scene.add
        .image(
          0,
          0,
          p.id === 'salvage' ? colonyKeys.stock('salvage', 'bar') : colonyKeys.tray(p.id),
        )
        .setOrigin(0, 0.5)
        .setDepth(DEPTH + 7),
      amount: makeText(this.scene, FONT_MONO, 13, RESOURCE_COLOR[p.id] ?? COLORS.text, true)
        .setText(t('colony.report.made', { amount: p.amount, resource: resourceName(p.id) }))
        .setDepth(DEPTH + 7),
    }));
  }

  private setShown(v: boolean): void {
    for (const o of [
      this.scrim,
      this.card,
      this.frame,
      this.listHit,
      this.rowGfx,
      this.topCover,
      this.bottomCover,
      this.title,
      this.away,
      this.capped,
      this.eatenLabel,
      this.eatenValue,
      this.moraleLabel,
      this.moraleValue,
      this.detectionLabel,
      this.detectionValue,
      this.madeLabel,
      this.madeNone,
      this.head,
      this.shuttleHead,
      this.shuttleText,
      this.quiet,
      this.dismiss,
    ]) {
      (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    }
    // Interactive objects must stop catching taps while hidden.
    for (const o of [this.scrim, this.card, this.listHit]) {
      if (v) o.setInteractive();
      else o.disableInteractive();
    }
    for (const c of this.chips) {
      c.icon.setVisible(v);
      c.amount.setVisible(v);
    }
    for (const s of this.slots) {
      s.time.setVisible(false);
      s.after.setVisible(false);
      s.text.setVisible(false);
    }
    if (!v) this.rowGfx.clear();
  }

  // --- layout ------------------------------------------------------------------------------------------
  layout(place: ReportPlace): void {
    const model = this.model;
    if (!this.opened || !model) return;
    const { w, h, top, bottom, wide } = place;
    const cardW = wide ? Math.min(WIDE_CARD_W, w - 32) : w;
    const inner = cardW - PAD * 2;
    const areaH = h - top - bottom;
    const maxH = wide ? Math.max(240, areaH - 48) : areaH;

    // Header and summary, measured top to bottom from a local y of 0.
    let y = PAD;
    this.title.setText(t('colony.report.title')).setWordWrapWidth(inner).setPosition(PAD, y);
    y += this.title.height + 2;
    this.away.setText(t('colony.report.away', { duration: model.away })).setPosition(PAD, y);
    y += this.away.height + 2;
    this.capped
      .setText(model.capped ?? '')
      .setWordWrapWidth(inner)
      .setPosition(PAD, y)
      .setVisible(model.capped !== null);
    if (model.capped) y += this.capped.height + 2;
    y += GAP;
    const fixedH = y;

    this.madeLabel.setText(t('colony.report.produced')).setPosition(PAD, y);
    y += this.madeLabel.height + 4;
    this.madeNone
      .setText(model.produced.length === 0 ? t('colony.report.produced_none') : '')
      .setWordWrapWidth(inner)
      .setPosition(PAD, y);
    if (model.produced.length === 0) y += this.madeNone.height + 2;
    const chipPos: { x: number; y: number }[] = [];
    let cx = 0;
    const chipH = 26;
    for (const c of this.chips) {
      c.icon.setDisplaySize((ICON_H * c.icon.width) / c.icon.height, ICON_H);
      const cw = c.icon.displayWidth + 5 + c.amount.width + 14;
      if (cx > 0 && cx + cw > inner) {
        cx = 0;
        y += chipH;
      }
      chipPos.push({ x: PAD + cx, y });
      cx += cw;
    }
    if (this.chips.length > 0) y += chipH;
    y += 4;
    const rowKv = (
      label: Phaser.GameObjects.Text,
      value: Phaser.GameObjects.Text,
      key: string,
      text: string,
    ): void => {
      label.setText(t(key)).setPosition(PAD, y);
      value.setText(text).setPosition(inner + PAD, y + 1);
      y += Math.max(label.height, value.height) + 4;
    };
    rowKv(this.eatenLabel, this.eatenValue, 'colony.report.eaten', String(model.eaten));
    rowKv(
      this.moraleLabel,
      this.moraleValue,
      'colony.report.morale',
      t('colony.report.morale_value', model.morale),
    );
    const showDetection = model.detection !== null;
    this.detectionLabel.setVisible(showDetection && this.opened);
    this.detectionValue.setVisible(showDetection && this.opened);
    if (model.detection !== null) {
      rowKv(this.detectionLabel, this.detectionValue, 'colony.report.detection', model.detection);
    }
    y += 4;
    const shuttle = model.shuttle;
    this.shuttleHead.setVisible(shuttle !== null);
    this.shuttleText.setVisible(shuttle !== null);
    if (shuttle) {
      this.shuttleHead.setText(t('colony.report.shuttle')).setPosition(PAD, y);
      y += this.shuttleHead.height + 3;
      this.shuttleText
        .setText(shuttleLines(shuttle).join('\n'))
        .setWordWrapWidth(inner)
        .setLineSpacing(3)
        .setPosition(PAD, y);
      y += this.shuttleText.height + 8;
    }
    this.head.setText(t('colony.report.timeline')).setPosition(PAD, y);
    y += this.head.height + 6;
    const headerH = y;

    // Timeline rows: measure each one, so long lines wrap instead of clipping.
    let widest = 0;
    const { time, after } = this.slot(0);
    for (const line of model.lines) {
      widest = Math.max(widest, time.setText(line.time).width, after.setText(line.after).width);
    }
    this.timeColW = timeColumnWidth(widest);
    const textW = inner - this.timeColW - 4;
    this.probe.setWordWrapWidth(textW);
    this.rowY = [];
    this.rowH = [];
    let ry = 0;
    for (const line of model.lines) {
      this.probe.setText(line.text);
      const rh = Math.max(ROW_MIN_H, Math.ceil(this.probe.height) + ROW_PAD * 2);
      this.rowY.push(ry);
      this.rowH.push(rh);
      ry += rh;
    }
    const quietH = model.lines.length === 0 ? 40 : 0;

    const footerH = 52 + PAD * 2;
    const rows = { fixedH, summaryH: headerH - fixedH, rowsH: ry + quietH, footerH };
    let win = reportWindow({ maxH, ...rows });
    // Too short even so: the card goes up over the top bar (it is a modal).
    const tall = win.listH < Math.min(REPORT_LIST_MIN, win.contentH);
    if (tall) win = reportWindow({ maxH: h - bottom, ...rows });
    const { cardH, compact } = win;
    this.contentH = win.contentH;
    this.summaryH = compact ? rows.summaryH : 0;
    const cardX = Math.round((w - cardW) / 2);
    const cardY = wide ? Math.round(top + (areaH - cardH) / 2) : h - bottom - cardH;
    this.card_ = { x: cardX, y: cardY, w: cardW, h: cardH };

    // Place everything header-side by the card offset.
    for (const o of [
      this.title,
      this.away,
      this.capped,
      this.madeLabel,
      this.madeNone,
      this.head,
      this.shuttleHead,
      this.shuttleText,
    ]) {
      o.setPosition(o.x + cardX, o.y + cardY);
    }
    for (const o of [this.eatenLabel, this.moraleLabel, this.detectionLabel])
      o.setPosition(o.x + cardX, o.y + cardY);
    for (const o of [this.eatenValue, this.moraleValue, this.detectionValue])
      o.setPosition(o.x + cardX, o.y + cardY);
    this.chips.forEach((c, i) => {
      const p = chipPos[i] as { x: number; y: number };
      c.icon.setPosition(cardX + p.x, cardY + p.y + chipH / 2);
      c.amount.setPosition(cardX + p.x + c.icon.displayWidth + 5, cardY + p.y + 3);
    });

    this.listTop = cardY + (compact ? fixedH : headerH);
    this.listH = win.listH;
    // with more than fits, the foot of the list is the page button's
    const room = this.contentH > this.listH ? this.pager().room : 0;
    this.listH -= room;
    const scrolled: Summary[] = [
      this.madeLabel,
      this.madeNone,
      this.eatenLabel,
      this.eatenValue,
      this.moraleLabel,
      this.moraleValue,
      this.detectionLabel,
      this.detectionValue,
      this.shuttleHead,
      this.shuttleText,
      this.head,
      ...this.chips.flatMap((c) => [c.icon, c.amount]),
    ];
    // Scrolled things go under the covers; fixed ones over them.
    for (const o of scrolled) o.setDepth(DEPTH + (compact ? 5 : 7));
    this.summary = compact ? scrolled.map((o) => ({ o, y: o.y, shown: o.visible })) : [];
    this.scrim.setPosition(0, 0).setSize(w, h);
    this.scrim.input?.hitArea.setTo(0, 0, w, h);
    this.card.setPosition(cardX, cardY).setSize(cardW, cardH);
    this.card.input?.hitArea.setTo(0, 0, cardW, cardH);
    this.listHit.setPosition(cardX, this.listTop).setSize(cardW, this.listH);
    this.listHit.input?.hitArea.setTo(0, 0, cardW, this.listH);
    // Covers hide rows that scroll under the header or the footer (inset so the frame stays clean).
    this.topCover.setPosition(cardX + 1, cardY + 1).setSize(cardW - 2, this.listTop - cardY - 1);
    this.bottomCover
      .setPosition(cardX + 1, this.listTop + this.listH)
      .setSize(cardW - 2, footerH - 1 + room);
    this.dismiss.setStyle({ primary: true, width: inner });
    this.dismiss.setPosition(cardX + cardW / 2, cardY + cardH - PAD - 26);
    this.frame.clear();
    this.frame
      .lineStyle(1, 0x8a96a0, 0.6)
      .strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);
    this.frame
      .lineStyle(2, COLORS.accent, 1)
      .lineBetween(cardX + 1, cardY + 1, cardX + cardW - 1, cardY + 1);
    this.cardX = cardX;
    this.cardW = cardW;
    this.quiet
      .setText(model.lines.length === 0 ? t('colony.report.quiet') : '')
      .setWordWrapWidth(inner)
      .setPosition(cardX + PAD, this.listTop + this.summaryH + 6)
      .setVisible(model.lines.length === 0);
    this.scrollTo(this.scroll);
  }

  private maxScroll(): number {
    const over = this.contentH - this.listH;
    return over > 0 ? over : 0;
  }

  private scrollTo(y: number): void {
    this.scroll = Math.min(this.maxScroll(), Math.max(0, y));
    this.draw();
    this.placeTap();
  }

  private placeTap(): void {
    const area = { x: this.cardX, y: this.listTop, w: this.cardW, h: this.listH };
    this.pager().place(this.opened ? area : null, this.scroll, this.maxScroll());
  }

  private tap: TapScroll | null = null;

  private pager(): TapScroll {
    return (this.tap ??= new TapScroll(this.scene, DEPTH + 9, (v) => this.scrollTo(v)));
  }
  private cardX = 0;
  private cardW = 0;

  private slot(i: number): Slot {
    while (this.slots.length <= i) {
      this.slots.push({
        time: makeText(this.scene, FONT_MONO, 13, COLORS.text, true).setDepth(DEPTH + 5),
        after: makeText(this.scene, FONT_MONO, 11, COLORS.textDim).setDepth(DEPTH + 5),
        text: makeText(this.scene, FONT_DISPLAY, 17, COLORS.text).setDepth(DEPTH + 5),
      });
    }
    return this.slots[i] as Slot;
  }

  private draw(): void {
    const model = this.model;
    const g = this.rowGfx;
    g.clear();
    for (const s of this.slots) {
      s.time.setVisible(false);
      s.after.setVisible(false);
      s.text.setVisible(false);
    }
    if (!model || !this.opened) return;
    const listEnd = this.listTop + this.listH;
    for (const s of this.summary) {
      const y = s.y - this.scroll;
      s.o.y = y;
      // An image's origin is its middle line; nothing is left outside the card for the covers to miss.
      const h = s.o.displayHeight;
      const top = y - h * s.o.originY;
      s.o.setVisible(s.shown && top >= this.card_.y && top < listEnd && top + h > this.listTop);
    }
    if (model.lines.length === 0) this.quiet.y = this.listTop + this.summaryH + 6 - this.scroll;
    const { x, w } = this.card_;
    const inner = w - PAD * 2;
    let used = 0;
    for (let i = 0; i < model.lines.length; i++) {
      const top = this.listTop + this.summaryH + (this.rowY[i] as number) - this.scroll;
      const rh = this.rowH[i] as number;
      if (top + rh <= this.listTop || top >= listEnd) continue;
      const line = model.lines[i]!;
      g.fillStyle(COLORS.background, 1).fillRect(x + PAD, top + 2, inner, rh - 4);
      g.fillStyle(line.warn ? COLORS.accent : COLORS.holoDim, 1).fillRect(
        x + PAD,
        top + 2,
        3,
        rh - 4,
      );
      const s = this.slot(used++);
      s.time
        .setText(line.time)
        .setPosition(x + PAD + 10, top + ROW_PAD)
        .setVisible(true);
      s.after
        .setText(line.after)
        .setPosition(x + PAD + 10, top + ROW_PAD + 18)
        .setVisible(true);
      s.text
        .setText(line.text)
        .setColor(line.warn ? COLORS.amberCss : COLORS.text)
        .setWordWrapWidth(inner - this.timeColW - 4)
        .setPosition(x + PAD + this.timeColW + 4, top + ROW_PAD)
        .setVisible(true);
    }
    // A thin scroll thumb when the list is longer than its window.
    if (this.maxScroll() > 0 && this.listH > 0) {
      const th = Math.max(24, (this.listH * this.listH) / this.contentH);
      const ty = this.listTop + (this.scroll / this.maxScroll()) * (this.listH - th);
      g.fillStyle(0x8a96a0, 0.7).fillRect(x + w - 5, ty, 3, th);
    }
  }
}
