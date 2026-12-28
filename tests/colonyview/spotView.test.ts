import { describe, expect, it } from 'vitest';
import { spotView } from '../../src/game/colony/feel/camera';

const steps = [1 / 3, 2 / 3, 4 / 3];
const vp = { x: 0, y: 140, w: 360, h: 444 };
// what is left under a prompt
const free = { x: 0, y: 236, w: 360, h: 348 };
const view = { zoom: 2 / 3, scrollX: 0, scrollY: 0 };

/** A box's place on screen under a view. */
const shown = (b: { x: number; y: number; w: number; h: number }, v: typeof view) => ({
  left: vp.x + (b.x - v.scrollX) * v.zoom,
  top: vp.y + (b.y - v.scrollY) * v.zoom,
  right: vp.x + (b.x + b.w - v.scrollX) * v.zoom,
  bottom: vp.y + (b.y + b.h - v.scrollY) * v.zoom,
});

const inFree = (b: { x: number; y: number; w: number; h: number }, v: typeof view) => {
  const s = shown(b, v);
  return (
    s.left >= free.x && s.right <= free.x + free.w && s.top >= free.y && s.bottom <= free.y + free.h
  );
};

describe('bringing a build spot into view', () => {
  const tall = (x: number, y: number) => ({ x, y, w: 256, h: 540 });

  it('moves nothing when a spot already stands whole under the prompt', () => {
    expect(spotView([{ x: 20, y: 160, w: 128, h: 100 }], view, vp, free, steps)).toBeNull();
  });

  it('does not count a spot the prompt covers', () => {
    const under = { x: 20, y: 40, w: 128, h: 100 };
    const to = spotView([under], view, vp, free, steps)!;
    expect(inFree(under, to)).toBe(true);
    expect(to.zoom).toBe(view.zoom);
  });

  it('goes to the nearest spot and further out until it stands whole', () => {
    const near = tall(0, 600);
    const far = tall(2000, 600);
    const to = spotView([far, near], view, vp, free, steps)!;
    expect(to.zoom).toBeLessThan(view.zoom);
    expect(inFree(near, to)).toBe(true);
  });

  it('has nothing to show without a spot', () => {
    expect(spotView([], view, vp, free, steps)).toBeNull();
  });
});
