/**
 * The colony slot picker on the title screen: three slots, each "Colony N" with a summary and Continue, or
 * Empty with New colony; a delete per filled slot behind a confirm step. The summaries come from the server's
 * `list` (which never creates a colony); when it is unreachable the picker shows what this device's session
 * caches remember and says it is offline. All words come from string keys.
 */
import Phaser from 'phaser';
import { formatNumber, t } from '../../i18n';
import type { ColonySync } from '../../services/colonySync';
import { SLOT_COUNT } from '../../shared/colony';
import type { ResourceId, SlotSummary } from '../../shared/colony';
import { cachedSummary, clearSlotCache, getLastSlot, setLastSlot } from '../colony/colonySlots';
import { Button } from '../ui/Button';
import { DPR, viewSize } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textScale } from '../ui/theme';
import { isModal, mute } from '../access/model';

const DEPTH = 200;
const PAD = 14;
const RESOURCES: ResourceId[] = ['rations', 'alloys', 'data', 'cryo'];

interface Row {
  box: HoloRect;
  name: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  go: Button;
  del: Button;
  yes: Button;
  no: Button;
}

export interface SlotPickerOptions {
  scene: Phaser.Scene;
  sync: ColonySync;
  signIn: () => Promise<unknown>;
  /** Called with the chosen slot to start the colony. */
  onPlay: (slot: number) => void;
  /** Called after a slot was deleted or the picker closed, so the title can refresh its buttons. */
  onChange: () => void;
}

export class SlotPicker {
  private readonly scene: Phaser.Scene;
  private readonly o: SlotPickerOptions;
  private readonly all: Phaser.GameObjects.GameObject[] = [];
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly panel: HoloRect;
  private readonly heading: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  private readonly back: Button;
  private readonly more: Button;
  private readonly rows: Row[] = [];
  private slots: (SlotSummary | null)[] = [null, null, null];
  private serverMs = 0;
  private loading = false;
  private offline = false;
  private failed = false;
  private confirming: number | null = null;
  private isOpen = false;
  private token = 0;

  constructor(o: SlotPickerOptions) {
    this.o = o;
    const scene = (this.scene = o.scene);
    const text = (size: number, color: string, font = FONT_MONO) =>
      scene.add
        .text(0, 0, '', { fontFamily: font, fontSize: fontPx(size), color })
        .setResolution(DPR);
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x05070a, 0.8).setOrigin(0, 0);
    this.dim.setInteractive(); // swallow taps behind the panel
    isModal(mute(this.dim));
    this.panel = new HoloRect(scene, 'panel', true);
    this.heading = text(26, COLORS.text, FONT_DISPLAY).setFontStyle('bold').setOrigin(0.5, 0);
    this.heading.setLetterSpacing(2);
    this.note = text(13, COLORS.amberCss).setOrigin(0.5, 0);
    this.more = new Button(scene, 0, 0, {
      labelKey: 'ui.access.page_down',
      fontSize: 13,
      minWidth: 44,
      padX: 4,
      onClick: () => {
        const { h } = viewSize(this.scene);
        const tall = this.tallRows(Math.min(viewSize(this.scene).w - 20, 600) - PAD * 2);
        this.first = (this.first + this.pageFrom(tall, h - 200)) % SLOT_COUNT;
        this.render();
      },
    });
    this.back = new Button(scene, 0, 0, {
      labelKey: 'ui.slots.back',
      fontSize: 18,
      minWidth: 160,
      onClick: () => this.close(),
    });
    this.all.push(this.dim, this.panel, this.heading, this.note, this.back, this.more);
    for (let i = 0; i < SLOT_COUNT; i++) {
      const row: Row = {
        box: new HoloRect(scene, 'button'),
        name: text(20, COLORS.text, FONT_DISPLAY).setFontStyle('bold'),
        detail: text(13, COLORS.textDim),
        go: new Button(scene, 0, 0, {
          labelKey: 'ui.slots.continue',
          fontSize: 17,
          primary: true,
          minWidth: 120,
          onClick: () => this.play(i),
        }),
        del: new Button(scene, 0, 0, {
          labelKey: 'ui.slots.delete',
          fontSize: 15,
          onClick: () => this.ask(i),
        }),
        yes: new Button(scene, 0, 0, {
          labelKey: 'ui.slots.delete_yes',
          fontSize: 16,
          danger: true,
          onClick: () => void this.remove(i),
        }),
        no: new Button(scene, 0, 0, {
          labelKey: 'ui.slots.cancel',
          fontSize: 16,
          onClick: () => this.ask(null),
        }),
      };
      this.rows.push(row);
      this.all.push(row.box, row.name, row.detail, row.go, row.del, row.yes, row.no);
    }
    for (const g of this.all)
      (g as Phaser.GameObjects.Components.Depth & Phaser.GameObjects.GameObject).setDepth?.(DEPTH);
    this.setVisible(false);
  }

  get visible(): boolean {
    return this.isOpen;
  }

  open(): void {
    this.isOpen = true;
    this.confirming = null;
    this.setVisible(true);
    this.render();
    void this.load();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.token++;
    this.setVisible(false);
    this.o.onChange();
  }

  /** Locale change or window resize. */
  refresh(): void {
    if (this.isOpen) this.render();
  }

  destroy(): void {
    this.token++;
    for (const g of this.all) g.destroy();
  }

  private setVisible(v: boolean): void {
    for (const g of this.all)
      (g as Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown }).setVisible(v);
  }

  private play(slot: number): void {
    setLastSlot(slot);
    this.o.onPlay(slot);
  }

  private ask(slot: number | null): void {
    this.confirming = slot;
    this.failed = false;
    this.render();
  }

  private async load(): Promise<void> {
    const token = ++this.token;
    this.loading = true;
    this.failed = false;
    this.render();
    try {
      await this.o.signIn();
      const res = await this.o.sync.list();
      if (token !== this.token) return;
      this.slots = Array.from({ length: SLOT_COUNT }, (_, i) => res.slots[i] ?? null);
      this.serverMs = res.serverMs;
      this.offline = false;
      // A slot the server calls empty must not keep an old cache around (deleted on another device).
      this.slots.forEach((s, i) => {
        if (!s) clearSlotCache(i);
      });
    } catch (err) {
      if (token !== this.token) return;
      console.warn('[colony] could not list the colonies', err);
      this.slots = Array.from({ length: SLOT_COUNT }, (_, i) => cachedSummary(i));
      this.serverMs = Date.now();
      this.offline = true;
    }
    this.loading = false;
    this.render();
  }

  private async remove(slot: number): Promise<void> {
    try {
      await this.o.sync.remove(slot);
    } catch (err) {
      console.warn('[colony] could not delete the colony', err);
      this.failed = true;
      this.confirming = null;
      this.render();
      return;
    }
    clearSlotCache(slot);
    if (getLastSlot() === slot) setLastSlot(null);
    this.slots[slot] = null;
    this.confirming = null;
    this.render();
    this.o.onChange();
  }

  private ago(ms: number | null): string | null {
    if (ms === null) return null;
    const mins = Math.max(0, Math.floor((this.serverMs - ms) / 60_000));
    const time =
      mins < 1
        ? t('ui.slots.ago_now')
        : mins < 60
          ? t('ui.slots.ago_m', { m: mins })
          : mins < 1440
            ? t('ui.slots.ago_h', { h: Math.floor(mins / 60) })
            : t('ui.slots.ago_d', { d: Math.floor(mins / 1440) });
    return t('ui.slots.last_played', { time });
  }

  private describe(s: SlotSummary): string {
    const stock = RESOURCES.map(
      (r) => `${t(`resource.${r}.name`)} ${formatNumber(Math.floor(s.resources[r] ?? 0))}`,
    ).join(' · ');
    return [
      t('ui.slots.summary', { count: s.colonists, n: s.rooms }),
      stock,
      this.ago(s.lastPlayedMs),
    ]
      .filter(Boolean)
      .join('\n');
  }

  /** The first slot on the page. */
  private first = 0;

  private tallRows(rowW: number): number[] {
    return this.rows.map((row, i) => {
      const s = this.slots[i];
      row.name.setText(t('ui.slots.colony', { n: i + 1 }));
      row.detail
        .setWordWrapWidth(rowW - 28)
        .setLineSpacing(4)
        .setText(this.loading ? '' : s ? this.describe(s) : t('ui.slots.empty'));
      return 10 + row.name.height + 4 + row.detail.height + 8 + Math.max(44, row.go.height) + 8;
    });
  }

  /** How many rows fit from `first`, at least one. */
  private pageFrom(tall: number[], room: number): number {
    if (this.first >= SLOT_COUNT) this.first = 0;
    let used = 0;
    let n = 0;
    for (let i = this.first; i < SLOT_COUNT; i++) {
      used += tall[i]! + 10;
      if (n > 0 && used > room) break;
      n++;
    }
    return n;
  }

  private render(): void {
    if (!this.isOpen) return;
    const { w, h } = viewSize(this.scene);
    const pw = Math.min(w - 20, 600);
    const rowH = w < 480 ? 176 : 150;
    const large = textScale() > 1;
    // large text: the rows are as tall as their words, and as many show as fit, a page button bringing the rest
    const headH = large ? PAD + this.heading.height + 40 : PAD + 66;
    const tall = large ? this.tallRows(pw - PAD * 2) : [rowH, rowH, rowH];
    const footH = large ? this.back.height + PAD * 2 : 54 + PAD;
    const fits = large ? this.pageFrom(tall, h - headH - footH - 16) : SLOT_COUNT;
    const shown = (i: number): boolean => i >= this.first && i < this.first + fits;
    const rowsH = tall.reduce((sum, r, i) => (shown(i) ? sum + r + 10 : sum), 0);
    const ph = headH + rowsH + footH;
    const top = Math.max(8, (h - ph) / 2);
    const left = (w - pw) / 2;
    this.dim.setSize(w, h);
    this.panel.setPosition(left, top).setSize(pw, ph);
    this.heading.setText(t('ui.slots.title').toUpperCase()).setPosition(w / 2, top + PAD);
    const noteKey = this.failed
      ? 'ui.slots.delete_failed'
      : this.loading
        ? 'ui.slots.loading'
        : this.offline
          ? 'ui.slots.offline'
          : '';
    this.note
      .setText(noteKey ? t(noteKey) : '')
      .setColor(this.failed ? COLORS.dangerCss : this.offline ? COLORS.amberCss : COLORS.textDim)
      .setWordWrapWidth(pw - PAD * 2)
      .setAlign('center')
      .setPosition(w / 2, top + PAD + (large ? this.heading.height + 6 : 40));
    const rowW = pw - PAD * 2;
    let next = top + headH;
    this.rows.forEach((row, i) => {
      const s = this.slots[i];
      const y = large ? next : top + PAD + 68 + i * (tall[i]! + 10);
      const rowH = tall[i]!;
      if (shown(i)) next += rowH + 10;
      const x = left + PAD;
      const asking = this.confirming === i && !!s;
      row.box.setPosition(x, y).setSize(rowW, rowH);
      row.name.setText(t('ui.slots.colony', { n: i + 1 })).setPosition(x + 14, y + 10);
      row.detail
        .setWordWrapWidth(rowW - 28)
        .setLineSpacing(4)
        .setText(
          asking
            ? t('ui.slots.delete_confirm', { n: i + 1 })
            : this.loading
              ? ''
              : s
                ? this.describe(s)
                : t('ui.slots.empty'),
        )
        .setColor(asking ? COLORS.dangerCss : COLORS.textDim)
        .setPosition(x + 14, y + (large ? 14 + row.name.height : 38));
      const by = large ? y + rowH - row.go.height / 2 - 6 : y + rowH - 32;
      row.go
        .setLabel(s ? 'ui.slots.continue' : 'ui.slots.new')
        .setPosition(x + rowW - 14 - row.go.width / 2, by);
      row.del.setPosition(x + 14 + row.del.width / 2, by);
      row.yes.setPosition(x + rowW - 14 - row.yes.width / 2, by);
      row.no.setPosition(row.yes.x - row.yes.width / 2 - 10 - row.no.width / 2, by);
      row.del.refresh();
      row.yes.refresh();
      row.no.refresh();
      row.go.setVisible(!asking && !this.loading);
      row.del.setVisible(!asking && !!s && !this.loading);
      row.yes.setVisible(asking);
      row.no.setVisible(asking);
      if (!shown(i)) {
        for (const o of [row.box, row.name, row.detail, row.go, row.del, row.yes, row.no])
          o.setVisible(false);
      } else {
        row.box.setVisible(true);
        row.name.setVisible(true);
        row.detail.setVisible(true);
      }
    });
    this.back.refresh();
    this.back.setPosition(w / 2, top + ph - PAD - (large ? this.back.height / 2 : 24));
    this.more.setVisible(fits < SLOT_COUNT && this.isOpen);
    this.more.setPosition(left + pw - PAD - this.more.width / 2, this.back.y);
  }
}
