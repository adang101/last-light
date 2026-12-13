/** Construction scaffold, drawn over a room that is being built or upgraded: an open steel frame with hazard tape. */
import { Scene } from 'three';
import type { Foundry } from '../foundry';
import type { Mats } from './mats';
import { Parts } from './parts';
import { disposeGeometry, lightScene, renderView } from './stage';

export function bakeScaffold(f: Foundry, M: Mats, n: number, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const W = n * 4;
  const steel = M.solid(0x8d99a6, { metal: 0.7, rough: 0.45 });
  const dark = M.solid(0x3a4350, { metal: 0.6 });
  const hazard = M.textured('hazard', 0xe0a820, 0.5, { rough: 0.6 });
  const plank = M.textured('weave', 0x9a7b4f, 0.5, { rough: 0.9 });
  // Uprights every 2 units, in front of the room.
  for (let x = 0; x <= W + 0.01; x += 2) P.box(steel, x, 0.02, 0.1, 0.1, 2.9, 0.1);
  // Two decks of planks with a rail, and X braces in each bay.
  for (const y of [0.95, 1.85]) {
    P.span(plank, 0.1, W - 0.1, y, y + 0.06, 0.02, 0.32);
    P.span(steel, 0, W, y + 0.5, y + 0.56, 0.1, 0.16);
    P.span(steel, 0, W, y + 0.25, y + 0.29, 0.1, 0.14);
  }
  for (let x = 0; x < W - 0.01; x += 2) {
    const len = Math.hypot(2, 0.9);
    P.box(steel, x + 1, 0.98, 0.1, len, 0.06, 0.06, { rz: Math.atan2(0.9, 2) });
    P.box(steel, x + 1, 0.98, 0.1, len, 0.06, 0.06, { rz: -Math.atan2(0.9, 2) });
  }
  // Hazard tape across the top and a pair of work lights.
  P.span(hazard, -0.05, W + 0.05, 2.5, 2.68, 0.1, 0.16);
  for (const x of [W * 0.25, W * 0.75]) {
    P.span(dark, x - 0.2, x + 0.2, 2.2, 2.4, 0.08, 0.2);
    P.span(M.glow(0xffd27a, 3), x - 0.16, x + 0.16, 2.12, 2.2, 0.1, 0.18);
  }
  // A tarp draped on one bay and a pair of cones on the deck.
  P.span(M.glass(0xe0a050, 0.32), 0.1, Math.min(W, 4) - 0.1, 0.3, 0.9, 0.12, 0.14);
  P.cone(M.solid(0xff7a2a), 0.6, 1.01, 0.18, 0.09, 0.22, 6);
  P.cone(M.solid(0xff7a2a), W - 0.6, 0.01, 0.2, 0.1, 0.26, 6);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: 1.4,
    cz: 0,
    rx: W / 2 + 0.5,
    ry: 2,
    shadowMap: n >= 3 ? 2048 : 1024,
    key: 3.2,
  });
  const out = renderView(f, scene, { x0: -0.2, x1: W + 0.2, y0: 0, y1: 3.3 }, scale, {
    shadows: false,
  });
  rig.dispose();
  disposeGeometry(scene);
  return out;
}
