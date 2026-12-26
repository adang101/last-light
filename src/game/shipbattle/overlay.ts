/**
 * The words that lie over the fight without holding it: the lesson's hint, a story line or bark, and the arrows to
 * rooms in trouble off the view. None but an arrow takes a press.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { announce } from '../access/announce';
import { mute, speaks } from '../access/model';
import type { Rect } from '../colony/layout';
import { DPR } from '../ui/display';
import { fitText } from '../ui/fit';
import { FONT_DISPLAY, fontPx } from '../ui/theme';

export interface Trouble {
  id: string;
  name: string;
  trouble: 'incoming' | 'fire' | 'boarders' | 'breach';
  /** Smaller is more urgent. */
  urgency: number;
}

/** Off the view's left, right, top and bottom. */
export const WAYS = ['◀', '▶', '▲', '▼'] as const;

export class Overlay {
  private readonly hintText: Phaser.GameObjects.Text;
  private readonly lineText: Phaser.GameObjects.Text;
  private readonly arrows: { text: Phaser.GameObjects.Text; roomId: string }[] = [];

  constructor(
    scene: Phaser.Scene,
    layer: Phaser.GameObjects.Container,
    width: number,
    onArrow: (roomId: string) => void,
  ) {
    const words = (size: number, background: string) => {
      const o = scene.add
        .text(0, 0, '', {
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(size),
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: background,
          padding: { x: 10, y: 6 },
          wordWrap: { width: Math.min(440, width - 40) },
          align: 'center',
        })
        .setResolution(DPR)
        .setVisible(false);
      layer.add(o);
      return o;
    };
    for (let i = 0; i < WAYS.length; i++) {
      const text = scene.add
        .text(0, 0, '', {
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(15),
          fontStyle: 'bold',
          color: '#ffffff',
          backgroundColor: '#8c1d12',
          padding: { x: 6, y: 5 },
        })
        .setResolution(DPR)
        .setVisible(false);
      // a finger needs more than the words' own height
      text.setInteractive({
        useHandCursor: true,
        hitArea: new Phaser.Geom.Rectangle(0, -8, width, 46),
        hitAreaCallback: (area: Phaser.Geom.Rectangle, x: number, y: number) =>
          x >= 0 && x <= text.width && Phaser.Geom.Rectangle.Contains(area, x, y),
      });
      const arrow = { text, roomId: '' };
      text.on('pointerup', () => onArrow(arrow.roomId));
      speaks(text, () => ({
        id: text,
        label: text.text,
        enabled: true,
        press: () => onArrow(arrow.roomId),
        rect: () => ({ x: text.x, y: text.y, w: text.width, h: text.height }),
      }));
      this.arrows.push(arrow);
      layer.add(text);
    }
    this.hintText = mute(words(17, '#5a4300'));
    this.lineText = mute(words(16, '#0d1426ee'));
  }

  hint(words: string | null, x = 0, y = 0): void {
    this.hintText.setVisible(words !== null);
    if (words === null) return;
    if (this.hintText.text !== words) this.hintText.setText(words);
    this.hintText.setOrigin(0.5, 0).setPosition(x, y);
  }

  /** A line or a bark, standing on `y`. */
  line(words: string | null, x = 0, y = 0): void {
    this.lineText.setVisible(words !== null);
    if (words === null) return;
    if (this.lineText.text !== words) {
      this.lineText.setText(words);
      announce(words, 'polite', Date.now());
    }
    this.lineText.setOrigin(0.5, 1).setPosition(x, y);
  }

  /**
   * One arrow each way, naming the most urgent room that way and how many more, so that they never stack over the
   * ship. `top` is where the first line stands.
   */
  point(ways: readonly Trouble[][], view: Rect, top: number): void {
    ways.forEach((list, way) => {
      const a = this.arrows[way]!;
      if (list.length === 0) return void a.text.setVisible(false);
      list.sort((p, q) => p.urgency - q.urgency);
      const first = list[0]!;
      a.roomId = first.id;
      const key = `${list.length} ${first.id} ${first.trouble}`;
      if (a.text.getData('k') !== key) {
        a.text.setData('k', key);
        const what = `${first.name} · ${t(`shipbattle.ui.trouble.${first.trouble}`)}`;
        const more = list.length > 1 ? ` +${list.length - 1}` : '';
        a.text.setText(t('shipbattle.ui.arrow', { arrow: WAYS[way]!, what, more }));
      }
      fitText(a.text, view.w - 8);
      const w = a.text.displayWidth;
      const x = way === 0 ? view.x + 4 : way === 1 ? view.x + view.w - w - 4 : view.x + (view.w - w) / 2; // prettier-ignore
      // the two side arrows share a line where both are short enough
      const left = this.arrows[0]!.text;
      const crowded = way === 1 && left.visible && left.displayWidth + w + 12 > view.w;
      const line = way === 2 ? 2 : way === 3 ? 3 : crowded ? 1 : 0;
      a.text.setPosition(x, top + line * (a.text.height + 2)).setVisible(true);
    });
  }
}
