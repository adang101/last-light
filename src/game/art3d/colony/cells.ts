/**
 * Cell art aboard the *Ember*: the sealed hull interior of unrestored decks (3 variants), the empty
 * pressurized deck bay, the hull ring's deck floor, the ribbed steel deck floors between decks and the
 * backdrop (the outer hull and its dorsal superstructure against space, Eden turning below, and the hull
 * ring's inner wall with windows onto the planet). Flat backgrounds are painted in 2D; steel, props and
 * lamps are 3D (the foundry) composited on top, through the same oblique camera as the rooms.
 */
import { Mesh, PlaneGeometry, Scene, type Material } from 'three';
import { BACKDROP_H, CELL_H, CELL_W, LIFT_W, SIDE_MARGIN_R, SLAB_H } from '../../colony/art';
import type { Foundry } from '../foundry';
import { mulberry32 } from '../kit/noise';
import { paintEden, paintHull, paintSteel } from './paint';
import { C, D, F, steel } from './roomKit';
import type { Mats } from './mats';
import { Parts } from './parts';
import { ROOM_SHEAR, U, disposeGeometry, lightScene, renderView, type View } from './stage';

const CW = CELL_W / U; // 4.4
const CH = CELL_H / U; // 3.4

function finish(scene: Scene, rig: { dispose(): void }): void {
  rig.dispose();
  disposeGeometry(scene);
}

/** Draw a 3D overlay (transparent canvas) over a painted background of the same size. */
function over(bg: HTMLCanvasElement, fg: HTMLCanvasElement): HTMLCanvasElement {
  const g = bg.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingQuality = 'high';
  g.drawImage(fg, 0, 0, bg.width, bg.height);
  return bg;
}

/** Repeat `draw` one cell to each side so pieces that cross a cell edge tile (the oblique view shifts the back). */
function periodic(draw: (dx: number) => void): void {
  for (const dx of [-CW, 0, CW]) draw(dx);
}

/** Sealed hull interior, variant 0..2: ribbed frames and bulkhead plates that tile left-right and stack. */
export function bakeRock(variant: number) {
  return (_f: Foundry, _M: Mats, scale: number): HTMLCanvasElement =>
    paintHull({ w: CELL_W * scale, h: CELL_H * scale, variant, tone: 0.95 });
}

/**
 * The empty, pressurized deck bay: one tile of a continuous deck (tiles seamlessly): steel floor grating,
 * ribbed back-wall panels, a ceiling beam with a cable tray and sparse fittings off-centre (a wall cabinet,
 * a cold strip light, a pair of stowed crates), so a row of them does not look regular.
 */
export function bakeEmpty(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const bg = paintSteel(CELL_W * scale, CELL_H * scale, 3, 0.4);
  const scene = new Scene();
  const P = new Parts();
  const wall = M.textured('panel', 0x58616b, 2.2, { rough: 0.6, metal: 0.45 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  const ribM = steel(M, 0x5b646e, 1.1, { metal: 0.6, rough: 0.5 });
  // Back wall panels, a darker kick plate and a pale stripe.
  P.span(wall, -CW, 2 * CW, F, CH + 0.4, -D - 0.08, -D, 0);
  P.span(steel(M, 0x353c44, 1.1, { metal: 0.5 }), -CW, 2 * CW, F, F + 0.62, -D, -D + 0.05, 0);
  P.span(M.solid(0x8a8e7e, { rough: 0.8 }), -CW, 2 * CW, F + 0.62, F + 0.67, -D, -D + 0.06, 0);
  // Ribs: one heavy frame per cell on the back wall, with a flange and bolt rows.
  periodic((dx) => {
    const x = dx + 0.2;
    P.span(ribM, x - 0.16, x + 0.16, F, CH + 0.4, -D, -D + 0.2, 0.01);
    P.span(dark, x - 0.06, x + 0.06, F, CH + 0.4, -D + 0.2, -D + 0.24, 0);
    for (let y = F + 0.4; y < CH; y += 0.45)
      P.span(
        M.solid(C.gunLight, { metal: 0.6 }),
        x - 0.12,
        x + 0.12,
        y,
        y + 0.03,
        -D + 0.2,
        -D + 0.22,
        0,
      );
  });
  // Floor grating over a dark plenum, a steel front lip and painted edge marks.
  P.span(M.solid(0x111418), -0.6, CW + 0.6, 0, F - 0.06, -D, 0.05, 0);
  P.span(
    M.textured('grate', 0x6c757e, 2.2, { rough: 0.55, metal: 0.6 }),
    -0.6,
    CW + 0.6,
    F - 0.06,
    F,
    -D,
    0.05,
    0,
  );
  P.span(steel(M, C.gunDark, 2.2), -0.6, CW + 0.6, 0, 0.12, 0.05, 0.12, 0);
  P.span(
    M.textured('hazard', C.hazard, 0.55, { rough: 0.8 }),
    -0.6,
    CW + 0.6,
    0.12,
    F,
    0.05,
    0.1,
    0,
  );
  // The ceiling: a box beam along the front and a cable tray along the back wall.
  P.span(steel(M, 0x3a414a, 2.2, { metal: 0.6 }), -0.6, CW + 0.6, CH - 0.26, CH + 0.4, -D, 0.02, 0);
  P.span(steel(M, C.gun, 2.2, { metal: 0.6 }), -0.6, CW + 0.6, CH - 0.34, CH - 0.24, -0.2, 0.04, 0);
  const trayY = CH - 0.6;
  P.span(dark, -0.6, CW + 0.6, trayY, trayY + 0.04, -D + 0.05, -D + 0.42, 0);
  P.span(
    steel(M, C.gun, 1.1, { metal: 0.6 }),
    -0.6,
    CW + 0.6,
    trayY,
    trayY + 0.12,
    -D + 0.4,
    -D + 0.42,
    0,
  );
  for (let k = 0; k < 3; k++)
    P.pipeX(
      M.solid([0x1a1e22, 0x6a3c26, 0x24303a][k] as number),
      CW / 2,
      trayY + 0.07 + (k % 2) * 0.03,
      -D + 0.12 + k * 0.1,
      0.03,
      CW + 1.2,
      6,
    );
  periodic((dx) => P.span(dark, dx + 1.3, dx + 1.36, trayY + 0.04, CH, -D + 0.18, -D + 0.24, 0));
  // Conduit low on the wall with couplings.
  P.pipeX(
    M.solid(0x6c7a80, { metal: 0.6, rough: 0.5 }),
    CW / 2,
    F + 0.95,
    -D + 0.12,
    0.045,
    CW + 1.2,
    8,
  );
  periodic((dx) => P.pipeX(dark, dx + 2.6, F + 0.95, -D + 0.12, 0.065, 0.1, 8));
  // Sparse fittings: a small dim wall cabinet, a cold strip light and a floor vent, all low-key so a row of
  // empty bays does not read as a repeated pattern.
  P.span(steel(M, 0x3c4648, 1.1, { metal: 0.5 }), 0.9, 1.35, F + 1.0, F + 1.6, -D, -D + 0.16, 0.01);
  P.box(M.glow(0x6fb87a, 1.0), 1.27, F + 1.52, -D + 0.17, 0.035, 0.035, 0.02, { r: 0 });
  P.span(dark, 1.85, 2.95, CH - 0.82, CH - 0.7, -D + 0.04, -D + 0.16, 0.01);
  P.span(M.glow(0xdbe8ff, 2.2), 1.9, 2.9, CH - 0.84, CH - 0.8, -D + 0.08, -D + 0.16, 0);
  P.span(dark, 3.1, 3.7, F + 0.12, F + 0.42, -D + 0.05, -D + 0.08, 0.004);
  for (let k = 0; k < 4; k++)
    P.span(
      M.solid(0x0c0e11),
      3.15,
      3.65,
      F + 0.16 + k * 0.065,
      F + 0.19 + k * 0.065,
      -D + 0.08,
      -D + 0.09,
      0,
    );
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: CH / 2,
    cz: -1.2,
    rx: 2.4,
    ry: 1.8,
    key: 1.6,
    keyColor: 0xdfe8f4,
    ambient: 0.55,
    shadowMap: 1024,
    accent: {
      color: 0xdbe8ff,
      intensity: 2.6,
      positions: [
        [2.4, CH - 1.0, -1.6],
        [2.4, CH - 1.0, -1.6],
      ],
    },
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH, shear: ROOM_SHEAR }, scale, {
    bloom: { strength: 0.3, radius: 0.4, threshold: 0.7 },
  });
  finish(scene, rig);
  return over(bg, out);
}

/**
 * The hull ring's empty cell: the deck floor (grating, a steel lip and amber guide lights) and nothing above
 * it, so the backdrop's hull-ring wall and its windows onto Eden show through (and the lift housing in the
 * lift column).
 */
export function bakeSurface(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const depth = -2.0;
  P.span(M.solid(0x111418), -0.6, CW + 0.6, 0, F - 0.06, depth, 0.05, 0);
  P.span(
    M.textured('grate', 0x77818a, 2.2, { rough: 0.55, metal: 0.6 }),
    -0.6,
    CW + 0.6,
    F - 0.06,
    F,
    depth,
    0.05,
    0,
  );
  // A walkway of solid deck plate down the middle of the grating, and a sill against the hull wall.
  P.span(
    M.textured('plate', 0x4a525a, 2.2, { rough: 0.55, metal: 0.45 }),
    -0.6,
    CW + 0.6,
    F,
    F + 0.004,
    -1.45,
    -0.55,
    0,
  );
  P.span(steel(M, C.gunDark, 2.2), -0.6, CW + 0.6, F, F + 0.08, depth, depth + 0.12, 0);
  P.span(steel(M, C.gunDark, 2.2), -0.6, CW + 0.6, 0, 0.12, 0.05, 0.12, 0.004);
  P.span(
    M.textured('hazard', C.hazard, 0.55, { rough: 0.8 }),
    -0.6,
    CW + 0.6,
    0.12,
    F,
    0.05,
    0.1,
    0,
  );
  // Recessed amber guide lights along the walkway edge.
  periodic((dx) => {
    for (const x of [0.55, 1.65, 2.75, 3.85])
      P.box(M.glow(0xe0a030, 1.6), dx + x, F, -0.5, 0.1, 0.012, 0.05, { r: 0 });
  });
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: 0.5,
    cz: -1,
    rx: 2.4,
    ry: 1.2,
    key: 2.4,
    keyColor: 0xe8f0ff,
    ambient: 0.8,
    shadowMap: 1024,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH, shear: ROOM_SHEAR }, scale, {
    bloom: undefined,
  });
  finish(scene, rig);
  return out;
}

/** The deck floor between two decks: thick ribbed steel, a box girder, cable trays and conduit. */
export function bakeSlab(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const bg = paintSteel(CELL_W * scale, SLAB_H * scale, 5, 0.55);
  const g = bg.getContext('2d') as CanvasRenderingContext2D;
  const dk = g.createLinearGradient(0, 0, 0, bg.height);
  dk.addColorStop(0, 'rgba(0,0,0,0.25)');
  dk.addColorStop(0.35, 'rgba(0,0,0,0)');
  dk.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = dk;
  g.fillRect(0, 0, bg.width, bg.height);
  const scene = new Scene();
  const P = new Parts();
  const h = SLAB_H / U;
  const beam = steel(M, 0x66707a, 2.2, { rough: 0.5, metal: 0.7 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  // Deck plate on top, the girder web with stiffener ribs and lightening holes, a bottom flange.
  P.span(beam, -0.1, CW + 0.1, h - 0.14, h, -0.2, 0.18, 0.004);
  P.span(
    steel(M, 0x4a525b, 2.2, { metal: 0.6 }),
    -0.1,
    CW + 0.1,
    h - 0.44,
    h - 0.14,
    -0.1,
    0.08,
    0,
  );
  P.span(beam, -0.1, CW + 0.1, h - 0.52, h - 0.44, -0.2, 0.18, 0.004);
  for (let i = 0; i < 4; i++)
    P.span(M.solid(0x0e1114), 0.42 + i * 1.1, 0.88 + i * 1.1, h - 0.38, h - 0.2, 0.08, 0.09, 0);
  for (let x = 0.0; x < CW + 0.01; x += 1.1) {
    P.span(
      steel(M, 0x737d87, 2.2, { metal: 0.6 }),
      x - 0.05,
      x + 0.05,
      h - 0.44,
      h - 0.14,
      0.08,
      0.13,
      0,
    );
    P.span(
      steel(M, 0x5a636c, 2.2, { metal: 0.6 }),
      x - 0.06,
      x + 0.06,
      0.0,
      h - 0.52,
      0.0,
      0.06,
      0,
    );
  }
  for (let x = 0.275; x < CW; x += 0.55)
    P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, h - 0.045, 0.18, 0.03, 0.03, 6);
  // Cable tray with cables, hung from the girder.
  const trayY = 0.3;
  P.span(
    steel(M, C.gunDark, 2.2, { metal: 0.6 }),
    -0.1,
    CW + 0.1,
    trayY,
    trayY + 0.04,
    -0.1,
    0.22,
    0,
  );
  P.span(
    steel(M, C.gun, 2.2, { metal: 0.6 }),
    -0.1,
    CW + 0.1,
    trayY + 0.04,
    trayY + 0.16,
    0.2,
    0.22,
    0,
  );
  for (let k = 0; k < 4; k++)
    P.pipeX(
      M.solid([0x1a1e22, 0x6a3c26, 0x2a3a2c, 0x1a1e22][k] as number),
      CW / 2,
      trayY + 0.1 + (k % 2) * 0.03,
      (k >> 1) * 0.07,
      0.04,
      CW + 0.2,
      6,
    );
  for (let x = 0.55; x < CW; x += 1.1)
    P.span(dark, x - 0.03, x + 0.03, trayY - 0.1, trayY, 0.05, 0.12, 0);
  // Conduit with couplings under the girder, and a dim cold service light per cell.
  P.pipeX(M.solid(0x707a78, { metal: 0.6, rough: 0.5 }), CW / 2, h - 0.6, 0.1, 0.045, CW + 0.2, 8);
  for (let x = 0.55; x < CW; x += 1.1) P.pipeX(dark, x, h - 0.6, 0.1, 0.065, 0.1, 8);
  P.span(dark, 2.55, 3.05, 0.06, 0.14, 0.02, 0.1, 0.004);
  P.span(M.glow(0xbcd4ec, 1.2), 2.6, 3.0, 0.08, 0.12, 0.1, 0.11, 0);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: h / 2,
    cz: 0,
    rx: 2.4,
    ry: 0.8,
    key: 2.6,
    ambient: 1.0,
    shadowMap: 512,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: h, shear: { x: 0, y: 0 } }, scale, {
    bloom: undefined,
    shadows: false,
  });
  finish(scene, rig);
  return over(bg, out);
}

// ---------------------------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------------------------

/** Total width of the backdrop and the colony: lift column, ten cells, the right hull margin. */
export const BACKDROP_W = LIFT_W + 10 * CELL_W + SIDE_MARGIN_R;

/** Where Eden sits in the backdrop, in layout px: a huge sphere far below, only its limb in view. */
export const EDEN = { cx: 0.62 * BACKDROP_W, top: 118, r: 5200 };

/** Hull-ring windows: grid cell ranges [first, last] sharing one viewport; cells 7-8 are the docking bay. */
const WINDOWS: readonly [number, number][] = [
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 6],
  [7, 8],
  [9, 9],
];

/**
 * The backdrop: space and Eden turning below (painted), the *Ember*'s outer hull with a brutalist dorsal
 * superstructure along the top, and in the lower CELL_H band the hull ring's inner wall with a window per
 * cell (one long viewport onto the docking clamp over cells 7-8), seen behind the hull ring's deck floor.
 */
export function bakeBackdrop(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const W = BACKDROP_W / U;
  const OFF = CELL_H / U; // the hull ring band
  const H = BACKDROP_H / U + OFF;
  const px = scale;
  const bg = paintEden({
    w: BACKDROP_W * px,
    h: (BACKDROP_H + CELL_H) * px,
    cx: EDEN.cx * px,
    cy: (EDEN.top + EDEN.r) * px,
    r: EDEN.r * px,
    coarse: 1.25 * px,
    seed: 23,
  });
  const scene = new Scene();
  const P = new Parts();
  const rnd = mulberry32(21);
  const hullM = steel(M, 0x5a636c, 2.2, { rough: 0.75, metal: 0.3 });
  const hullDark = steel(M, 0x3a4048, 2.2, { rough: 0.75, metal: 0.3 });
  const plateM = M.textured('panel', 0x535c66, 2.2, { rough: 0.6, metal: 0.5 });
  const trim = steel(M, C.gun, 1.1, { metal: 0.6 });
  const dark = M.solid(C.gunDark, { metal: 0.5 });
  const black = M.solid(0x0c0e11);
  const gx = (i: number) => LIFT_W / U + i * CW;

  // --- The hull ring's inner wall (z -2.6..-2.3), with window openings.
  const wz0 = -2.6;
  const wz1 = -2.3;
  const sill = 0.95;
  const head = 2.85;
  const openings: [number, number][] = WINDOWS.map(([a, b]) => [gx(a) + 0.75, gx(b) + CW - 0.55]);
  let x = 0;
  for (const [a, b] of openings) {
    P.span(plateM, x, a, 0, OFF, wz0, wz1, 0);
    x = b;
  }
  P.span(plateM, x, W, 0, OFF, wz0, wz1, 0);
  for (const [wi, [a, b]] of openings.entries()) {
    const [wa, wb] = WINDOWS[wi] as [number, number]; // a merged viewport keeps no mullion, so it reads as one window
    P.span(plateM, a, b, 0, sill, wz0, wz1, 0);
    P.span(plateM, a, b, head, OFF, wz0, wz1, 0);
    // Frame: a heavy trim round the opening with chamfered corners, a mullion and faint glass.
    P.span(trim, a - 0.1, b + 0.1, sill - 0.1, sill, wz1, wz1 + 0.1, 0.006);
    P.span(trim, a - 0.1, b + 0.1, head, head + 0.1, wz1, wz1 + 0.1, 0.006);
    P.span(trim, a - 0.1, a, sill, head, wz1, wz1 + 0.1, 0.006);
    P.span(trim, b, b + 0.1, sill, head, wz1, wz1 + 0.1, 0.006);
    for (const [cx, cy, rz] of [
      [a + 0.12, head - 0.12, Math.PI / 4],
      [b - 0.12, head - 0.12, -Math.PI / 4],
      [a + 0.12, sill + 0.12, -Math.PI / 4],
      [b - 0.12, sill + 0.12, Math.PI / 4],
    ] as const)
      P.box(plateM, cx, cy - 0.08, wz1 - 0.05, 0.42, 0.16, 0.12, { rz, r: 0 });
    const n = Math.max(1, Math.round((b - a) / 3));
    for (let k = 1; k < n + 1 && wb === wa; k++) {
      const mx = a + ((b - a) * k) / (n + 1);
      if (n >= 1 && b - a > 2.4)
        P.span(trim, mx - 0.05, mx + 0.05, sill, head, wz1 - 0.05, wz1 + 0.05, 0);
    }
    P.span(M.glass(0x9ab8d0, 0.08), a, b, sill, head, wz0 + 0.1, wz0 + 0.12, 0);
    // Bolt heads along the frame.
    for (let bx = a + 0.3; bx < b - 0.2; bx += 0.5) {
      P.tube(M.solid(C.gunLight, { metal: 0.6 }), bx, head + 0.03, wz1 + 0.1, 0.025, 0.02, 6);
      P.tube(M.solid(C.gunLight, { metal: 0.6 }), bx, sill - 0.07, wz1 + 0.1, 0.025, 0.02, 6);
    }
  }
  // Ribs between the windows (on the cell edges) with a cold strip light high on each.
  // No rib through the merged viewport: skip every cell edge strictly inside a multi-cell window.
  const insideWindow = (i: number) => WINDOWS.some(([a, b]) => i > a && i <= b);
  for (let i = 0; i <= 10; i++) {
    if (insideWindow(i)) continue;
    const rx = gx(i) + 0.1;
    P.span(
      steel(M, 0x5b646e, 1.1, { metal: 0.6 }),
      rx - 0.2,
      rx + 0.2,
      0,
      OFF,
      wz1,
      wz1 + 0.22,
      0.01,
    );
    P.span(dark, rx - 0.07, rx + 0.07, 0, OFF, wz1 + 0.22, wz1 + 0.26, 0);
    P.span(M.glow(0xcfe0f4, 1.2), rx - 0.04, rx + 0.04, 2.3, 2.75, wz1 + 0.26, wz1 + 0.28, 0);
  }
  // Ceiling of the hull ring: a deep beam with a cable tray; kick plate along the floor.
  P.span(hullDark, 0, W, OFF - 0.32, OFF, wz1, 0.0, 0);
  P.span(trim, 0, W, OFF - 0.4, OFF - 0.32, wz1 + 0.1, 0.0, 0.004);
  P.span(steel(M, 0x353c44, 1.1, { metal: 0.5 }), 0, W, 0, 0.5, wz1, wz1 + 0.06, 0);

  // --- Outside, through the long viewport: the docking clamp holding the shuttle.
  const [da, db] = openings[7] as [number, number];
  const dm = (da + db) / 2;
  const clampM = steel(M, 0x5d6650, 1.1, { metal: 0.55 });
  const yellow = M.solid(0xb98f2c, { rough: 0.6, metal: 0.3 });
  P.span(hullDark, da - 1.5, db + 1.5, 0, sill + 0.1, -6.2, -5.6, 0);
  for (const s of [-1, 1]) {
    const ax = dm + s * 2.2;
    P.span(clampM, ax - 0.25, ax + 0.25, sill, sill + 1.1, -6, -5.6, 0.01);
    P.box(clampM, ax - s * 0.45, sill + 1.0, -5.8, 1.3, 0.3, 0.36, { rz: s * 0.5, r: 0.01 });
    P.box(yellow, ax - s * 0.95, sill + 1.32, -5.8, 0.5, 0.22, 0.4, { rz: s * 0.2, r: 0.01 });
    P.box(M.glow(0xe0a030, 2.2), ax, sill + 1.12, -5.55, 0.08, 0.08, 0.02, { r: 0 });
  }
  // The shuttle: a blunt hull with a cockpit strip, an engine block and a stub wing, behind the clamp arms.
  const shM = steel(M, 0x7a828a, 1.1, { rough: 0.6, metal: 0.4 });
  const sy = sill + 1.02;
  P.span(shM, dm - 1.5, dm + 1.2, sy, sy + 0.62, -6.9, -6.3, 0.04);
  P.box(shM, dm + 1.32, sy + 0.08, -6.6, 0.5, 0.42, 0.56, { rz: 0.5, r: 0.04 });
  P.span(M.glow(0x9ad8e8, 1.2), dm + 0.7, dm + 1.15, sy + 0.42, sy + 0.5, -6.3, -6.28, 0);
  P.span(hullDark, dm - 1.85, dm - 1.45, sy + 0.08, sy + 0.54, -6.85, -6.35, 0.02);
  P.span(M.glow(0x7fb0d0, 1.4), dm - 1.9, dm - 1.85, sy + 0.16, sy + 0.46, -6.7, -6.5, 0);
  P.box(hullDark, dm - 0.5, sy - 0.04, -6.3, 1.4, 0.12, 0.3, { rz: 0.06, r: 0.01 });
  P.span(
    M.textured('hazard', C.hazard, 0.4),
    dm - 0.4,
    dm + 0.4,
    sy + 0.62,
    sy + 0.66,
    -6.7,
    -6.5,
    0,
  );
  P.span(
    M.textured('hazard', C.hazard, 0.5),
    da - 1.2,
    db + 1.2,
    sill,
    sill + 0.1,
    -5.62,
    -5.58,
    0,
  );

  // --- The outer hull's top: thick armour plates over the hull ring, the full width.
  const top = OFF;
  P.span(hullM, -0.2, W + 0.2, top, top + 0.42, -3.2, 0.0, 0.01);
  P.span(trim, -0.2, W + 0.2, top + 0.42, top + 0.5, -3.2, -0.1, 0.004);
  for (let px0 = 0.4; px0 < W; px0 += 2.6 + rnd() * 1.6)
    P.span(black, px0, px0 + 0.03, top + 0.05, top + 0.42, 0.0, 0.01, 0);
  // Dorsal superstructure: brutalist blocks set back on the hull, some with lit ports, masts and a turret.
  const blockM = steel(M, 0x5e6770, 2.2, { rough: 0.8, metal: 0.25 });
  const farM = M.textured('panel', 0x4a5664, 2.2, { rough: 0.9, metal: 0.1 });
  const block = (
    x0: number,
    w: number,
    h: number,
    z: number,
    m: Material,
    ports = 0,
    portCol = 0xffc27a,
  ): void => {
    const ch = Math.min(0.5, h * 0.3);
    P.span(m, x0, x0 + w, top + 0.4, top + 0.4 + h - ch, z - 1.2, z, 0.02);
    P.span(m, x0 + ch, x0 + w - ch, top + 0.4 + h - ch, top + 0.4 + h, z - 1.2, z, 0.02);
    for (const s of [0, 1])
      P.box(
        m,
        s ? x0 + w - ch / 2 : x0 + ch / 2,
        top + 0.4 + h - ch * 0.98,
        z - 0.6,
        ch * 1.41,
        ch * 0.7,
        1.2,
        {
          rz: s ? -Math.PI / 4 : Math.PI / 4,
          r: 0.01,
        },
      );
    P.span(
      black,
      x0 + 0.1,
      x0 + w - 0.1,
      top + 0.4 + h * 0.62,
      top + 0.4 + h * 0.62 + 0.03,
      z,
      z + 0.01,
      0,
    );
    for (let k = 0; k < ports; k++) {
      const pxk = x0 + 0.35 + k * 0.42;
      if (pxk > x0 + w - 0.3) break;
      const lit = rnd() < 0.6;
      P.span(
        lit ? M.glow(portCol, 1.1) : black,
        pxk,
        pxk + 0.22,
        top + 0.4 + h * 0.4,
        top + 0.4 + h * 0.4 + 0.1,
        z,
        z + 0.02,
        0,
      );
    }
  };
  const mast = (mx: number, h: number, z: number): void => {
    P.tube(trim, mx, top + 0.4, z, 0.05, h, 6);
    P.span(
      trim,
      mx - 0.3,
      mx + 0.3,
      top + 0.4 + h * 0.7,
      top + 0.4 + h * 0.7 + 0.04,
      z - 0.02,
      z + 0.02,
      0,
    );
    P.tube(M.glow(0xd84a3a, 2.6), mx, top + 0.4 + h, z, 0.06, 0.08, 6);
  };
  // Far row (hazed by distance).
  block(4.5, 5.5, 2.2, -7, farM, 0);
  block(17.5, 4.0, 3.0, -7, farM, 0);
  block(30.0, 7.0, 1.8, -7, farM, 0);
  block(41.0, 4.5, 2.6, -7, farM, 0);
  // Near row.
  block(3.4, 4.2, 1.3, -4, blockM, 8, 0xffc27a);
  block(8.6, 2.4, 2.4, -4, blockM, 4, 0xbfe0ff);
  block(13.0, 6.5, 0.8, -4, blockM, 0);
  block(20.6, 3.0, 1.7, -4, blockM, 6, 0xffc27a);
  block(26.0, 4.6, 1.1, -4, blockM, 9, 0xbfe0ff);
  block(37.4, 3.2, 1.5, -4, blockM, 5, 0xffc27a);
  block(44.0, 3.8, 0.9, -4, blockM, 0);
  mast(10.6, 3.4, -3.6);
  mast(22.2, 2.6, -3.6);
  mast(39.0, 3.0, -3.6);
  // A sensor dish on a pylon and a twin-gun turret.
  P.tube(trim, 15.2, top + 1.2, -4.2, 0.12, 0.8, 8);
  P.box(steel(M, 0x7c8690, 1.1, { metal: 0.6 }), 15.2, top + 2.0, -4.2, 1.3, 0.12, 1.0, {
    rz: -0.35,
    r: 0.02,
  });
  P.tube(M.glow(0xe0a030, 2.0), 15.2, top + 2.2, -4.2, 0.05, 0.06, 6);
  const tx = 33.0;
  P.tube(blockM, tx, top + 0.4, -3.6, 0.9, 0.35, 12, 0.75);
  P.box(blockM, tx, top + 0.75, -3.6, 1.6, 0.5, 1.2, { r: 0.08 });
  for (const dy of [0.88, 1.06]) P.pipeX(trim, tx + 1.5, top + dy, -3.2, 0.06, 1.8, 8);
  // Hull end caps over the lift column and the right margin (darker, heavier armour).
  P.span(hullDark, W - SIDE_MARGIN_R / U + 0.05, W + 0.2, top + 0.4, top + 1.0, -3.0, 0.0, 0.02);
  scene.add(P.build(false));
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: H / 2,
    cz: -3,
    rx: W / 2,
    ry: H / 2,
    key: 2.8,
    keyColor: 0xf4eee4,
    fill: 0.6,
    fillColor: 0x7a9ab8,
    hemiColor: 0x8aa0b8,
    ambientColor: 0x5a6478,
    ambient: 0.45,
    shadowMap: 512,
  });
  // A faint cold wash from the planet on the hull-ring wall (it is lit from the windows' side).
  const wash = new Mesh(new PlaneGeometry(W, OFF), M.beam(0x7fa8c8, 0.05));
  wash.position.set(W / 2, OFF / 2, wz1 + 0.3);
  scene.add(wash);
  const v: View = { x0: 0, x1: W, y0: 0, y1: H, shear: { x: 0, y: 0 } };
  const out = renderView(f, scene, v, scale, {
    bloom: { strength: 0.3, radius: 0.4, threshold: 0.75 },
    shadows: false,
    ss: 1.0,
    envIntensity: 0.5,
  });
  finish(scene, rig);
  return over(bg, out);
}
