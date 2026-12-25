/**
 * The visible "⋯" for the long-press on a colonist (M4h). A long-press picks a colonist up to drop on a room; this
 * button, on the selected colonist's sheet, does the same by taps: it asks which room, and the next tap answers.
 */
import type Phaser from 'phaser';
import { Button } from '../ui/Button';
import { HUD_DEPTH } from './ColonyHud';

export class ColonistMore {
  /** The action's name (a screen reader mirror reads it later). */
  readonly nameKey = 'ui.access.colonist_more';
  private readonly button: Button;

  constructor(scene: Phaser.Scene, onClick: () => void) {
    this.button = new Button(scene, 0, 0, {
      labelKey: 'ui.access.more',
      fontSize: 22,
      minWidth: 44,
      minHeight: 44,
      padX: 6,
      onClick,
    }).setDepth(HUD_DEPTH + 14);
    this.button.setVisible(false);
  }

  /** Show it at a screen point, or hide it. */
  place(at: { x: number; y: number } | null): void {
    this.button.setVisible(at !== null);
    if (at) this.button.setPosition(at.x, at.y);
  }

  /** Where it is, while shown (dev hook and tests). */
  point(): { x: number; y: number } | null {
    return this.button.visible ? { x: this.button.x, y: this.button.y } : null;
  }
}
