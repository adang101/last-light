import { describe, expect, it } from 'vitest';
import { resolveMood } from '../src/shared/battle/mood';
import { moodMapId } from '../src/game/art/lightMood';
import { M1_SKIRMISH } from '../src/data/maps/m1_skirmish';

describe('mood resolution', () => {
  it('defaults to day', () => {
    expect(resolveMood({})).toBe('day');
    expect(resolveMood(M1_SKIRMISH)).toBe('day');
  });
  it('uses the map mood', () => {
    expect(resolveMood({ mood: 'night' }, '?seed=1')).toBe('night');
  });
  it('lets a valid URL override win and ignores junk', () => {
    expect(resolveMood({ mood: 'day' }, '?mood=dusk')).toBe('dusk');
    expect(resolveMood({ mood: 'night' }, '?mood=day')).toBe('day');
    expect(resolveMood({ mood: 'night' }, '?mood=purple')).toBe('night');
  });
  it('keys the bake cache by mood', () => {
    expect(moodMapId('m1', 'day')).toBe('m1');
    expect(moodMapId('m1', 'night')).not.toBe(moodMapId('m1', 'dusk'));
  });
});
