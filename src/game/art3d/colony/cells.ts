/**
 * Cell art: solid rock (3 strata variants), the excavated bay, the surface ground strip, the deck between
 * layers and the canyon backdrop. Backgrounds are painted in 2D (tileable strata); steel, props and lamps are
 * 3D (the foundry) composited on top, through the same oblique camera as the rooms.
 */
import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  Shape,
  ExtrudeGeometry,
  BoxGeometry,
  SRGBColorSpace,
  type Material,
} from 'three';
import {
  BACKDROP_H,
  BAY_INSET,
  CELL_H,
  CELL_W,
  GRID_X0,
  LIFT_W,
  SIDE_MARGIN_R,
  SLAB_H,
} from '../../colony/art';
import type { Foundry } from '../foundry';
import { mulberry32 } from '../kit/noise';
import { makeCanvas, paintRock } from './paint';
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

/** Solid rock, variant 0..2: strata that tile left-right and stack top-to-bottom across variants. */
export function bakeRock(variant: number) {
  return (_f: Foundry, _M: Mats, scale: number): HTMLCanvasElement =>
    paintRock({
      w: CELL_W * scale,
      h: CELL_H * scale,
      variant,
      bands: 5,
      tone: 0.92,
    });
}

/** The excavated bay: straight rough-cut rock walls with bolts and mesh, a dark concrete pad and one work light. */
export function bakeEmpty(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const bg = paintRock({ w: CELL_W * scale, h: CELL_H * scale, variant: 0, bands: 5, tone: 0.92 });
  const g = bg.getContext('2d') as CanvasRenderingContext2D;
  const k = scale;
  const rnd = mulberry32(7);
  const L = BAY_INSET * k;
  const R = (CELL_W - BAY_INSET) * k;
  const Hh = CELL_H * k;
  const T = 16 * k;
  const j = (a: number) => (rnd() - 0.5) * a * k;
  // Near-rectangular opening: rough but straight walls, small chamfered top corners.
  const pts: [number, number][] = [[L, Hh]];
  for (let y = Hh; y > T + 8 * k; y -= 20 * k) pts.push([L + j(3), y]);
  pts.push([L + j(2), T + 8 * k], [L + 8 * k, T + j(2)]);
  for (let x = L + 8 * k; x < R - 8 * k; x += 22 * k) pts.push([x, T + j(3)]);
  pts.push([R - 8 * k, T + j(2)], [R + j(2), T + 8 * k]);
  for (let y = T + 8 * k; y < Hh; y += 20 * k) pts.push([R + j(3), y]);
  pts.push([R, Hh]);
  g.save();
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.clip();
  g.drawImage(
    paintRock({ w: CELL_W * k, h: CELL_H * k, variant: 2, bands: 5, tone: 0.55, relief: 1.1 }),
    0,
    0,
  );
  const grad = g.createLinearGradient(0, T, 0, Hh);
  grad.addColorStop(0, 'rgba(8,8,10,0.6)');
  grad.addColorStop(1, 'rgba(8,8,10,0.1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, CELL_W * k, Hh);
  const lf = g.createLinearGradient(L, 0, L + 22 * k, 0);
  lf.addColorStop(0, 'rgba(0,0,0,0.45)');
  lf.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lf;
  g.fillRect(L, 0, 22 * k, Hh);
  g.restore();
  g.strokeStyle = 'rgba(200,180,150,0.2)';
  g.lineWidth = 1.2 * k;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();

  const scene = new Scene();
  const P = new Parts();
  const x0 = BAY_INSET / U;
  const x1 = CW - BAY_INSET / U;
  P.span(M.textured('concrete', 0x55564f, 1.6, { rough: 0.9 }), x0, x1, 0, F, -D, 0.05, 0);
  P.span(steel(M, C.gunDark, 1.5), x0, x1, 0, 0.1, 0.05, 0.1, 0.004);
  const mesh = M.textured('weave', 0x4c534c, 0.3, { rough: 0.8, metal: 0.4 });
  P.span(mesh, x0 + 0.5, x0 + 1.5, 1.2, 2.3, -D + 0.05, -D + 0.07, 0.002);
  P.span(mesh, x1 - 1.5, x1 - 0.5, 1.2, 2.3, -D + 0.05, -D + 0.07, 0.002);
  const bolt = M.solid(C.gunLight, { metal: 0.6 });
  const plate = M.solid(C.gunDark, { metal: 0.5 });
  const pin = (bx: number, by: number) => {
    P.span(plate, bx - 0.06, bx + 0.06, by - 0.06, by + 0.06, -D + 0.04, -D + 0.08, 0.004);
    P.tube(bolt, bx, by - 0.02, -D + 0.08, 0.03, 0.04, 6);
  };
  for (const bx of [x0 + 0.5, x0 + 1.5, x1 - 1.5, x1 - 0.5]) {
    pin(bx, 2.3);
    pin(bx, 1.2);
  }
  for (const bx of [x0 + 2.0, x0 + 2.4]) pin(bx, 2.6);
  // The one work light, on a tripod, and a little rubble.
  const tx = x1 - 0.55;
  for (const a of [-0.35, 0, 0.35])
    P.box(steel(M, C.gun, 1.2), tx + a * 0.4, F, -1.9 + (a === 0 ? -0.1 : 0.05), 0.04, 1.2, 0.04, {
      rz: -a * 0.35,
      r: 0,
    });
  P.box(M.solid(C.gunDark, { metal: 0.5 }), tx, F + 1.2, -1.9, 0.5, 0.3, 0.2, { r: 0.02 });
  P.box(M.glow(0xffe2b8, 3.0), tx, F + 1.2, -1.78, 0.42, 0.22, 0.02, { r: 0 });
  const rr = mulberry32(3);
  for (let i = 0; i < 5; i++)
    P.blob(
      M.textured('rock', 0xa89888, 1.6),
      x0 + 0.5 + rr() * (x1 - x0 - 1),
      F + 0.04,
      -1.0 - rr() * 1.4,
      0.05 + rr() * 0.07,
      0.7,
      0,
      rr() * 6,
    );
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: CH / 2,
    cz: -1.2,
    rx: 2.4,
    ry: 1.8,
    key: 2.2,
    ambient: 0.7,
    shadowMap: 1024,
    accent: {
      color: 0xffe2b8,
      intensity: 3.0,
      positions: [
        [tx, 1.5, -1.2],
        [tx, 1.5, -1.2],
      ],
    },
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH, shear: ROOM_SHEAR }, scale, {
    bloom: undefined,
  });
  finish(scene, rig);
  return over(bg, out);
}

/** The surface row's empty cell: open air above a compacted-ground strip with a kerb (no props: the backdrop has those). */
export function bakeSurface(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  // Tiles every 2.2 units so the strip is seamless from cell to cell.
  const dust = M.textured('dust', 0xa08c76, 2.2, { rough: 1, env: 0.3 });
  const dirt = M.textured('rock', 0x7c6e60, 2.2, { rough: 1, env: 0.25 });
  P.span(dirt, -0.1, CW + 0.1, 0, F, -2.0, 0.05, 0);
  P.span(dust, -0.1, CW + 0.1, F - 0.02, F, -2.0, 0.05, 0);
  // Kerb along the front edge and a low earth bank at the back.
  P.span(
    M.textured('concrete', 0x8a8a84, 1.1, { rough: 0.9 }),
    -0.1,
    CW + 0.1,
    0,
    0.1,
    0.0,
    0.1,
    0.004,
  );
  P.span(
    M.textured('rock', 0x5e5246, 2.2, { rough: 1 }),
    -0.1,
    CW + 0.1,
    F,
    F + 0.1,
    -2.0,
    -1.75,
    0,
  );
  // Subtle patches (worn tracks, darker gravel) and a few pebbles, kept off the cell edges.
  const rnd = mulberry32(5);
  for (const [x0, x1, z0, z1, c] of [
    [0.5, 1.7, -1.5, -1.1, 0x8a7864],
    [2.3, 3.8, -1.2, -0.7, 0xb09c84],
    [1.2, 2.6, -1.8, -1.5, 0x6e6052],
  ] as const)
    P.span(M.textured('dust', c, 2.2, { rough: 1 }), x0, x1, F, F + 0.004, z0, z1, 0);
  const stone = M.textured('rock', 0xb0a090, 1.6, { rough: 1 });
  for (let i = 0; i < 8; i++)
    P.blob(
      stone,
      0.3 + rnd() * (CW - 0.6),
      F + 0.015,
      -0.3 - rnd() * 1.4,
      0.025 + rnd() * 0.05,
      0.6,
      0,
      rnd() * 6,
    );
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: 0.5,
    cz: -1,
    rx: 2.4,
    ry: 1.2,
    key: 3.0,
    ambient: 0.95,
    shadowMap: 1024,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH, shear: ROOM_SHEAR }, scale, {
    bloom: undefined,
  });
  finish(scene, rig);
  return out;
}

export function barrierShape(): Shape {
  const s = new Shape();
  s.moveTo(0, 0);
  s.lineTo(1.1, 0);
  s.lineTo(1.0, 0.32);
  s.lineTo(0.85, 0.62);
  s.lineTo(0.25, 0.62);
  s.lineTo(0.1, 0.32);
  s.closePath();
  return s;
}

/** The deck between two layers: rock with a steel I-beam under the floor, cable trays, conduit and bolts. */
export function bakeSlab(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const bg = paintRock({
    w: CELL_W * scale,
    h: SLAB_H * scale,
    variant: 0,
    bands: 2,
    tone: 0.82,
    relief: 0.9,
  });
  const g = bg.getContext('2d') as CanvasRenderingContext2D;
  const dk = g.createLinearGradient(0, 0, 0, bg.height);
  dk.addColorStop(0, 'rgba(0,0,0,0.25)');
  dk.addColorStop(0.35, 'rgba(0,0,0,0)');
  dk.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = dk;
  g.fillRect(0, 0, bg.width, bg.height);
  const scene = new Scene();
  const P = new Parts();
  const h = SLAB_H / U;
  const beam = steel(M, 0x6c747c, 2, { rough: 0.5, metal: 0.7 });
  // I-beam: top flange, web with lightening holes, bottom flange.
  P.span(beam, -0.1, CW + 0.1, h - 0.14, h, -0.2, 0.18, 0.004);
  P.span(steel(M, 0x4f565e, 2, { metal: 0.6 }), -0.1, CW + 0.1, h - 0.4, h - 0.14, -0.1, 0.08, 0);
  P.span(beam, -0.1, CW + 0.1, h - 0.5, h - 0.4, -0.2, 0.18, 0.004);
  for (let i = 0; i < 4; i++)
    P.span(M.solid(0x14181c), 0.45 + i * 1.1, 0.85 + i * 1.1, h - 0.34, h - 0.2, 0.08, 0.09, 0);
  for (let x = 0.275; x < CW; x += 0.55)
    P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, h - 0.045, 0.18, 0.03, 0.03, 6);
  // Cable tray with cables, hung from the rock by brackets.
  const trayY = 0.34;
  P.span(
    steel(M, C.gunDark, 1.5, { metal: 0.6 }),
    -0.1,
    CW + 0.1,
    trayY,
    trayY + 0.04,
    -0.1,
    0.22,
    0,
  );
  P.span(
    steel(M, C.gun, 1.5, { metal: 0.6 }),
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
      -0.0 + (k >> 1) * 0.07,
      0.04,
      CW + 0.2,
      6,
    );
  for (let x = 0.55; x < CW; x += 1.1)
    P.span(
      M.solid(C.gunDark, { metal: 0.5 }),
      x - 0.03,
      x + 0.03,
      trayY - 0.1,
      trayY,
      0.05,
      0.12,
      0,
    );
  // Conduit run with couplings under the beam.
  P.pipeX(M.solid(0x707a78, { metal: 0.6, rough: 0.5 }), CW / 2, h - 0.62, 0.1, 0.05, CW + 0.2, 8);
  for (let x = 0.55; x < CW; x += 1.1)
    P.pipeX(M.solid(C.gunDark, { metal: 0.6 }), x, h - 0.62, 0.1, 0.07, 0.1, 8);
  // A few rock bolts below the tray.
  for (const x of [0.9, 2.2, 3.5]) {
    P.span(M.solid(C.gunDark, { metal: 0.5 }), x - 0.07, x + 0.07, 0.07, 0.2, 0.0, 0.03, 0.004);
    P.tube(M.solid(C.gunLight, { metal: 0.6 }), x, 0.1, 0.05, 0.035, 0.05, 6);
  }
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

function gradientTexture(stops: [number, string][], w = 4, h = 256): CanvasTexture {
  const [c, g] = makeCanvas(w, h);
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [t, col] of stops) grad.addColorStop(t, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function skyline(
  width: number,
  base: number,
  heights: (x: number) => number,
  step: number,
  depth: number,
): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-1, base);
  s.lineTo(-1, heights(0));
  for (let x = 0; x <= width + 0.001; x += step) s.lineTo(x, heights(x));
  s.lineTo(width + 1, heights(width));
  s.lineTo(width + 1, base);
  s.closePath();
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false });
}

/** Total width of the backdrop and the colony: lift column, ten cells, the right rock margin. */
export const BACKDROP_W = LIFT_W + 10 * CELL_W + SIDE_MARGIN_R;
void GRID_X0;

/** Canyon rim and dusk sky; the lower CELL_H band sits behind the open-air surface row (canyon floor in the distance). */
export function bakeBackdrop(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const W = BACKDROP_W / U;
  const OFF = CELL_H / U; // the lower band, behind the surface row
  const H = BACKDROP_H / U + OFF;
  const scene = new Scene();
  const keep: Material[] = [];
  const toDispose: { dispose(): void }[] = [];
  const mk = (col: number): MeshBasicMaterial => {
    const m = new MeshBasicMaterial({ color: col });
    keep.push(m);
    return m;
  };
  const skyTex = gradientTexture([
    [0, '#3f4858'],
    [0.4, '#69707e'],
    [0.62, '#a08e88'],
    [0.72, '#c09a80'],
    [1, '#c8a888'],
  ]);
  toDispose.push(skyTex);
  const skyMat = new MeshBasicMaterial({ map: skyTex });
  keep.push(skyMat);
  const sky = new Mesh(new PlaneGeometry(W + 20, H + 6), skyMat);
  sky.position.set(W / 2, H / 2, -40);
  scene.add(sky);
  const [glowC, gg] = makeCanvas(128, 128);
  const rg = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,220,180,0.5)');
  rg.addColorStop(0.3, 'rgba(255,196,150,0.16)');
  rg.addColorStop(1, 'rgba(255,190,140,0)');
  gg.fillStyle = rg;
  gg.fillRect(0, 0, 128, 128);
  const glowTex = new CanvasTexture(glowC);
  glowTex.colorSpace = SRGBColorSpace;
  toDispose.push(glowTex);
  const glowMat = new MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false });
  keep.push(glowMat);
  const sun = new Mesh(new PlaneGeometry(8, 8), glowMat);
  sun.position.set(W * 0.68, OFF + 3.6, -39);
  scene.add(sun);
  const rnd = mulberry32(21);
  const noise = (seed: number) => {
    const r = mulberry32(seed);
    const pts = Array.from({ length: 96 }, () => r());
    return (x: number) => {
      const t = (x / W) * 95;
      const i = Math.floor(t);
      return (pts[i] as number) * (1 - (t - i)) + (pts[Math.min(95, i + 1)] as number) * (t - i);
    };
  };
  const mesa = noise(3);
  const far = new Mesh(
    skyline(W, -8, (x) => OFF + 3.3 + Math.round(mesa(x) * 5) * 0.32, 1.6, 0.2),
    mk(0x857f8c),
  );
  far.position.z = -30;
  scene.add(far);
  const mid = noise(9);
  const midM = new Mesh(
    skyline(
      W,
      -8,
      (x) => OFF + 2.2 + Math.round(mid(x) * 6) * 0.3 + Math.sin(x * 0.7) * 0.2,
      1.0,
      0.2,
    ),
    mk(0x6a5f68),
  );
  midM.position.z = -22;
  scene.add(midM);
  // Distant canyon floor: dusk haze at the horizon darkening towards the ground strip, a far rim, mesas and a track.
  const HZ = OFF - 0.6;
  const floorTex = gradientTexture([
    [0, '#8a7a6c'],
    [0.18, '#76675a'],
    [0.6, '#54453a'],
    [1, '#33292a'],
  ]);
  toDispose.push(floorTex);
  const floorMat = new MeshBasicMaterial({ map: floorTex });
  keep.push(floorMat);
  const floorM = new Mesh(new PlaneGeometry(W + 4, HZ), floorMat);
  floorM.position.set(W / 2, HZ / 2, -14);
  scene.add(floorM);
  const farRimN = noise(55);
  const farRim = new Mesh(
    skyline(W, HZ - 0.05, (x) => HZ + 0.12 + Math.round(farRimN(x) * 3) * 0.12, 1.2, 0.2),
    mk(0x7e6e66),
  );
  farRim.position.z = -13;
  scene.add(farRim);
  for (const [mx, mw, mh] of [
    [6, 2.6, 0.5],
    [19, 3.4, 0.42],
    [27.5, 2.2, 0.62],
    [36, 3.0, 0.46],
    [44, 2.4, 0.55],
  ] as const) {
    const mesaM = new Mesh(new BoxGeometry(mw, mh, 0.2), mk(0x7a6c68));
    mesaM.position.set(mx, HZ + mh / 2 - 0.04, -12.5);
    scene.add(mesaM);
  }
  // Low rock shelves stepping down from the rim, and a darker dusty foreground.
  const shelfN = noise(77);
  const shelf = (z: number, col: number, base: number, amp: number) => {
    const m = new Mesh(
      skyline(W, 0, (x) => base + Math.round(shelfN(x * 1.3 + z) * 3) * amp, 1.4, 0.2),
      mk(col),
    );
    m.position.z = z;
    scene.add(m);
  };
  shelf(-12, 0x6a5c54, 1.5, 0.22);
  shelf(-10, 0x54483f, 0.95, 0.18);
  shelf(-9, 0x3e342d, 0.45, 0.12);
  // The near rim: strata rock, a ledge whose underside is the top of the open-air band.
  const rimTex = M.textured('rock', 0xb4a696, 2.2, { rough: 0.95, env: 0.35 });
  const rimN = noise(31);
  const rimH = (x: number) =>
    0.9 + Math.round(rimN(x) * 4) * 0.28 + (x > W - 3 ? 0.6 : 0) - (x < 12.5 ? 0.3 : 0);
  const rim = new Mesh(skyline(W, 0, rimH, 0.8, 1.2), rimTex);
  rim.position.set(0, OFF, -3.6);
  rim.receiveShadow = true;
  scene.add(rim);
  const P = new Parts();
  const lump = M.textured('rock', 0x7c7064, 1.6, { rough: 1 });
  for (let k = 0; k < 40; k++) {
    const x = 12.5 + rnd() * (W - 12.5);
    P.blob(lump, x, OFF + rimH(x) + 0.02, -3.1, 0.14 + rnd() * 0.22, 0.75, 0, rnd() * 6);
  }
  // Fortifications far out on the canyon floor, at irregular spots (never one per cell).
  const bag = M.textured('weave', 0x6a6046, 0.4, { rough: 0.95 });
  const conc = M.textured('concrete', 0x8e8e86, 1.6, { rough: 0.9 });
  const post = steel(M, C.gun, 1.2, { metal: 0.6 });
  const base = 1.05;
  const pile = (x: number, n: number) => {
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < n - row; i++)
        P.box(bag, x + i * 0.5 + row * 0.25, base + row * 0.17, -8, 0.46, 0.17, 0.3, {
          ry: (rnd() - 0.5) * 0.14,
          r: 0.06,
        });
  };
  const barrier = (x: number) =>
    P.b.add(conc, new ExtrudeGeometry(barrierShape(), { depth: 0.4, bevelEnabled: false }), {
      p: [x, base, -8.2],
    });
  const flood = (x: number) => {
    P.tube(post, x, base, -8, 0.04, 1.5, 6);
    P.box(M.solid(C.gunDark, { metal: 0.5 }), x - 0.12, base + 1.5, -8, 0.4, 0.2, 0.2, { r: 0.02 });
    P.box(M.glow(0xffe2b8, 2.6), x - 0.12, base + 1.5, -7.89, 0.32, 0.13, 0.02, { r: 0 });
  };
  pile(13.8, 4);
  barrier(17.6);
  flood(31.2);
  pile(33.4, 3);
  barrier(37.9);
  barrier(39.2);
  flood(43.3);
  pile(45.0, 4);
  scene.add(P.build(false));
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: 2,
    cz: -3,
    rx: W / 2,
    ry: 3,
    key: 3.0,
    ambient: 1.0,
    shadowMap: 512,
  });
  const v: View = { x0: 0, x1: W, y0: 0, y1: H, shear: { x: 0, y: 0 } };
  const out = renderView(f, scene, v, scale, {
    bloom: undefined,
    shadows: false,
    ss: 1.0,
    envIntensity: 0.5,
  });
  finish(scene, rig);
  for (const m of keep) m.dispose();
  for (const t of toDispose) t.dispose();
  return out;
}
