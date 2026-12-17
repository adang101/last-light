/**
 * Repair scaffolding over a Wrecked room (M3e): the construction scaffold's steel frame, but a repair job, not a
 * build: patch plates bolted over the torn wall, a welding rig with its arc lit, a cable spool and a work lamp.
 * Same layout as the room (`roomSize(n)`), drawn over the Wrecked overlay.
 */
import { Scene } from 'three';
import type { Foundry } from '../foundry';
import type { Mats } from './mats';
import { Parts } from './parts';
import { CWU, TOPY } from './roomKit';
import { disposeGeometry, lightScene, renderView, ROOM_SHEAR } from './stage';

export function bakeRepair(f: Foundry, M: Mats, n: number, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const W = n * CWU;
  const steel = M.solid(0x8d99a6, { metal: 0.7, rough: 0.45 });
  const dark = M.solid(0x3a4350, { metal: 0.6 });
  const hazard = M.textured('hazard', 0xe0a820, 0.5, { rough: 0.6 });
  const plank = M.textured('weave', 0x9a7b4f, 0.5, { rough: 0.9 });
  const patch = M.textured('steel', 0xa4adb6, 1.2, { metal: 0.6, rough: 0.4 });
  const z = -1.2;
  // Fresh patch plates on the back wall, one or two per cell, each with a ring of bolts.
  for (let c = 0; c < n; c++) {
    const px = c * CWU + 1.2 + (c % 2) * 0.6;
    const py = 1.5 + (c % 2) * 0.3;
    P.span(patch, px, px + 1.3, py, py + 0.9, -2.5, -2.44, 0.01);
    for (const [bx, by] of [
      [0.1, 0.1],
      [1.2, 0.1],
      [0.1, 0.8],
      [1.2, 0.8],
      [0.65, 0.1],
      [0.65, 0.8],
    ] as const)
      P.tube(dark, px + bx, py + by - 0.02, -2.43, 0.03, 0.04, 6);
  }
  // Uprights every 2 units, two plank decks with rails and X braces (the shared scaffold language).
  for (let x = 0.4; x <= W - 0.39; x += Math.max(1.8, (W - 0.8) / Math.round((W - 0.8) / 2))) {
    P.box(steel, x, 0.02, z, 0.1, 3.0, 0.1);
    P.box(steel, x, 0.02, z - 0.9, 0.1, 3.0, 0.1);
  }
  for (const y of [1.0, 1.95]) {
    P.span(plank, 0.4, W - 0.4, y, y + 0.06, z - 0.9, z + 0.05);
    P.span(steel, 0.4, W - 0.4, y + 0.5, y + 0.55, z + 0.02, z + 0.08);
  }
  for (let x = 0.4; x < W - 0.5; x += 2) {
    const len = Math.hypot(2, 0.95);
    P.box(steel, x + 1, 1.03, z + 0.05, len, 0.06, 0.06, { rz: Math.atan2(0.95, 2) });
  }
  P.span(hazard, 0.3, W - 0.3, 2.62, 2.78, z, z + 0.08);
  // The welding rig on the upper deck: a gas bottle pair, a hose and the torch's arc at the patch.
  const wx = W * 0.62;
  P.tube(M.solid(0x6a7a52, { rough: 0.5, metal: 0.3 }), wx - 0.5, 2.01, z - 0.5, 0.11, 0.55, 10);
  P.tube(M.solid(0x8a4a2c, { rough: 0.5, metal: 0.3 }), wx - 0.25, 2.01, z - 0.5, 0.11, 0.55, 10);
  P.blob(M.glow(0xd8f2ff, 6), wx + 0.3, 2.45, -2.35, 0.08, 1, 1);
  P.blob(M.beam(0x9fd8ff, 0.35), wx + 0.3, 2.45, -2.3, 0.4, 1, 1);
  // A cable spool and a work lamp on the deck.
  P.pipeZ(M.solid(0x2e343b, { metal: 0.4 }), 1.0, 0.32, -0.7, 0.3, 0.32, 14);
  P.pipeZ(M.solid(0xd08a2a, { rough: 0.6 }), 1.0, 0.32, -0.7, 0.22, 0.34, 14);
  P.box(dark, W - 1.0, 0.02, -0.6, 0.06, 1.1, 0.06);
  P.span(dark, W - 1.25, W - 0.75, 1.1, 1.32, -0.68, -0.48);
  P.span(M.glow(0xffd27a, 3), W - 1.2, W - 0.8, 1.12, 1.3, -0.48, -0.46);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: 1.4,
    cz: -1,
    rx: W / 2 + 0.5,
    ry: 2,
    shadowMap: n >= 3 ? 2048 : 1024,
    key: 3.0,
  });
  const out = renderView(f, scene, { x0: 0, x1: W, y0: 0, y1: TOPY, shear: ROOM_SHEAR }, scale, {
    shadows: false,
  });
  rig.dispose();
  disposeGeometry(scene);
  return out;
}
