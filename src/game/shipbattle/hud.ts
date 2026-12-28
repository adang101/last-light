/**
 * The controls and readouts over the battle, in screen px: hulls and the drive, the clock, the weapons, Power, the
 * orders for what is selected, the enemy's weapons, and the words over the fight. It is told what to show each frame
 * and reports what was pressed; it knows no rules. Words are set only when they change.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { isModal, mute, speaks } from '../access/model';
import type { Rect } from '../colony/layout';
import { wave } from '../motion';
import { Button } from '../ui/Button';
import { fitText } from '../ui/fit';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, fontPx, textScale } from '../ui/theme';
import { shipbattleKeys } from '../pixel/shipbattle';
import type { BattleIconId } from '../pixel/icons/battleIcons';
import { ensureBattleTexture } from './battleArt';
import type { BattleLayout } from './layout';

export interface HudWeapon {
  id: string;
  number: number;
  name: string;
  short: string;
  icon: BattleIconId;
  charge: number;
  /** The line under the name: the target, or why it does not fire. */
  state: string;
  tone: 'ready' | 'idle' | 'bad' | 'plain';
  selected: boolean;
}

export interface HudPower {
  id: string;
  name: string;
  icon: BattleIconId;
  pips: number;
  max: number;
}

export interface HudEnemyWeapon {
  title: string;
  detail: string;
  charge: number | null;
  urgent: boolean;
}

export interface HudBar {
  name: string;
  value: string;
  share: number;
  note: string;
  /** What the note says where the whole of it would run into the next column. */
  brief?: string | undefined;
  /** It has just got better or worse. */
  trend?: 'faster' | 'slower' | null;
}

export interface HudButton {
  key: string;
  labelKey: string;
  vars?: Record<string, string | number>;
  enabled?: boolean;
  primary?: boolean;
  danger?: boolean;
  hot?: string;
}

export interface HudModel {
  ember: HudBar;
  enemy: HudBar;
  drive: HudBar | null;
  paused: boolean;
  speed: number;
  auto: boolean;
  weapons: HudWeapon[];
  power: HudPower[];
  powerFree: number;
  /** The systems a free pip would help: they pulse. */
  powerTakers: string[];
  enemyWeapons: HudEnemyWeapon[];
  /** What is selected, and what can be ordered of it. */
  prompt: string;
  actions: HudButton[];
}

export interface HudHandlers {
  press(key: string): void;
  weapon(id: string): void;
  pips(system: string, pips: number): void;
  /** A tap on a system's own picture: one pip more, or back to none. */
  system(system: string): void;
}

interface Slot {
  zone: Phaser.GameObjects.Zone;
  box: Rect;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  state: Phaser.GameObjects.Text;
  num: Phaser.GameObjects.Text;
}

interface Column {
  zone: Phaser.GameObjects.Zone;
  box: Rect;
  icon: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  pipBase: number;
  pipH: number;
  iconH: number;
}

const DEPTH_CARD = 40;
const HEX = { ready: '#9ff0b0', idle: '#ffd9a0', bad: '#ff9a8a', plain: '#c9d4e4' } as const;

export class Hud {
  readonly layer: Phaser.GameObjects.Container;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly slots: Slot[] = [];
  private readonly columns: Column[] = [];
  private readonly buttons = new Map<string, Button>();
  private readonly texts = new Map<string, Phaser.GameObjects.Text>();
  private actionSig = '';
  private actionKeys: string[] = [];
  private actionBack: Phaser.GameObjects.Zone;
  private model: HudModel | null = null;
  private dragging: Column | null = null;
  private toastFor = 0;
  private card: Phaser.GameObjects.Container | null = null;
  /** Controls by teaching target, for the highlight. */
  private readonly spots = new Map<string, () => Rect | null>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly lay: BattleLayout,
    private readonly on: HudHandlers,
    weapons: readonly { id: string }[],
    systems: readonly string[],
  ) {
    this.layer = scene.add.container(0, 0);
    this.g = scene.add.graphics();
    const s = lay;
    // the panels swallow presses, so nothing behind them answers
    for (const r of [s.top, s.weapons, s.power]) this.swallow(r);
    this.layer.add(this.g);
    this.glow = scene.add.graphics();
    this.actionBack = scene.add.zone(0, 0, 10, 10).setOrigin(0, 0);
    this.actionBack.setInteractive();
    mute(this.actionBack);
    this.actionBack.disableInteractive();
    this.layer.add(this.actionBack);
    this.makeTop();
    this.makeWeapons(weapons);
    this.makePower(systems);
    // the pulse lies over the pips
    this.layer.add(this.glow);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.events.once('shutdown', () => {
      scene.input.off('pointermove', this.onMove, this);
      scene.input.off('pointerup', this.onUp, this);
    });
  }

  private swallow(r: Rect): void {
    const zone = this.scene.add.zone(r.x, r.y, r.w, r.h).setOrigin(0, 0).setInteractive();
    this.layer.add(mute(zone));
  }

  private words(
    id: string,
    size: number,
    color = '#e6e8ea',
    opts: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    let o = this.texts.get(id);
    if (!o) {
      o = this.scene.add
        .text(0, 0, '', {
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(size),
          fontStyle: 'bold',
          color,
          ...opts,
        })
        .setResolution(DPR);
      this.texts.set(id, o);
      this.layer.add(o);
    }
    return o;
  }

  private put(o: Phaser.GameObjects.Text, words: string): Phaser.GameObjects.Text {
    if (o.text !== words) o.setText(words);
    o.setVisible(words !== '');
    return o;
  }

  private button(key: string, size = 16, opts: Partial<HudButton> = {}): Button {
    let b = this.buttons.get(key);
    if (!b) {
      b = new Button(this.scene, 0, 0, {
        labelKey: opts.labelKey ?? 'ui.colony.close',
        fontSize: size,
        padX: 10,
        onClick: () => this.on.press(key),
      });
      this.buttons.set(key, b);
      this.layer.add(b);
      this.spots.set(key, () => this.rectOf(key));
    }
    return b;
  }

  private rectOf(key: string): Rect | null {
    const b = this.buttons.get(key);
    return b && b.visible
      ? { x: b.x - b.width / 2, y: b.y - b.height / 2, w: b.width, h: b.height }
      : null;
  }

  /** Where a control stands, for the teaching highlight. */
  spot(target: string): Rect | null {
    return this.spots.get(target)?.() ?? null;
  }

  private makeTop(): void {
    const { top, kind } = this.lay;
    const wide = kind !== 'portrait';
    const s = Math.min(textScale(), 1.4);
    const order = ['pause', 'speed', 'auto', 'menu'] as const;
    for (const key of order) this.button(key, kind === 'desktop' ? 18 : 14);
    const by = wide ? top.y + top.h / 2 : top.y + top.h - 22 * s - 2;
    this.button('menu').setLabel('shipbattle.ui.menu').setMinWidth(44);
    let x = top.x + top.w - 4;
    for (const key of [...order].reverse()) {
      const b = this.button(key);
      if (key === 'pause')
        b.setLabel('shipbattle.ui.go').setMinWidth(kind === 'desktop' ? 110 : 80);
      if (key === 'speed') b.setLabel('shipbattle.ui.speed', { speed: 1 });
      if (key === 'auto') b.setLabel('shipbattle.ui.auto_off');
      b.setPosition(x - b.width / 2, by);
      x -= b.width + 4;
    }
    this.spots.set('pause', () => this.rectOf('pause'));
  }

  private makeWeapons(weapons: readonly { id: string }[]): void {
    const { weapons: area, kind } = this.lay;
    const n = weapons.length;
    weapons.forEach((w, i) => {
      const box = {
        x: area.x + (area.w / n) * i + 2,
        y: area.y + 2,
        w: area.w / n - 4,
        h: area.h - 4,
      };
      const zone = this.scene.add
        .zone(box.x, box.y, box.w, box.h)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (!(p.button > 0) && !this.dragging) this.on.weapon(w.id);
      });
      this.layer.add(zone);
      const icon = this.scene.add.image(0, 0, '__DEFAULT');
      this.layer.add(icon);
      const small = kind !== 'desktop';
      const name = this.words(`w.name.${w.id}`, small ? 11 : 17);
      const state = this.words(`w.state.${w.id}`, small ? 10 : 14);
      const num = this.words(`w.num.${w.id}`, small ? 11 : 16, '#93a0aa');
      const slot = { zone, box, icon, name, state, num };
      this.slots.push(slot);
      this.spots.set(`weapon:${w.id}`, () => box);
      speaks(zone, () => {
        const m = this.model?.weapons[i];
        if (!m) return null;
        return {
          id: zone,
          label: t('shipbattle.ui.weapon_spoken', {
            name: m.name,
            percent: Math.round(m.charge * 100),
            state: m.state,
          }),
          enabled: true,
          press: () => this.on.weapon(w.id),
          rect: () => box,
        };
      });
    });
  }

  private makePower(systems: readonly string[]): void {
    const { power: area, kind } = this.lay;
    const n = systems.length;
    const s = Math.min(textScale(), 1.4);
    // a line over the pips for the free count
    const header = kind === 'desktop' ? 24 * s : 14 * s;
    systems.forEach((id, i) => {
      const w = area.w / n;
      const box = { x: area.x + w * i, y: area.y + header, w, h: area.h - header };
      const zone = this.scene.add
        .zone(box.x, box.y, box.w, box.h)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      this.layer.add(zone);
      const icon = this.scene.add.image(0, 0, '__DEFAULT');
      this.layer.add(icon);
      const name = this.words(`p.name.${id}`, kind === 'desktop' ? 13 : 11, '#c9d4e4');
      const labelH = 14 * s;
      const col: Column = {
        zone,
        box,
        icon,
        name,
        pipBase: box.y + box.h - labelH - 4,
        pipH: (box.h - labelH - 8) / 4,
        iconH: box.h,
      };
      this.columns.push(col);
      this.spots.set(`power:${id}`, () => box);
      zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.button > 0) return;
        this.dragging = col;
      });
      speaks(zone, () => {
        const m = this.model?.power[i];
        if (!m) return null;
        return {
          id: zone,
          label: t('shipbattle.ui.power_spoken', { name: m.name, pips: m.pips, max: m.max }),
          enabled: true,
          press: () => this.on.system(id),
          rect: () => box,
        };
      });
    });
  }

  /** Which pip of a column a point is at, or null on its picture. */
  private pipAt(col: Column, x: number, y: number): number | null {
    if (x < col.box.x + col.box.w * 0.52) return null;
    return Math.max(0, Math.ceil((col.pipBase - y) / col.pipH));
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const col = this.dragging;
    if (!col || !p.isDown) return;
    const i = this.columns.indexOf(col);
    const m = this.model?.power[i];
    if (!m) return;
    const y = p.y / DPR;
    // only a real drag: up or down off the place it was pressed
    if (Math.abs(y - p.downY / DPR) < 8) return;
    const level = Math.max(0, Math.min(m.max, Math.ceil((col.pipBase - y) / col.pipH)));
    if (level !== m.pips) this.on.pips(m.id, level);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const col = this.dragging;
    this.dragging = null;
    if (!col) return;
    const i = this.columns.indexOf(col);
    const m = this.model?.power[i];
    if (!m) return;
    const x = p.x / DPR;
    const y = p.y / DPR;
    if (Math.abs(y - p.downY / DPR) >= 8) return;
    const pip = this.pipAt(col, x, y);
    if (pip === null || pip > m.max) this.on.system(m.id);
    else this.on.pips(m.id, pip === m.pips ? pip - 1 : pip);
  }

  private icon(img: Phaser.GameObjects.Image, id: BattleIconId, scale: number): void {
    const key = shipbattleKeys.icon(id, 24);
    if (img.texture.key !== key && ensureBattleTexture(this.scene, key)) img.setTexture(key);
    img.setScale(scale);
  }

  private bar(x: number, y: number, w: number, h: number, share: number, color: number): void {
    const g = this.g;
    g.fillStyle(0x222c42, 1).fillRect(x, y, w, h);
    if (share > 0) g.fillStyle(color, 1).fillRect(x, y, Math.max(1, w * share), h);
  }

  private panel(r: Rect, fill = 0x0d111e, alpha = 0.94): void {
    this.g.fillStyle(fill, alpha).fillRect(r.x, r.y, r.w, r.h);
    this.g.lineStyle(1, 0x31405e, 1).strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }

  update(model: HudModel): void {
    this.model = model;
    const g = this.g.clear();
    this.drawTop(model);
    this.drawWeapons(model);
    this.drawPower(model);
    this.drawEnemyWeapons(model);
    this.drawActions(model);
    if (model.paused) {
      const { ember } = this.lay;
      // a frame and a word: stopped, and it shows
      g.lineStyle(3, COLORS.accent, 0.9).strokeRect(2, this.lay.top.h + 2, this.lay.top.w - 4, ember.y + ember.h - this.lay.top.h - 4); // prettier-ignore
    }
  }

  private drawTop(model: HudModel): void {
    const { top, kind } = this.lay;
    const g = this.g;
    this.panel(top, 0x0a0e19, 0.96);
    const s = Math.min(textScale(), 1.4);
    const free = this.buttons.get('pause')!;
    const buttonsLeft = free.x - free.width / 2 - 8;
    const barBlock = (
      id: string,
      bar: HudBar | null,
      x: number,
      y: number,
      w: number,
      color: number,
    ) => {
      const name = this.words(`${id}.name`, kind === 'desktop' ? 17 : 13);
      const value = this.words(`${id}.value`, kind === 'desktop' ? 17 : 13);
      const note = this.words(`${id}.note`, kind === 'desktop' ? 13 : 11, '#93a0aa');
      this.put(name, bar?.name ?? '');
      this.put(value, bar?.value ?? '').setOrigin(1, 0);
      this.put(note, bar?.note ?? '');
      // large text on a narrow screen: the numbers go under the bar, where the note would be
      let tight = name.width + value.width + 6 > w;
      // where there is no row to spare, a long ship's name gives way to "Enemy"
      if (tight && id === 'enemy' && kind === 'portrait' && this.lay.top.h === 128) {
        this.put(name, t('shipbattle.ui.enemy_short'));
        tight = name.width + value.width + 6 > w;
      }
      fitText(name, w);
      name.setPosition(x, y);
      value.setPosition(x + w, tight ? y + name.height + 9 : y);
      note.setPosition(x, y + name.height + 9);
      note.setVisible(
        !!bar && !tight && kind !== 'landscape' && !(kind === 'portrait' && this.lay.top.h === 128),
      );
      note.setScale(1);
      if (bar?.brief && note.width > w) note.setText(bar.brief);
      fitText(note, w);
      // a column is narrow: a little smaller before it runs into its neighbour
      if (note.width * note.scaleX > w) note.setScale(Math.max(0.85, w / note.width));
      const trend =
        bar?.trend === 'faster' ? '#9ff0b0' : bar?.trend === 'slower' ? '#ff9a8a' : null;
      note.setColor(trend ?? '#93a0aa');
      value.setColor(trend ?? '#e6e8ea');
      if (bar) this.bar(x, y + name.height + 1, w, 6, bar.share, color);
    };
    if (kind === 'portrait') {
      const half = (top.w - 18) / 2;
      barBlock('ember', model.ember, 6, 2, half, COLORS.accent);
      barBlock('enemy', model.enemy, 12 + half, 2, half, 0xaeb8cc);
      // with large text the drive has a row of its own, between the hulls and the buttons
      const stacked = textScale() > 1.15;
      const w = stacked ? top.w - 12 : buttonsLeft - 6;
      const at = top.h === 128 ? 36 : stacked ? 48 * s + 2 : top.h - 46 * s;
      barBlock('drive', model.drive, 6, at, w, 0x7fd8ff);
      // only the tallest bar has a line to spare under the drive's
      if (stacked) this.texts.get('drive.note')?.setVisible(false);
    } else {
      const block = Math.min(230 * s, (buttonsLeft - 40) / 3);
      barBlock('ember', model.ember, 10, 4, block, COLORS.accent);
      // the drive says the most: it takes what the two hulls leave before the buttons
      const wide = Math.max(block, Math.min(420 * s, buttonsLeft - 40 - block * 2));
      barBlock('drive', model.drive, 22 + block, 4, wide, 0x7fd8ff);
      barBlock('enemy', model.enemy, 34 + block + wide, 4, block, 0xaeb8cc);
    }
    const pause = this.button('pause');
    const want = model.paused ? 'shipbattle.ui.go' : 'shipbattle.ui.pause';
    if (pause.getData('k') !== want) {
      pause.setData('k', want);
      pause.setLabel(want).setStyle({ primary: model.paused });
      if (kind === 'desktop') pause.setHotkey(t('shipbattle.ui.key_space'));
    }
    const speed = this.button('speed');
    if (speed.getData('k') !== model.speed) {
      speed.setData('k', model.speed);
      speed.setLabel('shipbattle.ui.speed', { speed: model.speed });
    }
    const auto = this.button('auto');
    if (auto.getData('k') !== model.auto) {
      auto.setData('k', model.auto);
      auto.setLabel(model.auto ? 'shipbattle.ui.auto_on' : 'shipbattle.ui.auto_off');
      auto.setStyle({ primary: model.auto });
    }
    void g;
  }

  private drawWeapons(model: HudModel): void {
    const { kind, weapons: area } = this.lay;
    this.panel(area);
    this.slots.forEach((slot, i) => {
      const m = model.weapons[i];
      if (!m) return;
      const { box } = slot;
      const g = this.g;
      g.fillStyle(m.selected ? 0x2e3c5e : 0x151c2e, 1).fillRect(box.x, box.y, box.w, box.h);
      if (m.selected) g.lineStyle(3, COLORS.accent, 1).strokeRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2); // prettier-ignore
      const full = m.charge >= 0.999;
      const color = m.tone === 'bad' ? 0x6b748a : full ? 0x7fd6a0 : COLORS.accent;
      const cx = box.x + box.w / 2;
      const big = kind === 'desktop';
      // large words on a phone take the picture's room: a state of two lines must stay in its box
      const iconH = big
        ? area.h < 140
          ? 24
          : 48
        : kind === 'portrait' && textScale() <= 1.15
          ? 36
          : 24;
      this.icon(slot.icon, m.icon, iconH / 24);
      slot.icon.setPosition(cx, box.y + iconH / 2 + 3);
      this.put(slot.num, `${m.number}`).setPosition(box.x + (big ? 8 : 3), box.y + 2);
      const ny = box.y + iconH + 3;
      this.put(slot.name, big ? m.name : m.short)
        .setOrigin(0.5, 0)
        .setPosition(cx, ny);
      fitText(slot.name, box.w - 2);
      const y = ny + slot.name.height;
      this.bar(box.x + (big ? 12 : 4), y, box.w - (big ? 24 : 8), big ? 9 : 6, m.charge, color);
      slot.state
        .setWordWrapWidth(box.w - 2)
        .setAlign('center')
        .setLineSpacing(-2);
      this.put(slot.state, m.state).setOrigin(0.5, 0).setColor(HEX[m.tone]).setPosition(cx, y + (big ? 11 : 7)); // prettier-ignore
    });
  }

  private drawPower(model: HudModel): void {
    const { kind, power: area } = this.lay;
    this.panel(area);
    const lit = model.powerTakers.length > 0;
    const head = this.words('power.head', 14, '#c9d4e4', { padding: { x: 4, y: 0 } });
    this.put(head, kind === 'desktop' ? t('shipbattle.ui.power_free', { free: model.powerFree }) : '').setPosition(area.x + 4, area.y + 3); // prettier-ignore
    head.setColor(lit ? '#14100a' : '#c9d4e4').setBackgroundColor(lit ? '#ffd25a' : '#0d111e');
    const g = this.g;
    this.columns.forEach((col, i) => {
      const m = model.power[i];
      if (!m) return;
      const { box } = col;
      const scale = box.w > 80 && kind === 'desktop' ? 1.5 : 1;
      this.icon(col.icon, m.icon, scale);
      col.icon.setPosition(box.x + box.w * 0.3, box.y + (box.h - 18) / 2);
      this.put(col.name, m.name)
        .setOrigin(0.5, 1)
        .setPosition(box.x + box.w / 2, box.y + box.h - 2);
      fitText(col.name, box.w - 4);
      const pw = Math.min(28, box.w * 0.34);
      const x = box.x + box.w * 0.55;
      for (let k = 0; k < m.max; k++) {
        const y = col.pipBase - (k + 1) * col.pipH + 1;
        const h = col.pipH - 3;
        if (k < m.pips) g.fillStyle(0x7fd6a0, 1).fillRect(x, y, pw, h);
        else {
          g.fillStyle(0x222c42, 1).fillRect(x, y, pw, h);
          g.lineStyle(1, 0x4a5a7e, 1).strokeRect(x + 0.5, y + 0.5, pw - 1, h - 1);
        }
      }
      // two pips make one layer of Flak
      if (m.id === 'flak') {
        g.fillStyle(0xffffff, 0.7);
        for (let k = 2; k <= m.max; k += 2)
          g.fillRect(x + pw + 2, col.pipBase - k * col.pipH + 1, 4, 1);
      }
    });
    if (kind !== 'desktop') {
      // over the panel's top edge, so that it covers no pip
      const free = this.words('power.free', 12, '#14100a', {
        backgroundColor: '#ffd25a',
        padding: { x: 5, y: 0 },
      });
      this.put(free, lit ? t('shipbattle.ui.power_free', { free: model.powerFree }) : '').setOrigin(0, 0).setPosition(area.x + 4, area.y); // prettier-ignore
      if (lit) this.layer.bringToTop(free);
    }
  }

  /** Once a frame: the columns that can take a free pip breathe, and the pip it would light is ringed. */
  pulse(time: number): void {
    const g = this.glow.clear();
    const m = this.model;
    if (!m || m.powerTakers.length === 0 || this.card) return;
    const a = 0.55 + 0.45 * Math.abs(wave(time, 260));
    this.columns.forEach((col, i) => {
      const p = m.power[i];
      if (!p || !m.powerTakers.includes(p.id)) return;
      const { box } = col;
      g.lineStyle(3, 0xffd25a, a).strokeRect(box.x + 2, box.y + 2, box.w - 4, box.h - 4);
      const pw = Math.min(28, box.w * 0.34);
      const y = col.pipBase - (p.pips + 1) * col.pipH + 1;
      g.fillStyle(0xffd25a, a * 0.55).fillRect(box.x + box.w * 0.55, y, pw, col.pipH - 3);
    });
  }

  private drawEnemyWeapons(model: HudModel): void {
    const head = this.words('e.head', 13, '#93a0aa');
    this.put(head, this.lay.kind === 'desktop' ? t('shipbattle.ui.enemy_weapons') : '').setPosition(this.lay.enemy.x + this.lay.enemy.w + 4, this.lay.enemy.y + 6); // prettier-ignore
    const { enemy, kind } = this.lay;
    const list = model.enemyWeapons;
    const s = Math.min(textScale(), 1.4);
    const short = this.lay.weapons.h < 140 * s;
    // on a wide screen there is room to grow with the words; in a narrow box they are shrunk to fit
    const h = (kind === 'desktop' ? (short ? 34 : 42) : 30) * (kind === 'desktop' ? s : Math.min(s, 1.1)); // prettier-ignore
    // on a wide screen they stand beside her, at the edge: the other side is the Ember's citadel
    const column = kind === 'desktop';
    const w = column
      ? this.lay.top.w - enemy.x - enemy.w - 4
      : (enemy.w - 8) / Math.max(1, list.length);
    for (let i = 0; i < 4; i++) {
      const m = list[i];
      const title = this.words(`e.title.${i}`, kind === 'desktop' ? 14 : 11, '#c9d4e4');
      const detail = this.words(`e.detail.${i}`, kind === 'desktop' ? 14 : 11, '#ffffff');
      if (!m) {
        title.setVisible(false);
        detail.setVisible(false);
        continue;
      }
      const x = column ? enemy.x + enemy.w + 4 : enemy.x + 4 + w * i;
      const y = column ? enemy.y + 26 + i * (h + (short ? 2 : 5)) : enemy.y + enemy.h - 2;
      this.g.fillStyle(m.urgent ? 0x4a1410 : 0x0d111e, 0.95).fillRect(x, y, w - 4, h);
      this.g.lineStyle(m.urgent ? 2 : 1, m.urgent ? 0xff6a55 : 0x31405e, 1).strokeRect(x, y, w - 4, h); // prettier-ignore
      this.put(title, m.title).setPosition(x + 4, y + 1);
      fitText(title, w - 16);
      if (m.charge !== null) this.bar(x + 6 + title.width, y + title.height / 2, Math.max(8, w - title.width - 16), 4, m.charge, 0xd8e0f0); // prettier-ignore
      this.put(detail, m.detail).setColor(m.urgent ? '#ffd0c4' : '#93a0aa').setPosition(x + 4, y + h / 2); // prettier-ignore
      fitText(detail, w - 10);
    }
  }

  private drawActions(model: HudModel): void {
    const { actions: area, kind } = this.lay;
    const sig = `${model.prompt}|${model.actions.map((a) => `${a.key}${a.labelKey}${JSON.stringify(a.vars ?? {})}${a.enabled ?? true}`).join()}`; // prettier-ignore
    const prompt = this.words('prompt', kind === 'desktop' ? 17 : 14, '#ffe2a8');
    const shown = model.prompt !== '' || model.actions.length > 0;
    if (sig !== this.actionSig) {
      this.actionSig = sig;
      for (const k of this.actionKeys) this.buttons.get(k)!.setVisible(false);
      this.actionKeys = model.actions.map((a) => a.key);
      let x = 0;
      for (const a of model.actions) {
        const b = this.button(a.key, kind === 'desktop' ? 15 : 13, a);
        b.setLabel(a.labelKey, a.vars);
        b.setStyle({ primary: a.primary === true, danger: a.danger === true });
        b.setEnabled(a.enabled !== false).setVisible(true);
        if (kind === 'desktop' && a.hot) b.setHotkey(a.hot);
        x += b.width + 6;
      }
      // the buttons sit on the foot of the area, the prompt over them
      const bh = Math.max(44, ...this.actionKeys.map((k) => this.buttons.get(k)!.height));
      let bx = kind === 'desktop' ? area.x : area.x + Math.max(0, (area.w - x) / 2);
      for (const k of this.actionKeys) {
        const b = this.buttons.get(k)!;
        b.setPosition(bx + b.width / 2, area.y + area.h - bh / 2);
        bx += b.width + 6;
      }
      prompt.setWordWrapWidth(area.w - 12);
      this.put(prompt, model.prompt);
      const top = area.y + area.h - (this.actionKeys.length > 0 ? bh + 4 : 0) - prompt.height;
      prompt.setPosition(area.x + 4, top);
      if (shown) {
        const y = model.prompt ? prompt.y - 4 : area.y + area.h - bh - 4;
        const w = kind === 'desktop' ? Math.max(x, prompt.width + 16) : area.w;
        this.actionBack.setPosition(area.x - 4, y).setSize(w + 4, area.y + area.h + 4 - y);
        this.actionBack.input?.hitArea.setTo(0, 0, w + 4, area.y + area.h + 4 - y);
        // a line of words alone takes no press: the ship under it still answers
        if (this.actionKeys.length > 0) this.actionBack.setInteractive();
        else this.actionBack.disableInteractive();
      } else this.actionBack.disableInteractive();
    }
    if (shown) {
      const b = this.actionBack;
      this.g.fillStyle(0x0a0e19, 0.93).fillRect(b.x, b.y, b.width, b.height);
    }
  }

  /** The rectangle the orders row covers now. */
  get actionsRect(): Rect | null {
    const b = this.actionBack;
    return this.actionSig && b.input?.enabled ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
  }

  /** Where the orders' row begins now, words or buttons, or null when there is none. */
  get ordersTop(): number | null {
    const m = this.model;
    return m && (m.prompt !== '' || m.actions.length > 0) ? this.actionBack.y : null;
  }

  /** Why an order was refused, or what just happened: a few seconds over the enemy's foot. */
  toast(words: string, bad = true): void {
    const o = this.words('toast', 17, '#ffffff', {
      backgroundColor: '#7a1a10',
      padding: { x: 10, y: 6 },
      align: 'center',
    });
    const { ember, kind } = this.lay;
    o.setWordWrapWidth(Math.min(420, this.lay.top.w - 30));
    o.setBackgroundColor(bad ? '#7a1a10' : '#1c2a44');
    o.setText(words).setVisible(true).setOrigin(0.5, 0);
    const x = kind === 'desktop' ? ember.x + ember.w / 2 : this.lay.top.w / 2;
    // on a phone it stands under the arrows' line, which keeps the top of the view
    o.setPosition(
      x,
      kind === 'landscape' ? this.lay.top.h + 44 : ember.y + (kind === 'portrait' ? 44 : 4),
    );
    this.layer.bringToTop(o);
    this.toastFor = 2600;
  }

  step(dt: number): void {
    if (this.toastFor > 0) {
      this.toastFor -= dt;
      if (this.toastFor <= 0) this.texts.get('toast')?.setVisible(false);
    }
  }

  get toastWords(): string {
    return this.toastFor > 0 ? (this.texts.get('toast')?.text ?? '') : '';
  }

  // --- cards: the menu, a story card, the results --------------------------------------------------------------
  get cardOpen(): boolean {
    return this.card !== null;
  }

  closeCard(): void {
    this.card?.destroy(true);
    this.card = null;
  }

  /** A card over everything: a title, lines, and buttons in a column. */
  openCard(
    title: string,
    body: readonly string[],
    buttons: readonly {
      labelKey: string;
      vars?: Record<string, string | number>;
      primary?: boolean;
      onClick: () => void;
    }[],
  ): void {
    this.closeCard();
    const scene = this.scene;
    const W = this.lay.top.w;
    const H = scene.scale.height / DPR;
    const c = scene.add.container(0, 0).setDepth(DEPTH_CARD);
    this.card = c;
    this.layer.add(c);
    const veil = scene.add.rectangle(0, 0, W, H, 0x04060b, 0.72).setOrigin(0, 0).setInteractive();
    isModal(mute(veil));
    c.add(veil);
    const cw = Math.min(480 * Math.min(textScale(), 1.3), W - 16);
    const box = new HoloRect(scene, 'panel', true);
    c.add(box);
    const small = H < 520;
    const head = scene.add
      .text(0, 0, title, {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(small ? 19 : 26),
        fontStyle: 'bold',
        color: COLORS.text,
        wordWrap: { width: cw - 28 },
      }) // prettier-ignore
      .setResolution(DPR);
    const words = scene.add
      .text(0, 0, body.join('\n'), {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(small ? 13 : 17),
        color: '#c9d4e4',
        wordWrap: { width: cw - 28 },
        lineSpacing: small ? 0 : 4,
      }) // prettier-ignore
      .setResolution(DPR);
    c.add([head, words]);
    const made = buttons.map((b) => {
      const button = new Button(scene, 0, 0, {
        labelKey: b.labelKey,
        ...(b.vars ? { vars: b.vars } : {}),
        fontSize: small ? 13 : 16,
        width: small ? (cw - 34) / 2 : cw - 28,
        ...(b.primary ? { primary: true } : {}),
        onClick: b.onClick,
      });
      c.add(button);
      return button;
    });
    const perRow = small ? 2 : 1;
    const bh = made.length > 0 ? Math.max(...made.map((b) => b.height)) : 0;
    const rows = Math.ceil(made.length / perRow);
    // long words are drawn smaller rather than off the card
    const room = H - 24 - head.height - rows * (bh + 6) - 30;
    for (let size = small ? 12 : 15; words.height > room && size >= 10; size--)
      words.setFontSize(fontPx(size));
    const ch = 14 + head.height + 8 + words.height + 12 + rows * (bh + 6) + 6;
    const x = (W - cw) / 2;
    const y = Math.max(6, (H - ch) / 2);
    box.setSize(cw, ch).setPosition(x, y);
    head.setPosition(x + 14, y + 12);
    words.setPosition(x + 14, head.y + head.height + 8);
    made.forEach((b, i) => {
      const bx = perRow === 1 ? x + cw / 2 : x + 14 + b.width / 2 + (i % 2) * (b.width + 6);
      b.setPosition(bx, words.y + words.height + 12 + bh / 2 + Math.floor(i / perRow) * (bh + 6));
    });
  }

  /** A control lit for a lesson. */
  highlight(g: Phaser.GameObjects.Graphics, rect: Rect, time: number): void {
    const grow = 4 + Math.abs(wave(time, 260)) * 5;
    g.lineStyle(4, 0xffe27a, 1).strokeRect(rect.x - grow, rect.y - grow, rect.w + grow * 2, rect.h + grow * 2); // prettier-ignore
    const cx = rect.x + rect.w / 2;
    const y = rect.y - grow - 4;
    g.fillStyle(0xffe27a, 1).fillTriangle(cx - 10, y - 14, cx + 10, y - 14, cx, y);
  }
}
