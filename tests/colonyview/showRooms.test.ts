import { describe, expect, it } from 'vitest';
import { zoomToShow } from '../../src/game/colony/feel/camera';

describe('showing several rooms at once', () => {
  const steps = [0.5, 1, 1.5];
  const phone = { w: 360, h: 448 };

  it('keeps the zoom when they fit', () => {
    expect(zoomToShow({ w: 300, h: 120 }, phone, 1, steps)).toBe(1);
  });

  it('takes the closest step further out that holds them', () => {
    expect(zoomToShow({ w: 600, h: 120 }, phone, 1, steps)).toBe(0.5);
    expect(zoomToShow({ w: 300, h: 120 }, phone, 1.5, steps)).toBe(1);
  });

  it('goes past the steps when no step holds them', () => {
    expect(zoomToShow({ w: 900, h: 120 }, phone, 1, steps)).toBeCloseTo(0.4);
    expect(zoomToShow({ w: 300, h: 1120 }, phone, 1, steps)).toBeCloseTo(0.4);
  });
});
