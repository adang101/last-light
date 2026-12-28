/**
 * The Squads tab: the roster of soldiers drawn from the colony's one population, a soldier sheet, and the enlist flow
 * (a picker of crew sorted by fit for a class, then a confirm sheet that names the ship job the colonist gives up).
 * The pure parts (roster rows, enlist plan, sheet models) live in sibling modules and are tested without Phaser; this
 * class only draws them and routes taps.
 */
import { gesture } from '../ui/pointer';
import { TapScroll } from '../ui/TapScroll';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { isCrew } from '../../shared/colony';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import type { ClassId } from '../../shared/types';
import { PRESET_SLOTS } from '../../data/soldiers/balance';
import { Button } from '../ui/Button';
import { DPR, pointerXY } from '../ui/display';
import {
  COLORS,
  FONT_DISPLAY,
  FONT_MONO,
  MIN_TAP,
  PALETTE,
  fontPx,
  textScale,
  textPx,
} from '../ui/theme';
import { DetailPanel, HUD_DEPTH, TAB_H } from '../colony/ColonyHud';
import { PickList } from '../colony/PickList';
import type { PickRow } from '../colony/PickList';
import type { SheetSubject } from '../store/model';
import type { PanelAction } from '../colony/interaction';
import { checkMinute } from '../eden/sheetModel';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { CLASS_ORDER, enlistCandidates } from './enlistPlan';
import { rosterModel, rosterWindow, rowIndexAt } from './rosterModel';
import type { RosterEntry, SoldierRow } from './rosterModel';
import { rowText } from './rosterText';
import type { Tone } from './rosterText';
import { enlistConfirmModel, soldierSheetModel } from './soldierSheet';
import { SoldierPickers } from '../soldiers/SoldierPickers';
import { presetLabel, slotsLine, squadsHeader } from '../soldiers/squadsModel';
import type { SquadsHeader } from '../soldiers/squadsModel';
import type { SoldierPage } from '../soldiers/soldierPages';
import { nextTimersMode, timersMode } from '../ground/groundModel';
import { groundWarOn } from '../../shared/ground/effects';
import { soldierKeys } from '../soldiers/art';
import { soldierPortraitKey } from '../pixel/icons';
import { ensurePixelTexture } from '../pixel/icons/textures';
import { LOADOUT_SLOTS } from '../soldiers/loadoutModel';
import type { Slot } from '../../shared/soldiers/gear';
import { mute, speaksSheet, spokenText, type SpokenSheet } from '../access/model';

const SHEET_FRAC = 0.42;
/** The class tree and the loadout are longer: their sheet takes more of the screen. */
const PAGE_SHEET_FRAC = 0.7;
const PAD = 12;
const ROW_H = 92;
const ROW_GAP = 6;
/** A roster row's height: with large text, a name, two lines of detail, two of status and the health bar. */
const rowH = (): number =>
  textScale() > 1 ? Math.ceil(textPx(20) * 1.3 + textPx(12) * 1.35 * 5) + 24 : ROW_H;
const LIST_MAX_W = 760;
const TAP_SLOP = 8;
/** Room the event line keeps at the bottom of the roster. */
export const EVENT_H = 40;
const DEPTH = HUD_DEPTH + 1;
/** Width the class mark and rank insignia take at a roster row's left edge. */
const ICON_COL = 52;
/** A soldier's pixel bust in a row: 64 x 72 (the portrait at 1x), and the text column beside it. */
const BUST_W = 64;
const BUST_H = 72;
const BUST_COL = BUST_W + 6;

/** What the Squads tab needs from the scene that hosts it. */
export interface SquadsHost {
  /** The speed-up buttons of a sheet's running timers (M4i); none with no store to show. */
  storeButtons?(subject: SheetSubject): PanelAction[];
  readonly state: ColonyState;
  nowMinute(): number;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  note(line: string): void;
  frame(): { w: number; h: number; top: number; bottom: number; wide: boolean };
  /** Go to a mission's sheet on the Map tab. */
  openMission(missionId: string): void;
}

const toneColor = (tone: Tone): string =>
  tone === 'ok'
    ? COLORS.goodCss
    : tone === 'warn'
      ? COLORS.amberCss
      : tone === 'bad'
        ? COLORS.dangerCss
        : COLORS.textDim;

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

/** What stands between the title and the roster, and scrolls with it on a short screen. */
type Header = Phaser.GameObjects.Text | Button;

interface RowSlot {
  name: Phaser.GameObjects.Text;
  tag: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  status: Phaser.GameObjects.Text;
  cls: Phaser.GameObjects.Image;
  rank: Phaser.GameObjects.Image;
}

type Flow =
  | { kind: 'none' }
  | { kind: 'soldier'; id: string }
  | { kind: 'confirm'; id: string; classId: ClassId };

export class SquadsView {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: Phaser.GameObjects.Rectangle;
  private readonly zone: Phaser.GameObjects.Rectangle;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly title: Phaser.GameObjects.Text;
  private readonly sub: Phaser.GameObjects.Text;
  private readonly reason: Phaser.GameObjects.Text;
  private readonly enlistBtn: Button;
  private readonly panel: DetailPanel;
  private readonly picker: PickList;
  private readonly pickers: SoldierPickers;
  private readonly slotsText: Phaser.GameObjects.Text;
  private readonly warnText: Phaser.GameObjects.Text;
  private readonly presetBtns: Button[] = [];
  private readonly armoryBtn: Button;
  /** The ground war's relaxed-timers setting: decision windows standard, doubled or off (Act II only). */
  private readonly timersBtn: Button;
  private header: SquadsHeader | null = null;
  private btnW = 80;
  private page: SoldierPage = 'record';
  private respecArmed = false;
  private readonly slots: RowSlot[] = [];
  private entries: RosterEntry[] = [];
  private flow: Flow = { kind: 'none' };
  private pickClass: ClassId = 'rifleman';
  private shownFlag = false;
  private scroll = 0;
  private press: { y: number; scroll: number; moved: boolean; row: number } | null = null;
  private list = { x: 0, y: 0, w: 0, h: 0 };
  /** The header's place in the list's content (short screens): `lead` px before the first row, and each item's own. */
  private lead = 0;
  /** Large text: the slots line, presets and timers stand after the rows. */
  private tailed = false;
  private tailH = 0;
  private headerItems: { o: Header; y: number; h: number }[] = [];
  private timersOn = false;
  private sheetSig = '';
  private sheetActions: SheetAction[] = [];
  private rowSig = '';
  private enlistEnabled = true;

  /** The screen rectangle the roster is shown in. */
  viewport = { x: 0, y: 0, w: 1, h: 1 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: SquadsHost,
  ) {
    this.bg = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(DEPTH - 2);
    this.zone = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setOrigin(0, 0)
      .setDepth(DEPTH - 1)
      .setInteractive();
    mute(this.zone);
    speaksSheet(this.zone, () => this.speech());
    this.gfx = scene.add.graphics().setDepth(DEPTH);
    this.title = makeText(scene, FONT_DISPLAY, 28, COLORS.text, true).setDepth(DEPTH + 1);
    this.sub = makeText(scene, FONT_MONO, 12, COLORS.textDim).setDepth(DEPTH + 1);
    this.reason = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(DEPTH + 1);
    this.enlistBtn = new Button(scene, 0, 0, {
      labelKey: 'ui.squads.action.enlist',
      fontSize: 15,
      minWidth: 96,
      primary: true,
      onClick: () => this.openEnlist(),
    }).setDepth(DEPTH + 2);
    this.slotsText = makeText(scene, FONT_MONO, 11, COLORS.textDim).setDepth(DEPTH + 1);
    this.warnText = makeText(scene, FONT_MONO, 11, COLORS.amberCss).setDepth(DEPTH + 1);
    for (let i = 0; i < PRESET_SLOTS; i++) {
      this.presetBtns.push(
        new Button(scene, 0, 0, {
          labelKey: 'ui.squads.preset_empty',
          vars: { n: i + 1 },
          fontSize: 12,
          width: 80,
          padX: 4,
          onClick: () => this.openPreset(i),
        }).setDepth(DEPTH + 2),
      );
    }
    this.armoryBtn = new Button(scene, 0, 0, {
      labelKey: 'ui.squads.action.armory',
      fontSize: 12,
      width: 80,
      padX: 4,
      onClick: () => this.openArmory(),
    }).setDepth(DEPTH + 2);
    this.timersBtn = new Button(scene, 0, 0, {
      labelKey: 'ui.ground.action.timers',
      vars: { mode: '' },
      fontSize: 12,
      padX: 8,
      onClick: () => {
        const err = this.host.dispatch({
          type: 'setRelaxedTimers',
          mode: nextTimersMode(timersMode(this.host.state)),
        });
        if (!err) this.refresh();
      },
    }).setDepth(DEPTH + 2);
    this.objects.push(
      this.bg,
      this.zone,
      this.gfx,
      this.title,
      this.sub,
      this.reason,
      this.enlistBtn,
      this.slotsText,
      this.warnText,
      ...this.presetBtns,
      this.armoryBtn,
      this.timersBtn,
    );
    this.panel = new DetailPanel(scene, () => this.closeSheet());
    this.picker = new PickList(scene);
    this.pickers = new SoldierPickers(
      scene,
      {
        get state() {
          return host.state;
        },
        nowMinute: () => host.nowMinute(),
        dispatch: (a) => host.dispatch(a),
      },
      () => this.pickPlace(),
      this.picker,
    );
    this.bindInput();
    this.setVisible(false);
  }

  // --- visibility ---------------------------------------------------------------------------------------
  get isShown(): boolean {
    return this.shownFlag;
  }

  get isPickerOpen(): boolean {
    return this.picker.isOpen;
  }

  private setVisible(v: boolean): void {
    this.shownFlag = v;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    if (v) this.zone.setInteractive();
    else this.zone.disableInteractive();
    for (const s of this.slots) {
      s.name.setVisible(false);
      s.tag.setVisible(false);
      s.detail.setVisible(false);
      s.status.setVisible(false);
      s.cls.setVisible(false);
      s.rank.setVisible(false);
    }
    if (!v) {
      this.panel.hide();
      this.pickers.close();
      this.sheetSig = '';
      this.flow = { kind: 'none' };
    } else {
      this.title.setText(t('ui.squads.title'));
    }
  }

  show(): void {
    this.setVisible(true);
    this.scroll = 0;
    this.rowSig = '';
    this.refresh();
    this.layout();
  }

  hide(): void {
    this.press = null;
    this.setVisible(false);
    this.tap?.hide();
  }

  // --- model --------------------------------------------------------------------------------------------
  private minute(): number {
    return checkMinute(this.host.state, this.host.nowMinute());
  }

  /** The colony changed or a second passed. */
  refresh(): void {
    if (!this.shownFlag) return;
    const model = rosterModel(this.host.state, this.minute());
    this.entries = model.entries;
    this.sub.setText(
      t('ui.squads.roster_line', { count: model.count, max: model.max, ready: model.ready }),
    );
    // the Enlist button says why it is off: a full roster, or nobody left aboard to draft
    const crew = this.host.state.colonists.some((c) => isCrew(this.host.state, c));
    const full = model.count >= model.max;
    this.enlistEnabled = crew && !full;
    this.enlistBtn.setEnabled(this.enlistEnabled);
    this.reason.setText(
      full ? t('colony.error.soldier_roster_full') : crew ? '' : t('ui.squads.reason.no_crew'),
    );
    this.refreshHeader();
    const sig = JSON.stringify(this.entries) + this.scroll;
    if (sig !== this.rowSig) {
      this.rowSig = sig;
      this.drawRows();
    }
    this.refreshSheet();
  }

  /** The slots line, the leader-rule warning and the three preset buttons. */
  private refreshHeader(): void {
    const h = squadsHeader(this.host.state, this.minute());
    this.header = h;
    this.slotsText.setText(slotsLine(h));
    const warn = h.rosterNoLeader
      ? t('ui.squads.warn_no_leader')
      : h.presets.some((p) => p.noLeader)
        ? t('ui.squads.warn_preset_leader', {
            n: (h.presets.find((p) => p.noLeader)?.slot ?? 0) + 1,
          })
        : '';
    this.warnText.setText(warn);
    h.presets.forEach((p, i) => {
      const l = presetLabel(p);
      this.presetBtns[i]?.setLabel(l.key, l.vars);
    });
    const ground = groundWarOn(this.host.state);
    this.timersOn = ground;
    this.timersBtn.setVisible(ground && this.shownFlag);
    if (ground)
      this.timersBtn.setLabel('ui.ground.action.timers', {
        mode: t(`ui.ground.timers.${timersMode(this.host.state)}`),
      });
    this.styleButtons();
    this.placeHeader();
  }

  /** Put the header where the scroll has it. What has gone up under the title is hidden, as a row is. */
  private placeHeader(): void {
    if (!this.shownFlag) return;
    const scrolls = this.lead > 0 || this.tailed;
    // after the rows (large text), the header's things hang from the last of them
    const base = this.tailed ? this.list.y + this.rowsH() : 0;
    for (const { o, y, h } of this.headerItems) {
      const at = scrolls ? base + y - this.scroll : y;
      o.y = at;
      // a button's place is its middle, a text's its top
      const top = o instanceof Button ? at - h / 2 : at;
      const inside =
        !scrolls || (top >= this.list.y - 0.5 && top + h <= this.list.y + this.list.h + 0.5);
      o.setVisible(inside && (o !== this.timersBtn || this.timersOn));
    }
  }

  /** The preset buttons' look (ready: amber, no leader: red) at the row's shared width. */
  private styleButtons(): void {
    this.presetBtns.forEach((b, i) => {
      const p = this.header?.presets[i];
      b.setStyle({
        primary: !!p && !p.empty && !p.noLeader,
        danger: !!p?.noLeader,
        width: this.btnW,
      });
    });
    this.armoryBtn.setStyle({ width: this.btnW });
  }

  // --- layout -------------------------------------------------------------------------------------------
  layout(): void {
    if (!this.shownFlag) return;
    const f = this.host.frame();
    const side = f.wide && this.panel.visible ? this.panel.rect.w : 0;
    const sheet = !f.wide && this.panel.visible ? this.panel.rect.h : 0;
    this.viewport = {
      x: 0,
      y: f.top,
      w: f.w - side,
      h: Math.max(60, f.h - f.top - f.bottom - sheet),
    };
    const vp = this.viewport;
    this.bg.setPosition(0, f.top).setSize(f.w, f.h - f.top - f.bottom);
    this.zone.setPosition(vp.x, vp.y).setSize(vp.w, vp.h);
    this.zone.input?.hitArea.setTo(0, 0, vp.w, vp.h);
    const listW = Math.min(LIST_MAX_W, vp.w - PAD * 2);
    const x = vp.x + (vp.w - listW) / 2;
    this.title.setPosition(x, vp.y + 8);
    this.sub.setPosition(x, vp.y + 8 + this.title.height + 1);
    this.enlistBtn.refresh();
    this.enlistBtn.setPosition(x + listW - this.enlistBtn.width / 2, vp.y + 8 + 24);
    this.reason.setWordWrapWidth(listW);
    const headH = 8 + this.title.height + 1 + this.sub.height + 6;
    this.reason.setPosition(x, vp.y + headH);
    const reasonH = this.reason.text ? this.reason.height + 4 : 0;
    let sy = vp.y + headH + reasonH + 2;
    this.slotsText.setWordWrapWidth(listW).setPosition(x, sy);
    sy += this.slotsText.height + 2;
    this.warnText.setWordWrapWidth(listW).setPosition(x, sy);
    if (this.warnText.text) sy += this.warnText.height + 2;
    const n = this.presetBtns.length + 1;
    const gap = 6;
    const bw = (listW - gap * (n - 1)) / n;
    this.btnW = bw;
    const btns = [...this.presetBtns, this.armoryBtn];
    this.styleButtons();
    const bh = Math.max(MIN_TAP, ...btns.map((b) => b.height));
    btns.forEach((b, i) => b.setPosition(x + bw / 2 + i * (bw + gap), sy + bh / 2));
    let top = sy + bh + 6;
    if (this.timersOn) {
      this.timersBtn.refresh();
      this.timersBtn.setPosition(x + this.timersBtn.width / 2, top + this.timersBtn.height / 2);
      top += this.timersBtn.height + 6;
    }
    // the bottom strip is the event line's: the roster never runs under it
    const fixedBottom = vp.y + headH + reasonH + 2;
    // large text on a phone: the roster comes first, so a soldier is on the first screen; the slots and presets follow
    this.tailed = !f.wide && textScale() > 1;
    this.tailH = this.tailed ? top - fixedBottom : 0;
    const win = this.tailed
      ? { y: fixedBottom, h: vp.y + vp.h - EVENT_H - fixedBottom, lead: 0 }
      : rosterWindow({
          fixedBottom,
          bottom: vp.y + vp.h - EVENT_H,
          headerH: top - fixedBottom,
          rowH: rowH(),
          gap: ROW_GAP,
        });
    this.list = { x, y: win.y, w: listW, h: win.h };
    this.lead = win.lead;
    // with more than fits, the foot of the list is the page button's
    if (this.contentH() > win.h) {
      this.list.h -= this.pager().room;
    }
    this.headerItems = [this.slotsText, this.warnText, ...btns, this.timersBtn].map((o) => ({
      o,
      y: this.tailed ? o.y - fixedBottom : o.y,
      h: o.height,
    }));
    this.clampScroll();
    this.rowSig = '';
    this.drawRows();
    this.picker.relayout();
  }

  private rowsH(): number {
    return this.entries.length * (rowH() + ROW_GAP);
  }

  private contentH(): number {
    return this.lead + this.rowsH() + this.tailH;
  }

  private clampScroll(): void {
    this.scroll = Math.min(this.maxScroll(), Math.max(0, this.scroll));
  }

  private maxScroll(): number {
    const over = this.contentH() - this.list.h;
    return over > 0 ? over : 0;
  }

  private tap: TapScroll | null = null;

  /**
   * What a tap moves: up to the first row that does not show whole, so none is stepped over. A header taller than the
   * window before it is gone through in parts.
   */
  private pageStep(): number {
    const pitch = rowH() + ROW_GAP;
    const end = this.scroll + this.list.h;
    const k = Math.max(0, Math.ceil((end - this.lead - rowH() + 0.5) / pitch));
    const to = this.lead + k * pitch - this.scroll;
    // past the last row the slots and presets are shorter than a row: part pages, so none is stepped over
    if (this.tailed && end > this.rowsH()) return this.list.h * 0.7;
    return to > this.list.h ? this.list.h * 0.7 : Math.max(1, to);
  }

  private pager(): TapScroll {
    return (this.tap ??= new TapScroll(this.scene, DEPTH + 3, (v) => {
      this.scroll = v;
      this.rowSig = '';
      this.refresh();
    }));
  }

  /** The tap path for the drag that scrolls the roster (M4h). */
  private placeTap(): void {
    const tap = this.pager();
    const shown = this.isShown && this.flow.kind === 'none';
    tap.place(shown ? this.list : null, this.scroll, this.maxScroll(), this.pageStep());
  }

  // --- drawing ------------------------------------------------------------------------------------------
  private slot(i: number): RowSlot {
    while (this.slots.length <= i) {
      this.slots.push({
        name: makeText(this.scene, FONT_DISPLAY, 20, COLORS.text, true).setDepth(DEPTH + 1),
        tag: makeText(this.scene, FONT_MONO, 11, COLORS.holoCss)
          .setOrigin(1, 0)
          .setDepth(DEPTH + 1),
        detail: makeText(this.scene, FONT_MONO, 11, COLORS.textDim).setDepth(DEPTH + 1),
        status: makeText(this.scene, FONT_MONO, 11, COLORS.text).setDepth(DEPTH + 1),
        cls: this.scene.add
          .image(0, 0, '__DEFAULT')
          .setOrigin(0, 0)
          .setDepth(DEPTH + 1)
          .setVisible(false),
        rank: this.scene.add
          .image(0, 0, '__DEFAULT')
          .setOrigin(0, 0)
          .setDepth(DEPTH + 1)
          .setVisible(false),
      });
    }
    return this.slots[i]!;
  }

  private drawRows(): void {
    const g = this.gfx;
    g.clear();
    for (const s of this.slots) {
      s.name.setVisible(false);
      s.tag.setVisible(false);
      s.detail.setVisible(false);
      s.status.setVisible(false);
      s.cls.setVisible(false);
      s.rank.setVisible(false);
    }
    if (!this.shownFlag) return;
    const { x, y, w, h } = this.list;
    let used = 0;
    this.placeHeader();
    this.entries.forEach((entry, i) => {
      const ry = y + this.lead + i * (rowH() + ROW_GAP) - this.scroll;
      if (ry + rowH() > y + h + 0.5 || ry < y - 0.5) return; // rows are drawn whole, never half under the header
      const pressed = this.press?.row === i && !this.press.moved;
      const selected =
        entry.kind === 'soldier' &&
        this.flow.kind !== 'none' &&
        'id' in this.flow &&
        this.flow.id === entry.id;
      const s = this.slot(used++);
      if (entry.kind === 'empty') {
        g.fillStyle(COLORS.panel, 0.45).fillRect(x, ry, w, rowH());
        g.lineStyle(1, 0x8a96a0, 0.3).strokeRect(x + 0.5, ry + 0.5, w - 1, rowH() - 1);
        s.name
          .setText(t('ui.squads.empty_slot'))
          .setColor(COLORS.textDim)
          .setPosition(x + 12, ry + 10);
        s.name.setVisible(true);
        s.detail
          .setText(gesture('ui.squads.empty_hint'))
          .setWordWrapWidth(w - 24)
          .setPosition(x + 12, ry + 38)
          .setVisible(true);
        return;
      }
      const text = rowText(entry);
      g.fillStyle(pressed || selected ? COLORS.panelActive : COLORS.panel, 1).fillRect(
        x,
        ry,
        w,
        rowH(),
      );
      g.lineStyle(
        selected ? 2 : 1,
        selected ? COLORS.holo : 0x8a96a0,
        selected ? 0.9 : 0.35,
      ).strokeRect(x + 0.5, ry + 0.5, w - 1, rowH() - 1);
      // the soldier's pixel bust (in the class kit) stands at the left edge with the rank insignia on its corner,
      // the text beside them; the class mark stands in when there is no bust
      const bustKey = soldierPortraitKey(entry.id, entry.classId);
      const clsKey = soldierKeys.classMark(entry.classId);
      const rankKey = soldierKeys.rank(entry.rank);
      const bust = ensurePixelTexture(this.scene, bustKey, BUST_W, DPR);
      const hasArt = bust || this.scene.textures.exists(clsKey);
      const ix = hasArt ? (bust ? BUST_COL : ICON_COL) : 0;
      if (bust) {
        s.cls
          .setTexture(bustKey)
          .setDisplaySize(BUST_W, BUST_H)
          .setPosition(x + 6, ry + 6)
          .setVisible(true);
        if (this.scene.textures.exists(rankKey))
          s.rank
            .setTexture(rankKey)
            .setDisplaySize(16, 16)
            .setPosition(x + 6 + BUST_W - 17, ry + 6 + BUST_H - 17)
            .setVisible(true);
      } else if (hasArt) {
        s.cls
          .setTexture(clsKey)
          .setDisplaySize(32, 32)
          .setPosition(x + 10, ry + 8)
          .setVisible(true);
        if (this.scene.textures.exists(rankKey))
          s.rank
            .setTexture(rankKey)
            .setDisplaySize(32, 32)
            .setPosition(x + 10, ry + 48)
            .setVisible(true);
      }
      s.name
        .setText(text.name)
        .setColor(COLORS.text)
        .setPosition(x + 12 + ix, ry + 6)
        .setVisible(true);
      const large = textScale() > 1;
      s.tag
        .setText(text.tag)
        .setPosition(x + w - 12, ry + 10)
        .setVisible(true);
      // large text: the tag takes its own line under the name, so neither is cut
      if (large) s.tag.setOrigin(0, 0).setPosition(x + 12 + ix, ry + 6 + s.name.height);
      else s.tag.setOrigin(1, 0);
      // a long tag (the Cinder badge) must not run into a long name: the name shrinks, then gives way
      const room = x + w - 12 - (large ? 0 : s.tag.width + 8) - s.name.x;
      s.name.setFontSize(textPx(20));
      if (s.name.width > room) s.name.setFontSize(textPx(15));
      if (s.name.width > room) s.name.setCrop(0, 0, Math.max(20, room) * DPR, 40);
      else s.name.setCrop();
      s.detail
        .setText(text.detail)
        .setWordWrapWidth(w - 24 - ix)
        .setPosition(x + 12 + ix, large ? s.tag.y + s.tag.height : ry + 31)
        .setVisible(true);
      s.status
        .setText(text.status)
        .setColor(toneColor(text.tone))
        .setWordWrapWidth(w - 24 - ix)
        .setPosition(x + 12 + ix, ry + 48)
        .setVisible(true);
      s.name.setMaxLines(1);
      s.detail.setMaxLines(textScale() > 1 ? 2 : 1);
      if (textScale() > 1) s.status.setY(s.detail.y + s.detail.height);
      s.status.setMaxLines(2);
      // the HP bar along the bottom: green when ready, amber when wounded, blue while out
      const frac = Math.max(0, Math.min(1, entry.hp / entry.maxHp));
      const colour =
        entry.status === 'ready'
          ? PALETTE.hpGood
          : entry.status === 'wounded'
            ? PALETTE.hpMid
            : PALETTE.squad;
      g.fillStyle(0x05080d, 1).fillRect(x + 12, ry + rowH() - 10, w - 24, 4);
      g.fillStyle(colour, 1).fillRect(x + 12, ry + rowH() - 10, (w - 24) * frac, 4);
    });
    this.placeTap();
    if (this.contentH() > h) {
      // a thin scroll cue on the right edge
      const frac = h / this.contentH();
      const top = y + (this.scroll / this.contentH()) * h;
      g.fillStyle(COLORS.holo, 0.5).fillRect(x + w + 3, top, 3, h * frac);
    }
  }

  // --- selection and sheets -----------------------------------------------------------------------------
  /** The roster ids in order (dev hook and tests). */
  rowIds(): string[] {
    return this.entries.map((e) => (e.kind === 'soldier' ? e.id : `empty:${e.index}`));
  }

  selectSoldier(id: string | null): void {
    if (this.flow.kind === 'none' || !('id' in this.flow) || this.flow.id !== id)
      this.setPage('record');
    this.flow = id ? { kind: 'soldier', id } : { kind: 'none' };
    this.sheetSig = '';
    this.panel.resetScroll();
    this.rowSig = '';
    this.refresh();
    this.layout();
  }

  private setPage(page: SoldierPage): void {
    this.page = page;
    this.respecArmed = false;
    this.panel.resetScroll();
  }

  private closeSheet(): void {
    this.setPage('record');
    this.flow = { kind: 'none' };
    this.sheetSig = '';
    this.panel.hide();
    this.rowSig = '';
    this.layout();
    this.refresh();
  }

  private sheetModel(): SheetModel | null {
    const f = this.flow;
    const minute = this.minute();
    if (f.kind === 'soldier')
      return soldierSheetModel(this.host.state, f.id, minute, {
        page: this.page,
        respecArmed: this.respecArmed,
      });
    if (f.kind === 'confirm') return enlistConfirmModel(this.host.state, f.id, f.classId, minute);
    return null;
  }

  /** A key for what the sheet is about ("" when none): changes when another soldier is chosen. */
  flowKey(): string {
    const f = this.flow;
    return f.kind === 'none' ? '' : `${f.kind}:${f.id}`;
  }

  /** The screen box of the open sheet, or null (the mission toast keeps clear of it). */
  sheetBox(): { x: number; y: number; w: number; h: number } | null {
    return this.shownFlag && this.panel.visible ? { ...this.panel.rect } : null;
  }

  /** The sheet's model (dev hook and tests). */
  sheet(): SheetModel | null {
    return this.sheetModel();
  }

  private refreshSheet(): void {
    if (!this.shownFlag) return;
    const model = this.sheetModel();
    if (!model) {
      if (this.flow.kind !== 'none') this.flow = { kind: 'none' }; // the soldier left the roster
      if (this.panel.visible) {
        this.panel.hide();
        this.layout();
      }
      this.sheetActions = [];
      this.sheetSig = '';
      return;
    }
    const f = this.host.frame();
    const timers =
      this.flow.kind === 'soldier'
        ? (this.host.storeButtons?.({ kind: 'colonist', colonistId: this.flow.id }) ?? [])
        : [];
    const sig = JSON.stringify([
      model.rows,
      timers.map((a) => a.id),
      model.actions.map((a) => ({ ...a, command: 0 })),
      f.w,
      f.h,
      f.wide,
    ]);
    this.sheetActions = model.actions;
    if (sig === this.sheetSig && this.panel.visible) return;
    this.sheetSig = sig;
    this.panel.setActions([...model.actions.map((a) => this.toPanelAction(a)), ...timers], false);
    this.panel.show(model.rows, {
      mode: f.wide ? 'side' : 'sheet',
      screenW: f.w,
      screenH: f.h,
      top: f.top,
      bottom: TAB_H,
      sheetFrac:
        this.flow.kind === 'soldier' && this.page !== 'record' ? PAGE_SHEET_FRAC : SHEET_FRAC,
      actionsFirst: true,
    });
    this.layout();
  }

  private toPanelAction(a: SheetAction): PanelAction {
    return {
      id: a.id,
      labelKey: a.labelKey,
      vars: a.vars,
      enabled: a.enabled,
      reasonKey: a.reasonKey,
      primary: a.primary,
      danger: a.danger,
      onClick: () => this.run(a),
    };
  }

  /** Run a sheet action as its button would (dev hook). */
  tapAction(id: string): boolean {
    const a = this.sheetActions.find((x) => x.id === id);
    if (!a || !a.enabled) return false;
    this.run(a);
    return true;
  }

  actionIds(): { id: string; enabled: boolean; reasonKey?: string }[] {
    return this.sheetActions.map((a) => ({ id: a.id, enabled: a.enabled, reasonKey: a.reasonKey }));
  }

  private run(a: SheetAction): void {
    const c = a.command;
    if (c.kind === 'mission') {
      this.host.openMission(c.missionId);
      return;
    }
    if (c.kind === 'ui' && c.id === 'soldier_page') {
      this.setPage((c.arg as SoldierPage | undefined) ?? 'record');
      this.sheetSig = '';
      this.refresh();
      return;
    }
    if (c.kind === 'ui' && c.id === 'respec_arm') {
      this.respecArmed = true;
      this.sheetSig = '';
      this.refresh();
      return;
    }
    if (c.kind === 'ui' && c.id === 'equip' && this.flow.kind === 'soldier') {
      const slot = c.arg as Slot | undefined;
      if (slot && LOADOUT_SLOTS.includes(slot)) this.pickers.openEquip(this.flow.id, slot);
      this.layout();
      return;
    }
    if (c.kind === 'ui' && c.id === 'enlist_back') {
      this.flow = { kind: 'none' };
      this.sheetSig = '';
      this.openEnlist(this.pickClass);
      return;
    }
    if (c.kind !== 'dispatch') return;
    const action = c.action;
    const err = this.host.dispatch(action);
    this.respecArmed = false;
    if (err) {
      this.sheetSig = '';
      this.refresh();
      return;
    }
    if (action.type === 'pickAbility') this.host.note(t('ui.soldier.pick.done'));
    else if (action.type === 'respec') this.host.note(t('ui.soldier.respec_done'));
    if (action.type === 'enlist') {
      this.host.note(t('ui.squads.enlisted', { name: this.nameOf(action.colonistId) }));
      this.selectSoldier(action.colonistId);
    } else if (action.type === 'standDown') {
      this.host.note(t('ui.squads.stood_down', { name: this.nameOf(action.colonistId) }));
      this.selectSoldier(null);
    }
  }

  private nameOf(id: string): string {
    const c = this.host.state.colonists.find((x) => x.id === id);
    return c ? `${t(c.givenKey)} ${t(c.familyKey)}` : '?';
  }

  // --- enlist -------------------------------------------------------------------------------------------
  private pickPlace() {
    const f = this.host.frame();
    return { w: f.w, h: f.h, top: f.top, bottom: f.bottom, wide: f.wide };
  }

  /** A preset's member picker. */
  openPreset(slot: number): void {
    this.flow = { kind: 'none' };
    this.sheetSig = '';
    this.panel.hide();
    this.pickers.openPreset(slot);
    this.layout();
  }

  /** The armory's stock. */
  openArmory(): void {
    this.flow = { kind: 'none' };
    this.sheetSig = '';
    this.panel.hide();
    this.pickers.openArmory();
    this.layout();
  }

  /** The picker of crew, sorted by fit for the class on the active tab. */
  openEnlist(classId: ClassId = this.pickClass, notice?: string): void {
    this.pickers.close();
    this.pickClass = classId;
    this.flow = { kind: 'none' };
    this.sheetSig = '';
    this.panel.hide();
    const rows = this.enlistRows(classId);
    this.picker.open(
      {
        title: t('ui.squads.enlist.title'),
        rows,
        tabs: CLASS_ORDER.map((id) => ({ id, labelKey: `ui.squads.class_short.${id}` })),
        activeTab: classId,
        onTab: (id) => this.openEnlist(id as ClassId),
        emptyText: t('ui.squads.reason.no_crew'),
      },
      this.pickPlace(),
    );
    this.picker.setNotice(notice ?? t('ui.squads.enlist.notice'));
    this.layout();
  }

  private enlistRows(classId: ClassId): PickRow[] {
    return enlistCandidates(this.host.state, classId, this.minute()).map((c): PickRow => ({
      id: c.id,
      label: c.name,
      detail: c.enabled
        ? t('ui.squads.enlist.detail', { skills: c.skills, job: c.job })
        : t(c.reasonKey ?? 'ui.squads.reason.no_crew'),
      tag: c.veteran
        ? t('ui.squads.enlist.veteran', { rank: t(`rank.${c.veteran.rank}.name`) })
        : t('ui.squads.enlist.fit', { fit: c.fit }),
      dim: !c.enabled,
      keepOpen: !c.enabled,
      onPick: () => {
        if (!c.enabled) {
          this.picker.setNotice(t(c.reasonKey ?? 'ui.squads.reason.no_crew'));
          return;
        }
        this.flow = { kind: 'confirm', id: c.id, classId: this.pickClass };
        this.sheetSig = '';
        this.panel.resetScroll();
        this.refresh();
        this.layout();
      },
    }));
  }

  /** Rows of the open picker (dev hook and tests). */
  pickerLabels(): string[] | null {
    return this.picker.isOpen ? this.picker.labels() : null;
  }

  pickRow(i: number): boolean {
    return this.picker.pick(i);
  }

  // --- input --------------------------------------------------------------------------------------------
  /** The roster as a screen reader has it: every soldier, in view or not. */
  private speech(): SpokenSheet {
    return {
      heading: t('ui.colony.tab.squads'),
      rows: [],
      actions: this.entries.map((e, i) => {
        let label = t('ui.squads.empty_slot');
        if (e.kind === 'soldier') {
          const r = rowText(e);
          label = spokenText([r.name, r.tag, r.detail, r.status].filter(Boolean).join(', '));
        }
        return {
          id: e.kind === 'soldier' ? e.id : `empty:${i}`,
          label,
          enabled: true,
          press: () => this.tapRow(i),
          rect: () => {
            const top = this.list.y + this.lead + i * (rowH() + ROW_GAP) - this.scroll;
            const inside =
              top >= this.list.y - 0.5 && top + rowH() <= this.list.y + this.list.h + 0.5;
            return inside ? { x: this.list.x, y: top, w: this.list.w, h: rowH() } : null;
          },
        };
      }),
      owns: this.slots.flatMap((s) => [s.name, s.tag, s.detail, s.status]),
    };
  }

  /** The roster row under a screen point; -1 off the list (the title, the header and the margins hold none). */
  private rowAt(sx: number, sy: number): number {
    const rows = this.scroll - this.lead;
    return rowIndexAt(this.list, rows, this.entries.length, rowH(), ROW_GAP, sx, sy);
  }

  private insidePanel(x: number, y: number): boolean {
    if (!this.panel.visible) return false;
    const r = this.panel.rect;
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  private bindInput(): void {
    this.zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.shownFlag || this.picker.isOpen) return;
      const pos = pointerXY(p);
      if (this.insidePanel(pos.x, pos.y)) return;
      this.press = { y: pos.y, scroll: this.scroll, moved: false, row: this.rowAt(pos.x, pos.y) };
      this.rowSig = '';
      this.drawRows();
    });
    this.scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const pr = this.press;
      if (!pr || !this.shownFlag || !p.isDown) return;
      const dy = pointerXY(p).y - pr.y;
      if (!pr.moved && Math.abs(dy) > TAP_SLOP) pr.moved = true;
      if (pr.moved) {
        this.scroll = pr.scroll - dy;
        this.clampScroll();
        this.drawRows();
      }
    });
    this.scene.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const pr = this.press;
      if (!pr) return;
      this.press = null;
      if (!this.shownFlag) return;
      if (pr.moved) {
        this.rowSig = '';
        this.drawRows();
        return;
      }
      const pos = pointerXY(p);
      const i = this.rowAt(pos.x, pos.y);
      if (i >= 0 && i === pr.row) this.tapRow(i);
      else {
        this.rowSig = '';
        this.drawRows();
      }
    });
    this.scene.input.on(
      'wheel',
      (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
        if (!this.shownFlag || this.picker.isOpen) return;
        const at = pointerXY(this.scene.input.activePointer);
        if (this.insidePanel(at.x, at.y)) return; // the open sheet scrolls itself
        this.scroll += dy;
        this.clampScroll();
        this.rowSig = '';
        this.drawRows();
      },
    );
  }

  /** A tap on roster row `i`: a soldier opens their sheet, an empty slot opens the enlist picker. */
  tapRow(i: number): void {
    const e = this.entries[i];
    if (!e) return;
    if (e.kind === 'empty') this.openEnlist();
    else this.selectSoldier(e.id);
  }

  /** The soldier row for an id (dev hook and tests). */
  soldier(id: string): SoldierRow | undefined {
    return this.entries.find((e): e is SoldierRow => e.kind === 'soldier' && e.id === id);
  }

  /** Close what is on top, one layer at a time. Returns false when nothing was open. */
  escape(): boolean {
    if (this.picker.isOpen) {
      this.pickers.close();
      return true;
    }
    if (this.flow.kind !== 'none') {
      this.closeSheet();
      return true;
    }
    return false;
  }

  refreshText(): void {
    this.title.setText(t('ui.squads.title'));
    this.enlistBtn.refresh();
    this.picker.refreshText();
    this.sheetSig = '';
    this.rowSig = '';
    this.refresh();
  }

  debug() {
    return {
      viewport: this.viewport,
      list: this.list,
      sheetRect: { ...this.panel.rect },
      enlistEnabled: this.enlistEnabled,
      page: this.page,
      header: this.header,
      presetButtons: this.presetBtns.map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height })),
      armoryButton: {
        x: this.armoryBtn.x,
        y: this.armoryBtn.y,
        w: this.armoryBtn.width,
        h: this.armoryBtn.height,
      },
      flow: this.flow,
      rows: this.rowIds(),
    };
  }
}
