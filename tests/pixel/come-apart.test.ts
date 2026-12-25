import { describe, expect, it } from 'vitest';
import { comeApart, lowest } from '../../src/game/pixel/model';
import { PEARL, TEAL, VIOLET } from '../../src/game/pixel/palette';
import { PIXEL_UNITS, unitModel } from '../../src/game/pixel/units';

const KINDS = ['mote', 'skitter', 'warden', 'colossus', 'skiff', 'hierarch', 'kel_vas'] as const;

describe('a destroyed construct', () => {
  it('sheds its plates, keeps its frame, and nothing falls through the ground', () => {
    const spec = PIXEL_UNITS.warden;
    const body = unitModel({ ...spec, apart: undefined }, 'S', 'downed', 0);
    const wreck = comeApart(body, PEARL, { spread: 4, tip: 0.4, sink: 0.5 });
    const frame = (ps: typeof body.prims) => ps.filter((q) => q.ramp === VIOLET).map((q) => q.c);
    expect(wreck.prims).toHaveLength(body.prims.length);
    expect(frame(wreck.prims)).toEqual(expect.arrayContaining(frame(body.prims).slice(0, 3)));
    const plates = wreck.prims.filter((q) => q.ramp === PEARL);
    expect(plates.some((q, i) => q.c !== body.prims.filter((k) => k.ramp === PEARL)[i]?.c)).toBe(
      true,
    );
    expect(lowest(wreck.prims)).toBeGreaterThan(-1);
    expect(comeApart(body, PEARL, { spread: 4, tip: 0.4, sink: 0.5 })).toEqual(wreck);
  });

  it('goes dark: no light in the second frame above a dull ember', () => {
    for (const k of KINDS)
      for (const q of unitModel(PIXEL_UNITS[k], 'S', 'downed', 1).prims)
        if (q.ramp === TEAL) expect(q.glow ?? 0, k).toBeLessThanOrEqual(1);
  });

  it('shows where it was hit, on the side we see', () => {
    for (const k of KINDS)
      expect(unitModel(PIXEL_UNITS[k], 'S', 'hit', 0).overlays, k).toHaveLength(1);
  });
});
