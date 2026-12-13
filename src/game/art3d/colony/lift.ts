/**
 * The lift: a steel lattice shaft (tiled storey by storey), the pit, the open cage car and the fortified
 * head-frame entrance at the canyon rim. Scenery only (the rules never see it).
 */
import { Scene } from 'three';
import { CELL_H, LIFT_CAR_H, LIFT_CAR_W, LIFT_HEAD_H, LIFT_W, SLAB_H } from '../../colony/art';
import type { Foundry } from '../foundry';
import { C, F, D, steel } from './roomKit';
import type { Mats } from './mats';
import { Parts } from './parts';
import { ROOM_SHEAR, U, disposeGeometry, lightScene, renderView } from './stage';

const LW = LIFT_W / U; // 2.8
const STOREY = (CELL_H + SLAB_H) / U; // 4.5

function fin(scene: Scene, rig: { dispose(): void }): void {
  rig.dispose();
  disposeGeometry(scene);
}

/** A tiny Ctx-less helper: lattice diagonal between two points in the x-y plane. */
function strut(
  P: Parts,
  m: Parameters<Parts['box']>[0],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  z: number,
  t = 0.05,
): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  P.box(m, (x0 + x1) / 2, (y0 + y1) / 2 - t / 2, z, len, t, t, {
    rz: Math.atan2(y1 - y0, x1 - x0),
    r: 0,
  });
}

/** One storey of the lift shaft: tiles vertically (girders sit half on each edge). */
export function bakeLiftShaft(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const H = STOREY;
  P.span(
    M.textured('concrete', 0x57605a, 1.5, { rough: 0.95 }),
    -0.3,
    LW + 0.3,
    0,
    H,
    -1.65,
    -1.6,
    0,
  );
  // Deck band seen through the shaft: a dark box girder with hazard stripes.
  P.span(steel(M, C.oliveDark, 1.5), 0.3, LW - 0.3, H - 0.9, H - 0.3, -1.6, -1.45, 0.01);
  P.span(M.textured('hazard', C.hazard, 0.4), 0.3, LW - 0.3, H - 0.3, H - 0.22, -1.6, -1.44, 0);
  const col = steel(M, C.gun, 1.5, { rough: 0.55, metal: 0.65 });
  for (const x of [0, LW - 0.28]) {
    P.span(col, x, x + 0.28, 0, H, -0.35, 0.0, 0);
    P.span(
      steel(M, C.gunDark, 1.5),
      x + (x === 0 ? 0.0 : 0.22),
      x + (x === 0 ? 0.06 : 0.28),
      0,
      H,
      -0.35,
      0.03,
      0,
    );
  }
  const gird = steel(M, C.gun, 1.5, { metal: 0.65 });
  for (const y of [0.06, H / 2, H - 0.06]) {
    P.span(gird, 0, LW, y - 0.06, y + 0.06, -0.3, 0.02, 0.004);
  }
  // Lattice: one diagonal per half storey, alternating, plus a cross member.
  const lat = steel(M, 0x59616a, 1.5, { metal: 0.6 });
  strut(P, lat, 0.28, 0.12, LW - 0.28, H / 2 - 0.06, -0.15);
  strut(P, lat, LW - 0.28, H / 2 + 0.06, 0.28, H - 0.12, -0.15);
  // Guide rails on the back with brackets.
  for (const x of [0.45, LW - 0.45]) {
    P.span(steel(M, C.steel, 1.5, { metal: 0.75 }), x - 0.05, x + 0.05, 0, H, -1.0, -0.88, 0);
    P.span(steel(M, C.steel, 1.5, { metal: 0.75 }), x - 0.12, x + 0.12, 0, H, -1.0, -0.96, 0);
    for (let y = 0.5625; y < H; y += 1.125)
      P.span(
        M.solid(C.gunDark, { metal: 0.5 }),
        x - 0.14,
        x + 0.14,
        y - 0.04,
        y + 0.04,
        -1.55,
        -0.95,
        0,
      );
  }
  // Cables.
  for (const [x, r] of [
    [1.2, 0.025],
    [1.6, 0.025],
    [2.0, 0.02],
  ] as const)
    P.tube(M.solid(0x1c2024, { metal: 0.5, rough: 0.5 }), x, 0, -1.3, r, H, 6);
  // Ladder with hoops.
  const lx = 0.85;
  for (const s of [-1, 1])
    P.span(
      steel(M, C.steel, 1.5, { metal: 0.6 }),
      lx + s * 0.17 - 0.02,
      lx + s * 0.17 + 0.02,
      0,
      H,
      -1.52,
      -1.46,
      0,
    );
  for (let y = 0.125; y < H; y += 0.25)
    P.span(
      steel(M, C.steel, 1.5, { metal: 0.6 }),
      lx - 0.17,
      lx + 0.17,
      y - 0.015,
      y + 0.015,
      -1.5,
      -1.47,
      0,
    );
  // Safety mesh panels at the landing and amber lamps on the columns.
  const mesh = M.textured('weave', 0x4a5258, 0.25, { rough: 0.8, metal: 0.5 });
  for (const x of [0.28, LW - 0.55]) P.span(mesh, x, x + 0.27, 0.35, 1.35, -0.12, -0.1, 0);
  for (const x of [0.14, LW - 0.14]) {
    P.tube(M.solid(C.gunDark, { metal: 0.5 }), x, 2.6, -0.1, 0.08, 0.2, 8);
    P.tube(M.glow(0xe0a030, 2.4), x, 2.65, -0.1, 0.06, 0.1, 8);
  }
  scene.add(P.build(false));
  const rig = lightScene(scene, {
    cx: LW / 2,
    cy: H / 2,
    cz: -0.5,
    rx: 2,
    ry: 3,
    key: 2.4,
    ambient: 0.85,
    shadowMap: 512,
  });
  const out = renderView(
    f,
    scene,
    { x0: 0, x1: LW, y0: 0, y1: H, shear: { x: 0.16, y: 0 } },
    scale,
    { bloom: { strength: 0.3, radius: 0.4, threshold: 0.7 }, shadows: false },
  );
  fin(scene, rig);
  return out;
}

/** The pit under the deepest layer: a concrete sump with spring buffers. */
export function bakeLiftPit(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const H = SLAB_H / U;
  P.span(
    M.textured('concrete', 0x4a524c, 1.5, { rough: 0.95 }),
    -0.3,
    LW + 0.3,
    0,
    H,
    -1.65,
    -1.6,
    0,
  );
  const col = steel(M, C.gun, 1.5, { metal: 0.65 });
  for (const x of [0, LW - 0.28]) P.span(col, x, x + 0.28, 0, H, -0.35, 0.0, 0);
  P.span(steel(M, C.gun, 1.5, { metal: 0.65 }), 0, LW, H - 0.12, H, -0.3, 0.02, 0.004);
  // Pit floor: concrete with a grating and buffers.
  P.span(M.textured('concrete', 0x7e8078, 1.5, { rough: 0.9 }), 0, LW, 0, 0.3, -1.6, 0.1, 0);
  P.span(steel(M, C.gunDark, 1.5), 0.28, LW - 0.28, 0.3, 0.34, -1.2, 0.0, 0);
  for (let x = 0.4; x < LW - 0.3; x += 0.16)
    P.span(M.solid(0x14181c), x, x + 0.05, 0.34, 0.345, -1.2, 0.0, 0);
  for (const x of [0.8, LW - 0.8]) {
    P.tube(steel(M, C.oliveDark, 1.5), x, 0.34, -0.8, 0.2, 0.08, 10);
    for (let k = 0; k < 4; k++)
      P.tube(M.solid(0x9aa4ac, { metal: 0.8 }), x, 0.42 + k * 0.08, -0.8, 0.12, 0.04, 10);
    P.tube(steel(M, C.gunDark, 1.5), x, 0.74, -0.8, 0.16, 0.06, 10);
  }
  P.span(M.textured('hazard', C.hazard, 0.4), 0.28, LW - 0.28, 0.0, 0.1, 0.02, 0.1, 0);
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), 1.4, 0.34, -1.0, 0.08, 0.1, 8);
  P.tube(M.glow(0xe0a030, 2.2), 1.4, 0.44, -1.0, 0.05, 0.05, 8);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: LW / 2,
    cy: H / 2,
    cz: -0.5,
    rx: 2,
    ry: 1,
    key: 2.2,
    ambient: 0.7,
    shadowMap: 512,
  });
  const out = renderView(
    f,
    scene,
    { x0: 0, x1: LW, y0: 0, y1: H, shear: { x: 0.16, y: 0 } },
    scale,
    { shadows: false },
  );
  fin(scene, rig);
  return out;
}

/** The open cage car: floor, posts, roof frame, rails, a mesh back and a small lamp. */
export function bakeLiftCar(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const w = LIFT_CAR_W / U;
  const h = LIFT_CAR_H / U;
  const fr = steel(M, C.gun, 1.5, { rough: 0.5, metal: 0.7 });
  const floor = M.textured('plate', 0x474e55, 1.6, { rough: 0.55, metal: 0.45 });
  P.span(floor, 0, w, 0, F, -1.5, 0.05, 0);
  P.span(steel(M, C.gunDark, 1.5), 0, w, 0, 0.12, 0.05, 0.12, 0.004);
  P.span(M.textured('hazard', C.hazard, 0.35), 0.1, w - 0.1, 0.12, F, 0.05, 0.1, 0);
  for (const x of [0.02, w - 0.16])
    for (const z of [-1.4, -0.05]) P.span(fr, x, x + 0.14, F, h - 0.28, z - 0.07, z + 0.07, 0.004);
  // Roof frame and hanger cables.
  P.span(fr, 0, w, h - 0.28, h - 0.16, -1.5, 0.08, 0.006);
  P.span(steel(M, C.oliveDark, 1.5), 0.1, w - 0.1, h - 0.16, h - 0.1, -1.4, -0.02, 0);
  for (const s of [-1, 1])
    strut(P, M.solid(0x1c2024, { metal: 0.5 }), w / 2 + s * 0.5, h - 0.1, w / 2, h, -0.7, 0.025);
  // Back mesh and rails.
  P.span(
    M.textured('weave', 0x3e464c, 0.25, { rough: 0.8, metal: 0.5 }),
    0.14,
    w - 0.14,
    F,
    1.15,
    -1.42,
    -1.4,
    0,
  );
  P.span(fr, 0.04, w - 0.04, 1.2, 1.26, -1.46, -1.34, 0.004);
  P.span(fr, 0.04, w - 0.04, 1.2, 1.26, -0.08, 0.0, 0.004);
  P.span(fr, 0.04, w - 0.04, 0.7, 0.74, -0.06, 0.0, 0.004);
  // Guide shoes, a folding gate across the front, a lamp inside and a beacon on the roof.
  for (const x of [-0.04, w - 0.04])
    P.span(M.solid(C.gunDark, { metal: 0.5 }), x, x + 0.08, 0.5, 0.9, -0.8, -0.6, 0.004);
  const gate = M.solid(0xb8c0c8, { metal: 0.7, rough: 0.4 });
  for (const sx of [0, 1]) {
    const gx = sx ? w - 0.62 : 0.14;
    for (let k = 0; k < 4; k++) {
      const y0 = F + 0.05 + k * 0.27;
      strut(P, gate, gx, y0, gx + 0.48, y0 + 0.27, 0.12, 0.03);
      strut(P, gate, gx, y0 + 0.27, gx + 0.48, y0, 0.12, 0.03);
    }
    P.span(gate, gx - 0.02, gx + 0.02, F, 1.3, 0.1, 0.14, 0);
  }
  P.span(M.textured('hazard', C.hazard, 0.35), 0.1, w - 0.1, h - 0.45, h - 0.32, 0.06, 0.1, 0);
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), w / 2, h - 0.52, -0.7, 0.18, 0.18, 8, 0.08);
  P.tube(M.glow(0xfff0d0, 3.2), w / 2, h - 0.55, -0.7, 0.14, 0.05, 8);
  P.tube(M.solid(C.gunDark, { metal: 0.5 }), w - 0.3, h - 0.16, -0.3, 0.07, 0.1, 8);
  P.tube(M.glow(0xe0a030, 3.0), w - 0.3, h - 0.06, -0.3, 0.05, 0.06, 8);
  P.box(M.glow(0xe0a030, 2.0), 0.18, h - 0.4, 0.1, 0.07, 0.07, 0.04, { r: 0 });
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: w / 2,
    cy: h / 2,
    cz: -0.7,
    rx: 1.6,
    ry: 1.7,
    key: 2.2,
    ambient: 0.8,
    shadowMap: 512,
    accent: {
      color: 0xdbe8ff,
      intensity: 1.6,
      positions: [
        [w / 2, h - 0.6, -0.5],
        [w / 2, h - 0.6, -0.5],
      ],
    },
  });
  const out = renderView(f, scene, { x0: 0, x1: w, y0: 0, y1: h, shear: ROOM_SHEAR }, scale);
  fin(scene, rig);
  void D;
  return out;
}

/** The open-air head-frame tower over the lift column (LIFT_W x LIFT_HEAD_H), transparent around the lattice. */
export function bakeLiftHead(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const H = LIFT_HEAD_H / U;
  const col = steel(M, C.gun, 1.5, { rough: 0.55, metal: 0.65 });
  const lat = steel(M, 0x59616a, 1.5, { metal: 0.6 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  const FT = 0.25;
  P.span(
    M.textured('concrete', 0x8a8c86, 1.4, { rough: 0.95 }),
    -0.05,
    LW + 0.05,
    0,
    FT,
    -1.1,
    0.1,
    0,
  );
  P.span(M.textured('hazard', C.hazard, 0.4), -0.05, LW + 0.05, 0, 0.08, 0.1, 0.12, 0);
  const kneeY = 3.45;
  const ax = LW / 2;
  const ay = H - 0.85;
  for (const s of [-1, 1]) {
    const bx = s < 0 ? 0.14 : LW - 0.14;
    for (const z of [-0.2, -0.85]) {
      P.box(col, bx, FT, z, 0.18, kneeY - FT, 0.18, { r: 0.01 });
      strut(P, col, bx, kneeY, ax + s * 0.12, ay, z, 0.16);
    }
  }
  const ys = [FT, 1.3, 2.4, kneeY];
  for (let i = 0; i < ys.length; i++)
    P.span(
      col,
      0.05,
      LW - 0.05,
      (ys[i] as number) - 0.04,
      (ys[i] as number) + 0.04,
      -0.9,
      -0.15,
      0.004,
    );
  for (let i = 0; i < ys.length - 1; i++)
    for (const z of [-0.2, -0.85]) {
      strut(P, lat, 0.2, ys[i] as number, LW - 0.2, ys[i + 1] as number, z, 0.05);
      strut(P, lat, LW - 0.2, ys[i] as number, 0.2, ys[i + 1] as number, z, 0.05);
    }
  for (const y of [4.2, 4.9]) {
    const half = 1.2 - ((y - kneeY) / (ay - kneeY)) * 1.05;
    P.span(col, ax - half, ax + half, y - 0.04, y + 0.04, -0.9, -0.15, 0.004);
  }
  for (const x of [0.45, LW - 0.45])
    P.span(
      steel(M, C.steel, 1.5, { metal: 0.75 }),
      x - 0.05,
      x + 0.05,
      FT,
      kneeY + 0.2,
      -0.6,
      -0.5,
      0,
    );
  const lx = LW - 0.62;
  for (const s of [-1, 1])
    P.span(lat, lx + s * 0.16 - 0.02, lx + s * 0.16 + 0.02, FT, kneeY + 0.9, 0.0, 0.05, 0);
  for (let y = FT + 0.15; y < kneeY + 0.9; y += 0.25)
    P.span(lat, lx - 0.16, lx + 0.16, y - 0.015, y + 0.015, 0.0, 0.03, 0);
  const wheel = steel(M, 0x707a82, 1.5, { metal: 0.75 });
  const wz = -0.5;
  P.pipeZ(wheel, ax, ay + 0.2, wz, 0.58, 0.16, 24);
  P.pipeZ(dark, ax, ay + 0.2, wz, 0.44, 0.2, 24);
  for (let k = 0; k < 6; k++)
    P.box(wheel, ax, ay + 0.2, wz + 0.06, 1.0, 0.05, 0.05, { rz: (k / 6) * Math.PI, r: 0 });
  P.pipeZ(M.solid(0xaab4bc, { metal: 0.8 }), ax, ay + 0.2, wz, 0.09, 0.4, 8);
  P.span(dark, ax - 0.5, ax + 0.5, ay - 0.1, ay, -0.9, -0.15, 0.01);
  for (const x of [ax - 0.3, ax + 0.3])
    P.tube(M.solid(0x1c2024, { metal: 0.5 }), x, FT, wz, 0.028, ay - 0.35 - FT, 6);
  P.tube(col, LW - 0.1, kneeY, 0.05, 0.03, 0.35, 6);
  P.box(dark, LW - 0.35, kneeY + 0.35, 0.05, 0.5, 0.22, 0.2, { r: 0.02, rz: 0.15 });
  P.box(M.glow(0xffe8c4, 3.4), LW - 0.4, kneeY + 0.35, 0.16, 0.4, 0.15, 0.02, { r: 0, rz: 0.15 });
  P.tube(dark, ax, ay + 0.85, wz, 0.07, 0.12, 8);
  P.tube(M.glow(0xe0a030, 3.0), ax, ay + 0.96, wz, 0.05, 0.08, 8);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: LW / 2,
    cy: H / 2,
    cz: -0.5,
    rx: 2,
    ry: 3.4,
    key: 3.0,
    ambient: 0.9,
    shadowMap: 1024,
    accent: {
      color: 0xffe8c4,
      intensity: 3.0,
      positions: [
        [LW - 0.4, kneeY + 0.4, 0.5],
        [ax, ay, 0.5],
      ],
    },
  });
  const out = renderView(f, scene, { x0: 0, x1: LW, y0: 0, y1: H, shear: ROOM_SHEAR }, scale, {
    bloom: { strength: 0.4, radius: 0.45, threshold: 0.6 },
  });
  fin(scene, rig);
  return out;
}
