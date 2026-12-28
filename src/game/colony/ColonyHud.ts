/**
 * The colony view's screen-space UI: top bar, bottom tab bar, the room / colonist detail panel and the
 * recent-events line. Everything is drawn on the scene's UI camera in CSS pixels; all words are string keys.
 */
import { eventLineWidth } from './eventLineFit';
import type { Rect } from './layout';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { fitText } from '../ui/fit';
import { motionTween, reducedMotion } from '../motion';
import { SETTINGS_W, SettingsButton } from '../ui/SettingsButton';
import { BELL_W, BellButton } from '../ui/BellButton';
import type { PanelAction } from './interaction';
import { ScrollDrag } from './scrollDrag';
import { DPR } from '../ui/display';
import { ensurePixelTexture } from '../pixel/icons/textures';
import { pixelCardScale } from '../story/art';
import { hatch } from '../ui/hatch';
import { HoloRect } from '../ui/holo';
import {
  COLORS,
  FONT_DISPLAY,
  FONT_MONO,
  MIN_TAP,
  PALETTE,
  cssColor,
  lineAlpha,
  fontPx,
  textScale,
} from '../ui/theme';
import { AEGIS_INK, edenKeys } from '../eden/art';
import { STOCK_ICON } from './art';
import { resourceName } from './colonyText';
import type { Row, TopBarModel } from './colonyText';
import { STORE_ICON } from '../store/art';
import {
  mute,
  objectRect,
  speaks,
  speaksSheet,
  spokenText,
  type SpokenSheet,
} from '../access/model';
import { announce } from '../access/announce';

export const HUD_DEPTH = 100;
const GAP = 4;
/** The Alert chip's tier glyph (Eden art, 48 px nominal) and the words' inset beside it. */
const ALERT_GLYPH = 26;
const ALERT_INSET = ALERT_GLYPH + 8;
/** The salvage chip carries its stock icon (28 px nominal) at the left. */
const SALVAGE_INSET = STOCK_ICON.bar + 8;
/** The Signal chip carries the Signature icon (32 px nominal) shown at this size, and the words' inset beside it. */
const SIGNAL_GLYPH = 28;
const SIGNAL_INSET = SIGNAL_GLYPH + 8;
const PAD = 6;
export const CHIP_H = 40;
export const TAB_H = 56;
export const SIDE_PANEL_W = 340;

const text = (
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

// --- top bar -------------------------------------------------------------------------------------------
interface Chip {
  id: string;
  w: number;
  box: HoloRect;
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
  shown: boolean;
  /** Left inset of the words (the Alert chip carries a tier glyph). */
  inset: number;
  /** Top-left of the chip as last laid out (screen CSS px). */
  x: number;
  y: number;
}

/**
 * The chips with their width, and the narrower one used on a phone (`cw`, below COMPACT_BELOW): with the salvage chip
 * the second row would not fit in 390 px, so cryo, salvage, power, colonists and alert shrink (salvage shows only
 * its amount, colonists a short label) and the bar stays two rows.
 */
const CHIP_DEFS: { id: string; w: number; cw?: number }[] = [
  { id: 'rations', w: 94 },
  { id: 'alloys', w: 94 },
  { id: 'data', w: 94 },
  { id: 'cryo', w: 76, cw: 70 },
  { id: 'salvage', w: 112, cw: 70 },
  { id: 'power', w: 84, cw: 72 },
  { id: 'pop', w: 104, cw: 70 },
  { id: 'alert', w: 98, cw: 80 },
  { id: 'signal', w: 150, cw: 104 },
  { id: 'hungry', w: 98 },
  { id: 'sync', w: 84 },
];
const COMPACT_BELOW = 420;
/**
 * The short bar (M4h), for a narrow screen that is also low or set to large text: the stocks, power, the dials and
 * any warning, with everything else a tap away behind More.
 */
const SHORT_BELOW_W = 600;
const SHORT_BELOW_H = 700;
const SHORT_HIDES = ['cryo', 'salvage'];
/** Act II's Signal chip takes the colonists' place in the short bar. */
const SHORT_HIDES_WITH_SIGNAL = [...SHORT_HIDES, 'pop'];
const MORE_W = 44;
const RESOURCE_CHIPS = ['rations', 'alloys', 'data'];
/** The least a chip's name is shrunk to (12 px type, so 10 px). */
const LABEL_MIN = 0.83;

export class TopBar {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: HoloRect;
  private readonly back: Phaser.GameObjects.Container;
  private readonly backBox: HoloRect;
  private readonly backLabel: Phaser.GameObjects.Text;
  private readonly chips: Chip[] = [];
  private settings!: SettingsButton;
  /** The notification bell (M4h). */
  readonly bell: BellButton;
  private popHit?: Phaser.GameObjects.Rectangle;
  private alertHit?: Phaser.GameObjects.Rectangle;
  /** The Cryo-stock chip opens the Store (M4i): made only once there is a store to open. */
  private cryoHit?: Phaser.GameObjects.Rectangle;
  private storeShown = false;
  private onStore: () => void = () => {};
  private alertGlyph?: Phaser.GameObjects.Image;
  private alertTier = 0;
  private signalHit?: Phaser.GameObjects.Rectangle;
  private signalGlyph?: Phaser.GameObjects.Image;
  private signalBar?: Phaser.GameObjects.Graphics;
  private signalFrac = 0;
  private signalBand = 0;
  private salvageIcon?: Phaser.GameObjects.Image;
  private compact = false;
  private amountsOnly = false;
  private readonly more: Button;
  /** The short bar was opened to show every chip. */
  private expanded = false;
  private last = { w: 0, h: 0 };
  /** `layout` is running (it fills the chips again itself). */
  private laying = false;
  private model?: TopBarModel;
  height = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    onBack: () => void,
    /** Tapping the colonists chip opens the roster (M2d people). */
    private readonly onPop: () => void = () => {},
    /** Tapping the Alert chip opens the Alert sheet (M3d). */
    private readonly onAlert: () => void = () => {},
    /** Tapping the Signal chip opens the Signal sheet (M4d). */
    private readonly onSignal: () => void = () => {},
    /** The Settings button (M4h). */
    onSettings: () => void = () => {},
    /** The bar changed its own height (More was tapped, or its numbers grew). */
    private readonly onResize: () => void = () => {},
    /** The notification bell (M4h). */
    onBell: () => void = () => {},
  ) {
    this.bg = new HoloRect(scene, 'bar', true).setDepth(HUD_DEPTH);
    this.objects.push(this.bg);
    this.backBox = new HoloRect(scene, 'button');
    this.backLabel = text(scene, FONT_DISPLAY, 17, COLORS.text, true).setOrigin(0.5);
    const hit = scene.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.01)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerup', onBack);
    speaks(hit, () => ({
      label: spokenText(this.backLabel.text),
      enabled: true,
      press: onBack,
      rect: () => objectRect(hit),
    }));
    this.back = scene.add
      .container(0, 0, [this.backBox, this.backLabel, hit])
      .setDepth(HUD_DEPTH + 1);
    this.back.setData('hit', hit);
    this.objects.push(this.back);
    for (const def of CHIP_DEFS) {
      const box = new HoloRect(scene, 'panel').setDepth(HUD_DEPTH + 1);
      const label = text(scene, FONT_DISPLAY, 12, COLORS.textDim).setDepth(HUD_DEPTH + 2);
      const value = text(scene, FONT_MONO, 13, COLORS.text, true).setDepth(HUD_DEPTH + 2);
      this.chips.push({
        id: def.id,
        w: def.w,
        box,
        label,
        value,
        shown: true,
        inset:
          def.id === 'alert'
            ? ALERT_INSET
            : def.id === 'salvage'
              ? SALVAGE_INSET
              : def.id === 'signal'
                ? SIGNAL_INSET
                : 6,
        x: 0,
        y: 0,
      });
      this.objects.push(box, label, value);
      if (def.id === 'pop') {
        const popHit = scene.add
          .rectangle(0, 0, def.w, MIN_TAP, 0xffffff, 0.01)
          .setOrigin(0, 0)
          .setDepth(HUD_DEPTH + 3)
          .setInteractive({ useHandCursor: true });
        popHit.on('pointerup', () => this.onPop());
        this.speakChip(popHit, 'pop', () => this.onPop());
        this.popHit = popHit;
        this.objects.push(popHit);
      }
      if (def.id === 'salvage') {
        this.salvageIcon = scene.add
          .image(0, 0, '__MISSING')
          .setDepth(HUD_DEPTH + 3)
          .setDisplaySize(STOCK_ICON.bar, STOCK_ICON.bar)
          .setVisible(false);
        this.objects.push(this.salvageIcon);
      }
      if (def.id === 'alert') {
        const hit = scene.add
          .rectangle(0, 0, def.w, MIN_TAP, 0xffffff, 0.01)
          .setOrigin(0, 0)
          .setDepth(HUD_DEPTH + 4)
          .setInteractive({ useHandCursor: true });
        hit.on('pointerup', () => this.onAlert());
        this.speakChip(hit, 'alert', () => this.onAlert());
        this.alertHit = hit;
        const glyph = scene.add
          .image(0, 0, '__MISSING')
          .setDepth(HUD_DEPTH + 3)
          .setDisplaySize(ALERT_GLYPH, ALERT_GLYPH)
          .setVisible(false);
        this.alertGlyph = glyph;
        this.objects.push(hit, glyph);
      }
      if (def.id === 'signal') {
        const hit = scene.add
          .rectangle(0, 0, def.w, MIN_TAP, 0xffffff, 0.01)
          .setOrigin(0, 0)
          .setDepth(HUD_DEPTH + 4)
          .setInteractive({ useHandCursor: true });
        hit.on('pointerup', () => this.onSignal());
        this.speakChip(hit, 'signal', () => this.onSignal());
        this.signalHit = hit;
        const glyph = scene.add
          .image(0, 0, '__MISSING')
          .setDepth(HUD_DEPTH + 3)
          .setDisplaySize(SIGNAL_GLYPH, SIGNAL_GLYPH)
          .setVisible(false);
        this.signalGlyph = glyph;
        this.signalBar = scene.add.graphics().setDepth(HUD_DEPTH + 3);
        this.objects.push(hit, glyph, this.signalBar);
      }
    }
    this.settings = new SettingsButton(scene, HUD_DEPTH + 1, onSettings);
    this.objects.push(...this.settings.objects);
    this.bell = new BellButton(scene, HUD_DEPTH + 1, onBell);
    this.objects.push(this.bell);
    this.more = new Button(scene, 0, 0, {
      labelKey: 'ui.colony.more',
      fontSize: 13,
      minWidth: MORE_W,
      padX: 4,
      onClick: () => {
        this.expanded = !this.expanded;
        this.layout(this.last.w, this.last.h);
        onResize();
      },
    }).setDepth(HUD_DEPTH + 1);
    this.objects.push(this.more);
    this.chip('sync').shown = false;
    this.chip('signal').shown = false;
    this.refreshText();
  }

  /** A chip of the bar that opens something: called what it shows. */
  private speakChip(hit: Phaser.GameObjects.Rectangle, id: string, press: () => void): void {
    speaks(hit, () => {
      const chip = this.chip(id as Parameters<TopBar['chip']>[0]);
      return {
        id: hit,
        label: spokenText(`${chip.label.text} ${chip.value.text}`),
        enabled: true,
        press,
        rect: () => objectRect(hit),
      };
    });
  }

  private chip(id: string): Chip {
    return this.chips.find((c) => c.id === id)!;
  }

  private set(id: string, label: string, value: string, danger = false): void {
    const c = this.chip(id);
    c.label.setText(label).setColor(danger ? COLORS.dangerCss : COLORS.textDim);
    c.value.setText(value).setColor(danger ? COLORS.dangerCss : COLORS.text);
    c.box.setVariant(danger ? 'danger' : 'panel');
    this.fitLabel(c);
    this.fitValue(c);
  }

  /** Shrink a chip's number to stand inside its box, as its name is (`layout` widens a box that would need more). */
  private fitValue(c: Chip): void {
    const room = c.w - c.inset - 4;
    c.value.setScale(1);
    if (room > 0 && c.value.width > room) c.value.setScale(room / c.value.width);
  }

  /** Has a chip on screen got words its box can only hold by shrinking them past reading? */
  private crowded(): boolean {
    return this.chips.some(
      (c) =>
        this.visible(c) &&
        c.w > 0 &&
        (c.value.scaleX < LABEL_MIN || c.label.width * LABEL_MIN > c.w - c.inset - 4 + 0.5),
    );
  }

  /** Shrink a chip's name a little when its font runs wide; false when even LABEL_MIN of its size does not fit. */
  private fitLabel(c: Chip): boolean {
    const room = c.w - c.inset - 4;
    const fit = c.label.setScale(1).width > room ? room / c.label.width : 1;
    c.label.setScale(Math.max(LABEL_MIN, fit));
    return fit >= LABEL_MIN;
  }

  /** The Alert chip's name: the tier's number and name, or "Alert 2" where the name would be too small to read. */
  private nameAlert(): void {
    const m = this.model?.alert;
    if (!m) return;
    const c = this.chip('alert');
    c.label.setText(t('ui.aegis.chip.name', { tier: m.tier, name: m.name }));
    if (this.fitLabel(c)) return;
    c.label.setText(t('ui.aegis.chip.short', { tier: m.tier }));
    this.fitLabel(c);
  }

  /** (Re)set the back label from its string key (also after a locale change). */
  refreshText(): void {
    this.backLabel.setText(t('ui.colony.back'));
  }

  /** Put the chips behind More away again (the Store opens: it takes the screen). */
  fold(): void {
    this.expanded = false;
  }

  /** Is there a store to open? With none the Cryo-stock chip is a plain count (and no control is made). */
  setStore(shown: boolean, open: () => void): void {
    this.onStore = open;
    if (shown && !this.cryoHit) {
      const hit = this.scene.add
        .rectangle(0, 0, 10, MIN_TAP, 0xffffff, 0.01)
        .setOrigin(0, 0)
        .setDepth(HUD_DEPTH + 4)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => this.onStore());
      speaks(hit, () => {
        const chip = this.chip('cryo');
        return {
          id: hit,
          label: spokenText(`${chip.label.text} ${chip.value.text}. ${t('ui.store.chip')}`),
          enabled: true,
          press: () => this.onStore(),
          rect: () => objectRect(hit),
        };
      });
      this.cryoHit = hit;
      this.objects.push(hit);
    }
    const changed = shown !== this.storeShown;
    this.storeShown = shown;
    const chip = this.chip('cryo');
    if (shown) chip.box.setVariant('button');
    else if (changed) chip.box.setVariant('panel');
    if (changed) this.placeCryoHit();
  }

  private placeCryoHit(): void {
    const hit = this.cryoHit;
    if (!hit) return;
    const c = this.chip('cryo');
    hit.setVisible(this.storeShown && this.visible(c)).setPosition(c.x, c.y);
    hit.setSize(c.w, MIN_TAP).input?.hitArea.setTo(0, 0, c.w, MIN_TAP);
  }

  update(m: TopBarModel): void {
    this.model = m;
    for (const s of m.stock) {
      // the short bar in large text says what there is; the caps are behind More
      const value = this.amountsOnly
        ? String(s.amount)
        : t('ui.colony.stock', { amount: s.amount, cap: s.cap });
      this.set(s.id, resourceName(s.id), value);
    }
    const sv = m.salvage;
    this.set(
      'salvage',
      t('ui.colony.salvage_short'),
      this.compact ? String(sv.amount) : t('ui.colony.stock', { amount: sv.amount, cap: sv.cap }),
    );
    this.chip('salvage').shown = sv.shown;
    this.syncSalvageIcon(sv.iconKey);
    this.set(
      'power',
      t(
        m.power.dock
          ? 'ui.opening.ui.dock_power'
          : m.power.short
            ? 'ui.colony.power_short'
            : 'ui.colony.power',
      ),
      t('ui.colony.power_value', { supply: m.power.supply, demand: m.power.demand }),
      m.power.short,
    );
    this.set(
      'pop',
      t(this.compact ? 'ui.colony.pop_short' : 'ui.colony.pop'),
      t('ui.colony.pop_value', { count: m.colonists, beds: m.beds }),
    );
    if (m.alert) {
      const tint = AEGIS_INK.tiers[m.alert.tier - 1] ?? AEGIS_INK.tiers[0]!;
      this.set(
        'alert',
        t('ui.aegis.chip.name', { tier: m.alert.tier, name: m.alert.name }),
        m.alert.value,
        m.alert.hot,
      );
      this.nameAlert();
      if (!m.alert.hot) this.chip('alert').label.setColor(cssColor(tint));
      this.chip('alert').box.setVariant(m.alert.hot ? 'danger' : 'button');
      this.alertTier = m.alert.tier;
      this.syncGlyph();
    }
    this.chip('alert').shown = !!m.alert;
    const sig = this.compact ? m.signalCompact : m.signal;
    if (sig) {
      this.set('signal', sig.signature, sig.detection, sig.hot);
      if (!sig.hot) this.chip('signal').label.setColor(sig.loud ? COLORS.amberCss : COLORS.textDim);
      this.chip('signal').box.setVariant(sig.hot ? 'danger' : 'button');
      this.signalFrac = sig.detectionFrac;
      this.signalBand = sig.band;
      this.syncSignalGlyph(sig.signatureIcon);
    }
    this.chip('signal').shown = !!sig;
    this.set('hungry', t('ui.colony.hungry'), t('ui.colony.hungry_value'), true);
    this.chip('hungry').shown = m.hungry;
    this.chip('pop').box.setVariant('button');
    // numbers that have outgrown their boxes: flow the bar again, so the boxes grow with them
    if (!this.laying && this.last.w > 0 && this.crowded()) {
      const before = this.height;
      this.layout(this.last.w, this.last.h);
      if (this.height !== before) this.onResize();
    }
  }

  /** The salvage chip's icon, once the colony art has loaded. */
  private syncSalvageIcon(key: string): void {
    const g = this.salvageIcon;
    const c = this.chip('salvage');
    if (!g) return;
    if (!this.scene.textures.exists(key)) {
      g.setVisible(false);
      return;
    }
    if (g.texture !== this.scene.textures.get(key)) {
      g.setTexture(key).setDisplaySize(STOCK_ICON.bar, STOCK_ICON.bar);
    }
    g.setVisible(this.visible(c));
  }

  /** Show the tier glyph once its texture has loaded (Eden art streams in after the colony opens). */
  private syncGlyph(): void {
    const g = this.alertGlyph;
    if (!g || this.alertTier < 1) return;
    const key = edenKeys.alertTier(this.alertTier as 1 | 2 | 3 | 4 | 5);
    if (!this.scene.textures.exists(key)) {
      g.setVisible(false);
      return;
    }
    // compare the Texture object, not its key: a texture re-registered under the same key is a new object, and the
    // image would otherwise keep drawing the destroyed one
    if (g.texture !== this.scene.textures.get(key)) {
      g.setTexture(key).setDisplaySize(ALERT_GLYPH, ALERT_GLYPH);
    }
    g.setVisible(this.chip('alert').shown);
  }

  /** The Signal chip's Signature icon, once the colony art has loaded. */
  private syncSignalGlyph(key: string): void {
    const g = this.signalGlyph;
    if (!g) return;
    if (!this.scene.textures.exists(key)) {
      g.setVisible(false);
      return;
    }
    if (g.texture !== this.scene.textures.get(key)) {
      g.setTexture(key).setDisplaySize(SIGNAL_GLYPH, SIGNAL_GLYPH);
    }
    g.setVisible(this.chip('signal').shown);
  }

  /** Detection as a thin bar along the foot of the Signal chip (amber, red from band 3). */
  private drawSignalBar(): void {
    const g = this.signalBar;
    const c = this.chip('signal');
    if (!g) return;
    g.clear();
    if (!c.shown) return;
    const x = c.x + 4;
    const w = c.w - 8;
    const y = c.y + c.box.height - 6;
    g.fillStyle(0x05080d, 1).fillRect(x, y, w, 3);
    const colour = this.signalBand >= 3 ? COLORS.danger : COLORS.amber;
    g.fillStyle(colour, 1).fillRect(x, y, Math.max(0, Math.min(1, this.signalFrac)) * w, 3);
    if (this.signalBand >= 3) hatch(g, x, y, Math.max(0, Math.min(1, this.signalFrac)) * w, 3);
  }

  /** Screen centre of the Settings button (dev hook and tests). */
  settingsPoint(): { x: number; y: number } {
    return this.settings.centre;
  }

  /** Screen centre of the Signal chip's hit area (null while hidden, in Act I; dev hook and tests). */
  signalPoint(): { x: number; y: number } | null {
    return this.chipPoint('signal');
  }

  /** Screen centre of the Alert chip's hit area (dev hook and tests). */
  alertPoint(): { x: number; y: number } | null {
    return this.chipPoint('alert');
  }

  /** The Offline chip: shown while the colony cannot reach the server. Returns true if it changed. */
  setOffline(offline: boolean): boolean {
    const c = this.chip('sync');
    if (c.shown === offline) return false;
    c.shown = offline;
    this.set('sync', t('ui.colony.sync.label'), t('ui.colony.sync.offline'), true);
    return true;
  }

  /** Screen centre of a resource's chip (null while it is hidden). */
  chipPoint(id: string): { x: number; y: number } | null {
    const c = this.chips.find((k) => k.id === id);
    if (!c || !this.visible(c)) return null;
    return { x: c.x + c.w / 2, y: c.y + CHIP_H / 2 };
  }

  /** A short flash and swell of a chip: something just arrived in it. */
  pulse(id: string): void {
    const c = this.chips.find((k) => k.id === id);
    if (!c || !this.visible(c)) return;
    const glow = this.scene.add
      .rectangle(c.x + c.w / 2, c.y + CHIP_H / 2, c.w, CHIP_H, COLORS.amber, 0.55)
      .setDepth(HUD_DEPTH + 4);
    motionTween(this.scene, {
      targets: glow,
      alpha: 0,
      scaleX: reducedMotion() ? 1 : 1.18, // the chip flashes once without swelling
      scaleY: reducedMotion() ? 1 : 1.35,
      duration: 360,
      ease: 'Sine.easeOut',
      onComplete: () => glow.destroy(),
    });
  }

  /** Is this chip on screen: it has something to say, and the short bar has not put it behind More. */
  private visible(c: Chip): boolean {
    return c.shown && !this.folded.includes(c.id);
  }

  private folded: readonly string[] = [];

  /** Flow the back button and chips over `w`; returns the bar height. */
  layout(w: number, h = SHORT_BELOW_H, squeeze = 0): number {
    this.last = { w, h };
    const large = textScale() > 1;
    const short = w < SHORT_BELOW_W && (h < SHORT_BELOW_H || large);
    this.folded =
      short && !this.expanded
        ? this.chip('signal').shown
          ? SHORT_HIDES_WITH_SIGNAL
          : SHORT_HIDES
        : [];
    // the bell's last resort: the colonists join the chips behind More
    if (squeeze > 1 && this.folded.length > 0 && !this.folded.includes('pop'))
      this.folded = [...this.folded, 'pop'];
    const compact = w < COMPACT_BELOW || squeeze > 1;
    const amountsOnly = short && large && !this.expanded;
    if (compact !== this.compact || amountsOnly !== this.amountsOnly) {
      this.compact = compact;
      this.amountsOnly = amountsOnly;
      this.laying = true;
      if (this.model) this.update(this.model);
      this.laying = false;
    }
    // large text: the chips stand as tall as their two lines, and the back button as wide as its word
    const rowH = large
      ? Math.max(CHIP_H, ...this.chips.map((c) => c.label.height + c.value.height + 8))
      : CHIP_H;
    this.backLabel.setScale(1);
    const backW = large ? Math.max(56, this.backLabel.width + 14) : short ? 56 : 74;
    let x = PAD;
    let y = PAD;
    // where each row's chips end, for the bell to find a free corner
    const rowEnds: { y: number; x: number }[] = [];
    const wrap = (): void => {
      rowEnds.push({ y, x });
      x = PAD;
      y += rowH + GAP;
    };
    this.backBox.setSize(backW, rowH).setPosition(-backW / 2, -rowH / 2);
    this.backLabel.setPosition(0, 0);
    const hit = this.back.getData('hit') as Phaser.GameObjects.Rectangle;
    hit.setSize(backW, Math.max(rowH, MIN_TAP));
    hit.input?.hitArea.setTo(0, 0, backW, Math.max(rowH, MIN_TAP));
    this.back.setPosition(x + backW / 2, y + rowH / 2);
    x += backW + GAP;
    for (const c of this.chips) {
      const on = this.visible(c);
      c.box.setVisible(on);
      c.label.setVisible(on);
      c.value.setVisible(on);
      if (!on) {
        if (c.id === 'pop') this.popHit?.setVisible(false);
        if (c.id === 'salvage') this.salvageIcon?.setVisible(false);
        continue;
      }
      const def = CHIP_DEFS.find((d) => d.id === c.id);
      c.w = compact ? (def?.cw ?? c.w) : (def?.w ?? c.w);
      // the short bar's three stocks share their row
      if (amountsOnly && RESOURCE_CHIPS.includes(c.id)) c.w = 0;
      else if (short && RESOURCE_CHIPS.includes(c.id)) {
        c.w = Math.min(c.w, Math.floor((w - 2 * PAD - backW - 3 * GAP) / 3));
      }
      if (large) {
        if (c.id === 'alert') c.label.setText(t('ui.aegis.chip.short', { tier: this.alertTier }));
        const words = Math.max(c.label.setScale(1).width, c.value.width);
        c.w = Math.min(w - 2 * PAD, Math.max(c.w, c.inset + words + 6));
      }
      // where the bell would not fit, every chip is only as wide as its words
      if (squeeze > 0 && c.w > 0) {
        const words = Math.max(c.label.setScale(1).width, c.value.width);
        c.w = Math.max(MIN_TAP, Math.min(c.w, Math.ceil(c.inset + words + 6)));
      }
      // no narrower than its number can be read in
      if (c.w > 0) c.w = Math.max(c.w, Math.ceil(c.inset + c.value.width * LABEL_MIN + 4));
      if (x + c.w > w - PAD) wrap();
      c.box.setSize(c.w, rowH).setPosition(x, y);
      if (c.id === 'alert') this.nameAlert();
      else this.fitLabel(c);
      this.fitValue(c);
      c.x = x;
      c.y = y;
      // the Signal chip keeps its Detection bar along the foot, so its two lines sit a little higher
      const lift = c.id === 'signal' ? 2 : 0;
      c.label.setPosition(x + c.inset, y + 4 - lift);
      c.value.setPosition(x + c.inset, y + (large ? 4 + c.label.height : 19) - lift);
      if (c.id === 'pop' && this.popHit) {
        this.popHit.setVisible(true).setPosition(x, y).setSize(c.w, MIN_TAP);
        this.popHit.input?.hitArea.setTo(0, 0, c.w, MIN_TAP);
      }
      if (c.id === 'salvage') {
        this.salvageIcon?.setPosition(x + 4 + STOCK_ICON.bar / 2, y + rowH / 2).setVisible(true);
      }
      if (c.id === 'signal' && this.signalHit) {
        this.signalHit.setPosition(x, y).setSize(c.w, MIN_TAP);
        this.signalHit.input?.hitArea.setTo(0, 0, c.w, MIN_TAP);
        this.signalGlyph?.setPosition(x + 4 + SIGNAL_GLYPH / 2, y + rowH / 2 - 2);
      }
      if (c.id === 'alert' && this.alertHit) {
        this.alertHit.setPosition(x, y).setSize(c.w, MIN_TAP);
        this.alertHit.input?.hitArea.setTo(0, 0, c.w, MIN_TAP);
        this.alertGlyph?.setPosition(x + 4 + ALERT_GLYPH / 2, y + rowH / 2);
      }
      x += c.w + GAP;
    }
    this.placeCryoHit();
    this.more.setVisible(short);
    if (short) {
      this.more.setLabel(this.expanded ? 'ui.colony.less' : 'ui.colony.more').setMinHeight(rowH);
      if (x + this.more.width > w - PAD) wrap();
      this.more.setPosition(x + this.more.width / 2, y + rowH / 2);
      x += this.more.width + GAP;
    }
    // the bell and the Settings button close the flow, at the right edge of the last row; where that row has room
    // for the gear only, the bell takes a free corner of a row above, so it never adds a row of its own
    const fits = (from: number, width: number): boolean => from + width <= w - PAD;
    let spare: { y: number } | undefined;
    if (!fits(x, BELL_W + GAP + SETTINGS_W)) {
      if (fits(x, SETTINGS_W)) spare = [...rowEnds].reverse().find((r) => fits(r.x, BELL_W));
      // the gear alone would have stayed on this row: make room rather than add one for the bell
      if (!spare && fits(x, SETTINGS_W) && squeeze < 2) return this.layout(w, h, squeeze + 1);
      if (!spare) wrap();
    }
    this.settings.place(w - PAD - SETTINGS_W, y, rowH);
    const bellX = spare ? w - PAD - BELL_W : w - PAD - SETTINGS_W - GAP - BELL_W;
    this.bell.setMinHeight(rowH).setPosition(bellX + BELL_W / 2, (spare?.y ?? y) + rowH / 2);
    this.syncGlyph();
    const signal = this.chip('signal');
    if (!signal.shown) {
      this.signalGlyph?.setVisible(false);
      this.signalHit?.setVisible(false);
    } else {
      this.signalHit?.setVisible(true);
      this.signalGlyph?.setVisible(this.scene.textures.exists(this.signalGlyph.texture.key));
    }
    const alert = this.chip('alert').shown;
    this.alertHit?.setVisible(alert);
    if (!alert) this.alertGlyph?.setVisible(false);
    this.drawSignalBar();
    if (!this.chip('salvage').shown) this.salvageIcon?.setVisible(false);
    this.height = y + rowH + PAD;
    this.bg.setSize(w, this.height).setPosition(0, 0);
    return this.height;
  }
}

// --- tab bar -------------------------------------------------------------------------------------------
export const TABS = ['colony', 'map', 'squads', 'research', 'ship'] as const;
export type TabId = (typeof TABS)[number];

/** Tabs that open a view today (the Ship tab opens the Ship status sheet over the cutaway). */
export const OPEN_TABS: readonly TabId[] = ['colony', 'map', 'squads', 'research', 'ship'];

export class TabBar {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly bg: HoloRect;
  private readonly tabs: {
    id: TabId;
    box: HoloRect;
    label: Phaser.GameObjects.Text;
    note: Phaser.GameObjects.Text;
    hit: Phaser.GameObjects.Rectangle;
  }[] = [];
  private active: TabId = 'colony';

  constructor(
    scene: Phaser.Scene,
    /** A tab that is open was tapped. */
    private readonly onSelect: (id: TabId) => void = () => {},
  ) {
    this.bg = new HoloRect(scene, 'bar', true).setDepth(HUD_DEPTH);
    this.objects.push(this.bg);
    for (const id of TABS) {
      const box = new HoloRect(scene, id === 'colony' ? 'active' : 'panel', true).setDepth(
        HUD_DEPTH + 1,
      );
      const label = text(scene, FONT_DISPLAY, 16, COLORS.textDim, true)
        .setOrigin(0.5)
        .setDepth(HUD_DEPTH + 2);
      const note = text(scene, FONT_DISPLAY, 10, COLORS.textDim)
        .setOrigin(0.5)
        .setDepth(HUD_DEPTH + 2);
      const hit = scene.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.01)
        .setOrigin(0, 0)
        .setDepth(HUD_DEPTH + 3)
        .setInteractive({ useHandCursor: OPEN_TABS.includes(id) });
      hit.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (OPEN_TABS.includes(id) && !(p.button > 0)) this.onSelect(id);
      });
      hit.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (OPEN_TABS.includes(id) && !p.wasTouch) hit.setFillStyle(0xffffff, 0.1);
      });
      hit.on('pointerout', () => hit.setFillStyle(0xffffff, 0.01));
      speaks(hit, () => ({
        id: hit,
        label:
          this.active === id
            ? t('ui.access.selected', { label: spokenText(label.text) })
            : spokenText([label.text, note.text].filter(Boolean).join(', ')),
        enabled: OPEN_TABS.includes(id),
        press: () => {
          if (OPEN_TABS.includes(id)) this.onSelect(id);
        },
        rect: () => objectRect(hit),
      }));
      this.tabs.push({ id, box, label, note, hit });
      this.objects.push(box, label, note, hit);
    }
    this.refreshText();
    this.setActive('colony');
  }

  get current(): TabId {
    return this.active;
  }

  /** Only the ship's own tab (the opening: the others are not yet the player's business). */
  lone(on: boolean): void {
    for (const tab of this.tabs) {
      for (const o of [tab.box, tab.label, tab.note, tab.hit])
        o.setVisible(!on || tab.id === 'colony');
    }
    for (const [i, h] of this.hints.entries()) h.setVisible(!on || i === 0);
  }

  private readonly hints: Phaser.GameObjects.Text[] = [];

  /** Number each tab with the key that opens it (devices with a mouse). */
  showHotkeys(scene: Phaser.Scene): void {
    this.tabs.forEach((_, i) => {
      const hint = text(scene, FONT_DISPLAY, 11, COLORS.textDim)
        .setText(String(i + 1))
        .setDepth(HUD_DEPTH + 2);
      this.hints.push(hint);
      this.objects.push(hint);
    });
  }

  /** Highlight a tab. */
  setActive(id: TabId): void {
    this.active = id;
    for (const tab of this.tabs) {
      const on = tab.id === id;
      tab.box.setVariant(on ? 'active' : 'panel');
      tab.label.setColor(on ? COLORS.text : COLORS.textDim);
    }
  }

  refreshText(): void {
    for (const tab of this.tabs) {
      tab.label.setText(t(`ui.colony.tab.${tab.id}`));
      tab.note.setText(OPEN_TABS.includes(tab.id) ? '' : t('ui.colony.tab_locked'));
    }
  }

  layout(w: number, h: number): number {
    this.bg.setSize(w, TAB_H).setPosition(0, h - TAB_H);
    const tw = Math.min(170, (w - 2 * PAD - 4 * GAP) / 5);
    const total = tw * 5 + GAP * 4;
    let x = (w - total) / 2;
    const y = h - TAB_H + PAD / 2;
    for (const tab of this.tabs) {
      tab.box.setSize(tw, TAB_H - PAD).setPosition(x, y);
      const locked = !OPEN_TABS.includes(tab.id);
      fitText(tab.label, tw - 4);
      tab.label.setPosition(x + tw / 2, y + (locked ? 16 : (TAB_H - PAD) / 2));
      this.hints[this.tabs.indexOf(tab)]?.setPosition(x + 5, y + 3);
      tab.note.setPosition(x + tw / 2, y + 36);
      tab.hit.setPosition(x, y).setSize(tw, TAB_H - PAD);
      tab.hit.input?.hitArea.setTo(0, 0, tw, TAB_H - PAD);
      x += tw + GAP;
    }
    return TAB_H;
  }
}

// --- detail panel --------------------------------------------------------------------------------------
interface Slot {
  kind: Row['kind'] | '';
  left: Phaser.GameObjects.Text;
  right: Phaser.GameObjects.Text;
}

const PANEL_PAD = 14;
/** A row's icon (Eden art, 48 px nominal) is drawn this big, and the words sit beside it. */
const ICON_SIZE = 32;
const ICON_INDENT = ICON_SIZE + 8;
/** A portrait row (story cards): 128 x 144 art shown at half size. */
const PORTRAIT_W = 64;
const PORTRAIT_H = 72;
const PORTRAIT_INDENT = PORTRAIT_W + 10;
/** The lock badge's art key (the same 48 px frame as the icons: overlay it on the icon). */
const LOCK_KEY = 'eden.icon.lock';
/** Card art's nominal size (art.ts: CARD). */
const CARD_W = 288;
const CARD_H = 160;

export interface PanelPlace {
  /** 'side' fills a column on the right (desktop); 'sheet' rises from above the tab bar (phones). */
  mode: 'side' | 'sheet';
  screenW: number;
  screenH: number;
  top: number;
  bottom: number;
  /** Sheet height cap as a share of the screen (default 0.6). */
  sheetFrac?: number;
  /** Put the action buttons right under the title rows (the Eden sheets: reach them without scrolling). */
  actionsFirst?: boolean;
}

/** A thing laid out in panel space (y from the panel's top edge, before scrolling). */
type Placed =
  | { t: 'slot'; slot: Slot; x: number; y: number; h: number; right: number; pinned: boolean }
  | { t: 'bar'; x: number; y: number; h: number; frac: number; tone: Row['tone'] }
  | { t: 'button'; btn: Button; x: number; y: number; h: number }
  | { t: 'reason'; text: Phaser.GameObjects.Text; x: number; y: number; h: number }
  | {
      t: 'art';
      img: Phaser.GameObjects.Image;
      lock: Phaser.GameObjects.Image | null;
      dim: boolean;
      x: number;
      y: number;
      w: number;
      h: number;
      /** In the title row: stays put while the rows below scroll. */
      pinned: boolean;
      /** Drawn over a button (its picture). */
      above?: boolean;
    };

/** A second choice is narrower, but not so narrow that its picture crowds its word. */
const buttonWidth = (a: PanelAction, column: number): number =>
  a.small ? Math.round(column * (a.icon ? 0.8 : 0.6)) : column;

/**
 * The detail panel: read-only rows, then the action buttons (`setActions`). When the content is taller than the
 * panel (a sheet is capped at 60% of the screen) the title stays put and the rest scrolls by dragging.
 */
export class DetailPanel {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly solid: Phaser.GameObjects.Rectangle;
  private readonly box: HoloRect;
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly close: Button;
  private readonly slots: Slot[] = [];
  private readonly buttons: { btn: Button; sig: string }[] = [];
  private readonly reasons: Phaser.GameObjects.Text[] = [];
  private readonly arts: Phaser.GameObjects.Image[] = [];
  private readonly locks: Phaser.GameObjects.Image[] = [];
  private readonly scroll: ScrollDrag;
  private rows: Row[] = [];
  private actions: PanelAction[] = [];
  private actionSig = '';
  private place: PanelPlace | null = null;
  private placed: Placed[] = [];
  private pinnedBottom = 0;
  visible = false;
  /** Screen rectangle taken by the panel (zero size when hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };
  /** Where the action buttons start, in panel space; set by `render`. */
  actionsY = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    onClose: () => void,
  ) {
    this.solid = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 1)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 10);
    speaksSheet(this.solid, () => this.speech());
    mute(this.solid);
    this.box = new HoloRect(scene, 'panel', true).setDepth(HUD_DEPTH + 11);
    this.bars = scene.add.graphics().setDepth(HUD_DEPTH + 12);
    this.close = new Button(scene, 0, 0, {
      labelKey: 'ui.colony.close',
      fontSize: 13,
      minWidth: 70,
      onClick: onClose,
    }).setDepth(HUD_DEPTH + 13);
    this.objects.push(this.solid, this.box, this.bars, this.close);
    this.scroll = new ScrollDrag(
      scene,
      (x, y) => {
        const r = this.rect;
        return this.visible && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      },
      () => this.applyPlaced(),
      { area: () => this.rect, depth: HUD_DEPTH + 14 },
    );
    this.setVisible(false);
  }

  private setVisible(v: boolean): void {
    this.visible = v;
    for (const o of this.objects) (o as unknown as Phaser.GameObjects.Image).setVisible(v);
    if (!v) {
      for (const s of this.slots) {
        s.left.setVisible(false);
        s.right.setVisible(false);
      }
      for (const b of this.buttons) b.btn.setVisible(false);
      for (const r of this.reasons) r.setVisible(false);
      for (const a of this.arts) a.setVisible(false);
      for (const a of this.locks) a.setVisible(false);
      this.bars.clear();
      this.placed = [];
      this.rect = { x: 0, y: 0, w: 0, h: 0 };
      this.scroll.hidePager();
    }
  }

  hide(): void {
    this.rows = [];
    this.setVisible(false);
  }

  /** Scroll back to the top (a different room or colonist was selected). */
  resetScroll(): void {
    this.scroll.reset();
  }

  /**
   * The buttons below the rows. Buttons are reused while the actions keep their look, so a tap that lands as
   * the panel refreshes is not lost. Pass `render` false when `show` follows at once.
   */
  setActions(actions: PanelAction[], render = true): void {
    this.actions = actions;
    const sig = actions
      .map(
        (a) =>
          `${a.id}|${a.labelKey}|${JSON.stringify(a.vars ?? {})}|${a.enabled}|${a.reasonKey ?? ''}|${JSON.stringify(a.reasonVars ?? {})}|${a.primary ?? ''}|${a.danger ?? ''}|${a.noteKey ?? ''}|${a.small ?? ''}`,
      )
      .join('\n');
    const changed = sig !== this.actionSig;
    this.actionSig = sig;
    if (render && this.visible && changed) this.render();
  }

  /** Screen centre of action button `i`, or null when it is not shown (dev hook and tests). */
  actionPoint(i: number): { x: number; y: number } | null {
    const b = this.buttons[i]?.btn;
    return b?.visible ? { x: b.x, y: b.y } : null;
  }

  /** Show or refresh the panel with these rows. Returns its screen rectangle. */
  show(rows: Row[], place: PanelPlace): { x: number; y: number; w: number; h: number } {
    this.rows = rows;
    this.place = place;
    this.setVisible(true);
    this.render();
    return this.rect;
  }

  private buttonAt(i: number): { btn: Button; sig: string } {
    while (this.buttons.length <= i) {
      const index = this.buttons.length;
      const btn = new Button(this.scene, 0, 0, {
        labelKey: 'ui.colony.close',
        fontSize: 15,
        onClick: () => {
          if (this.scroll.moved) return;
          this.actions[index]?.onClick();
        },
      }).setDepth(HUD_DEPTH + 13);
      btn.setVisible(false);
      this.buttons.push({ btn, sig: '' });
    }
    return this.buttons[i]!;
  }

  /** The pooled picture `i` set to a texture; null when the art is not loaded (the row then has no picture). */
  private artAt(
    i: number,
    key: string,
    locked: boolean,
  ): [Phaser.GameObjects.Image, Phaser.GameObjects.Image | null] | null {
    // soldiers' pixel busts are made on demand (one per soldier)
    if (!ensurePixelTexture(this.scene, key, PORTRAIT_W, DPR)) return null;
    while (this.arts.length <= i) {
      this.arts.push(
        this.scene.add
          .image(0, 0, key)
          .setDepth(HUD_DEPTH + 12)
          .setVisible(false),
      );
      this.locks.push(
        this.scene.add
          .image(0, 0, key)
          .setDepth(HUD_DEPTH + 13)
          .setVisible(false),
      );
    }
    const img = this.arts[i]!.setTexture(key);
    const lock = this.locks[i]!;
    if (locked && this.scene.textures.exists(LOCK_KEY)) {
      lock.setTexture(LOCK_KEY);
      return [img, lock];
    }
    lock.setVisible(false);
    return [img, null];
  }

  private reasonAt(i: number): Phaser.GameObjects.Text {
    while (this.reasons.length <= i) {
      const r = text(this.scene, FONT_MONO, 11, COLORS.textDim).setDepth(HUD_DEPTH + 12);
      r.setVisible(false);
      this.reasons.push(r);
    }
    return this.reasons[i]!;
  }

  /** The sheet as a screen reader has it: every row and button, in view or scrolled off. */
  private speech(): SpokenSheet | null {
    if (!this.visible) return null;
    const words = (r: Row) => spokenText([r.text, r.value].filter(Boolean).join(': '));
    return {
      heading: this.rows.filter((r) => r.kind === 'title').map(words)[0] ?? '',
      rows: this.rows.filter((r) => r.kind !== 'title' && r.kind !== 'bar').map(words),
      actions: this.actions.map((a, i) => ({
        id: a.id,
        label: spokenText(t(a.labelKey, a.vars)),
        enabled: a.enabled,
        ...(a.enabled
          ? a.noteKey
            ? { label: spokenText(`${t(a.labelKey, a.vars)}. ${t(a.noteKey)}`) }
            : {}
          : a.reasonKey
            ? { reason: t(a.reasonKey, a.reasonVars) }
            : {}),
        press: () => {
          if (a.enabled) a.onClick();
        },
        rect: () => {
          const btn = this.buttons[i]?.btn;
          if (!btn?.visible) return null;
          return {
            x: btn.x - btn.width / 2,
            y: btn.y - btn.height / 2,
            w: btn.width,
            h: btn.height,
          };
        },
      })),
      owns: [
        ...this.buttons.map((b) => b.btn),
        ...this.slots.flatMap((s) => [s.left, s.right]),
        ...this.reasons,
      ],
    };
  }

  /** Re-render with the last placement (rows changed or the screen resized). */
  render(): void {
    const place = this.place;
    if (!place || !this.visible) return;
    const w = place.mode === 'side' ? SIDE_PANEL_W : place.screenW;
    const x = place.mode === 'side' ? place.screenW - w : 0;
    const maxH = place.screenH - place.top - place.bottom;
    const limit =
      place.mode === 'side'
        ? maxH
        : Math.min(maxH, Math.round(place.screenH * (place.sheetFrac ?? 0.6)));
    const inner = w - PANEL_PAD * 2;
    const closeW = this.close.width;
    const placed: Placed[] = [];
    this.pinnedBottom = 0;
    let y = PANEL_PAD;
    // action buttons: one per line, or two per row on a sheet with more than two
    const acts = this.actions;
    const usedReasons = new Set<number>();
    let artUsed = 0;
    const layoutActions = (): void => {
      this.actionsY = y;
      const cols = place.mode === 'sheet' && acts.length > 2 ? 2 : 1;
      const gap = 8;
      const bw = cols === 2 ? Math.floor((inner - gap) / 2) : inner;
      if (acts.length > 0) y += 6;
      // one reason shared by several disabled buttons is shown once, under the group
      const counts = new Map<string, number>();
      for (const a of acts) {
        if (!a.enabled && a.reasonKey && !a.reasonVars) {
          counts.set(a.reasonKey, (counts.get(a.reasonKey) ?? 0) + 1);
        }
      }
      const shared = [...counts].filter(([, n]) => n > 1).map(([k]) => k);
      for (let i = 0; i < acts.length; i += cols) {
        let rowH = 0;
        const group: { btn: Button; reason?: Phaser.GameObjects.Text; col: number }[] = [];
        for (let c = 0; c < cols && i + c < acts.length; c++) {
          const a = acts[i + c]!;
          const entry = this.buttonAt(i + c);
          const sig = `${a.labelKey}|${JSON.stringify(a.vars ?? {})}|${a.primary ?? ''}|${a.danger ?? ''}|${a.small ?? ''}|${bw}`;
          if (sig !== entry.sig) {
            entry.sig = sig;
            entry.btn.setLabel(a.labelKey, a.vars).setStyle({
              primary: a.primary,
              danger: a.danger,
              width: buttonWidth(a, bw),
            });
          }
          entry.btn.setEnabled(a.enabled);
          let reason: Phaser.GameObjects.Text | undefined;
          if (!a.enabled && a.reasonKey && !shared.includes(a.reasonKey)) {
            usedReasons.add(i + c);
            reason = this.reasonAt(i + c).setColor(COLORS.textDim);
            reason.setWordWrapWidth(bw - 4).setText(t(a.reasonKey, a.reasonVars));
          } else if (a.enabled && a.noteKey) {
            // what pressing it risks, under the button that chooses it
            usedReasons.add(i + c);
            reason = this.reasonAt(i + c).setColor(COLORS.amberCss);
            reason.setWordWrapWidth(bw - 4).setText(t(a.noteKey));
          }
          group.push({ btn: entry.btn, reason, col: c });
          rowH = Math.max(rowH, entry.btn.height + (reason ? reason.height + 2 : 0));
        }
        for (const g of group) {
          const bx = PANEL_PAD + g.col * (bw + gap);
          placed.push({ t: 'button', btn: g.btn, x: bx + bw / 2, y, h: g.btn.height });
          const icon = acts[i + g.col]!.icon;
          const pair = icon ? this.artAt(artUsed, icon, false) : null;
          if (pair) {
            artUsed++;
            const width = buttonWidth(acts[i + g.col]!, bw);
            placed.push({
              t: 'art',
              img: pair[0],
              lock: null,
              dim: false,
              pinned: false,
              x: bx + (bw - width) / 2 + 6,
              y: y + (g.btn.height - STORE_ICON / 2) / 2,
              w: STORE_ICON / 2,
              h: STORE_ICON / 2,
              above: true,
            });
          }
          if (g.reason)
            placed.push({
              t: 'reason',
              text: g.reason,
              x: bx + 2,
              y: y + g.btn.height + 2,
              h: g.reason.height,
            });
        }
        y += rowH + 6;
      }
      for (let i = 0; i < this.buttons.length; i++) {
        if (i >= acts.length) this.buttons[i]!.btn.setVisible(false);
      }
      shared.forEach((key, k) => {
        const idx = acts.length + k;
        usedReasons.add(idx);
        const r = this.reasonAt(idx).setColor(COLORS.textDim);
        r.setWordWrapWidth(inner - 4).setText(t(key));
        placed.push({ t: 'reason', text: r, x: PANEL_PAD + 2, y, h: r.height });
        y += r.height + 6;
      });
    };
    let used = 0;
    let actionsDone = false;
    // a sheet headed by a picture keeps the Close button's strip to itself
    if (this.rows[0]?.art?.banner) {
      y = PANEL_PAD + this.close.height + 4;
      this.pinnedBottom = y;
    }
    let headerRows = 0;
    while (
      headerRows < this.rows.length &&
      (['title', 'sub'].includes(this.rows[headerRows]!.kind) || this.rows[headerRows]!.top)
    )
      headerRows++;
    for (const [rowIndex, row] of this.rows.entries()) {
      if (place.actionsFirst && !actionsDone && rowIndex === headerRows) {
        actionsDone = true;
        layoutActions();
      }
      if (row.kind === 'card') {
        // A picture on its own line, as wide as the sheet allows (never past its nominal size).
        const pair = row.art ? this.artAt(artUsed, row.art.key, false) : null;
        if (pair) {
          artUsed++;
          const own = row.art?.w && row.art.h ? { w: row.art.w, h: row.art.h } : null;
          // A pixel picture with its own size keeps its art px whole.
          const cw = own
            ? Math.round(own.w * pixelCardScale(Math.min(1, inner / own.w), DPR))
            : Math.min(inner, CARD_W);
          const ch = Math.round((cw * (own?.h ?? CARD_H)) / (own?.w ?? CARD_W));
          placed.push({
            t: 'art',
            img: pair[0],
            lock: null,
            dim: false,
            pinned: false,
            x: PANEL_PAD + (inner - cw) / 2,
            y: y + 2,
            w: cw,
            h: ch,
          });
          y += ch + 8;
        }
        continue;
      }
      const icon = row.art ? this.artAt(artUsed, row.art.key, row.art.lock === true) : null;
      const large = icon !== null && row.art?.large === true;
      // a picture with its own size (a pack of Cryo-stock) is drawn at it
      const own = icon && !large && row.art?.w && row.art.h ? { w: row.art.w, h: row.art.h } : null;
      const indent = !icon
        ? 0
        : large
          ? PORTRAIT_INDENT
          : own
            ? own.w + ICON_INDENT - ICON_SIZE
            : ICON_INDENT;
      const slot = this.slot(used);
      this.styleSlot(slot, row.kind);
      const titleW = row.kind === 'title' ? inner - closeW - 8 : inner;
      let top = y;
      if (row.kind === 'head') top += 8;
      if (row.kind === 'bar') {
        placed.push({
          t: 'bar',
          x: PANEL_PAD,
          y: top + 2,
          h: 10,
          frac: row.frac ?? 0,
          tone: row.tone,
        });
        slot.left.setText('');
        slot.right.setText('');
        y = top + 14;
        used++;
        continue;
      }
      slot.right.setText(row.kind === 'kv' ? (row.value ?? '') : '');
      const rightW = row.kind === 'kv' ? slot.right.width : 0;
      slot.left.setWordWrapWidth(
        row.kind === 'kv' ? Math.max(60, inner - indent - rightW - 10) : titleW - indent,
      );
      slot.left.setText(row.text);
      // a long word in the title must not run under the Close button
      if (row.kind === 'title') fitText(slot.left, titleW - indent);
      else slot.left.setScale(1);
      const h = Math.max(
        slot.left.displayHeight,
        row.kind === 'kv' ? slot.right.height : 0,
        icon ? (large ? PORTRAIT_H : (own?.h ?? ICON_SIZE)) : 0,
      );
      if (icon && row.art) {
        artUsed++;
        placed.push({
          t: 'art',
          img: icon[0],
          lock: icon[1],
          dim: row.art.dim === true,
          x: PANEL_PAD,
          y: top,
          w: large ? PORTRAIT_W : (own?.w ?? ICON_SIZE),
          h: large ? PORTRAIT_H : (own?.h ?? ICON_SIZE),
          pinned: row.kind === 'title' && rowIndex === 0,
        });
      }
      placed.push({
        t: 'slot',
        slot,
        x: PANEL_PAD + indent,
        y: top,
        h,
        right: w - PANEL_PAD,
        pinned: row.kind === 'title' && rowIndex === 0,
      });
      y =
        top +
        h +
        (row.kind === 'title'
          ? 6
          : row.kind === 'kv'
            ? 3
            : row.kind === 'dim' || row.kind === 'sub'
              ? 5
              : 2);
      // the Close button sits beside the title: the rows below start under it
      if (row.kind === 'title' && rowIndex === 0) {
        y = Math.max(y, PANEL_PAD + this.close.height + 4);
        this.pinnedBottom = y;
      }
      used++;
    }
    for (let i = used; i < this.slots.length; i++) {
      this.slots[i]!.left.setVisible(false);
      this.slots[i]!.right.setVisible(false);
    }
    for (let i = artUsed; i < this.arts.length; i++) {
      this.arts[i]!.setVisible(false);
      this.locks[i]!.setVisible(false);
    }
    if (!actionsDone) layoutActions();
    for (let i = 0; i < this.reasons.length; i++) {
      if (!usedReasons.has(i)) this.reasons[i]!.setVisible(false);
    }

    const contentH = y + PANEL_PAD - 6;
    const h = place.mode === 'side' ? maxH : Math.min(limit, contentH);
    const py = place.mode === 'side' ? place.top : place.screenH - place.bottom - h;
    this.scroll.setMax(contentH - h);
    this.placed = placed;
    this.solid.setPosition(x, py).setSize(w, h);
    this.box.setSize(w, h).setPosition(x, py);
    this.close.setPosition(x + w - PANEL_PAD - closeW / 2, py + PANEL_PAD + 16);
    this.rect = { x, y: py, w, h };
    this.applyPlaced();
  }

  /** Position everything for the current scroll; rows outside the scrolling area are hidden. */
  private applyPlaced(): void {
    const { x: px, y: py, h } = this.rect;
    const off = this.scroll.offset;
    const inner = this.rect.w - PANEL_PAD * 2;
    this.bars.clear();
    for (const p of this.placed) {
      const pinned = (p.t === 'slot' || p.t === 'art') && p.pinned;
      const ty = p.y - (pinned ? 0 : off);
      const show =
        pinned || (ty >= this.pinnedBottom - 2 && ty + p.h <= h - 4 - this.scroll.reserve);
      switch (p.t) {
        case 'slot':
          p.slot.left.setPosition(px + p.x, py + ty).setVisible(show);
          p.slot.right
            .setPosition(px + p.right, py + ty + 2)
            .setVisible(show && p.slot.right.text !== '');
          break;
        case 'bar':
          if (show) this.drawBar(px + p.x, py + ty, inner, p.frac, p.tone);
          break;
        case 'button':
          p.btn.setPosition(px + p.x, py + ty + p.h / 2).setVisible(show);
          break;
        case 'reason':
          p.text.setPosition(px + p.x, py + ty).setVisible(show);
          break;
        case 'art':
          p.img
            .setDepth(HUD_DEPTH + (p.above ? 14 : 12))
            .setPosition(px + p.x + p.w / 2, py + ty + p.h / 2)
            .setDisplaySize(p.w, p.h)
            .setAlpha(p.dim ? 0.45 : 1)
            .setVisible(show);
          if (p.lock) {
            p.lock
              .setPosition(px + p.x + p.w / 2, py + ty + p.h / 2)
              .setDisplaySize(p.w, p.h)
              .setVisible(show);
          }
          break;
      }
    }
  }

  private drawBar(x: number, y: number, w: number, frac: number, tone: Row['tone']): void {
    const colour = tone === 'good' ? PALETTE.hpGood : tone === 'bad' ? COLORS.danger : COLORS.amber;
    this.bars.fillStyle(0x05080d, 1).fillRect(x, y, w, 8);
    this.bars.fillStyle(colour, 1).fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 8);
    if (tone === 'bad') hatch(this.bars, x, y, Math.max(0, Math.min(1, frac)) * w, 8);
    this.bars.lineStyle(1, COLORS.steel, lineAlpha(0.6)).strokeRect(x + 0.5, y + 0.5, w - 1, 7);
  }

  private slot(i: number): Slot {
    while (this.slots.length <= i) {
      const left = text(this.scene, FONT_DISPLAY, 15, COLORS.text).setDepth(HUD_DEPTH + 12);
      const right = text(this.scene, FONT_MONO, 12, COLORS.text)
        .setOrigin(1, 0)
        .setDepth(HUD_DEPTH + 12);
      this.slots.push({ kind: '', left, right });
    }
    return this.slots[i]!;
  }

  private styleSlot(slot: Slot, kind: Row['kind']): void {
    if (slot.kind === kind) return;
    slot.kind = kind;
    const L = slot.left;
    switch (kind) {
      case 'title':
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(24),
          fontStyle: 'bold',
          color: COLORS.text,
        });
        break;
      case 'sub':
        L.setStyle({
          fontFamily: FONT_MONO,
          fontSize: fontPx(12),
          fontStyle: 'normal',
          color: COLORS.textDim,
        });
        break;
      case 'head':
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(15),
          fontStyle: 'bold',
          color: COLORS.amberCss,
        });
        L.setLetterSpacing(1.5);
        break;
      case 'dim':
        L.setStyle({
          fontFamily: FONT_MONO,
          fontSize: fontPx(11),
          fontStyle: 'normal',
          color: COLORS.textDim,
        });
        break;
      case 'warn':
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(15),
          fontStyle: 'bold',
          color: COLORS.dangerCss,
        });
        break;
      default:
        L.setStyle({
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(15),
          fontStyle: 'normal',
          color: COLORS.text,
        });
    }
    if (kind !== 'head') L.setLetterSpacing(0);
    L.setResolution(DPR);
  }
}

// --- recent events line --------------------------------------------------------------------------------
export class EventLine {
  /** Screen rectangle of the line (zero size while hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly back: Phaser.GameObjects.Rectangle;
  private readonly label: Phaser.GameObjects.Text;
  private shownAt = -1e9;
  private wrapW = -1;

  constructor(scene: Phaser.Scene) {
    this.back = scene.add
      .rectangle(0, 0, 10, 10, COLORS.background, 0.78)
      .setOrigin(0, 0)
      .setDepth(HUD_DEPTH + 4);
    this.label = text(scene, FONT_MONO, 12, COLORS.text).setDepth(HUD_DEPTH + 5);
    this.objects.push(this.back, this.label);
    this.setVisible(false);
  }

  private setVisible(v: boolean): void {
    this.back.setVisible(v);
    this.label.setVisible(v);
  }

  /** Wrap the text to `wrap` px and say how tall it is then. */
  private wrapTo(wrap: number): number {
    if (wrap !== this.wrapW) {
      this.wrapW = wrap; // setting the width redraws the text: only when it changed
      this.label.setWordWrapWidth(wrap);
    }
    return this.label.height;
  }

  /** While something else has the floor (the opening's radio) a notice waits out of sight. */
  quiet = false;

  show(line: string, now: number): void {
    announce(line);
    this.label.setText(line);
    this.shownAt = now;
  }

  /**
   * Place the line at the top-left of the viewport; fade out after a while. It never stands on a button: it narrows
   * beside one, or waits out of sight until the way is clear.
   */
  place(x: number, y: number, maxW: number, now: number, buttons: readonly Rect[] = []): void {
    const age = now - this.shownAt;
    let visible = !this.quiet && this.label.text !== '' && age < 14_000;
    if (visible) {
      const fit = eventLineWidth(
        x,
        y,
        maxW,
        (w) => this.wrapTo(Math.max(80, w - 16)) + 10,
        buttons,
      );
      if (fit === null) visible = false;
      else this.wrapTo(Math.max(80, fit - 16));
    }
    this.setVisible(visible);
    this.rect = { x: 0, y: 0, w: 0, h: 0 };
    if (!visible) return;
    this.label.setPosition(x + 8, y + 5);
    this.back.setPosition(x, y).setSize(this.label.width + 16, this.label.height + 10);
    this.rect = { x, y, w: this.label.width + 16, h: this.label.height + 10 };
    const alpha = age > 11_000 ? 1 - (age - 11_000) / 3000 : 1;
    this.label.setAlpha(alpha);
    this.back.setAlpha(alpha);
  }
}
