/**
 * The notification bell in the colony's top bar (M4h): a `Button` whose words are the count of what needs an answer,
 * with a bell drawn over them.
 */
import type Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from './Button';
import { MIN_TAP } from './theme';

export const BELL_W = MIN_TAP;
const INK = 0xc4cacf;
const ALERT = 0xf0a93c;

export class BellButton extends Button {
  /** What the button does, in words (its own text is only the count). */
  readonly nameKey = 'ui.notices.open';
  private readonly glyph: Phaser.GameObjects.Graphics;
  private readonly said: { n: number };
  private total = -1;

  constructor(scene: Phaser.Scene, depth: number, onClick: () => void) {
    const said = { n: 0 };
    super(scene, 0, 0, {
      labelKey: 'ui.notices.bell',
      vars: { n: 0 },
      fontSize: 11,
      minWidth: BELL_W,
      padX: 2,
      onClick,
      spoken: () => t('ui.notices.spoken', said),
    });
    this.said = said;
    this.setDepth(depth);
    this.glyph = scene.add.graphics();
    this.add(this.glyph);
    this.setCount(0);
  }

  setCount(n: number): void {
    if (n === this.total) return;
    this.total = n;
    this.said.n = n;
    this.setLabel('ui.notices.bell', { n });
    // the count stands under the bell; with nothing to count the bell takes the middle
    const words = this.list[1] as Phaser.GameObjects.Text;
    words.setColor(n > 0 ? '#f0a93c' : '#c4cacf').setY(n > 0 ? 11 : 0);
    const y = n > 0 ? -8 : 0;
    const g = this.glyph;
    g.clear();
    g.fillStyle(n > 0 ? ALERT : INK, 1);
    g.fillRect(-1, y - 10, 2, 3);
    g.fillRect(-5, y - 7, 10, 3);
    g.fillRect(-7, y - 4, 14, 8);
    g.fillRect(-9, y + 4, 18, 3);
    g.fillRect(-2, y + 8, 4, 3);
  }

  get shownCount(): number {
    return this.total;
  }
}
