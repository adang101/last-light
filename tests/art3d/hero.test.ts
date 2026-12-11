import { describe, expect, it } from 'vitest';
import { SOLDIER_LOOK, GAME_LOD } from '../../src/game/art3d/hero/units';
import { ART_KINDS } from '../../src/game/art/unitArt';

describe('hero unit mapping', () => {
  it('gives every human art kind a look and keeps the in-game detail budget low', () => {
    for (const k of ART_KINDS) {
      if (k === 'mote' || k === 'skitter' || k === 'warden') continue;
      expect(SOLDIER_LOOK[k], k).toBeDefined();
    }
    expect(GAME_LOD).toBeLessThan(0.5);
  });
});
