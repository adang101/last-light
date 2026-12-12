import * as THREE from 'three';
import { Builder, plain, glow, cyl, extrude, rbox } from '../../game/art3d/kit/builder';
import { makeSky, bakeEnv } from '../../game/art3d/kit/sky';
import { setFog } from './fog';
import { makeSmoke, makeFlames, makeParticles } from './fx';
import { alienPlant, tree, bush, debris } from '../../game/art3d/kit/props';
import { characters, shade } from './figures';
import { makeSun, lap, type ShotDef } from './shot';
import {
  makeMats,
  wall,
  sofa,
  table,
  shelf,
  lamp,
  bed,
  crate,
  barrel,
  jerseyBarrier,
  sandbags,
  streetLamp,
  hydrant,
  trashCan,
  dumpster,
  bench,
  acUnit,
  awning,
  car,
  chainFence,
  xform as M,
  type Mats,
} from '../../game/art3d/kit/xcomProps';
import { mulberry32, fbm } from '../../game/art3d/kit/noise';

const TILE = 1.5;
const GX = 16;
const GZ = 12;
const X0 = -12;
const Z0 = -9;
const tileC = (i: number, j: number): [number, number] => [
  X0 + (i + 0.5) * TILE,
  Z0 + (j + 0.5) * TILE,
];

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
const blockers: Rect[] = [];
const block = (cx: number, cz: number, w: number, d: number, ry = 0) => {
  const c = Math.abs(Math.cos(ry));
  const s = Math.abs(Math.sin(ry));
  const hw = (w * c + d * s) / 2;
  const hd = (w * s + d * c) / 2;
  blockers.push({ x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd });
};

/* ------------------------------------------------------------------ buildings */

function signTexture(
  text: string,
  fg: string,
  bg: string,
  w = 512,
  h = 128,
  glowy = true,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.font = `600 ${Math.floor(h * 0.62)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (glowy) {
    g.shadowColor = fg;
    g.shadowBlur = 18;
  }
  g.fillStyle = fg;
  g.fillText(text, w / 2, h / 2 + 3);
  g.shadowBlur = 0;
  g.strokeStyle = fg;
  g.lineWidth = 4;
  g.strokeRect(8, 8, w - 16, h - 16);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function signMesh(
  text: string,
  fg: string,
  bg: string,
  w: number,
  h: number,
  hdr: number,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ map: signTexture(text, fg, bg), toneMapped: true });
  mat.color.setScalar(hdr);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.userData.noAO = true;
  return m;
}

function houseA(b: Builder, m: Mats, scene: THREE.Scene) {
  const x0 = -12.5;
  const x1 = -4;
  const zb = -14;
  const zf = -6.5;
  const t = 0.25;
  const w = x1 - x0;
  const d = zf - zb;
  const cx = (x0 + x1) / 2;
  const cz = (zb + zf) / 2;
  b.box(m.concrete, w + 0.4, 0.2, d + 0.4, M(cx, 0.1, cz), 0.01);
  b.box(m.wood, w - 0.4, 0.02, d - 0.4, M(cx, 0.21, cz), 0.002);
  // ground floor walls
  wall(b, m.plasterCream, m, [x0, zf], 'x', w, 0.2, 3.0, t, [
    { a: 0.9, b: 2.1, v0: 0, v1: 2.25, frame: false },
    { a: 3.0, b: 5.3, v0: 0.9, v1: 2.45, glass: true },
    { a: 6.1, b: 8.2, v0: 0, v1: 2.7, frame: false },
  ]);
  wall(b, m.plasterCream, m, [x0, zb], 'x', w, 0.2, 3.0, t, [
    { a: 2.6, b: 4.6, v0: 0.9, v1: 2.4, glass: true },
  ]);
  wall(b, m.plasterCream, m, [x0, zb], 'z', d, 0.2, 3.0, t, [
    { a: 2.0, b: 4.0, v0: 0.9, v1: 2.4, glass: true },
  ]);
  wall(b, m.plasterCream, m, [x1, zb], 'z', d, 0.2, 3.0, t, [
    { a: 3.0, b: 5.0, v0: 0.9, v1: 2.4, glass: true },
  ]);
  // upper slab
  b.box(m.concrete, w + 0.2, 0.2, d + 0.2, M(cx, 3.3, cz), 0.01);
  b.box(m.wood, w - 0.4, 0.02, d - 0.4, M(cx, 3.41, cz), 0.002);
  // upper walls: front is torn open
  wall(b, m.plasterCream, m, [x0, zf], 'x', 3.2, 3.4, 3.0, t, [
    { a: 0.8, b: 2.6, v0: 0.9, v1: 2.35, glass: true },
  ]);
  wall(b, m.plasterCream, m, [x0 + 7.4, zf], 'x', 1.1, 3.4, 1.6, t, []);
  wall(b, m.plasterCream, m, [x0, zb], 'x', w, 3.4, 3.0, t, [
    { a: 3.4, b: 5.4, v0: 0.9, v1: 2.4, glass: true },
  ]);
  wall(b, m.plasterCream, m, [x0, zb], 'z', d, 3.4, 3.0, t, [
    { a: 2.4, b: 4.4, v0: 0.9, v1: 2.4, glass: true },
  ]);
  wall(b, m.plasterCream, m, [x1, zb], 'z', d, 3.4, 3.0, t, [
    { a: 3.0, b: 4.8, v0: 0.9, v1: 2.4, glass: true },
  ]);
  // torn plaster fragments
  const R = mulberry32(9);
  for (let i = 0; i < 9; i++) {
    b.box(
      m.plasterCream,
      0.3 + R() * 0.5,
      0.2 + R() * 0.4,
      0.25,
      M(x0 + 3.4 + R() * 4, 3.4 + R() * 0.7, zf, R() * 1.5, R(), R()),
      0.02,
    );
  }
  // rear roof only
  b.box(m.roof, w + 0.5, 0.2, 3.6, M(cx, 6.5, zb + 1.7), 0.02);
  b.box(m.trim, w + 0.5, 0.18, 0.25, M(cx, 6.35, zb + 3.5), 0.02);
  // cornice & base trim
  b.box(m.trim, 3.5, 0.16, 0.34, M(x0 + 1.6, 6.45, zf), 0.02);
  b.box(m.panelDark, w + 0.2, 0.5, 0.3, M(cx, 0.45, zf + 0.04), 0.02);
  // chimney
  b.box(m.brick, 0.9, 2.2, 0.9, M(x1 - 1.4, 7.5, zb + 1.2), 0.03);
  b.box(m.concrete, 1.1, 0.12, 1.1, M(x1 - 1.4, 8.64, zb + 1.2), 0.02);
  // drainpipe, ac, lamp
  b.add(m.steel, cyl(0.05, 0.05, 6.2, 8), M(x0 + 0.3, 3.2, zf + 0.2));
  acUnit(b, m, x1 + 0.45, 0.2, zb + 3.8, Math.PI / 2);
  b.box(m.warm, 0.14, 0.2, 0.14, M(x0 + 2.4, 2.65, zf + 0.2), 0.02);
  // balcony (upper-left)
  b.box(m.concrete, 2.2, 0.14, 0.9, M(x0 + 1.7, 3.3, zf + 0.45), 0.02);
  for (let i = 0; i <= 8; i++)
    b.box(m.frame, 0.03, 0.9, 0.03, M(x0 + 0.65 + i * 0.26, 3.85, zf + 0.85), 0.003);
  b.box(m.frame, 2.2, 0.04, 0.04, M(x0 + 1.7, 4.3, zf + 0.85), 0.003);
  // door (open leaf)
  b.box(m.woodDark, 0.06, 2.15, 0.9, M(x0 + 2.0, 1.3, zf + 0.55, 0.0), 0.01);
  // interior ground floor
  sofa(b, m, -10.4, 0.2, -10.6, 0, m.fabricA);
  table(b, m, -10.2, 0.2, -9.2, 1.1, 0.6, 0.42);
  b.box(m.fabricB, 2.4, 0.02, 1.6, M(-10.3, 0.22, -9.6), 0.005);
  shelf(b, m, -12.2, 0.2, -11.0, Math.PI / 2, 1.8, 2.2, 3);
  lamp(b, m, -11.6, 0.2, -8.0, 1.6);
  // TV
  b.box(m.panelDark, 1.4, 0.5, 0.4, M(-6.6, 0.45, -13.5), 0.02);
  b.box(m.frame, 1.3, 0.75, 0.05, M(-6.6, 1.1, -13.6), 0.01);
  b.box(m.screen, 1.2, 0.65, 0.02, M(-6.6, 1.1, -13.57), 0.005);
  // kitchen counter along back
  b.box(m.wood, 3.0, 0.9, 0.65, M(-9.2, 0.65, -13.55), 0.02);
  b.box(m.panelWhite, 3.0, 0.05, 0.7, M(-9.2, 1.12, -13.55), 0.01);
  b.box(m.panelWhite, 0.8, 1.8, 0.7, M(-11.6, 1.1, -13.5), 0.03);
  table(b, m, -8.3, 0.2, -11.3, 1.3, 0.9, 0.75, m.wood);
  for (const sx of [-0.55, 0.55]) b.box(m.fabricC, 0.4, 0.45, 0.4, M(-8.3 + sx, 0.43, -10.6), 0.03);
  // second floor interior
  bed(b, m, -10.6, 3.4, -12.3, 0);
  b.box(m.woodDark, 1.1, 1.9, 0.6, M(-8.0, 4.35, -13.5), 0.02);
  table(b, m, -6.4, 3.4, -13.3, 1.4, 0.6, 0.76, m.wood);
  b.box(m.screen, 0.6, 0.38, 0.03, M(-6.4, 4.4, -13.45), 0.005);
  b.box(m.fabricA, 2.0, 0.02, 1.5, M(-8.6, 3.43, -10.4), 0.005);
  lamp(b, m, -11.8, 3.4, -9.5, 1.5);
  shelf(b, m, -12.2, 3.4, -9.0, Math.PI / 2, 1.5, 1.7, 8);
  // lights
  const l1 = new THREE.PointLight(0xffc890, 26, 10, 2);
  l1.position.set(-8.6, 2.6, -10.2);
  const l2 = new THREE.PointLight(0xffd8a8, 22, 10, 2);
  l2.position.set(-8.6, 5.9, -10.8);
  scene.add(l1, l2);
  block(cx, cz, w, d);
}

function shopB(b: Builder, m: Mats, scene: THREE.Scene) {
  const x0 = -3.2;
  const x1 = 3.6;
  const zb = -13.5;
  const zf = -6.5;
  const t = 0.25;
  const w = x1 - x0;
  const d = zf - zb;
  const cx = (x0 + x1) / 2;
  const cz = (zb + zf) / 2;
  b.box(m.concrete, w + 0.3, 0.2, d + 0.3, M(cx, 0.1, cz), 0.01);
  b.box(m.wood, w - 0.3, 0.02, d - 0.3, M(cx, 0.21, cz), 0.002);
  b.box(m.fabricB, 2.6, 0.02, 1.8, M(0.9, 0.23, -10.6), 0.003);
  for (const fx of [-2.6, -2.0])
    b.box(m.screen, 0.5, 1.7, 0.4, M(2.9 + fx * 0.0, 1.05, -8.0 + fx * 0.0), 0.01);
  wall(b, m.plasterTeal, m, [x0, zf], 'x', w, 0.2, 3.8, t, [
    { a: 0.5, b: 4.4, v0: 0.2, v1: 3.0, glass: true },
    { a: 4.9, b: 5.9, v0: 0, v1: 2.4, glass: true },
  ]);
  wall(b, m.brick, m, [x0, zb], 'x', w, 0.2, 3.8, t, []);
  wall(b, m.brick, m, [x0, zb], 'z', d, 0.2, 3.8, t, []);
  wall(b, m.brick, m, [x1, zb], 'z', d, 0.2, 3.8, t, []);
  // cut-away: only the rear 3.4 m is roofed so the shop interior reads from the tactical camera
  b.box(m.concrete, w + 0.3, 0.3, 3.4, M(cx, 4.15, zb + 1.7), 0.02);
  b.box(m.trim, w + 0.1, 0.5, 0.3, M(cx, 4.4, zf + 0.0), 0.02);
  b.box(m.trim, 0.3, 0.5, d, M(x0, 4.4, cz), 0.02);
  b.box(m.trim, 0.3, 0.5, d, M(x1, 4.4, cz), 0.02);
  b.box(m.trim, w, 0.5, 0.3, M(cx, 4.4, zb), 0.02);
  // sign band + awning
  b.box(m.panelDark, 6.0, 0.7, 0.2, M(cx, 3.5, zf + 0.15), 0.02);
  const sign = signMesh('MARKET', '#7ff4ff', '#06141c', 5.6, 0.62, 2.4);
  sign.position.set(cx, 3.5, zf + 0.27);
  scene.add(sign);
  awning(b, m, cx - 1.2, 3.0, zf + 0.7, 3.9, 1.2);
  // roof clutter
  acUnit(b, m, 1.6, 4.3, -12.4, 0.3);
  acUnit(b, m, -1.8, 4.3, -12.9, 0.0);
  b.add(m.rust, cyl(0.9, 0.9, 1.8, 18), M(2.4, 5.2, -12.8));
  b.box(m.steel, 0.1, 3.0, 0.1, M(-2.4, 5.7, -8.4), 0.01);
  // interior
  b.box(m.woodDark, 3.2, 1.0, 0.8, M(0.4, 0.7, -8.6), 0.03);
  b.box(m.panelWhite, 3.3, 0.06, 0.9, M(0.4, 1.23, -8.6), 0.01);
  shelf(b, m, -1.0, 0.2, -13.2, 0, 2.0, 2.4, 11);
  shelf(b, m, 1.4, 0.2, -13.2, 0, 2.0, 2.4, 12);
  shelf(b, m, 3.3, 0.2, -11.0, -Math.PI / 2, 2.0, 2.0, 14);
  for (const sx of [-1.8, -0.6, 2.1]) {
    b.add(m.frame, cyl(0.2, 0.2, 0.05, 14), M(sx, 0.75, -7.7));
    b.add(m.frame, cyl(0.03, 0.03, 0.55, 8), M(sx, 0.5, -7.7));
    b.add(m.fabricB, cyl(0.2, 0.2, 0.08, 14), M(sx, 0.78, -7.7));
  }
  table(b, m, -1.8, 0.2, -10.8, 1.2, 0.9, 0.75, m.wood);
  b.box(m.neon, 3.0, 0.05, 0.05, M(cx, 3.5, -10.0), 0.01);
  for (const px of [-1.2, 1.2, 2.8])
    b.add(m.warmSoft, new THREE.CylinderGeometry(0.2, 0.3, 0.3, 14), M(px, 3.2, -9.5));
  const l = new THREE.PointLight(0xffd0a0, 28, 9, 2);
  l.position.set(0.3, 3.2, -9.8);
  scene.add(l);
  block(cx, cz, w, d);
}

function warehouseC(b: Builder, m: Mats, scene: THREE.Scene) {
  const x0 = 4.4;
  const x1 = 14.6;
  const zb = -15.5;
  const zf = -6.5;
  const t = 0.25;
  const w = x1 - x0;
  const d = zf - zb;
  const cx = (x0 + x1) / 2;
  const cz = (zb + zf) / 2;
  b.box(m.concrete, w + 0.4, 0.2, d + 0.4, M(cx, 0.1, cz), 0.01);
  b.box(m.concrete, w - 0.4, 0.02, d - 0.4, M(cx, 0.21, cz), 0.002);
  wall(b, m.corrugated, m, [x0, zf], 'x', w, 0.2, 6.0, t, [
    { a: 1.6, b: 6.4, v0: 0, v1: 4.1, frame: false },
    { a: 7.6, b: 9.8, v0: 3.7, v1: 5.2, glass: true },
  ]);
  wall(b, m.corrugated, m, [x0, zb], 'x', w, 0.2, 6.0, t, []);
  wall(b, m.corrugated, m, [x0, zb], 'z', d, 0.2, 6.0, t, [
    { a: 3.0, b: 5.0, v0: 3.4, v1: 5.0, glass: true },
  ]);
  wall(b, m.corrugated, m, [x1, zb], 'z', d, 0.2, 6.0, t, [
    { a: 4.0, b: 6.0, v0: 3.4, v1: 5.0, glass: true },
  ]);
  // concrete plinth, door frame, raised roller door
  b.box(m.concrete, w + 0.1, 1.0, 0.34, M(cx, 0.7, zf + 0.02), 0.02);
  b.box(m.frame, 0.3, 4.3, 0.4, M(x0 + 1.5, 2.35, zf + 0.05), 0.02);
  b.box(m.frame, 0.3, 4.3, 0.4, M(x0 + 6.5, 2.35, zf + 0.05), 0.02);
  b.box(m.frame, 5.3, 0.3, 0.4, M(x0 + 4.0, 4.3, zf + 0.05), 0.02);
  b.box(m.corrugatedBlue, 4.8, 1.5, 0.12, M(x0 + 4.0, 3.45, zf - 0.1), 0.01);
  for (let i = 0; i < 3; i++)
    b.box(m.panelDark, 4.8, 0.06, 0.14, M(x0 + 4.0, 2.8 + i * 0.5, zf - 0.1), 0.005);
  // painted warning stripes on dock edge
  for (let i = 0; i < 10; i++)
    b.box(
      i % 2 ? m.frame : m.yellowPaint,
      0.5,
      0.06,
      0.4,
      M(x0 + 1.5 + i * 0.5, 0.2, zf + 0.5),
      0.003,
    );
  // loading ramp
  b.add(
    m.concrete,
    extrude(
      [
        [0, 0],
        [2.6, 0],
        [0, 0.55],
      ],
      3.0,
      0.02,
    ),
    M(x0 + 4.0, 0.0, zf + 2.3, (Math.PI / 2) * 0),
  );
  // flat roof with torn hole
  b.box(m.panelDark, 5.0, 0.22, d + 0.3, M(x0 + 2.5, 6.3, cz), 0.02);
  b.box(m.panelDark, 3.4, 0.22, d + 0.3, M(x1 - 1.7, 6.3, cz), 0.02);
  b.box(m.panelDark, 2.2, 0.22, 4.0, M(x0 + 6.1, 6.3, zb + 2.0), 0.02);
  for (let i = 0; i < 4; i++)
    b.box(m.rust, 0.18, 0.28, 5.0, M(x0 + 5.2 + i * 0.5, 6.0, -10.5, 0.0), 0.01);
  // twisted beam
  b.box(m.rust, 0.2, 0.25, 3.4, M(x0 + 6.3, 6.3, -9.2, 0.4, 0.3, 0.2), 0.01);
  // roof props
  acUnit(b, m, x0 + 1.2, 6.4, -12.5, 0.2);
  acUnit(b, m, x1 - 1.4, 6.4, -9.0, -0.3);
  b.box(m.panelOrange, 2.2, 1.1, 1.2, M(x1 - 1.7, 6.95, -13.0), 0.03);
  // plinth sign
  const num = signMesh('07', '#ffd34a', '#2a3036', 1.1, 0.9, 1.1);
  num.position.set(x1 - 1.2, 3.6, zf + 0.15);
  scene.add(num);
  // interior
  const R = mulberry32(5);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      if (R() < 0.2) continue;
      crate(
        b,
        m,
        x0 + 1.4 + c * 1.4 + R() * 0.2,
        0.2 + (r === 2 ? 1.2 : 0),
        -9.4 - r * 1.8,
        1.1,
        R() * 0.4,
        (r + c) % 4,
      );
    }
  }
  b.box(m.woodDark, 1.4, 0.15, 1.1, M(x0 + 7.4, 0.3, -9.4), 0.01);
  crate(b, m, x0 + 7.4, 0.38, -9.4, 0.9, 0.2, 2);
  // forklift
  const T = (px: number, py: number, pz: number) =>
    M(x0 + 8.4, 0, -11.6, 0.35).multiply(M(px, py, pz));
  b.box(m.yellowPaint, 1.6, 0.6, 1.0, T(0, 0.6, 0), 0.06);
  b.box(m.frame, 0.1, 1.5, 0.1, T(0.7, 1.4, -0.4), 0.01);
  b.box(m.frame, 0.1, 1.5, 0.1, T(0.7, 1.4, 0.4), 0.01);
  b.box(m.frame, 1.0, 0.08, 1.0, T(0.6, 2.15, 0), 0.01);
  b.box(m.steel, 0.1, 2.2, 0.9, T(-1.0, 1.2, 0), 0.01);
  b.box(m.steel, 0.9, 0.06, 0.12, T(-1.35, 0.35, -0.3), 0.005);
  b.box(m.steel, 0.9, 0.06, 0.12, T(-1.35, 0.35, 0.3), 0.005);
  for (const sx of [-0.55, 0.55])
    for (const sz of [-0.5, 0.5])
      b.add(
        m.rubber,
        cyl(0.25, 0.25, 0.22, 14),
        T(sx, 0.25, sz * 1.05).multiply(M(0, 0, 0, 0, Math.PI / 2, 0)),
      );
  // storage racks along back wall
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 3; k++)
      b.box(m.steel, 3.6, 0.06, 0.8, M(x0 + 3.0 + i * 4, 0.9 + k * 1.2, zb + 0.8), 0.005);
    for (const px of [-1.8, 1.8])
      b.box(m.panelOrange, 0.08, 3.8, 0.1, M(x0 + 3.0 + i * 4 + px, 2.0, zb + 0.8), 0.005);
    crate(b, m, x0 + 2.5 + i * 4, 0.96, zb + 0.8, 0.7, 0.1, 1);
    crate(b, m, x0 + 3.5 + i * 4, 2.16, zb + 0.8, 0.8, 0.1, 0);
  }
  for (let i = 0; i < 4; i++)
    b.box(m.warm, 2.0, 0.06, 0.2, M(x0 + 1.6 + i * 2.6, 5.9, -11.0), 0.005);
  const l1 = new THREE.PointLight(0xffe0b0, 36, 11, 2);
  l1.position.set(x0 + 3.5, 4.6, -10.8);
  const l2 = new THREE.PointLight(0xffe0b0, 30, 11, 2);
  l2.position.set(x0 + 8.5, 4.6, -10.8);
  scene.add(l1, l2);
  block(cx, cz, w, d);
}

function facadeBlock(
  b: Builder,
  m: Mats,
  mat: THREE.Material,
  x0: number,
  x1: number,
  zf: number,
  depth: number,
  h: number,
  seed: number,
  ground = true,
) {
  const R = mulberry32(seed);
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  b.box(mat, w, h, depth, M(cx, h / 2, zf - depth / 2), 0.04);
  b.box(m.trim, w + 0.3, 0.3, depth + 0.3, M(cx, h + 0.15, zf - depth / 2), 0.02);
  const cols = Math.max(1, Math.floor(w / 2.4));
  const rows = Math.floor((h - (ground ? 1.2 : 0)) / 3.1);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = x0 + (c + 0.5) * (w / cols);
      const wy = (ground ? 1.4 : 0.9) + r * 3.1 + 0.9;
      b.box(m.frame, 1.3, 1.7, 0.16, M(wx, wy, zf + 0.04), 0.01);
      b.box(R() < 0.35 ? m.warm : m.glass, 1.1, 1.5, 0.12, M(wx, wy, zf + 0.09), 0.01);
      b.box(m.trim, 1.5, 0.08, 0.22, M(wx, wy - 0.88, zf + 0.1), 0.01);
    }
  }
}

/* ------------------------------------------------------------------ street + props */

function street(b: Builder, m: Mats, scene: THREE.Scene) {
  // base slabs
  b.box(m.asphalt, 140, 0.5, 7, M(0, -0.25, 0), 0.0);
  b.box(m.sidewalk, 140, 0.4, 3.0, M(0, -0.16, -5.0), 0.0);
  b.box(m.sidewalk, 140, 0.4, 2.5, M(0, -0.16, 4.75), 0.0);
  b.box(m.concrete, 140, 0.09, 0.2, M(0, 0.0, -3.6), 0.0);
  b.box(m.concrete, 140, 0.09, 0.2, M(0, 0.0, 3.6), 0.0);
  b.box(m.grass, 140, 0.4, 40, M(0, -0.2, 26), 0.0);
  b.box(m.grass, 140, 0.4, 50, M(0, -0.2, -31.5), 0.0);
  // lane markings
  for (let i = -34; i < 34; i++) b.box(m.yellowPaint, 2.0, 0.01, 0.14, M(i * 4, 0.01, 0), 0.0);
  b.box(m.whitePaint, 140, 0.01, 0.12, M(0, 0.01, -3.05), 0.0);
  b.box(m.whitePaint, 140, 0.01, 0.12, M(0, 0.01, 3.05), 0.0);
  for (let i = 0; i < 8; i++)
    b.box(m.whitePaint, 3.2, 0.01, 0.5, M(-14.5, 0.012, -2.7 + i * 0.78), 0.0);
  b.box(m.whitePaint, 0.4, 0.01, 3.0, M(-16.4, 0.012, 1.7), 0.0);
  b.add(m.panelDark, cyl(0.45, 0.45, 0.03, 20), M(1.6, 0.012, 0.9));
  b.add(m.panelDark, cyl(0.45, 0.45, 0.03, 20), M(-11, 0.012, -0.9));
  // sidewalk expansion joints are in the texture; add planter boxes + lamps + hydrants
  streetLamp(b, m, -11.2, -3.9, 0, 6.2);
  streetLamp(b, m, -0.4, -3.9, 0, 6.2);
  streetLamp(b, m, 10.4, -3.9, 0, 6.2);
  streetLamp(b, m, -2.4, 3.9, Math.PI, 6.2, false);
  streetLamp(b, m, 7.4, 3.9, Math.PI, 6.2, false);
  hydrant(b, m, -3.6, -3.95);
  hydrant(b, m, 12.0, 4.0);
  bench(b, m, -4.4, 5.3, Math.PI);
  trashCan(b, m, -3.0, -4.0);
  trashCan(b, m, 5.1, 3.9);
  // planters on the alien side
  for (const px of [-1.5, 2.7, 6.2]) {
    b.box(m.concrete, 1.4, 0.5, 0.6, M(px, 0.3, -5.9), 0.04);
    b.box(plain(0x2a1f18, 1), 1.25, 0.06, 0.45, M(px, 0.57, -5.9), 0.01);
  }
  // cover on the human side
  jerseyBarrier(b, m, -9.0, 1.5, 0.03);
  jerseyBarrier(b, m, -5.5, 1.35, -0.04);
  block(-9.0, 1.5, 2.4, 0.6, 0.03);
  block(-5.5, 1.35, 2.4, 0.6, -0.04);
  sandbags(b, 1.4, 3.7, 0.1, 3, 5);
  block(1.4, 3.7, 3, 0.6);
  // cover on the alien side
  crate(b, m, 1.8, 0.0, -5.0, 1.1, 0.3, 0);
  crate(b, m, 1.9, 1.1, -5.0, 0.8, 0.9, 2);
  crate(b, m, -1.6, 0, -5.2, 1.0, -0.2, 1);
  crate(b, m, -2.7, 0, -5.3, 0.8, 0.5, 0);
  block(1.8, -5.0, 1.2, 1.2);
  block(-1.6, -5.2, 1.1, 1.1);
  barrel(b, m, 11.0, 0, -5.3, m.red);
  barrel(b, m, 11.7, 0, -5.0, m.panelOrange);
  barrel(b, m, 11.3, 0, -4.4, m.panelDark);
  block(11.3, -4.9, 1.6, 1.4);
  dumpster(b, m, -11.2, -5.2, 0.05, m.corrugatedBlue);
  block(-11.2, -5.2, 2.1, 1.1);
  // vehicles
  car(b, m, 'sedan', 0x2f6fb5, -1.7, 0.95, 0.04);
  block(-1.7, 0.95, 4.6, 1.8, 0.04);
  car(b, m, 'pickup', 0xd8d4c8, 5.4, 0.95, -0.03);
  block(5.4, 0.95, 5.4, 1.9, -0.03);
  car(b, m, 'wreck', 0x7a2a22, 9.6, -1.7, 0.55);
  block(9.6, -1.7, 4.6, 3.0, 0.55);
  car(b, m, 'van', 0xe4e6e8, -9.2, -2.3, 0.08);
  block(-9.2, -2.3, 5.0, 2.0, 0.08);
  car(b, m, 'sedan', 0xb3a257, 15.8, 2.0, Math.PI - 0.05);
  car(b, m, 'pickup', 0x405a3a, -16.2, -1.7, 0.02);
  // crashed debris on street
  scene.add(
    (() => {
      const g = debris(21, 22, 6, plain(0x4a4f56, 0.6, 0.6));
      g.position.set(7.5, 0, -1.5);
      return g;
    })(),
  );
  // chain-link fence along the south lawn, picket gap
  const f1 = chainFence(10, 1.7);
  f1.position.set(-13.5, 0, 7.2);
  scene.add(f1);
  const f2 = chainFence(9, 1.7);
  f2.position.set(3.0, 0, 7.2);
  scene.add(f2);
  // crates & lockers behind the fence for foreground density
  crate(b, m, -6.5, 0, 8.6, 1.2, 0.2, 3);
  crate(b, m, -5.2, 0, 8.9, 0.9, -0.3, 0);
  b.box(m.corrugatedBlue, 6.0, 2.6, 2.4, M(13.5, 1.3, 9.5, 0.1), 0.05);
  b.box(m.panelDark, 6.0, 0.15, 2.5, M(13.5, 2.65, 9.5, 0.1), 0.03);
}

function skyline(b: Builder, m: Mats) {
  facadeBlock(b, m, m.brick, -24.5, -13.3, -6.5, 9, 9.5, 3);
  facadeBlock(b, m, m.concrete, 15.1, 25.0, -6.5, 9, 12.5, 4);
  facadeBlock(b, m, m.plasterSage, 25.5, 34, -6.5, 10, 7.5, 5);
  facadeBlock(b, m, m.brick, -33.5, -25.0, -6.5, 10, 7, 6);
  // second row, far behind
  const R = mulberry32(13);
  for (let i = 0; i < 14; i++) {
    const w = 7 + R() * 7;
    const h = 8 + R() * 22;
    const x = -60 + i * 9.5 + R() * 3;
    const mat = [m.concrete, m.brick, m.plasterCream, m.panelDark][i % 4];
    b.box(mat, w, h, 9, M(x, h / 2, -27 - R() * 6), 0.1);
    for (let r = 0; r < Math.floor(h / 3.2); r++)
      for (let c = 0; c < Math.floor(w / 2.4); c++)
        if (R() < 0.5)
          b.box(
            R() < 0.3 ? m.warm : m.glass,
            1.1,
            1.5,
            0.1,
            M(x - w / 2 + (c + 0.5) * (w / Math.floor(w / 2.4)), 1.8 + r * 3.2, -22.4 - 0.0),
            0.01,
          );
  }
}

/* ------------------------------------------------------------------ gameplay overlay (grid, path, target) */

interface Tile {
  i: number;
  j: number;
}
const tkey = (i: number, j: number) => j * GX + i;

function isBlocked(i: number, j: number, extra: Set<number>): boolean {
  if (extra.has(tkey(i, j))) return true;
  const [cx, cz] = tileC(i, j);
  const x0 = cx - TILE / 2 + 0.25;
  const x1 = cx + TILE / 2 - 0.25;
  const z0 = cz - TILE / 2 + 0.25;
  const z1 = cz + TILE / 2 - 0.25;
  if (z0 < -6.3) return true; // building fronts
  for (const r of blockers) if (x1 > r.x0 && x0 < r.x1 && z1 > r.z0 && z0 < r.z1) return true;
  return false;
}

function bfs(start: Tile, blockedExtra: Set<number>) {
  const dist = new Map<number, number>();
  const prev = new Map<number, number>();
  dist.set(tkey(start.i, start.j), 0);
  const q: Tile[] = [start];
  const nb = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  while (q.length) {
    const c = q.shift()!;
    const dc = dist.get(tkey(c.i, c.j))!;
    for (const [di, dj] of nb) {
      const i = c.i + di;
      const j = c.j + dj;
      if (i < 0 || j < 0 || i >= GX || j >= GZ) continue;
      if (isBlocked(i, j, blockedExtra)) continue;
      if (
        di &&
        dj &&
        (isBlocked(c.i + di, c.j, blockedExtra) || isBlocked(c.i, c.j + dj, blockedExtra))
      )
        continue;
      const nd = dc + (di && dj ? 1.41 : 1);
      const k = tkey(i, j);
      if (!dist.has(k) || nd < dist.get(k)! - 1e-6) {
        dist.set(k, nd);
        prev.set(k, tkey(c.i, c.j));
        q.push({ i, j });
      }
    }
  }
  return { dist, prev };
}

function shieldPath(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x, y - s);
  g.lineTo(x + s * 0.85, y - s * 0.7);
  g.lineTo(x + s * 0.8, y + s * 0.15);
  g.quadraticCurveTo(x + s * 0.6, y + s * 0.75, x, y + s);
  g.quadraticCurveTo(x - s * 0.6, y + s * 0.75, x - s * 0.8, y + s * 0.15);
  g.lineTo(x - s * 0.85, y - s * 0.7);
  g.closePath();
}

function makeOverlay(sel: Tile, dest: Tile, target: Tile, enemyTiles: Tile[]): THREE.Mesh {
  const PX = 128;
  const c = document.createElement('canvas');
  c.width = GX * PX;
  c.height = GZ * PX;
  const g = c.getContext('2d')!;
  const extra = new Set<number>(enemyTiles.map((t) => tkey(t.i, t.j)));
  const { dist, prev } = bfs(sel, extra);
  const MOVE = 7.1;
  const DASH = 11.5;
  const inMove = (i: number, j: number) => (dist.get(tkey(i, j)) ?? 99) <= MOVE;
  const inDash = (i: number, j: number) => (dist.get(tkey(i, j)) ?? 99) <= DASH;
  const px = (i: number) => i * PX;
  const edges = (pred: (i: number, j: number) => boolean) => {
    const segs: [number, number, number, number][] = [];
    for (let j = 0; j < GZ; j++)
      for (let i = 0; i < GX; i++) {
        if (!pred(i, j)) continue;
        if (i === 0 || !pred(i - 1, j)) segs.push([px(i), px(j), px(i), px(j + 1)]);
        if (i === GX - 1 || !pred(i + 1, j)) segs.push([px(i + 1), px(j), px(i + 1), px(j + 1)]);
        if (j === 0 || !pred(i, j - 1)) segs.push([px(i), px(j), px(i + 1), px(j)]);
        if (j === GZ - 1 || !pred(i, j + 1)) segs.push([px(i), px(j + 1), px(i + 1), px(j + 1)]);
      }
    return segs;
  };
  // fills
  for (let j = 0; j < GZ; j++)
    for (let i = 0; i < GX; i++) {
      if (inMove(i, j)) {
        g.fillStyle = 'rgba(58,150,255,0.26)';
        g.fillRect(px(i) + 4, px(j) + 4, PX - 8, PX - 8);
        g.strokeStyle = 'rgba(130,205,255,0.55)';
        g.lineWidth = 2;
        g.strokeRect(px(i) + 4, px(j) + 4, PX - 8, PX - 8);
      } else if (inDash(i, j)) {
        g.fillStyle = 'rgba(255,196,40,0.07)';
        g.fillRect(px(i) + 4, px(j) + 4, PX - 8, PX - 8);
        g.strokeStyle = 'rgba(255,214,90,0.28)';
        g.lineWidth = 2;
        g.strokeRect(px(i) + 4, px(j) + 4, PX - 8, PX - 8);
      }
    }
  const strokeEdges = (
    segs: [number, number, number, number][],
    color: string,
    glowC: string,
    w: number,
    dash?: number[],
  ) => {
    g.save();
    g.lineCap = 'butt';
    g.setLineDash(dash ?? []);
    g.shadowColor = glowC;
    g.shadowBlur = 22;
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (const s of segs) {
      g.moveTo(s[0], s[1]);
      g.lineTo(s[2], s[3]);
    }
    g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = w * 0.32;
    g.stroke();
    g.restore();
  };
  strokeEdges(edges(inDash), 'rgba(255,196,48,0.95)', 'rgba(255,190,30,1)', 9, [34, 20]);
  strokeEdges(edges(inMove), 'rgba(70,170,255,0.98)', 'rgba(60,160,255,1)', 11);
  // cover shields near destination
  const [dx, dz] = tileC(dest.i, dest.j);
  void dx;
  void dz;
  const drawShield = (x: number, y: number, full: boolean) => {
    g.save();
    shieldPath(g, x, y, 26);
    g.fillStyle = full ? 'rgba(60,150,255,0.45)' : 'rgba(255,200,40,0.38)';
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = full ? 'rgba(160,220,255,1)' : 'rgba(255,225,120,1)';
    g.shadowColor = full ? 'rgba(80,170,255,1)' : 'rgba(255,200,60,1)';
    g.shadowBlur = 14;
    g.stroke();
    if (!full) {
      g.beginPath();
      g.rect(x - 22, y - 24, 44, 24);
      g.clip();
      shieldPath(g, x, y, 26);
      g.fillStyle = 'rgba(255,225,120,0.8)';
      g.fill();
    }
    g.restore();
  };
  // shields on blocked tiles bordering the move area (cover indicators)
  let n = 0;
  for (let j = 0; j < GZ; j++)
    for (let i = 0; i < GX; i++) {
      if (!inMove(i, j)) continue;
      for (const [di, dj] of [[0, -1]] as const) {
        const ni = i + di;
        const nj = j + dj;
        if (nj < 0 || !isBlocked(ni, nj, extra) || tileC(ni, nj)[1] < -6.2) continue;
        drawShield(px(i) + PX / 2, px(j) + 22, (i + j) % 2 === 0);
        n++;
      }
    }
  void n;
  // path
  const pathTiles: Tile[] = [];
  let k = tkey(dest.i, dest.j);
  const sk = tkey(sel.i, sel.j);
  while (k !== sk && prev.has(k)) {
    pathTiles.unshift({ i: k % GX, j: Math.floor(k / GX) });
    k = prev.get(k)!;
  }
  pathTiles.unshift(sel);
  const pc = pathTiles.map((t) => [px(t.i) + PX / 2, px(t.j) + PX / 2] as [number, number]);
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.setLineDash([34, 26]);
  g.shadowColor = 'rgba(120,230,255,1)';
  g.shadowBlur = 20;
  g.strokeStyle = 'rgba(190,245,255,1)';
  g.lineWidth = 12;
  g.beginPath();
  pc.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.stroke();
  g.restore();
  // destination marker
  const [ex, ey] = pc[pc.length - 1];
  g.save();
  g.shadowColor = 'rgba(120,230,255,1)';
  g.shadowBlur = 26;
  g.strokeStyle = 'rgba(210,250,255,1)';
  g.fillStyle = 'rgba(80,200,255,0.35)';
  g.lineWidth = 8;
  g.beginPath();
  for (let q = 0; q < 6; q++) {
    const a = (q / 6) * Math.PI * 2 + Math.PI / 6;
    g.lineTo(ex + Math.cos(a) * 46, ey + Math.sin(a) * 46);
  }
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(ex, ey, 10, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.fill();
  g.restore();
  // selected soldier ring
  const [sx, sy] = [px(sel.i) + PX / 2, px(sel.j) + PX / 2];
  g.save();
  g.shadowColor = 'rgba(255,230,120,1)';
  g.shadowBlur = 24;
  g.strokeStyle = 'rgba(255,238,160,1)';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(sx, sy, 52, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 4;
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * Math.PI * 2 + Math.PI / 4;
    g.beginPath();
    g.arc(sx, sy, 64, a - 0.28, a + 0.28);
    g.stroke();
  }
  g.restore();
  // red target tile
  const tx = px(target.i);
  const ty = px(target.j);
  g.save();
  g.fillStyle = 'rgba(255,40,30,0.22)';
  g.fillRect(tx + 3, ty + 3, PX - 6, PX - 6);
  g.shadowColor = 'rgba(255,50,30,1)';
  g.shadowBlur = 26;
  g.strokeStyle = 'rgba(255,90,70,1)';
  g.lineWidth = 9;
  g.strokeRect(tx + 6, ty + 6, PX - 12, PX - 12);
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,230,220,0.9)';
  for (const [cx2, cy2, sx2, sy2] of [
    [tx + 2, ty + 2, 1, 1],
    [tx + PX - 2, ty + 2, -1, 1],
    [tx + 2, ty + PX - 2, 1, -1],
    [tx + PX - 2, ty + PX - 2, -1, -1],
  ] as const) {
    g.beginPath();
    g.moveTo(cx2 + sx2 * 30, cy2);
    g.lineTo(cx2, cy2);
    g.lineTo(cx2, cy2 + sy2 * 30);
    g.stroke();
  }
  g.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  mat.color.setScalar(2.1);
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(GX * TILE, GZ * TILE), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.075, 0);
  mesh.renderOrder = 4;
  mesh.userData.noAO = true;
  return mesh;
}

/** our own hit-chance hologram */
function blotTexture(seed: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S - 0.5;
      const v = y / S - 0.5;
      const r = Math.hypot(u, v) * 2;
      const n = fbm(u * 3 + seed * 7, v * 3 + seed * 3, 4, 4096, seed);
      const a = Math.max(0, Math.min(1, (1 - r + (n - 0.5) * 1.1) * 1.8));
      const k = (y * S + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(255 * a * a);
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

function addDecals(scene: THREE.Scene) {
  const R = mulberry32(99);
  const mk = (seed: number, color: number, opacity: number, rough: number, metal = 0) => {
    const tex = blotTexture(seed);
    return new THREE.MeshStandardMaterial({
      color,
      alphaMap: tex,
      transparent: true,
      opacity,
      roughness: rough,
      metalness: metal,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      envMapIntensity: 1.2,
    });
  };
  const oil = [mk(1, 0x07080a, 0.55, 0.45), mk(2, 0x07080a, 0.5, 0.45), mk(3, 0x0b0c0e, 0.45, 0.6)];
  const scorch = mk(4, 0x050505, 0.8, 0.95);
  const dirt = [mk(5, 0x5a4a38, 0.28, 1), mk(6, 0x3d352c, 0.3, 1)];
  const puddle = mk(7, 0x0a1822, 0.9, 0.03, 0.2);
  const put = (
    mat: THREE.Material,
    x: number,
    z: number,
    w: number,
    d: number,
    ry: number,
    y: number,
  ) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.set(-Math.PI / 2, 0, ry);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.renderOrder = 3;
    m.userData.noAO = false;
    scene.add(m);
  };
  for (let i = 0; i < 14; i++)
    put(
      oil[i % 3],
      -14 + R() * 28,
      -3 + R() * 6,
      1.2 + R() * 2.4,
      0.9 + R() * 1.8,
      R() * 6.28,
      0.008 + i * 0.0004,
    );
  for (let i = 0; i < 12; i++)
    put(
      dirt[i % 2],
      -14 + R() * 28,
      R() < 0.5 ? -6 + R() * 2.4 : 3.8 + R() * 2.2,
      2 + R() * 3.6,
      1.2 + R() * 2.2,
      R() * 6.28,
      0.046 + i * 0.0004,
    );
  put(scorch, 9.4, -1.5, 6.5, 5.2, 0.5, 0.016);
  put(scorch, 0.8, -3.8, 3.4, 3.0, 0.1, 0.05);
  put(scorch, 4.8, -4.6, 2.2, 2.0, 0.4, 0.05);
  put(puddle, -6.2, -1.5, 3.4, 1.7, 0.2, 0.012);
  put(puddle, 11.5, 2.5, 2.8, 1.4, -0.3, 0.012);
  put(puddle, 3.4, 4.6, 2.4, 1.1, 0.5, 0.05);
}

function holoMarker(pct: number, crit: number): THREE.Sprite {
  const W = 640;
  const H = 360;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const cut = 26;
  const px0 = 20;
  const py0 = 14;
  const pw = W - 40;
  const ph = 210;
  const panel = () => {
    g.beginPath();
    g.moveTo(px0 + cut, py0);
    g.lineTo(px0 + pw, py0);
    g.lineTo(px0 + pw, py0 + ph - cut);
    g.lineTo(px0 + pw - cut, py0 + ph);
    g.lineTo(px0, py0 + ph);
    g.lineTo(px0, py0 + cut);
    g.closePath();
  };
  const grd = g.createLinearGradient(0, py0, 0, py0 + ph);
  grd.addColorStop(0, 'rgba(10,50,70,0.82)');
  grd.addColorStop(1, 'rgba(4,18,30,0.9)');
  g.fillStyle = grd;
  panel();
  g.fill();
  // scanlines
  g.save();
  panel();
  g.clip();
  g.fillStyle = 'rgba(120,230,255,0.07)';
  for (let y = py0; y < py0 + ph; y += 5) g.fillRect(px0, y, pw, 2);
  g.restore();
  g.shadowColor = '#4fe0ff';
  g.shadowBlur = 20;
  g.strokeStyle = '#7ff0ff';
  g.lineWidth = 4;
  panel();
  g.stroke();
  g.shadowBlur = 0;
  // title
  g.fillStyle = '#8fe8ff';
  g.font = '600 34px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.fillText('HIT CHANCE', px0 + 34, py0 + 54);
  // big number
  g.shadowColor = '#4fe0ff';
  g.shadowBlur = 24;
  g.fillStyle = '#ffffff';
  g.font = '600 128px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.textAlign = 'left';
  g.fillText(String(pct), px0 + 30, py0 + 170);
  const nw = g.measureText(String(pct)).width;
  g.font = '600 56px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText('%', px0 + 36 + nw, py0 + 170);
  g.shadowBlur = 0;
  // right column: crit + pips
  g.textAlign = 'right';
  g.fillStyle = '#ffd36a';
  g.font = '600 30px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText(`CRIT ${crit}%`, px0 + pw - 28, py0 + 54);
  g.fillStyle = 'rgba(120,230,255,0.35)';
  for (let i = 0; i < 10; i++) g.fillRect(px0 + pw - 28 - (10 - i) * 20, py0 + 76, 14, 8);
  g.fillStyle = '#7ff0ff';
  for (let i = 0; i < Math.round(pct / 10); i++)
    g.fillRect(px0 + pw - 28 - (10 - i) * 20, py0 + 76, 14, 8);
  g.textAlign = 'right';
  g.fillStyle = '#c8f6ff';
  g.font = '600 26px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillText('FLANKED  +20', px0 + pw - 28, py0 + 120);
  g.fillText('HIGH GROUND  +10', px0 + pw - 28, py0 + 152);
  g.fillStyle = '#ff7a6a';
  g.fillText('SHIELD  -15', px0 + pw - 28, py0 + 184);
  // connector
  g.strokeStyle = '#7ff0ff';
  g.shadowColor = '#4fe0ff';
  g.shadowBlur = 14;
  g.lineWidth = 3;
  g.setLineDash([6, 8]);
  g.beginPath();
  g.moveTo(W / 2, py0 + ph);
  g.lineTo(W / 2, H - 22);
  g.stroke();
  g.setLineDash([]);
  g.beginPath();
  g.moveTo(W / 2 - 14, H - 30);
  g.lineTo(W / 2, H - 10);
  g.lineTo(W / 2 + 14, H - 30);
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    sizeAttenuation: false,
    fog: false,
  });
  mat.color.setScalar(1.5);
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.13, 0.13 * (H / W), 1);
  sp.center.set(0.5, 0.0);
  sp.renderOrder = 50;
  sp.userData.noAO = true;
  return sp;
}

function redOutline(root: THREE.Object3D, width = 0.028) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uW: { value: width }, uC: { value: new THREE.Color(2.6, 0.18, 0.1) } },
    vertexShader: `uniform float uW; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); mv.xyz += n * uW * (0.6 + 0.4 * (-mv.z) * 0.05); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 0.95); }`,
  });
  const targets: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (
      mm.isMesh &&
      !(mm as THREE.SkinnedMesh).isSkinnedMesh &&
      mm.geometry.getAttribute('normal') &&
      !mm.userData.noOutline &&
      mm.name !== 'shield'
    )
      targets.push(mm);
  });
  for (const mm of targets) {
    const o = new THREE.Mesh(mm.geometry, mat);
    o.userData.noAO = false;
    o.renderOrder = -1;
    o.castShadow = false;
    mm.add(o);
  }
}

/* ------------------------------------------------------------------ the shot */

export function buildShot2(renderer: THREE.WebGLRenderer): ShotDef {
  lap('start2');
  blockers.length = 0;
  const scene = new THREE.Scene();
  const sunDir = new THREE.Vector3(-0.52, 0.74, 0.44).normalize();
  const sky = makeSky({
    zenith: 0x2461c4,
    mid: 0x5f9ce0,
    horizon: 0xcfe2f0,
    ground: 0xa8a49a,
    sunDir,
    sunColor: 0xfff0d6,
    sunIntensity: 90,
    glow: 0.8,
    cloudLit: 0xffffff,
    cloudShade: 0xaec2dc,
    cloudCover: 0.32,
    cloudScale: 1.6,
    cloudOpacity: 0.85,
  });
  scene.add(sky);
  scene.environment = bakeEnv(renderer, sky, 0.04);
  scene.environmentIntensity = 0.7;
  setFog(scene, 0xbcd2e6, 0.0042, 0.025);

  const sun = makeSun(0xfff0dc, 5.4, sunDir, new THREE.Vector3(0, 0, -1), 23, 110, 4096);
  scene.add(sun, sun.target);

  const m = makeMats();
  lap('mats');
  const b = new Builder();
  street(b, m, scene);
  houseA(b, m, scene);
  shopB(b, m, scene);
  warehouseC(b, m, scene);
  skyline(b, m);
  lap('buildings');
  scene.add(b.build());
  lap('merge');

  // trees & alien flora
  const trees: [number, number, number, number][] = [
    [-17.5, 8.4, 5.4, 1],
    [18.5, 9.0, 5.4, 3],
    [-14.8, 5.6, 4.4, 4],
    [16.8, 6.8, 4.6, 5],
  ];
  for (const [x, z, h, s] of trees) {
    const t = tree(s, h, s % 2 ? 0x56823a : 0x6a8f3c);
    t.position.set(x, 0, z);
    scene.add(t);
  }
  const plants: [number, number, number, number][] = [
    [-0.2, -5.9, 1.6, 0],
    [2.7, -5.9, 2.2, 1],
    [6.2, -5.9, 1.8, 2],
    [9.0, -4.6, 1.4, 3],
    [12.4, -6.2, 1.6, 4],
    [-2.6, -6.3, 1.2, 5],
    [4.4, -3.2, 0.8, 6],
    [8.6, -6.3, 2.0, 7],
  ];
  for (const [x, z, s, i] of plants) {
    const p = alienPlant(i + 40, s, i % 2 ? 0x37f0ff : 0xff5fd8);
    p.position.set(x, x > -3 && z < -5.5 && x < 7 ? 0.6 : 0, z);
    scene.add(p);
  }
  // wreck fire
  scene.add(
    makeFlames(
      [
        { pos: new THREE.Vector3(9.3, 0.9, -1.8), w: 1.0, h: 2.0 },
        { pos: new THREE.Vector3(10.1, 0.8, -1.4), w: 0.8, h: 1.6 },
        { pos: new THREE.Vector3(8.7, 0.9, -1.0), w: 0.9, h: 1.7 },
      ],
      1.5,
    ),
  );
  scene.add(
    makeSmoke(
      [
        {
          base: new THREE.Vector3(9.4, 1.2, -1.6),
          height: 16,
          wind: new THREE.Vector3(5, 0, -4),
          radius: 0.7,
          grow: 5.5,
          count: 30,
          speed: 1.4,
          seed: 31,
          fireLit: 0xff7a30,
          body: 0x242428,
          top: 0x8d939c,
          alpha: 0.55,
          spread: 0.8,
        },
      ],
      new THREE.Vector3(0, 28, 22),
    ),
  );
  const fireL = new THREE.PointLight(0xff7a2a, 28, 8, 2);
  fireL.position.set(9.3, 1.6, -1.2);
  scene.add(fireL);
  scene.add(
    makeParticles({
      count: 90,
      center: new THREE.Vector3(9.4, 1.5, -1.6),
      extent: new THREE.Vector3(1, 0.3, 1),
      rise: 7,
      drift: new THREE.Vector3(2, 0, -1),
      size: 0.035,
      life: 4,
      color: 0xff8a40,
      intensity: 6,
      seed: 3,
      flicker: 0.7,
    }),
  );
  scene.add(
    makeParticles({
      count: 420,
      center: new THREE.Vector3(0, 3.5, -1),
      extent: new THREE.Vector3(14, 3.5, 10),
      rise: 1.2,
      drift: new THREE.Vector3(1, 0, 0.4),
      size: 0.022,
      life: 11,
      color: 0xfff2d8,
      intensity: 0.7,
      seed: 4,
      turbulence: 0.5,
    }),
  );

  // bushes & weeds along the fence line and building bases
  const bushes: [number, number, number][] = [
    [-11.5, 6.6, 0.9],
    [-9.6, 6.9, 0.7],
    [-6.4, 6.7, 0.8],
    [-1.0, 6.7, 0.7],
    [2.6, 6.8, 0.9],
    [8.6, 6.8, 0.8],
    [11.5, 6.9, 1.0],
    [-12.9, -6.9, 0.8],
    [14.8, -6.8, 0.8],
    [-4.1, -6.9, 0.6],
  ];
  bushes.forEach(([x, z, r], i) => {
    const bs = bush(i + 1, r, i % 3 === 0 ? 0x6a8a38 : 0x4d7a36);
    bs.position.set(x, 0, z);
    scene.add(bs);
  });
  addDecals(scene);
  lap('flora/fx');

  // units
  const addUnit = (
    g: THREE.Group,
    x: number,
    z: number,
    yaw: number,
    pose: 'idle' | 'aim' | 'crouch' | 'hero',
  ) => {
    shade(g);
    characters.setPose(g, pose);
    g.position.set(x, 0, z);
    g.rotation.y = yaw;
    scene.add(g);
    return g;
  };
  const south = Math.PI;
  const selTile = { i: 4, j: 7 };
  const [selX, selZ] = tileC(selTile.i, selTile.j);
  addUnit(
    characters.buildTacticalSoldier('assault', { seed: 1 }),
    -9.0,
    2.6,
    south + 0.1,
    'crouch',
  );
  const marksman = addUnit(
    characters.buildTacticalSoldier('marksman', { seed: 2 }),
    selX,
    selZ + 0.15,
    south - 0.15,
    'aim',
  );
  addUnit(characters.buildTacticalSoldier('heavy', { seed: 3 }), -1.2, 2.65, south + 0.2, 'aim');
  addUnit(
    characters.buildTacticalSoldier('medic', { seed: 4 }),
    -10.9,
    4.1,
    south + 0.45,
    'crouch',
  );
  void marksman;
  const warden = addUnit(characters.buildAlienWarden(), 0.75, -3.8, 0.12, 'idle');
  addUnit(characters.buildAlienDrone(), 4.5, -4.6, -0.2, 'aim');
  addUnit(characters.buildAlienDrone(), -3.7, -4.5, 0.3, 'idle');
  addUnit(characters.buildAlienDrone(), 8.8, -4.3, -0.4, 'aim');
  redOutline(warden);

  const wt = { i: Math.floor((0.75 - X0) / TILE), j: Math.floor((-3.8 - Z0) / TILE) };
  const enemyTiles: Tile[] = [
    wt,
    { i: Math.floor((4.5 - X0) / TILE), j: Math.floor((-4.6 - Z0) / TILE) },
    { i: Math.floor((-3.7 - X0) / TILE), j: Math.floor((-4.5 - Z0) / TILE) },
    { i: Math.floor((8.8 - X0) / TILE), j: Math.floor((-4.3 - Z0) / TILE) },
  ];
  const friendTiles: Tile[] = [
    { i: Math.floor((-9 - X0) / TILE), j: Math.floor((2.6 - Z0) / TILE) },
    { i: Math.floor((-1.2 - X0) / TILE), j: Math.floor((2.65 - Z0) / TILE) },
    { i: Math.floor((-10.9 - X0) / TILE), j: Math.floor((4.1 - Z0) / TILE) },
  ];
  void friendTiles;
  const dest = { i: 11, j: 7 };
  scene.add(makeOverlay(selTile, dest, wt, enemyTiles));
  lap('overlay');
  // hit chance hologram above the warden
  const marker = holoMarker(67, 24);
  marker.position.set(0.75, 3.35, -3.8);
  scene.add(marker);

  const camera = new THREE.PerspectiveCamera(27, 16 / 9, 1, 400);
  camera.position.set(-6.0, 30.5, 21.0);
  const target = new THREE.Vector3(0.8, 0, -3.0);
  camera.lookAt(target);

  void rbox;
  void glow;
  return {
    id: 2,
    name: 'XCOM tactical',
    scene,
    camera,
    target,
    sun,
    sky,
    post: {
      exposure: 1.0,
      bloom: { strength: 0.32, radius: 0.55, threshold: 1.0 },
      ao: { radius: 0.9, intensity: 1.25, thickness: 1.5 },
      sunDir,
      grade: {
        lift: [0.006, 0.01, 0.018],
        gamma: [1.0, 1.0, 1.0],
        gain: [1.03, 1.0, 0.97],
        shadowTint: [-0.01, 0.01, 0.025],
        highlightTint: [0.02, 0.008, -0.015],
        splitAmount: 1,
        contrast: 1.1,
        saturation: 1.18,
        vignette: 0.28,
        grain: 0.025,
        aberration: 0.0005,
      },
    },
    update(t) {
      fireL.intensity = 28 * (0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 3.7));
      marker.material.opacity = 0.93 + 0.07 * Math.sin(t * 3);
    },
    views: {
      close: { pos: [-11.5, 5.2, 12.0], target: [-5.6, 0.9, 2.4], fov: 30 },
    },
    orbit: { minDist: 3, maxDist: 90, maxPolar: Math.PI * 0.49 },
  };
}
