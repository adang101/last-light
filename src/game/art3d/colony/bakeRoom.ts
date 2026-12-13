/** Renders one room texture. */
import { Scene } from 'three';
import type { RoomTypeId, Tier } from '../../../shared/colony/types';
import type { Foundry } from '../foundry';
import type { Mats } from './mats';
import { Parts } from './parts';
import { ROOM_ACCENT, buildRoom } from './rooms';
import { disposeGeometry, lightScene, renderView } from './stage';

export function bakeRoomImage(
  f: Foundry,
  M: Mats,
  type: RoomTypeId,
  tier: Tier,
  n: number,
  scale: number,
): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  buildRoom(M, P, type, tier, n);
  scene.add(P.build());
  const W = n * 4;
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: 1.4,
    cz: -0.9,
    rx: W / 2 + 0.5,
    ry: 2,
    shadowMap: n >= 3 ? 2048 : 1024,
    accent: {
      color: ROOM_ACCENT[type],
      intensity: tier === 2 ? 1.6 : 1.1,
      positions: [
        [W * 0.28, 1.9, -0.5],
        [W * 0.72, 1.9, -0.5],
      ],
    },
  });
  const out = renderView(f, scene, { x0: -0.2, x1: W + 0.2, y0: 0, y1: 3.3 }, scale);
  rig.dispose();
  disposeGeometry(scene);
  return out;
}
