import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SQUAD_CLASS } from '../../src/game/art3d/units/squad';
import { ART_KINDS } from '../../src/game/art/unitArt';
import { isVaelKind } from '../../src/game/art3d/units/vael';
import { makeUnit } from '../../src/game/art3d/units';
import { triCount } from '../../src/game/art3d/units/toy';

describe('squad unit mapping', () => {
  it('gives every human art kind a squad class', () => {
    for (const k of ART_KINDS) {
      if (isVaelKind(k)) continue;
      expect(SQUAD_CLASS[k], k).toBeDefined();
    }
  });
});

describe('toy unit models', () => {
  it('stay simple minifigures: 6 to 35 parts, under 5000 triangles, resting on the ground when downed', () => {
    for (const k of ART_KINDS) {
      const u = makeUnit(k);
      for (const p of ['idle', 'aim', 'downed'] as const) {
        u.pose(p);
        const { tris, meshes } = triCount(u.root);
        expect(meshes, `${k} ${p}`).toBeGreaterThanOrEqual(6);
        expect(meshes, `${k} ${p}`).toBeLessThanOrEqual(35);
        expect(tris, `${k} ${p}`).toBeLessThan(5000);
      }
      u.pose('downed');
      u.root.updateMatrixWorld(true);
      const b = new Box3().setFromObject(u.root, true);
      expect(Math.abs(b.min.y), k).toBeLessThan(0.05);
    }
  });
});
