import type Phaser from 'phaser';
import { pointerXY } from '../ui/display';

const DRAG_THRESHOLD = 8;

/**
 * Vertical drag and wheel scrolling for a screen-space area (the detail panel, the Build menu). The area is
 * asked through `inside` so it can move or hide. `moved` stays true after a drag until the next press, so
 * buttons can ignore the tap that ends a scroll.
 */
export class ScrollDrag {
  offset = 0;
  max = 0;
  moved = false;
  private drag: { y: number; offset: number } | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly inside: (x: number, y: number) => boolean,
    private readonly onScroll: () => void,
  ) {
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.moved = false;
      const q = pointerXY(p);
      this.drag = this.inside(q.x, q.y) ? { y: q.y, offset: this.offset } : null;
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      const dy = pointerXY(p).y - this.drag.y;
      if (!this.moved && Math.abs(dy) > DRAG_THRESHOLD) this.moved = true;
      if (this.moved) this.set(this.drag.offset - dy);
    });
    const end = () => {
      this.drag = null;
    };
    scene.input.on('pointerup', end);
    scene.input.on('pointerupoutside', end);
    scene.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const q = pointerXY(p);
      if (this.inside(q.x, q.y) && this.max > 0) this.set(this.offset + dy);
    });
  }

  /** Set the largest offset (content height minus the visible height); keeps the offset in range. */
  setMax(max: number): void {
    this.max = Math.max(0, max);
    this.offset = Math.min(this.max, Math.max(0, this.offset));
  }

  reset(): void {
    this.offset = 0;
    this.drag = null;
  }

  private set(v: number): void {
    const next = Math.min(this.max, Math.max(0, v));
    if (next === this.offset) return;
    this.offset = next;
    this.onScroll();
  }
}
