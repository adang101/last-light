/**
 * Cell art: solid rock (diggable), the excavated empty cell, the surface ground strip, the rock slab between
 * layers and the canyon backdrop. All are rendered through the same oblique camera as the rooms.
 */
import {
  CanvasTexture,
  Group,
  MeshBasicMaterial,
  PlaneGeometry,
  Mesh,
  Scene,
  Shape,
  ExtrudeGeometry,
  SRGBColorSpace,
  type Material,
} from 'three';
import { CELL_H, CELL_W, BACKDROP_H, SLAB_H } from '../../colony/art';
import type { Foundry } from '../foundry';
import { mulberry32 } from '../kit/noise';
import { C } from './roomKit';
import type { Mats } from './mats';
import { Parts } from './parts';
import { U, disposeGeometry, lightScene, renderView, type View } from './stage';

const CW = CELL_W / U; // 4
const CH = CELL_H / U; // 3

const ROCK = 0x71442f;
const DUST = 0xa88a6c;

function finish(scene: Scene, rig: { dispose(): void }): void {
  rig.dispose();
  disposeGeometry(scene);
}

/** Solid rock: a chunky bevelled block with lumps and ore flecks; each cell reads as one diggable block. */
export function bakeRock(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  // One flat, continuous face that runs past the cell edges: no frame or bevel, so neighbours and the slab
  // (same texture, same 2-unit period) read as one solid rock mass.
  const rock = M.textured('rock', ROCK, 1, { rough: 0.95, env: 0.35 });
  P.span(rock, -0.5, CW + 0.5, -0.5, CH + 0.5, -0.4, 0);
  scene.add(P.build(false));
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: CH / 2,
    cz: 0,
    rx: 2.2,
    ry: 1.6,
    key: 2.8,
    ambient: 1.0,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH, shear: { x: 0, y: 0 } }, scale, {
    ss: 1.0,
    bloom: undefined,
    shadows: false,
    envIntensity: 0.5,
  });
  finish(scene, rig);
  return out;
}

/** An excavated cell: a dark cavity in the rock with a dirt floor and faint build-slot brackets. */
export function bakeEmpty(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const D = 1.8;
  const back = M.textured('rock', 0x6b4636, 1.6, { rough: 1, env: 0.2 });
  P.span(back, -1.2, CW + 0.2, 0, CH + 1, -D - 0.1, -D);
  P.span(M.textured('rock', 0x4a3126, 1.6, { rough: 1, env: 0.2 }), -1.2, CW + 0.2, 0, 0.22, -D, 0);
  P.span(
    M.textured('dust', 0x8c7358, 1.6, { rough: 1, env: 0.2 }),
    -1.2,
    CW + 0.2,
    0.18,
    0.22,
    -D,
    0.02,
  );
  // Ceiling overhang for the shadowed top.
  P.span(
    M.textured('rock', 0x3a241b, 1.6, { rough: 1, env: 0.2 }),
    -1.2,
    CW + 0.2,
    CH - 0.35,
    CH,
    -D,
    0,
  );
  // Rubble.
  const rnd = mulberry32(11);
  for (let k = 0; k < 6; k++)
    P.blob(
      M.textured('rock', 0x5a3a2c, 1.6),
      0.4 + rnd() * 3.2,
      0.26,
      -0.3 - rnd() * 1.3,
      0.05 + rnd() * 0.08,
      0.7,
      0,
      rnd() * 6,
    );
  // Build-slot brackets in the four corners: restrained steel, low contrast.
  const br = M.solid(0x6c7886, { metal: 0.6, rough: 0.5 });
  for (const sx of [0, 1])
    for (const sy of [0, 1]) {
      const x = sx ? CW - 0.2 : 0.2;
      const y = sy ? CH - 0.55 : 0.4;
      P.box(br, x, y, -1.2, 0.34, 0.06, 0.05);
      P.box(
        br,
        x + (sx ? 0.14 : -0.14),
        y - (sy ? 0.14 : -0.14) + (sy ? 0 : 0.06),
        -1.2,
        0.06,
        0.3,
        0.05,
      );
    }
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: CH / 2,
    cz: -0.9,
    rx: 2.2,
    ry: 1.6,
    key: 2.6,
    ambient: 0.8,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH }, scale, {
    bloom: undefined,
    envIntensity: 0.4,
  });
  finish(scene, rig);
  return out;
}

/** The surface cell: dusty ground in front of the canyon wall. */
export function bakeSurface(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  P.span(
    M.textured('rock', ROCK, 1.6, { rough: 0.95, env: 0.35 }),
    -2,
    CW + 0.2,
    0,
    CH + 1.5,
    -3.4,
    -3.3,
  );
  // The ground: an earth cut in front and a dusty top.
  P.span(
    M.textured('rock', 0x5a3a2c, 1.6, { rough: 1, env: 0.25 }),
    -2,
    CW + 0.2,
    0,
    0.34,
    -3.3,
    0,
  );
  P.span(M.textured('dust', DUST, 1.6, { rough: 1, env: 0.35 }), -2, CW + 0.2, 0.3, 0.36, -3.3, 0);
  const rnd = mulberry32(5);
  const stone = M.textured('rock', 0x9a6444, 1.6, { rough: 1 });
  for (const [x, z, r] of [
    [0.9, -1.2, 0.12],
    [2.7, -0.7, 0.1],
    [3.3, -2.0, 0.16],
    [1.7, -2.4, 0.09],
  ] as const)
    P.blob(stone, x, 0.42, z, r, 0.7, 0, rnd() * 6);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: 0.5,
    cz: -1.2,
    rx: 2.4,
    ry: 2.2,
    key: 3.3,
    ambient: 1.0,
    shadowMap: 1024,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: CH }, scale, {
    bloom: undefined,
    envIntensity: 0.5,
  });
  finish(scene, rig);
  return out;
}

/** The rock slab between two layers: one cell wide, tiles seamlessly. */
export function bakeSlab(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const scene = new Scene();
  const P = new Parts();
  const h = SLAB_H / U;
  P.box(
    M.textured('rock', ROCK, 1, { rough: 0.95, env: 0.3 }),
    CW / 2,
    0,
    -0.3,
    CW + 1.2,
    h + 0.0,
    0.8,
    { r: 0.0 },
  );
  P.span(M.textured('rock', 0x3b261d, 2, { rough: 1 }), -0.6, CW + 0.6, 0, 0.06, -0.3, 0.12);
  scene.add(P.build());
  const rig = lightScene(scene, {
    cx: CW / 2,
    cy: h / 2,
    cz: 0,
    rx: 2.2,
    ry: 0.6,
    key: 2.8,
    ambient: 1.0,
    shadowMap: 512,
  });
  const out = renderView(f, scene, { x0: 0, x1: CW, y0: 0, y1: h, shear: { x: 0, y: 0 } }, scale, {
    bloom: undefined,
    envIntensity: 0.5,
    shadows: false,
  });
  finish(scene, rig);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Backdrop
// ---------------------------------------------------------------------------------------------

function gradientTexture(stops: [number, string][], w = 4, h = 256): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [t, col] of stops) grad.addColorStop(t, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A skyline polygon: a jagged top across `width`, filled down to y = base. */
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

/** Canyon rim and sky for the top of the grid: a dusk-neutral sky, hazy far mesas and the rusty near rim. */
export function bakeBackdrop(f: Foundry, M: Mats, scale: number): HTMLCanvasElement {
  const W = (CELL_W * 10) / U; // 40
  const H = BACKDROP_H / U; // 9
  const scene = new Scene();
  const keep: Material[] = [];
  const toDispose: { dispose(): void }[] = [];
  const mk = (col: number): MeshBasicMaterial => {
    const m = new MeshBasicMaterial({ color: col });
    keep.push(m);
    return m;
  };
  // Sky.
  const skyTex = gradientTexture([
    [0, '#4d596f'],
    [0.45, '#7d8294'],
    [0.8, '#b79c92'],
    [1, '#d3aa8a'],
  ]);
  toDispose.push(skyTex);
  const skyMat = new MeshBasicMaterial({ map: skyTex });
  keep.push(skyMat);
  const sky = new Mesh(new PlaneGeometry(W + 20, H + 6), skyMat);
  sky.position.set(W / 2, H / 2 - 1.5, -40);
  scene.add(sky);
  // A low sun glow near the horizon.
  const glowC = document.createElement('canvas');
  glowC.width = glowC.height = 128;
  const gg = glowC.getContext('2d') as CanvasRenderingContext2D;
  const rg = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, 'rgba(255,226,190,0.55)');
  rg.addColorStop(0.3, 'rgba(255,200,150,0.18)');
  rg.addColorStop(1, 'rgba(255,190,140,0)');
  gg.fillStyle = rg;
  gg.fillRect(0, 0, 128, 128);
  const glowTex = new CanvasTexture(glowC);
  glowTex.colorSpace = SRGBColorSpace;
  toDispose.push(glowTex);
  const glowMat = new MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false });
  keep.push(glowMat);
  const sun = new Mesh(new PlaneGeometry(7, 7), glowMat);
  sun.position.set(W * 0.7, 3.8, -39);
  scene.add(sun);

  const rnd = mulberry32(21);
  const noise = (seed: number) => {
    const r = mulberry32(seed);
    const pts = Array.from({ length: 64 }, () => r());
    return (x: number) => {
      const t = (x / W) * 63;
      const i = Math.floor(t);
      return (pts[i] as number) * (1 - (t - i)) + (pts[Math.min(63, i + 1)] as number) * (t - i);
    };
  };
  // Far mesas (hazy, flat-topped): stepped plateaus.
  const mesa = noise(3);
  const farG = skyline(W, -1, (x) => 3.2 + Math.round(mesa(x) * 5) * 0.32, 1.6, 0.2);
  const far = new Mesh(farG, mk(0x938796));
  far.position.z = -30;
  scene.add(far);
  const mid = noise(9);
  const midG = skyline(
    W,
    -1,
    (x) => 2.1 + Math.round(mid(x) * 6) * 0.3 + Math.sin(x * 0.7) * 0.2,
    1.0,
    0.2,
  );
  const midM = new Mesh(midG, mk(0x7a6670));
  midM.position.z = -22;
  scene.add(midM);
  // The near rim: lit rust rock, chunky and low-poly, running right down to the surface row.
  const rimTex = M.textured('rock', ROCK, 1.6, { rough: 0.95, env: 0.35 });
  const rimN = noise(31);
  const rimG = skyline(
    W,
    0,
    (x) => 1.0 + Math.round(rimN(x) * 4) * 0.28 + (x < 3 || x > W - 3 ? 0.6 : 0),
    0.8,
    1.2,
  );
  const rim = new Mesh(rimG, rimTex);
  rim.position.z = -3.6;
  rim.castShadow = false;
  rim.receiveShadow = true;
  scene.add(rim);
  // Boulders along the skyline.
  const P = new Parts();
  const lump = M.textured('rock', 0x835238, 1.6, { rough: 1 });
  for (let k = 0; k < 26; k++) {
    const x = rnd() * W;
    const h = 1.0 + Math.round(rimN(x) * 4) * 0.28 + (x < 3 || x > W - 3 ? 0.6 : 0);
    P.blob(lump, x, h + 0.02, -3.1, 0.16 + rnd() * 0.26, 0.75, 0, rnd() * 6);
  }
  scene.add(P.build(false));
  const rig = lightScene(scene, {
    cx: W / 2,
    cy: 2,
    cz: -3,
    rx: W / 2,
    ry: 3,
    key: 3.2,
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
  rig.dispose();
  disposeGeometry(scene);
  for (const m of keep) m.dispose();
  for (const t of toDispose) t.dispose();
  void Group;
  void C;
  return out;
}
