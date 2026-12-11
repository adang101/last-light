import { describe, expect, it } from 'vitest';
import { SQUAD_CLASS } from '../../src/game/art3d/units/squad';
import { ART_KINDS } from '../../src/game/art/unitArt';
import { isVaelKind } from '../../src/game/art3d/units/vael';

describe('squad unit mapping', () => {
  it('gives every human art kind a squad class', () => {
    for (const k of ART_KINDS) {
      if (isVaelKind(k)) continue;
      expect(SQUAD_CLASS[k], k).toBeDefined();
    }
  });
});
