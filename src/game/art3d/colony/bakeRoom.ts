/** Renders one room texture. */
import { Scene } from 'three';
import type { RoomTypeId, Tier } from '../../../shared/colony/types';
import { CELL_H, ROOM_PAD_TOP } from '../../colony/art';
import type { Foundry } from '../foundry';
import type { Mats } from './mats';
import { Parts } from './parts';
import { buildRoom } from './rooms';
import { CWU } from './roomKit';
import { ROOM_SHEAR, U, disposeGeometry, lightScene, renderView } from './stage';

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
  const spots = buildRoom(M, P, type, tier, n);
  scene.add(P.build());
  const W = n * CWU;
  const H = (CELL_H + ROOM_PAD_TOP) / U;
  const warm = type === 'quarters' || type === 'mess_hall';
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: 1.6,
    cz: -1.2,
    rx: W / 2 + 0.5,
    ry: 2.2,
    shadowMap: n >= 3 ? 2048 : 1024,
    key: 1.7,
    keyColor: warm ? 0xffd8b0 : 0xe8f0ff,
    fill: 0.9,
    fillColor: warm ? 0xe0a878 : 0x9fb4d4,
    hemiColor: warm ? 0xc8a888 : 0x9fb0c4,
    ambientColor: warm ? 0x907058 : 0x707890,
    ambient: 0.5,
    spots,
  });
  const out = renderView(f, scene, { x0: 0, x1: W, y0: 0, y1: H, shear: ROOM_SHEAR }, scale);
  rig.dispose();
  disposeGeometry(scene);
  vignette(out);
  return out;
}

/** Darken the corners so each room falls off into shadow (keeps the alpha). */
function vignette(cv: HTMLCanvasElement): void {
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.translate(cv.width / 2, cv.height * 0.55);
  g.scale(cv.width / cv.height, 1);
  const r = cv.height * 0.95;
  const grad = g.createRadialGradient(0, 0, r * 0.35, 0, 0, r);
  grad.addColorStop(0, 'rgba(4,6,10,0)');
  grad.addColorStop(1, 'rgba(4,6,10,0.45)');
  g.fillStyle = grad;
  g.fillRect(-cv.width, -cv.height, cv.width * 2, cv.height * 2);
  g.restore();
}
