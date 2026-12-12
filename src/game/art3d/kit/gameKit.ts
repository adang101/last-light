/**
 * The kit as the game uses it: cover and street furniture sized for a one-tile footprint, built from the
 * showcase's props (xcomProps / props) with the small-texture material set. Everything returns a Group
 * on the ground (y = 0) centred on a 1x1 tile; the kit is authored in metres, so groups are scaled by
 * KS (game units per metre). World scale: one tile is 2 m, so a 1.8 m soldier is ~0.9 tile tall, a crate
 * (0.9 m) ~0.45 tile, half cover ~1 m, a building storey 3.2 m = 1.6 tiles.
 */
import * as THREE from 'three';
import { Builder, cyl, extrude, glow, pbr, plain, rbox } from './builder';
import {
  acUnit,
  awning,
  barrel,
  bench,
  car as carFn,
  chainFence,
  crate,
  hydrant,
  jerseyBarrier,
  makeMats,
  sandbags,
  streetLamp,
  trashCan,
  wall,
  xform as M,
  type Mats,
  type Opening,
} from './xcomProps';
import { alienPlant, bush, debris } from './props';
import { mulberry32 } from './noise';
import { corrugatedSet, woodSet } from './textures';
import type { ArtBiome } from '../shared';

/** Game units per metre. */
export const KS = 0.5;
/** Texture quality for the game's bake budget (1 = showcase). */
export const KIT_Q = 0.25;

let mats: Mats | null = null;
export function gameMats(): Mats {
  mats ??= makeMats(KIT_Q);
  return mats;
}

function finish(b: Builder, s = KS): THREE.Group {
  const g = new THREE.Group();
  const inner = b.build();
  inner.scale.setScalar(s);
  g.add(inner);
  return g;
}

function scaled(grp: THREE.Object3D, s = KS): THREE.Group {
  const g = new THREE.Group();
  grp.scale.multiplyScalar(s);
  g.add(grp);
  return g;
}

/**
 * Materials for walk-in buildings in a biome. Farmland farmhouses and barns are weatherboard with a dark
 * timber base and a rusty corrugated roof; every other biome keeps the prefab colony look.
 */
const themedMats = new Map<ArtBiome, Mats>();
function bldgMats(biome: ArtBiome): Mats {
  const base = gameMats();
  if (biome !== 'farmland') return base;
  let t = themedMats.get(biome);
  if (!t) {
    const sz = (n: number) => Math.max(128, Math.round(n * KIT_Q));
    t = {
      ...base,
      bldgWall: pbr(woodSet(sz(1024)), { color: 0xb8ab94, rough: 1, metal: 1 }),
      bldgBase: pbr(woodSet(sz(1024)), { color: 0x7a6650, rough: 1, metal: 1 }),
      bldgTrim: plain(0x5b4c3c, 0.85),
      bldgRoof: pbr(corrugatedSet(sz(1024)), { color: 0x8b6a58, rough: 1, metal: 1, normal: 1.2 }),
    };
    themedMats.set(biome, t);
  }
  return t;
}

export type Style = 'road' | 'other';

// ---------------------------------------------------------------------------------------------
// Half cover (about 0.5 level)
// ---------------------------------------------------------------------------------------------

function cone(b: Builder, m: Mats, x: number, z: number): void {
  b.add(m.panelOrange, cyl(0.04, 0.14, 0.62, 10), M(x, 0.31, z));
  b.add(m.whitePaint, cyl(0.075, 0.095, 0.1, 10), M(x, 0.34, z));
  b.box(m.frame, 0.34, 0.03, 0.34, M(x, 0.015, z), 0.005);
}

function jersey(m: Mats): THREE.Group {
  const b = new Builder();
  jerseyBarrier(b, m, 0, 0, 0, 1.9);
  // Hazard stripes on the face and a couple of cones.
  for (let i = 0; i < 4; i++)
    b.box(m.yellowPaint, 0.2, 0.13, 0.012, M(-0.7 + i * 0.46, 0.5, 0.17, 0, -0.17), 0.002);
  cone(b, m, -0.85, 0.7);
  cone(b, m, 0.65, -0.72);
  return finish(b);
}

function sandbagWall(m: Mats): THREE.Group {
  const b = new Builder();
  // About a metre high (five courses): half cover, half a soldier-and-a-bit.
  sandbags(b, 0, -0.3, 0, 5, 4);
  sandbags(b, 0.05, 0.1, 0, 4, 3);
  sandbags(b, 0.75, 0.5, Math.PI / 2, 3, 2);
  b.box(m.frame, 0.25, 0.12, 0.12, M(-0.5, 1.02, -0.2, 0.4), 0.02);
  return finish(b);
}

function cratesAndBarrel(m: Mats): THREE.Group {
  const b = new Builder();
  crate(b, m, -0.35, 0, -0.3, 0.9, 0.15, 0);
  crate(b, m, -0.3, 0.9, -0.25, 0.55, 0.5, 2);
  crate(b, m, 0.5, 0, 0.45, 0.7, -0.3, 1);
  barrel(b, m, 0.7, 0, -0.6, m.barrelOlive);
  return finish(b);
}

function blockWall(m: Mats, seed: number): THREE.Group {
  const b = new Builder();
  b.box(m.concrete, 1.9, 1.0, 0.6, M(0, 0.5, 0), 0.03);
  b.box(m.sidewalk, 1.98, 0.07, 0.68, M(0, 1.04, 0), 0.02);
  b.box(m.panelDark, 1.5, 0.05, 0.02, M(0, 0.6, 0.3), 0.005);
  const g = finish(b);
  const p = alienPlant(seed, 0.55);
  p.position.set(-0.4 * KS, 1.07 * KS, 0);
  g.add(scaled(p));
  return g;
}

function compactCar(m: Mats, wreck: boolean, color: number): THREE.Group {
  const b = new Builder();
  carFn(b, m, wreck ? 'wreck' : 'sedan', color, 0, 0, 0);
  return finish(b, 0.36);
}

// ---------------------------------------------------------------------------------------------
// Full cover (about 1 level and a bit)
// ---------------------------------------------------------------------------------------------

/** A prefab cargo module: corrugated shell, corner posts, locking bars on the door end. */
function cargoModule(m: Mats, tint: THREE.Material, seed: number): THREE.Group {
  const b = new Builder();
  const H = 2.5;
  const W = 1.9;
  const L = 1.95;
  b.box(tint, W, H, L, M(0, H / 2 + 0.06, 0), 0.03);
  b.box(m.frame, W + 0.04, 0.12, L + 0.04, M(0, 0.06, 0), 0.01);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.box(
        m.frame,
        0.1,
        H + 0.12,
        0.1,
        M(sx * (W / 2 - 0.03), (H + 0.12) / 2, sz * (L / 2 - 0.03)),
        0.01,
      );
  b.box(tint, W + 0.04, 0.1, L + 0.04, M(0, H + 0.08, 0), 0.01);
  b.box(m.steel, 0.5, 0.1, 0.5, M(0.3, H + 0.18, -0.3, 0.4), 0.02);
  // Door end (+z): two locking bars and a handle plate.
  for (const x of [-0.22, 0.22]) {
    b.box(m.steel, 0.04, H - 0.2, 0.03, M(x, H / 2 + 0.06, L / 2 + 0.02), 0.004);
    b.box(m.steel, 0.12, 0.05, 0.05, M(x, 0.9, L / 2 + 0.04), 0.004);
  }
  b.box(m.frame, 0.03, H - 0.2, 0.02, M(0, H / 2 + 0.06, L / 2 + 0.015), 0.002);
  // A stencilled stripe and a rusty patch.
  b.box(m.whitePaint, 0.8, 0.18, 0.012, M(0.1, 1.85, -L / 2 - 0.012), 0.002);
  b.box(
    m.rust,
    0.5,
    0.6,
    0.012,
    M(-0.5 + (seed % 3) * 0.35, 0.8, W / 2 + 0.015, Math.PI / 2),
    0.002,
  );
  const g = finish(b);
  return g;
}

/** A prefab colony module: plaster walls with windows and a door, parapet roof, rooftop units. */
function module_(m: Mats, tone: number, shop: boolean): THREE.Group {
  const b = new Builder();
  const s = 1.96;
  const h = 3.1;
  const t = 0.16;
  const x0 = -s / 2;
  const mat = tone === 0 ? m.plasterCream : tone === 1 ? m.plasterTeal : m.brick;
  b.box(m.concrete, s + 0.04, 0.16, s + 0.04, M(0, 0.08, 0), 0.01);
  const ops = (door: boolean, k: number) => {
    const o = [{ a: 0.28 + k * 0.06, b: 0.92 + k * 0.06, v0: 1.15, v1: 2.25, glass: true }];
    o.push({ a: 1.15, b: 1.75, v0: 1.15, v1: 2.25, glass: true });
    if (door) {
      o.length = 0;
      o.push({ a: 0.22, b: 0.97, v0: 0, v1: 2.15, glass: false } as never);
      o.push({ a: 1.25, b: 1.78, v0: 1.2, v1: 2.2, glass: true });
    }
    return o;
  };
  wall(b, mat, m, [x0, s / 2], 'x', s, 0.16, h - 0.16, t, ops(shop, 0));
  wall(b, mat, m, [x0, -s / 2], 'x', s, 0.16, h - 0.16, t, ops(false, 1));
  wall(b, mat, m, [x0, -s / 2], 'z', s, 0.16, h - 0.16, t, ops(false, 2));
  wall(b, mat, m, [s / 2, -s / 2], 'z', s, 0.16, h - 0.16, t, ops(false, 3));
  // Roof slab with a parapet; a notch left open shows the interior floor.
  b.box(tone === 1 ? m.panelDark : m.roof, s - 0.1, 0.12, s - 0.1, M(0, h + 0.02, 0), 0.01);
  b.box(m.trim, s + 0.12, 0.14, 0.14, M(0, h + 0.1, s / 2), 0.01);
  b.box(m.trim, s + 0.12, 0.14, 0.14, M(0, h + 0.1, -s / 2), 0.01);
  b.box(m.trim, 0.14, 0.14, s + 0.12, M(s / 2, h + 0.1, 0), 0.01);
  b.box(m.trim, 0.14, 0.14, s + 0.12, M(-s / 2, h + 0.1, 0), 0.01);
  b.box(m.panelDark, s + 0.1, 0.34, 0.1, M(0, 0.34, s / 2 + 0.03), 0.01);
  acUnit(b, m, 0.4, h + 0.08, -0.4, 0.3);
  b.box(m.steel, 0.3, 0.3, 0.3, M(-0.5, h + 0.23, -0.45, 0.5), 0.02);
  // Interior lamps seen through the glass.
  b.box(m.warm, 0.24, 0.36, 0.02, M(-0.55, 1.75, s / 2 - 0.15), 0.004);
  b.box(m.warm, 0.02, 0.36, 0.24, M(-s / 2 + 0.15, 1.75, 0.35), 0.004);
  if (shop) awning(b, m, -0.55, 2.55, s / 2 + 0.25, 1.2, 0.5, true);
  return finish(b);
}

/** A colony module with its roof corner torn open: floor, a sofa and rubble visible inside. */
function wreckedModule(m: Mats, brick: boolean): THREE.Group {
  const b = new Builder();
  const wallMat = brick ? m.brick : m.plasterCream;
  const s = 1.96;
  const h = 3.1;
  const t = 0.16;
  const x0 = -s / 2;
  b.box(m.concrete, s + 0.04, 0.16, s + 0.04, M(0, 0.08, 0), 0.01);
  b.box(m.wood, s - 0.3, 0.03, s - 0.3, M(0, 0.18, 0), 0.002);
  wall(b, wallMat, m, [x0, -s / 2], 'x', s, 0.16, h - 0.16, t, [
    { a: 0.6, b: 1.35, v0: 1.15, v1: 2.25, glass: true },
  ]);
  wall(b, wallMat, m, [x0, -s / 2], 'z', s, 0.16, h - 0.16, t, [
    { a: 0.6, b: 1.35, v0: 1.15, v1: 2.25, glass: true },
  ]);
  // The two near walls are low and jagged: a front wall half height, a side wall with a gap.
  wall(b, wallMat, m, [x0, s / 2], 'x', s, 0.16, 1.5, t, [
    { a: 0.4, b: 1.0, v0: 1.1, v1: 1.5, glass: false, frame: false },
  ]);
  wall(b, wallMat, m, [s / 2, -s / 2], 'z', 1.1, 0.16, h - 0.16, t, [
    { a: 0.35, b: 0.85, v0: 1.15, v1: 2.25, glass: true },
  ]);
  wall(b, wallMat, m, [s / 2, 0.6], 'z', 0.98, 0.16, 1.2, t, []);
  // Partial roof over the back half only.
  b.box(m.roof, s - 0.1, 0.12, 1.0, M(0, h + 0.02, -0.48), 0.01);
  b.box(m.trim, s + 0.12, 0.14, 0.14, M(0, h + 0.1, -s / 2), 0.01);
  // Interior: sofa, table, a lamp glowing warm.
  b.box(m.fabricB, 0.9, 0.4, 0.4, M(-0.25, 0.38, -0.3), 0.05);
  b.box(m.fabricB, 0.9, 0.4, 0.1, M(-0.25, 0.7, -0.5), 0.03);
  b.box(m.woodDark, 0.4, 0.4, 0.4, M(0.45, 0.4, 0.2, 0.5), 0.02);
  b.box(m.warm, 0.16, 0.16, 0.16, M(0.45, 0.68, 0.2), 0.02);
  // Rubble out front.
  const R = mulberry32(5);
  for (let i = 0; i < 6; i++)
    b.box(
      wallMat,
      0.15 + R() * 0.2,
      0.1 + R() * 0.12,
      0.15 + R() * 0.15,
      M(-0.6 + R() * 1.3, 0.12, 0.78 + R() * 0.2, R() * 3, R() * 0.5, R() * 0.5),
      0.02,
    );
  return finish(b);
}

/** A stubby cab-over box truck sized for one tile (taller and shorter than a real one, so it reads as cover). */
function boxTruck(m: Mats, style: number): THREE.Group {
  const b = new Builder();
  const W = 1.5;
  const L = 2.3;
  const paint = new THREE.MeshPhysicalMaterial({
    color: style === 0 ? 0xb8b6b0 : 0x74685a,
    metalness: 0.45,
    roughness: 0.35,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.1,
  });
  const gl = plain(0x14181a, 0.1, 0.2, 1.6);
  // Chassis and wheels.
  b.box(m.frame, L - 0.1, 0.22, W - 0.3, M(0, 0.4, 0), 0.02);
  for (const wx of [-0.7, 0.7])
    for (const sg of [-1, 1]) {
      b.add(m.rubber, cyl(0.32, 0.32, 0.26, 20), M(wx, 0.32, sg * (W / 2 - 0.08), 0, Math.PI / 2));
      b.add(m.steel, cyl(0.19, 0.19, 0.28, 14), M(wx, 0.32, sg * (W / 2 - 0.08), 0, Math.PI / 2));
    }
  // Cargo box (rear) and cab (front, +x).
  b.box(paint, 1.45, 1.8, W, M(-0.38, 1.4, 0), 0.05);
  b.box(paint, 0.8, 1.2, W - 0.05, M(0.78, 1.08, 0), 0.07);
  b.box(gl, 0.04, 0.5, W - 0.3, M(1.19, 1.35, 0), 0.01);
  for (const sg of [-1, 1]) b.box(gl, 0.5, 0.45, 0.03, M(0.78, 1.35, sg * (W / 2 + 0.005)), 0.005);
  b.box(m.rubber, 0.12, 0.2, W + 0.02, M(1.2, 0.6, 0), 0.04);
  for (const sg of [-1, 1])
    b.box(glow(0xe8dcc0, 2.4), 0.03, 0.12, 0.26, M(1.2, 0.85, sg * 0.5), 0.01);
  // Roller door lines and stripe on the cargo box, tail lights.
  b.box(style === 0 ? m.panelOrange : m.yellowPaint, 1.2, 0.18, W + 0.02, M(-0.38, 0.85, 0), 0.003);
  for (let i = 0; i < 5; i++)
    b.box(m.frame, 0.012, 1.5, 0.014, M(-1.1, 1.4, -0.5 + i * 0.25), 0.002);
  for (const sg of [-1, 1])
    b.box(glow(0xa8503c, 1.4), 0.03, 0.16, 0.2, M(-1.12, 0.7, sg * 0.55), 0.01);
  // Roof vent and a mirror.
  b.box(m.steel, 0.5, 0.12, 0.5, M(-0.4, 2.34, 0.1), 0.02);
  for (const sg of [-1, 1]) b.box(m.frame, 0.1, 0.3, 0.06, M(1.0, 1.4, sg * (W / 2 + 0.1)), 0.01);
  return finish(b, KS * 1.12);
}

// ---------------------------------------------------------------------------------------------
// Destructible
// ---------------------------------------------------------------------------------------------

function fuelStack(m: Mats, v: number): THREE.Group {
  const b = new Builder();
  b.box(m.woodDark, 1.6, 0.12, 1.6, M(0, 0.06, 0, 0.2 + v * 0.3), 0.01);
  barrel(b, m, -0.4, 0.12, 0.35, m.red);
  barrel(b, m, 0.4, 0.12, 0.4, m.barrelOlive);
  barrel(b, m, 0.0, 0.12, -0.45, m.barrelGrey);
  barrel(b, m, -0.55, 0.12, -0.4, m.panelDark);
  b.add(m.red, cyl(0.28, 0.28, 0.85, 20), M(0.05, 1.15, 0.0, 0.5, 0, Math.PI / 2));
  b.box(m.yellowPaint, 0.34, 0.2, 0.012, M(0.4, 0.55, 0.79), 0.002);
  return finish(b);
}

// ---------------------------------------------------------------------------------------------
// Public builders
// ---------------------------------------------------------------------------------------------

export function kitHalf(variant: number, style: Style, along: boolean): THREE.Group {
  const m = gameMats();
  let g: THREE.Group;
  if (style === 'road') {
    g =
      variant === 0
        ? jersey(m)
        : variant === 1
          ? compactCar(m, false, along ? 0x6a6e70 : 0x8a7d58)
          : compactCar(m, true, 0x4a3c34);
  } else {
    g =
      variant === 0
        ? sandbagWall(m)
        : variant === 1
          ? cratesAndBarrel(m)
          : blockWall(m, 3 + (along ? 1 : 0));
  }
  g.rotation.y = along ? Math.PI / 2 : 0;
  return g;
}

export function kitFull(variant: number, style: Style, along: boolean): THREE.Group {
  const m = gameMats();
  let g: THREE.Group;
  if (style === 'road') {
    g = boxTruck(m, variant === 1 ? 1 : 0);
    g.rotation.y = along ? Math.PI / 2 : 0;
    if (variant === 2) g.rotation.y += Math.PI;
  } else if (variant === 0) {
    g = cargoModule(m, along ? m.corrugatedBlue : m.corrugated, along ? 1 : 2);
  } else if (variant === 1) {
    g = module_(m, along ? 1 : 0, true);
  } else {
    g = wreckedModule(m, along);
    g.rotation.y = along ? Math.PI / 2 : 0;
  }
  return g;
}

// ---------------------------------------------------------------------------------------------
// Free-standing full cover: objects a soldier hides behind (about 1.1-1.4 tiles tall)
// ---------------------------------------------------------------------------------------------

/** Two courses of concrete blocks with staggered joints and a few rebar stubs. */
function stackedBlocks(m: Mats): THREE.Group {
  const b = new Builder();
  for (let row = 0; row < 2; row++) {
    const y = 0.57 + row * 1.12;
    const n = row === 0 ? 2 : 3;
    const w = 1.9 / n;
    for (let i = 0; i < n; i++)
      b.box(m.concrete, w - 0.04, 1.1, 0.8, M(-0.95 + w * (i + 0.5), y, 0, (i % 2) * 0.01), 0.03);
  }
  for (const x of [-0.6, 0.3])
    b.add(m.rust, cyl(0.018, 0.018, 0.45, 6), M(x, 2.45, 0.1, 0, 0.12, 0));
  b.box(m.yellowPaint, 0.5, 0.1, 0.012, M(0.4, 1.7, 0.41), 0.002);
  return finish(b);
}

/** A shipping container section with weathered, uneven paint. */
function containerSection(m: Mats, k: number): THREE.Group {
  const g = cargoModule(m, k ? m.corrugatedBlue : m.corrugated, k + 1);
  g.scale.set(1, 0.95, 1);
  return g;
}

/** A pile of crates two and three high, with a tarp over the top. */
function cratePile(m: Mats): THREE.Group {
  const b = new Builder();
  crate(b, m, -0.45, 0, -0.4, 1.0, 0.08, 0);
  crate(b, m, 0.55, 0, -0.35, 1.0, -0.1, 1);
  crate(b, m, -0.45, 1.0, -0.4, 1.0, -0.05, 3);
  crate(b, m, 0.05, 0, 0.55, 1.0, 0.2, 0);
  crate(b, m, 0.55, 1.0, -0.35, 0.9, 0.12, 0);
  crate(b, m, 0.05, 1.0, 0.55, 0.9, -0.2, 2);
  b.box(m.fabricC, 1.5, 0.1, 1.3, M(0.05, 2.0, 0.0, 0.1), 0.05);
  return finish(b);
}

/** A diesel generator in a louvred housing with an exhaust stack and a fuel can. */
function generator(m: Mats): THREE.Group {
  const b = new Builder();
  b.box(m.frame, 1.9, 0.18, 1.1, M(0, 0.09, 0), 0.02);
  b.box(m.corrugated, 1.8, 1.9, 1.0, M(0, 1.13, 0), 0.05);
  b.box(m.panelDark, 1.82, 0.12, 1.02, M(0, 2.12, 0), 0.03);
  for (let i = 0; i < 5; i++) b.box(m.frame, 1.2, 0.05, 0.02, M(-0.2, 0.7 + i * 0.22, 0.51), 0.004);
  b.box(m.panelOrange, 0.4, 0.5, 0.02, M(0.65, 1.3, 0.51), 0.004);
  b.add(m.steel, cyl(0.07, 0.07, 0.7, 10), M(-0.65, 2.5, -0.2));
  b.add(m.frame, cyl(0.09, 0.09, 0.05, 10), M(-0.65, 2.85, -0.2));
  b.box(m.barrelOlive, 0.35, 0.5, 0.18, M(1.05, 0.4, 0.2), 0.03);
  return finish(b);
}

/** A horizontal fuel tank on two concrete saddles, with a ladder stub and a filler hatch. */
function fuelTank(m: Mats): THREE.Group {
  const b = new Builder();
  for (const x of [-0.6, 0.6]) b.box(m.concrete, 0.3, 0.7, 1.3, M(x, 0.35, 0), 0.03);
  b.add(m.barrelOlive, cyl(0.68, 0.68, 1.95, 22), M(0, 1.28, 0, 0, 0, Math.PI / 2));
  for (const x of [-0.6, 0, 0.6])
    b.add(m.steel, cyl(0.7, 0.7, 0.06, 22), M(x, 1.28, 0, 0, 0, Math.PI / 2));
  b.box(m.steel, 0.4, 0.14, 0.4, M(0.1, 2.0, 0), 0.03);
  b.box(m.yellowPaint, 0.4, 0.2, 0.012, M(0, 1.3, 0.69), 0.002);
  b.box(m.frame, 0.06, 1.2, 0.5, M(-0.9, 0.9, 0.3), 0.005);
  return finish(b);
}

/** A burnt-out van: tall boxy body on flat tyres, glass gone, rust through the paint. */
function wreckedVan(m: Mats, tilt: number): THREE.Group {
  const b = new Builder();
  const W = 1.5;
  const L = 2.3;
  const paint = plain(0x5d554c, 0.8, 0.3);
  b.box(m.frame, L - 0.1, 0.2, W - 0.3, M(0, 0.38, 0), 0.02);
  for (const wx of [-0.7, 0.7])
    for (const sg of [-1, 1]) {
      b.add(m.rubber, cyl(0.3, 0.3, 0.26, 18), M(wx, 0.3, sg * (W / 2 - 0.08), 0, Math.PI / 2));
      b.add(m.steel, cyl(0.17, 0.17, 0.28, 12), M(wx, 0.3, sg * (W / 2 - 0.08), 0, Math.PI / 2));
    }
  b.box(paint, 1.5, 1.7, W, M(-0.35, 1.3, 0, 0, 0, tilt * 0.4), 0.06);
  b.box(paint, 0.75, 1.15, W - 0.05, M(0.82, 1.0, 0), 0.07);
  b.box(m.frame, 0.05, 0.5, W - 0.35, M(1.2, 1.3, 0), 0.01);
  b.box(m.rust, 1.3, 0.5, W + 0.02, M(-0.35, 0.7, 0), 0.003);
  b.box(m.rust, 0.5, 0.35, W + 0.02, M(-0.4, 2.0, 0.0), 0.003);
  b.box(m.panelDark, 1.4, 0.1, W - 0.2, M(-0.35, 2.2, 0), 0.02);
  return finish(b, KS * 1.1);
}

/**
 * A free-standing cover object for a lone or small group of full-cover tiles: kinds 0..5 on open ground
 * (block wall, two container colours, crate pile, generator, fuel tank) and 5..7 on a street (wrecked van, box
 * trucks). `along`: the object's long side runs along the map's z axis.
 */
export function kitCoverObject(kind: number, along: boolean): THREE.Group {
  const m = gameMats();
  let g: THREE.Group;
  switch (kind) {
    case 0:
      g = stackedBlocks(m);
      break;
    case 1:
      g = containerSection(m, 0);
      break;
    case 2:
      g = cratePile(m);
      break;
    case 3:
      g = generator(m);
      break;
    case 4:
      g = fuelTank(m);
      break;
    case 5:
      g = wreckedVan(m, 0.1);
      break;
    case 6:
      g = boxTruck(m, 0);
      break;
    default:
      g = boxTruck(m, 1);
      break;
  }
  g.rotation.y = along ? Math.PI / 2 : 0;
  return g;
}

// ---------------------------------------------------------------------------------------------
// Inner walls (centred slab on the tile centre line)
// ---------------------------------------------------------------------------------------------

/** Inner wall thickness (m): thinner than the 0.4 m outside walls. */
const INNER_T = 0.3;

/**
 * A centred inner wall piece, same height and materials as the outside walls. `mask` (1 = -z, 2 = +x, 4 = +z,
 * 8 = -x) says which sides run on to more wall: straight, corner, T and cross shapes fall out of it.
 */
export function kitInnerWall(mask: number, biome: ArtBiome = 'outskirts'): THREE.Group {
  const m = bldgMats(biome);
  const b = new Builder();
  const h = TILE_M / 2;
  const t = INNER_T / 2;
  const slab = (x0: number, x1: number, z0: number, z1: number): void => {
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const sx = x1 - x0;
    const sz = z1 - z0;
    b.box(m.bldgWall, sx, LOW_H, sz, M(cx, LOW_H / 2, cz), 0.01);
    b.box(m.bldgTrim, sx + 0.06, 0.07, sz + 0.06, M(cx, LOW_H + 0.035, cz), 0.01);
    b.box(m.bldgBase, sx + 0.03, 0.3, sz + 0.03, M(cx, 0.15, cz), 0.01);
  };
  const x0 = mask & 8 ? -h : -t;
  const x1 = mask & 2 ? h : t;
  // The east-west spine (or the centre post when nothing runs east-west), then the north / south arms.
  slab(x0, x1, -t, t);
  if (mask & 1) slab(-t, t, -h, -t);
  if (mask & 4) slab(-t, t, t, h);
  return finish(b);
}

export function kitDestructible(variant: number): THREE.Group {
  return fuelStack(gameMats(), variant);
}

// ---------------------------------------------------------------------------------------------
// Walk-in buildings: a low wall layer that stays up, and a roof layer (upper walls + slab) that is cut away
// ---------------------------------------------------------------------------------------------

/** One tile in metres, so neighbouring pieces meet exactly. */
const TILE_M = 1 / KS;
/** Low wall height (m): about a soldier's waist-to-chest (0.6 tile, soldier ~0.95), so units inside and behind stay visible. */
const LOW_H = 1.2;
/** Eaves height (m): one storey is 3.2 m = 1.6 tiles. */
const EAVES_H = 3.2;
const WALL_T = 0.4;
/** Side bits of a building tile mask: 1 = -z (north), 2 = +x, 4 = +z, 8 = -x. */
const SIDES: { bit: number; axis: 'x' | 'z'; sign: -1 | 1 }[] = [
  { bit: 1, axis: 'x', sign: -1 },
  { bit: 2, axis: 'z', sign: 1 },
  { bit: 4, axis: 'x', sign: 1 },
  { bit: 8, axis: 'z', sign: -1 },
];

/** Sides of a tile with no neighbour in the same building: where its outside wall stands. */
function outerSides(mask: number): typeof SIDES {
  return SIDES.filter((sd) => !(mask & sd.bit));
}

/** Wall slab along one outer side of the tile, with optional openings. */
function sideWall(
  b: Builder,
  m: Mats,
  mat: THREE.Material,
  sd: (typeof SIDES)[number],
  y0: number,
  h: number,
  ops: Opening[] = [],
): void {
  const off = sd.sign * (TILE_M / 2 - WALL_T / 2);
  // `wall()` runs along its own axis from p0, centred on the other axis at p0's value.
  const p0: [number, number] = sd.axis === 'x' ? [-TILE_M / 2, off] : [off, -TILE_M / 2];
  wall(b, mat, m, p0, sd.axis, TILE_M, y0, h, WALL_T, ops);
}

/** A low outside wall of a walk-in building. `window`: with an open window, a sill and a lintel. */
export function kitBuildingWall(
  mask: number,
  window: boolean,
  biome: ArtBiome = 'outskirts',
): THREE.Group {
  const m = bldgMats(biome);
  const b = new Builder();
  const sides = outerSides(mask);
  for (const sd of sides) {
    const ops: Opening[] = window
      ? [{ a: 0.3, b: TILE_M - 0.3, v0: 0.45, v1: 0.95, glass: false }]
      : [];
    sideWall(b, m, m.bldgWall, sd, 0, LOW_H, ops);
    // Capping trim, and a darker plinth.
    const off = sd.sign * (TILE_M / 2 - WALL_T / 2);
    const [cx, cz] = sd.axis === 'x' ? [0, off] : [off, 0];
    const [sx, sz] = sd.axis === 'x' ? [TILE_M, WALL_T + 0.08] : [WALL_T + 0.08, TILE_M];
    b.box(m.bldgTrim, sx, 0.07, sz, M(cx, LOW_H + 0.035, cz), 0.01);
    const [px, pz] = sd.axis === 'x' ? [TILE_M, WALL_T + 0.04] : [WALL_T + 0.04, TILE_M];
    b.box(m.bldgBase, px, 0.3, pz, M(cx, 0.15, cz), 0.01);
  }
  return finish(b);
}

/** Interior furniture that counts as half cover: a stack of crates or a table with a lamp. */
export function kitBuildingCrate(variant: number): THREE.Group {
  const m = gameMats();
  const b = new Builder();
  if (variant % 2 === 0) {
    crate(b, m, -0.35, 0, -0.3, 0.9, 0.15, 0);
    crate(b, m, -0.3, 0.9, -0.25, 0.55, 0.5, 2);
    crate(b, m, 0.5, 0, 0.45, 0.7, -0.3, 1);
  } else {
    b.box(m.woodDark, 1.5, 0.09, 0.85, M(0, 0.9, 0), 0.02);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        b.box(m.frame, 0.08, 0.9, 0.08, M(sx * 0.66, 0.45, sz * 0.34), 0.005);
    crate(b, m, -0.4, 0.95, 0, 0.35, 0.3, 3);
    b.box(m.fabricC, 0.36, 0.22, 0.26, M(0.4, 1.06, 0.05, 0.4), 0.03);
  }
  return finish(b);
}

/**
 * Rooftop clutter for a roof tile, kind 1..6 (0 = none): an AC box, a vent stack, a hatch, a pipe run, an
 * antenna mast, a water drum. Chunky and low; kept inside the tile so the parapet stays clear.
 */
function roofDetail(b: Builder, m: Mats, kind: number, y: number): void {
  const t = TILE_M;
  const ry = (kind * 0.9) % Math.PI;
  switch (kind) {
    case 1:
      b.box(m.tar, 1.1, 0.02, 1.1, M(0, y + 0.01, 0, ry), 0.002);
      acUnit(b, m, 0, y, 0, ry);
      break;
    case 2:
      b.add(m.steel, cyl(0.2, 0.2, 0.7, 12), M(-0.3, y + 0.35, 0.2));
      b.add(m.frame, cyl(0.26, 0.26, 0.06, 12), M(-0.3, y + 0.73, 0.2));
      b.add(m.steel, cyl(0.15, 0.15, 0.5, 12), M(0.3, y + 0.25, -0.25));
      b.add(m.frame, cyl(0.2, 0.2, 0.05, 12), M(0.3, y + 0.52, -0.25));
      break;
    case 3:
      b.box(m.tar, 1.3, 0.02, 1.0, M(0, y + 0.01, 0.05), 0.002);
      b.box(m.bldgTrim, 0.95, 0.2, 0.8, M(0, y + 0.12, 0), 0.02);
      b.box(m.steel, 0.78, 0.05, 0.62, M(0, y + 0.24, 0), 0.01);
      b.box(m.frame, 0.1, 0.06, 0.1, M(0.25, y + 0.29, 0.1), 0.005);
      break;
    case 4:
      for (const s of [-0.55, 0, 0.55])
        b.box(m.bldgTrim, 0.12, 0.22, 0.12, M(s, y + 0.11, 0), 0.01);
      b.add(m.rust, cyl(0.1, 0.1, t * 0.85, 10), M(0, y + 0.28, 0, 0, 0, Math.PI / 2));
      b.box(m.rust, 0.14, 0.4, 0.14, M(0.6, y + 0.4, 0), 0.01);
      break;
    case 5:
      b.box(m.steel, 0.5, 0.3, 0.5, M(0.2, y + 0.15, 0.2), 0.02);
      b.add(m.frame, cyl(0.035, 0.035, 1.5, 8), M(0.2, y + 1.05, 0.2));
      b.box(m.frame, 0.7, 0.04, 0.04, M(0.2, y + 1.5, 0.2), 0.004);
      b.box(m.frame, 0.45, 0.04, 0.04, M(0.2, y + 1.2, 0.2, 0.8), 0.004);
      break;
    case 6:
      b.box(m.bldgTrim, 0.7, 0.14, 0.7, M(0, y + 0.07, 0), 0.02);
      b.add(m.barrelGrey, cyl(0.32, 0.32, 0.75, 14), M(0, y + 0.52, 0));
      b.add(m.frame, cyl(0.34, 0.34, 0.05, 14), M(0, y + 0.92, 0));
      break;
  }
}

/**
 * Roof layer of one building tile: the upper walls on its outer sides plus a flat roof slab with a low
 * parapet. `detail` (0..6) adds one piece of rooftop clutter (see roofDetail).
 */
export function kitBuildingRoof(
  mask: number,
  doorway: boolean,
  detail = 0,
  biome: ArtBiome = 'outskirts',
): THREE.Group {
  const m = bldgMats(biome);
  const b = new Builder();
  const sides = outerSides(mask);
  const ov = 0.16;
  const has = (bit: number) => !(mask & bit);
  const x0 = -TILE_M / 2 - (has(8) ? ov : 0);
  const x1 = TILE_M / 2 + (has(2) ? ov : 0);
  const z0 = -TILE_M / 2 - (has(1) ? ov : 0);
  const z1 = TILE_M / 2 + (has(4) ? ov : 0);
  if (!doorway) for (const sd of sides) sideWall(b, m, m.bldgWall, sd, LOW_H, EAVES_H - LOW_H);
  b.box(m.bldgRoof, x1 - x0, 0.16, z1 - z0, M((x0 + x1) / 2, EAVES_H + 0.08, (z0 + z1) / 2), 0.01);
  // Parapet on the outer edges: low, chunky, matte.
  for (const sd of sides) {
    const rim = 0.2;
    if (sd.axis === 'x')
      b.box(
        m.bldgTrim,
        x1 - x0,
        rim,
        0.16,
        M((x0 + x1) / 2, EAVES_H + 0.16 + rim / 2, sd.sign < 0 ? z0 + 0.08 : z1 - 0.08),
        0.01,
      );
    else
      b.box(
        m.bldgTrim,
        0.16,
        rim,
        z1 - z0,
        M(sd.sign < 0 ? x0 + 0.08 : x1 - 0.08, EAVES_H + 0.16 + rim / 2, (z0 + z1) / 2),
        0.01,
      );
  }
  if (detail > 0 && !doorway) roofDetail(b, m, detail, EAVES_H + 0.16);
  return finish(b);
}

// ---------------------------------------------------------------------------------------------
// Street furniture (low enough to sit in the baked ground)
// ---------------------------------------------------------------------------------------------

export type Decor =
  | 'hydrant'
  | 'trash'
  | 'bench'
  | 'bollards'
  | 'lamp'
  | 'planter'
  | 'bush'
  | 'alien'
  | 'debris'
  | 'fence'
  | 'crate';

export function kitDecor(kind: Decor, seed: number, lit = true): THREE.Group {
  const m = gameMats();
  const b = new Builder();
  switch (kind) {
    case 'hydrant':
      hydrant(b, m, 0, 0);
      return finish(b);
    case 'trash':
      trashCan(b, m, 0, 0);
      return finish(b);
    case 'bench':
      bench(b, m, 0, 0, 0);
      return finish(b);
    case 'bollards':
      for (let i = -1; i <= 1; i++) {
        b.add(m.panelDark, cyl(0.1, 0.1, 0.85, 12), M(i * 0.65, 0.425, 0));
        b.add(m.yellowPaint, cyl(0.105, 0.105, 0.08, 12), M(i * 0.65, 0.78, 0));
      }
      return finish(b);
    case 'lamp':
      streetLamp(b, m, 0, 0, 0, 5.2, lit);
      return finish(b);
    case 'planter': {
      b.box(m.concrete, 1.7, 0.7, 0.75, M(0, 0.35, 0), 0.04);
      b.box(plain(0x2a1f18, 1), 1.5, 0.06, 0.58, M(0, 0.72, 0), 0.01);
      const g = finish(b);
      const p = alienPlant(seed, 0.5);
      p.position.set(0, 0.73 * KS, 0);
      g.add(scaled(p));
      return g;
    }
    case 'bush': {
      const g = new THREE.Group();
      const bs = bush(seed, 0.85, seed % 2 ? 0x625f40 : 0x6c6a46);
      g.add(scaled(bs));
      return g;
    }
    case 'alien': {
      const g = new THREE.Group();
      g.add(scaled(alienPlant(seed, 0.9, seed % 3 === 0 ? 0x7e7e68 : 0x74785e)));
      return g;
    }
    case 'debris': {
      const g = new THREE.Group();
      g.add(scaled(debris(seed, 6, 1.6, m.concrete)));
      return g;
    }
    case 'fence': {
      const g = new THREE.Group();
      const f = chainFence(1.95, 1.7, true);
      f.position.x = -0.975;
      g.add(scaled(f));
      return g;
    }
    case 'crate':
      crate(b, m, -0.1, 0, -0.1, 0.8, 0.3, 0);
      crate(b, m, 0.7, 0, 0.3, 0.55, 0.9, 1);
      return finish(b);
  }
}

export { rbox, extrude };
