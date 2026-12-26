/** The "?" card (M4k): every key that runs the ship. Esc, "?" or a tap closes it. */
import Phaser from 'phaser';
import { t } from '../../../i18n';
import { isModal, mute } from '../../access/model';
import { Button } from '../../ui/Button';
import { DPR, viewSize } from '../../ui/display';
import { HoloRect } from '../../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx } from '../../ui/theme';
import { HUD_DEPTH } from '../ColonyHud';
import { KEY_HELP } from './shortcuts';

type KeyRow = { keys: string; labelKey: string };

const DEPTH = HUD_DEPTH + 45;
const PAD = 14;
const GAP = 16;

export class KeysCard {
  private objs: (Phaser.GameObjects.GameObject | HoloRect)[] = [];
  private rows: readonly KeyRow[] = KEY_HELP;
  private titleKey = 'ui.keys.title';

  constructor(private readonly scene: Phaser.Scene) {}

  get isOpen(): boolean {
    return this.objs.length > 0;
  }

  close(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /**
   * `from` is the first row of this page: large text on a short screen shows the list in pages. Another screen gives
   * its own rows and title.
   */
  open(from = 0, rows = this.rows, titleKey = this.titleKey): void {
    this.close();
    this.rows = rows;
    this.titleKey = titleKey;
    const scene = this.scene;
    const { w, h } = viewSize(scene);
    const add = <T extends Phaser.GameObjects.GameObject | HoloRect>(o: T): T => {
      this.objs.push(o);
      return o;
    };
    const veil = add(
      scene.add
        .rectangle(0, 0, w, h, 0x05070b, 0.7)
        .setOrigin(0, 0)
        .setDepth(DEPTH)
        .setInteractive(),
    );
    isModal(mute(veil));
    veil.on('pointerup', () => this.close());
    const box = add(new HoloRect(scene, 'panel', true).setDepth(DEPTH + 1));
    const text = (s: string, size: number, color: string, wrap: number, font = FONT_MONO) =>
      add(
        scene.add
          .text(0, 0, s, {
            fontFamily: font,
            fontSize: fontPx(size),
            color,
            wordWrap: { width: wrap },
          })
          .setResolution(DPR)
          .setDepth(DEPTH + 2),
      );
    const cw = Math.min(w - 16, 560);
    const keyW = Math.min(190, Math.floor((cw - PAD * 2) * 0.36));
    const whatW = cw - PAD * 2 - keyW - GAP;
    const title = text(t(this.titleKey), 20, COLORS.text, cw - PAD * 2, FONT_DISPLAY);
    const button = (labelKey: string, onClick: () => void) =>
      add(
        new Button(scene, 0, 0, { labelKey, fontSize: 14, minWidth: 120, onClick }).setDepth(
          DEPTH + 3,
        ),
      );
    const close = button('ui.colony.close', () => this.close());
    const room = h - 16 - PAD * 3 - title.height - close.height;
    let used = 0;
    let next = from;
    const shown: { keys: Phaser.GameObjects.Text; what: Phaser.GameObjects.Text; h: number }[] = [];
    for (const r of this.rows.slice(from)) {
      const keys = text(r.keys, 14, COLORS.amberCss, keyW);
      const what = text(t(r.labelKey), 14, COLORS.text, whatW);
      const rowH = Math.max(keys.height, what.height) + 8;
      if (shown.length > 0 && used + rowH > room) {
        keys.setVisible(false);
        what.setVisible(false);
        break;
      }
      shown.push({ keys, what, h: rowH });
      used += rowH;
      next++;
    }
    // a second button turns the page, back to the first after the last
    const paged = from > 0 || next < this.rows.length;
    const more = paged
      ? button('ui.access.more_words', () => this.open(next < this.rows.length ? next : 0))
      : null;
    const ch = PAD * 3 + title.height + used + close.height;
    const x = Math.round((w - cw) / 2);
    const y = Math.round(Math.max(8, (h - ch) / 2));
    box.setSize(cw, ch).setPosition(x, y);
    title.setPosition(x + PAD, y + PAD);
    let ry = y + PAD * 2 + title.height;
    for (const r of shown) {
      r.keys.setPosition(x + PAD, ry);
      r.what.setPosition(x + PAD + keyW + GAP, ry);
      ry += r.h;
    }
    const by = y + ch - PAD / 2 - close.height / 2;
    close.setPosition(more ? x + cw / 2 + close.width / 2 + 6 : x + cw / 2, by);
    more?.setPosition(x + cw / 2 - more.width / 2 - 6, by);
  }
}
