/**
 * The tap path for every drag that scrolls (M4h): a button at the foot of a scrolling area that moves it on by a
 * page, and back to the start from the end. It shows only when there is more than fits.
 */
import type Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from './Button';
import { nextPage } from './tapPage';
import { MIN_TAP, textScale } from './theme';

export interface ScrollArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class TapScroll {
  private readonly button: Button;
  /** The height to keep free for the button under a scrolling area, so that it covers no words. */
  get room(): number {
    return this.button.height + 4;
  }

  private state = { offset: 0, max: 0, page: 1 };

  constructor(scene: Phaser.Scene, depth: number, onScroll: (offset: number) => void) {
    this.button = new Button(scene, 0, 0, {
      labelKey: 'ui.access.page_down',
      spoken: () =>
        t(this.state.offset >= this.state.max - 0.5 ? 'ui.access.to_top' : 'ui.access.next_page'),
      fontSize: 13,
      minWidth: MIN_TAP,
      minHeight: MIN_TAP,
      padX: 4,
      onClick: () => {
        const { offset, max, page } = this.state;
        onScroll(nextPage(offset, max, page));
      },
    }).setDepth(depth);
    this.button.setVisible(false);
  }

  /** Follow the area: `null`, nothing to scroll, or no window to scroll it in, hides the button. */
  place(
    area: ScrollArea | null,
    offset: number,
    max: number,
    // things are drawn whole, so large (and so tall) words are paged in shorter steps
    page = (area?.h ?? 0) * (textScale() > 1 ? 0.4 : 0.7),
  ): void {
    this.state = { offset, max, page };
    const show = area !== null && area.h >= MIN_TAP && max > 0;
    this.button.setVisible(show);
    if (!show) return;
    const end = offset >= max - 0.5;
    this.button.setLabel(end ? 'ui.access.page_up' : 'ui.access.page_down');
    // in the strip the area's owner kept free below it (`room`)
    this.button.setPosition(
      area.x + area.w - this.button.width / 2 - 4,
      area.y + area.h + this.room - this.button.height / 2 - 2,
    );
  }

  hide(): void {
    this.button.setVisible(false);
  }

  /** Where it is, while shown (dev hook and tests). */
  point(): { x: number; y: number } | null {
    return this.button.visible ? { x: this.button.x, y: this.button.y } : null;
  }
}
