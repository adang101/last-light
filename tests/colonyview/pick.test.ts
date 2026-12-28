import { describe, expect, it } from 'vitest';
import { pickPerson, TRAIL_S } from '../../src/game/colony/feel/pick';

// at zoom 1 the reach is 24 world px to each side
const HW = 24;
const walker = { id: 'w', x: 500, y: 300, vx: -210 };
const trail = 210 * TRAIL_S;
const at = (
  x: number,
  ...people: Parameters<typeof pickPerson>[0] extends Iterable<infer P> ? P[] : never
) => pickPerson(people, x, 280, 1);

describe('picking up somebody who is walking', () => {
  it('reaches behind a walker to where they were 0.3 s ago, and no further', () => {
    // going left, so behind is to the right
    expect(at(500 + HW + trail - 1, walker)).toBe('w');
    expect(at(500 + HW + trail + 1, walker)).toBeNull();
    expect(at(500 - HW - 1, walker)).toBeNull();
    const right = { ...walker, vx: 210 };
    expect(at(500 - HW - trail + 1, right)).toBe('w');
    expect(at(500 + HW + 1, right)).toBeNull();
  });

  it('reaches nobody further who is standing', () => {
    expect(at(500 + HW - 1, { ...walker, vx: 0 })).toBe('w');
    expect(at(500 + HW + 1, { ...walker, vx: 0 })).toBeNull();
  });

  it('gives someone under the press the pick over a walker passing by', () => {
    const still = { id: 's', x: 560, y: 300, vx: 0 };
    expect(at(540, walker, still)).toBe('s');
    expect(at(540, still, walker)).toBe('s');
    expect(at(535, walker, still)).toBe('w'); // nobody stands there: the walker's trail
  });

  it('keeps to the floor the walker is on', () => {
    expect(pickPerson([walker], 540, 200, 1)).toBeNull();
    expect(pickPerson([walker], 540, 320, 1)).toBeNull();
  });
});
