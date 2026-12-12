import { getLightMood } from './lightMood';
import { getArtBiome, type ArtBiome } from './biome';
import { drawBiomeHorizon, renderVaelSky } from './biomeSky';
import type { LightMood } from '../../shared/battle/types';
import type { TileType } from '../../shared/battle';
import { TILE_Z, gridToScreen, type GridDims, type Rotation } from '../battle/iso';
import {
  ctx2d,
  glowDot,
  hash2,
  lin,
  makeCanvas,
  rad,
  rgb,
  rng,
  shadeHex,
  stencilDigit,
  tracePath,
  type Pt,
} from './draw';

/**
 * Procedural environment art for Cinder at dusk: rust rock and dust, black glass shards, pale glowing
 * flora, CDC prefab cover, and the sky / vignette / dust used behind and over the board.
 * Everything is drawn once into canvases (the ground again only when the camera rotates).
 */

export interface GroundArt {
  canvas: HTMLCanvasElement;
  /** Canvas pixels per world pixel. */
  scale: number;
  /** World-pixel position of the canvas' top-left corner. */
  x: number;
  y: number;
}

const ROCK = [0x8c4a2b, 0x7d4328, 0x9a5733, 0x74402a, 0x8a5130];
const SLAB_THICKNESS = 26;

type Quad = readonly [Pt, Pt, Pt, Pt];

function tileQuad(tx: number, ty: number, z: number, rot: Rotation, dims: GridDims): Quad {
  const p = (gx: number, gy: number): Pt => {
    const s = gridToScreen(gx, gy, z, rot, dims);
    return [s.x, s.y];
  };
  return [p(tx, ty), p(tx + 1, ty), p(tx + 1, ty + 1), p(tx, ty + 1)];
}

/** Bilinear point inside a tile quad, u along grid x, v along grid y. */
function qp(q: Quad, u: number, v: number): Pt {
  const a: Pt = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u];
  const b: Pt = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1] + (q[2][1] - q[3][1]) * u];
  return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v];
}

export function groundBounds(
  rot: Rotation,
  dims: GridDims,
  maxHeightLevels: number,
): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts = [
    gridToScreen(0, 0, 0, rot, dims),
    gridToScreen(dims.w, 0, 0, rot, dims),
    gridToScreen(dims.w, dims.h, 0, rot, dims),
    gridToScreen(0, dims.h, 0, rot, dims),
  ];
  return {
    minX: Math.min(...pts.map((p) => p.x)) - 14,
    maxX: Math.max(...pts.map((p) => p.x)) + 14,
    minY: Math.min(...pts.map((p) => p.y)) - maxHeightLevels * TILE_Z - 14,
    maxY: Math.max(...pts.map((p) => p.y)) + SLAB_THICKNESS + 14,
  };
}

function floraClump(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  seed: number,
  s: number,
): void {
  const r = rng(seed);
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.1;
    const len = (7 + r() * 8) * s;
    const bx = x + (r() - 0.5) * 6 * s;
    const ex = bx + Math.cos(a) * len + (r() - 0.5) * 4 * s;
    const ey = y + Math.sin(a) * len;
    ctx.strokeStyle = 'rgba(150,230,225,0.8)';
    ctx.lineWidth = 0.9 * s;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + (ex - bx) * 0.2 + (r() - 0.5) * 5 * s, y + (ey - y) * 0.6, ex, ey);
    ctx.stroke();
  }
  // Glowing tips and a soft bloom on the ground.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, x, y - 4 * s, 15 * s, 0x6fffe8, 0.28);
  const r2 = rng(seed + 9);
  for (let i = 0; i < n; i++)
    glowDot(ctx, x + (r2() - 0.5) * 9 * s, y - (6 + r2() * 8) * s, 3 * s, 0xc6fff5, 0.9);
  ctx.restore();
}

function glassShard(ctx: CanvasRenderingContext2D, q: Quad, seed: number): void {
  const r = rng(seed);
  const cu = 0.2 + r() * 0.6;
  const cv = 0.2 + r() * 0.6;
  const c = qp(q, cu, cv);
  const pts: Pt[] = [];
  const n = 4 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5;
    const rr = (3 + r() * 6) * (i % 2 ? 0.55 : 1);
    pts.push([c[0] + Math.cos(a) * rr * 1.5, c[1] + Math.sin(a) * rr * 0.75]);
  }
  tracePath(ctx, pts);
  ctx.fillStyle = lin(ctx, c[0] - 8, c[1] - 6, c[0] + 8, c[1] + 6, [
    [0, '#2b3350'],
    [0.5, '#0a0d18'],
    [1, '#05060c'],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,220,255,0.55)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  ctx.lineTo(pts[1]![0], pts[1]![1]);
  ctx.stroke();
}

interface BoxFaces {
  top: Pt[];
  left: Pt[];
  right: Pt[];
}

function boxFaces(cx: number, cy: number, inset: number, hpx: number): BoxFaces {
  const hw = 32 * inset;
  const hh = 16 * inset;
  const T: Pt = [cx, cy - hh];
  const R: Pt = [cx + hw, cy];
  const B: Pt = [cx, cy + hh];
  const L: Pt = [cx - hw, cy];
  const up = (p: Pt): Pt => [p[0], p[1] - hpx];
  return {
    top: [up(T), up(R), up(B), up(L)],
    left: [up(L), up(B), B, L],
    right: [up(B), up(R), R, B],
  };
}

function drawRaisedRock(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  h: number,
  rot: Rotation,
  dims: GridDims,
  seed: number,
): void {
  const top = tileQuad(tx, ty, h, rot, dims);
  const bot = tileQuad(tx, ty, 0, rot, dims);
  // Visible faces: the two lowest-on-screen edges. Find bottom vertex, then its two neighbours.
  let bi = 0;
  for (let i = 1; i < 4; i++) if (top[i][1] > top[bi][1]) bi = i;
  const l = (bi + 3) % 4;
  const r = (bi + 1) % 4;
  const leftFace: Pt[] = [top[l], top[bi], bot[bi], bot[l]];
  const rightFace: Pt[] = [top[bi], top[r], bot[r], bot[bi]];
  tracePath(ctx, leftFace);
  ctx.fillStyle = lin(ctx, 0, top[l][1], 0, bot[bi][1], [
    [0, rgb(0xa8643a)],
    [1, rgb(0x5a2e1c)],
  ]);
  ctx.fill();
  tracePath(ctx, rightFace);
  ctx.fillStyle = lin(ctx, 0, top[bi][1], 0, bot[bi][1], [
    [0, rgb(0x6a3a28)],
    [1, rgb(0x2a1612)],
  ]);
  ctx.fill();
  // Strata lines.
  ctx.strokeStyle = 'rgba(20,8,6,0.45)';
  ctx.lineWidth = 0.7;
  for (const f of [leftFace, rightFace]) {
    for (const k of [0.35, 0.68]) {
      ctx.beginPath();
      ctx.moveTo(f[0][0] + (f[3][0] - f[0][0]) * k, f[0][1] + (f[3][1] - f[0][1]) * k);
      ctx.lineTo(f[1][0] + (f[2][0] - f[1][0]) * k, f[1][1] + (f[2][1] - f[1][1]) * k);
      ctx.stroke();
    }
  }
  tracePath(ctx, top);
  ctx.fillStyle = lin(ctx, top[l][0], 0, top[r][0], 0, [
    [0, rgb(0xc07846)],
    [1, rgb(0x8a5030)],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,170,0.65)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Raised-ground marker: a pale chevron.
  const c = qp(top, 0.5, 0.5);
  ctx.strokeStyle = 'rgba(255,240,215,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(c[0] - 8, c[1] + 2);
  ctx.lineTo(c[0], c[1] - 4);
  ctx.lineTo(c[0] + 8, c[1] + 2);
  ctx.stroke();
  const r2 = rng(seed);
  ctx.fillStyle = 'rgba(40,14,8,0.35)';
  for (let i = 0; i < 6; i++) {
    const p = qp(top, r2(), r2());
    ctx.fillRect(p[0], p[1], 1.5, 1);
  }
}

/** Render the ground (flat rock, hazards, raised rock) plus the rock slab under the board. */
export function renderGround(
  tiles: readonly (readonly TileType[])[],
  rot: Rotation,
  dims: GridDims,
  heightOf: (t: TileType) => number,
  maxPixels = 3600,
): GroundArt {
  const maxH = Math.max(0.4, ...tiles.flat().map((t) => (t === 'high' ? heightOf(t) : 0)));
  const b = groundBounds(rot, dims, maxH);
  const bw = b.maxX - b.minX;
  const S = Math.min(3, maxPixels / bw);
  const canvas = makeCanvas(bw * S, (b.maxY - b.minY) * S);
  const ctx = ctx2d(canvas);
  ctx.scale(S, S);
  ctx.translate(-b.minX, -b.minY);

  const corner = (gx: number, gy: number): Pt => {
    const s = gridToScreen(gx, gy, 0, rot, dims);
    return [s.x, s.y];
  };
  const hull: Pt[] = [corner(0, 0), corner(dims.w, 0), corner(dims.w, dims.h), corner(0, dims.h)];
  const iBottom = hull.reduce((best, p, i) => (p[1] > (hull[best] as Pt)[1] ? i : best), 0);
  const pl = hull[(iBottom + 3) % 4] as Pt;
  const pb = hull[iBottom] as Pt;
  const pr = hull[(iBottom + 1) % 4] as Pt;

  // ---- Slab under the board (the rock the battlefield sits on)
  const drop = (p: Pt, k = 1): Pt => [p[0], p[1] + SLAB_THICKNESS * k];
  const jag = rng(7);
  const rim = (a: Pt, c: Pt): Pt[] => {
    const out: Pt[] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      out.push([
        a[0] + (c[0] - a[0]) * f,
        a[1] + (c[1] - a[1]) * f + SLAB_THICKNESS * (0.82 + jag() * 0.3),
      ]);
    }
    return out;
  };
  for (const [a, c, lit] of [
    [pl, pb, true],
    [pb, pr, false],
  ] as const) {
    const poly: Pt[] = [a, c, ...rim(a, c).reverse()];
    tracePath(ctx, poly);
    ctx.fillStyle = lin(ctx, 0, a[1] - 4, 0, a[1] + SLAB_THICKNESS + 6, [
      [0, rgb(lit ? 0x9a5434 : 0x5c3022)],
      [0.55, rgb(lit ? 0x5a2e20 : 0x2e1a18)],
      [1, rgb(0x120a0e)],
    ]);
    ctx.fill();
    ctx.save();
    ctx.clip();
    const r = rng(lit ? 31 : 47);
    for (let i = 0; i < 5; i++) {
      const yy = a[1] + 3 + i * 4.6 + r() * 2;
      ctx.strokeStyle = `rgba(${lit ? '255,190,140' : '255,170,120'},${0.05 + r() * 0.08})`;
      ctx.lineWidth = 0.8 + r();
      ctx.beginPath();
      ctx.moveTo(Math.min(a[0], c[0]) - 2, yy);
      ctx.lineTo(Math.max(a[0], c[0]) + 2, yy + (c[1] - a[1]) * 0.0 + (lit ? 8 : -8));
      ctx.stroke();
    }
    ctx.restore();
  }
  void drop;

  // ---- Flat tiles
  const order: { x: number; y: number }[] = [];
  for (let y = 0; y < dims.h; y++) for (let x = 0; x < dims.w; x++) order.push({ x, y });
  for (const { x, y } of order) {
    const type = (tiles[y] as readonly TileType[])[x] as TileType;
    const q = tileQuad(x, y, 0, rot, dims);
    const haz = type === 'hazard';
    const n = hash2(x, y, 1);
    const baseHex = haz ? 0x2a1c46 : (ROCK[Math.floor(hash2(x, y, 3) * ROCK.length)] as number);
    ctx.save();
    tracePath(ctx, q);
    ctx.clip();
    const lightK = 0.92 + n * 0.16;
    ctx.fillStyle = lin(ctx, q[0][0], q[0][1], q[2][0], q[2][1], [
      [0, rgb(shadeHex(baseHex, lightK * 1.08))],
      [1, rgb(shadeHex(baseHex, lightK * 0.82))],
    ]);
    ctx.fillRect(b.minX, b.minY, bw, b.maxY - b.minY);
    const r = rng(x * 977 + y * 131 + 11);
    // Dust mottling.
    for (let i = 0; i < 5; i++) {
      const p = qp(q, r(), r());
      glowDot(
        ctx,
        p[0],
        p[1],
        6 + r() * 7,
        haz ? 0x6a46b0 : r() > 0.5 ? 0xd88a52 : 0x3a1a12,
        haz ? 0.12 : 0.1 + r() * 0.08,
      );
    }
    // Speckle.
    for (let i = 0; i < 18; i++) {
      const p = qp(q, r(), r());
      ctx.fillStyle = r() > 0.45 ? 'rgba(40,16,10,0.4)' : 'rgba(255,205,150,0.22)';
      ctx.fillRect(p[0], p[1], 0.9 + r() * 0.9, 0.7);
    }
    // Pebbles.
    for (let i = 0; i < 2; i++) {
      if (r() > 0.55) continue;
      const p = qp(q, 0.1 + r() * 0.8, 0.1 + r() * 0.8);
      ctx.fillStyle = 'rgba(60,26,18,0.55)';
      ctx.beginPath();
      ctx.ellipse(p[0] + 0.5, p[1] + 0.7, 2.4, 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,120,80,0.8)';
      ctx.beginPath();
      ctx.ellipse(p[0], p[1], 2.2, 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Cracks.
    if (!haz && r() > 0.45) {
      ctx.strokeStyle = 'rgba(25,8,6,0.5)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      let p = qp(q, r(), r());
      ctx.moveTo(p[0], p[1]);
      for (let i = 0; i < 3; i++) {
        p = qp(q, Math.min(1, Math.max(0, (p[0] - q[0][0]) / 64 + r() * 0.3)), r());
        ctx.lineTo(p[0], p[1]);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (haz) {
      // Vael corrosion: a glowing teal pool with seams, plus diagonal hatching (shape cue).
      ctx.save();
      tracePath(ctx, q);
      ctx.clip();
      const c = qp(q, 0.5, 0.5);
      ctx.globalCompositeOperation = 'lighter';
      glowDot(ctx, c[0], c[1], 26, 0x2fe0cc, 0.3);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(47,224,204,0.85)';
      ctx.shadowColor = rgb(0x2fe0cc);
      ctx.shadowBlur = 6 * S;
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        const a = qp(q, 0.15 + r() * 0.2, 0.2 + i * 0.28);
        const m = qp(q, 0.5, 0.2 + i * 0.25 + r() * 0.1);
        const e = qp(q, 0.85 - r() * 0.2, 0.25 + i * 0.25);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.quadraticCurveTo(m[0], m[1] - 2, e[0], e[1]);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(215,190,255,0.55)';
      ctx.lineWidth = 1.6;
      for (const f of [0.25, 0.5, 0.75]) {
        const a = qp(q, f, 0);
        const c2 = qp(q, 0, f);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(c2[0], c2[1]);
        ctx.stroke();
      }
      ctx.restore();
    } else if (type === 'open') {
      if (hash2(x, y, 5) < 0.12) glassShard(ctx, q, x * 31 + y * 17);
      if (hash2(x, y, 6) < 0.09) {
        const corner = hash2(x, y, 8) > 0.5;
        const p = qp(q, corner ? 0.18 : 0.82, corner ? 0.2 : 0.8);
        floraClump(ctx, p[0], p[1], x * 53 + y * 29, 0.9);
      }
    }
    // Tile edges: a dark seam with a faint warm lip on the sun side.
    ctx.lineJoin = 'round';
    tracePath(ctx, q);
    ctx.strokeStyle = 'rgba(28,10,8,0.55)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    tracePath(ctx, [q[0], q[1]], false);
    ctx.strokeStyle = 'rgba(255,205,160,0.1)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // ---- Cast shadows from cover (the sun is low on the left, shadows fall right and slightly down)
  ctx.save();
  tracePath(ctx, hull);
  ctx.clip();
  for (const { x, y } of order) {
    const type = (tiles[y] as readonly TileType[])[x] as TileType;
    if (type === 'open' || type === 'hazard' || type === 'high') continue;
    const hpx = heightOf(type) * TILE_Z;
    const q = tileQuad(x, y, 0, rot, dims);
    const dx = hpx * 1.15;
    const dy = hpx * 0.28;
    const pts: Pt[] = [...q, ...q.map((p) => [p[0] + dx, p[1] + dy] as Pt)];
    // Convex hull of the swept footprint.
    const sorted = [...pts].sort((a, c) => a[0] - c[0] || a[1] - c[1]);
    const cross = (o: Pt, a: Pt, c: Pt) =>
      (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]);
    const lower: Pt[] = [];
    for (const p of sorted) {
      while (
        lower.length >= 2 &&
        cross(lower[lower.length - 2] as Pt, lower[lower.length - 1] as Pt, p) <= 0
      )
        lower.pop();
      lower.push(p);
    }
    const upper: Pt[] = [];
    for (const p of [...sorted].reverse()) {
      while (
        upper.length >= 2 &&
        cross(upper[upper.length - 2] as Pt, upper[upper.length - 1] as Pt, p) <= 0
      )
        upper.pop();
      upper.push(p);
    }
    const hullPts = [...lower.slice(0, -1), ...upper.slice(0, -1)];
    ctx.shadowColor = 'rgba(8,2,12,0.55)';
    ctx.shadowBlur = 7 * S;
    tracePath(ctx, hullPts);
    ctx.fillStyle = 'rgba(14,5,16,0.42)';
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();

  // ---- Raised rock, back to front
  const raised = order
    .filter(({ x, y }) => (tiles[y] as readonly TileType[])[x] === 'high')
    .map((t) => {
      const c = gridToScreen(t.x + 0.5, t.y + 0.5, 0, rot, dims);
      return { ...t, sy: c.y };
    })
    .sort((a, c) => a.sy - c.sy);
  for (const { x, y } of raised) drawRaisedRock(ctx, x, y, heightOf('high'), rot, dims, x * 13 + y);

  // ---- Dusk grade over everything drawn: warm sun on the left, cool shade on the right.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = lin(ctx, b.minX, b.minY, b.maxX, b.maxY, [
    [0, 'rgba(255,170,90,0.22)'],
    [0.5, 'rgba(120,70,90,0.05)'],
    [1, 'rgba(14,20,60,0.42)'],
  ]);
  ctx.fillRect(b.minX, b.minY, bw, b.maxY - b.minY);
  ctx.restore();

  return { canvas, scale: S, x: b.minX, y: b.minY };
}

/** Fog for the tiles of one ground chunk only (the chunk's canvas already holds nothing else). */
export function drawFogRange(
  ctx: CanvasRenderingContext2D,
  visible: readonly (readonly boolean[])[],
  rot: Rotation,
  dims: GridDims,
  c: { x0: number; y0: number; x1: number; y1: number },
  heightOf: (x: number, y: number) => number,
): void {
  for (let y = c.y0; y < c.y1; y++) {
    for (let x = c.x0; x < c.x1; x++) {
      if (visible[y]?.[x] ?? true) continue;
      const q = tileQuad(x, y, heightOf(x, y), rot, dims);
      tracePath(ctx, q);
      ctx.fillStyle = 'rgba(6,10,26,0.58)';
      ctx.fill();
      const p = qp(q, 0.5, 0.5);
      ctx.fillStyle = 'rgba(150,190,220,0.35)';
      ctx.fillRect(p[0] - 1, p[1] - 1, 2, 2);
    }
  }
}

/** Draw the fog (dark tint plus a dot on every tile the squad cannot see) into a world-space context. */
export function drawFog(
  ctx: CanvasRenderingContext2D,
  visible: readonly (readonly boolean[])[],
  rot: Rotation,
  dims: GridDims,
  heightOf: (x: number, y: number) => number,
): void {
  for (let y = 0; y < dims.h; y++) {
    for (let x = 0; x < dims.w; x++) {
      if (visible[y]?.[x] ?? true) continue;
      const q = tileQuad(x, y, heightOf(x, y), rot, dims);
      tracePath(ctx, q);
      ctx.fillStyle = 'rgba(6,10,26,0.58)';
      ctx.fill();
      const c = qp(q, 0.5, 0.5);
      ctx.fillStyle = 'rgba(150,190,220,0.35)';
      ctx.fillRect(c[0] - 1, c[1] - 1, 2, 2);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Cover blocks
// ---------------------------------------------------------------------------------------------

export interface BlockArt {
  canvas: HTMLCanvasElement;
  scale: number;
  /** Footprint centre at ground level, in logical px inside the canvas. */
  ox: number;
  oy: number;
}

/** Map a flat face (u along the edge, v downward) onto an iso face so decals stay in perspective. */
function faceTransform(ctx: CanvasRenderingContext2D, origin: Pt, edge: Pt, faceW: number): void {
  ctx.transform(edge[0] / faceW, edge[1] / faceW, 0, 1, origin[0], origin[1]);
}

function stripes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  a: string,
  b: string,
  step = 4,
): void {
  ctx.fillStyle = b;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = a;
  for (let x = -h; x < w; x += step * 2) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + step, h);
    ctx.lineTo(x + step + h, 0);
    ctx.lineTo(x + h, 0);
    ctx.closePath();
    ctx.fill();
  }
}

export function renderBlock(type: TileType, variant: number, heightLevels: number): BlockArt {
  const S = 3;
  const hpx = heightLevels * TILE_Z;
  const W = 72;
  const H = hpx + 46;
  const canvas = makeCanvas(W * S, H * S);
  const ctx = ctx2d(canvas);
  ctx.scale(S, S);
  const ox = W / 2;
  const oy = hpx + 22;
  const inset = type === 'full' ? 0.95 : type === 'destructible' ? 0.8 : 0.9;
  const f = boxFaces(ox, oy, inset, hpx);
  const faceW = 64 * inset;
  const rnd = rng(variant * 101 + (type === 'full' ? 1 : type === 'half' ? 2 : 3));

  // Contact shadow on the ground under and beside the box.
  ctx.save();
  ctx.translate(ox, oy + 2);
  ctx.scale(1, 0.5);
  ctx.fillStyle = rad(ctx, 0, 0, 0, 40, [
    [0, 'rgba(0,0,0,0.5)'],
    [1, 'rgba(0,0,0,0)'],
  ]);
  ctx.fillRect(-42, -42, 84, 84);
  ctx.restore();

  const palettes: Record<string, number[]> = {
    full: [0x66713f, 0xa04f2c, 0x858a8c],
    half: [0x9b8a5e, 0x5a636b, 0x9b8a5e],
    destructible: [0x5a6540],
  };
  const pal = palettes[type] ?? [0x777777];
  const base = pal[variant % pal.length] as number;

  const paintFace = (face: Pt[], lit: boolean) => {
    tracePath(ctx, face);
    ctx.fillStyle = lin(ctx, 0, face[0][1], 0, face[3][1], [
      [0, rgb(shadeHex(base, lit ? 1.18 : 0.62))],
      [1, rgb(shadeHex(base, lit ? 0.72 : 0.36))],
    ]);
    ctx.fill();
  };
  paintFace(f.left, true);
  paintFace(f.right, false);

  // Decals in face space.
  const L = f.left;
  const R = f.right;
  const decor = (face: Pt[], lit: boolean, which: 'l' | 'r') => {
    ctx.save();
    tracePath(ctx, face);
    ctx.clip();
    const origin = face[0];
    const edge: Pt = [face[1][0] - face[0][0], face[1][1] - face[0][1]];
    faceTransform(ctx, origin, edge, faceW);
    const dark = lit ? 'rgba(10,6,4,0.4)' : 'rgba(0,0,0,0.5)';
    const lite = lit ? 'rgba(255,235,205,0.22)' : 'rgba(150,190,255,0.08)';
    if (type === 'full') {
      // Corrugated ribs.
      for (let u = 3; u < faceW - 1; u += 4.2) {
        ctx.fillStyle = dark;
        ctx.fillRect(u, 2, 1.1, hpx - 5);
        ctx.fillStyle = lite;
        ctx.fillRect(u + 1.1, 2, 0.8, hpx - 5);
      }
      // Frame bars top and bottom.
      ctx.fillStyle = lit ? 'rgba(20,14,10,0.55)' : 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, faceW, 2.2);
      ctx.fillRect(0, hpx - 2.6, faceW, 2.6);
      if (which === 'l') {
        stencilDigit(ctx, (variant * 3 + 7) % 10, 6, 5.5, 7, 'rgba(235,230,210,0.82)');
        stencilDigit(ctx, (variant * 5 + 2) % 10, 11.2, 5.5, 7, 'rgba(235,230,210,0.82)');
        stencilDigit(ctx, (variant + 4) % 10, 16.4, 5.5, 7, 'rgba(235,230,210,0.82)');
        // Hazard strip.
        ctx.save();
        ctx.translate(faceW - 22, hpx - 9);
        ctx.beginPath();
        ctx.rect(0, 0, 18, 4);
        ctx.clip();
        stripes(ctx, 18, 4, 'rgba(240,190,50,0.9)', 'rgba(30,22,10,0.85)', 2.4);
        ctx.restore();
      } else {
        // Locking bars and handles.
        for (const u of [faceW * 0.58, faceW * 0.7]) {
          ctx.fillStyle = 'rgba(30,26,24,0.7)';
          ctx.fillRect(u, 3, 1.6, hpx - 6);
          ctx.fillStyle = 'rgba(210,205,190,0.45)';
          ctx.fillRect(u + 0.2, 3, 0.5, hpx - 6);
          ctx.fillStyle = 'rgba(30,26,24,0.8)';
          ctx.fillRect(u - 0.8, hpx * 0.45, 3.2, 2.4);
        }
        ctx.fillStyle = 'rgba(30,26,24,0.35)';
        ctx.fillRect(faceW * 0.5, 2, 0.9, hpx - 4);
      }
      // Rust streaks.
      for (let i = 0; i < 4; i++) {
        const u = rnd() * faceW;
        ctx.fillStyle = lin(ctx, 0, 0, 0, hpx, [
          [0, 'rgba(120,50,20,0)'],
          [1, 'rgba(120,50,20,0.28)'],
        ]);
        ctx.fillRect(u, 2, 1.6 + rnd() * 2, hpx - 4);
      }
    } else if (type === 'half') {
      if (variant % 3 === 1) {
        // Armour plate barrier: bolted gunmetal panels capped with a hazard stripe.
        ctx.fillStyle = dark;
        for (const u of [faceW / 3, (faceW * 2) / 3]) ctx.fillRect(u, 0, 1, hpx);
        for (const u of [3, faceW / 3 + 3, (faceW * 2) / 3 + 3]) {
          for (const v of [4, hpx - 4]) {
            ctx.fillStyle = lite;
            ctx.beginPath();
            ctx.arc(u, v, 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, faceW, 3.4);
        ctx.clip();
        stripes(ctx, faceW, 3.4, 'rgba(240,190,50,0.85)', 'rgba(28,22,12,0.9)', 3);
        ctx.restore();
      } else {
        // Sandbags: two courses of rounded bags.
        const rows = 2;
        const bh = hpx / rows;
        for (let row = 0; row < rows; row++) {
          const off = row % 2 ? 7 : 0;
          for (let u = -off; u < faceW; u += 14) {
            const w = 13.2;
            ctx.beginPath();
            ctx.roundRect(u + 0.4, row * bh + 0.4, w, bh - 0.8, 3);
            ctx.fillStyle = lin(ctx, 0, row * bh, 0, (row + 1) * bh, [
              [0, lit ? 'rgba(255,240,200,0.22)' : 'rgba(160,190,255,0.06)'],
              [1, 'rgba(0,0,0,0.22)'],
            ]);
            ctx.fill();
            ctx.strokeStyle = dark;
            ctx.lineWidth = 0.7;
            ctx.stroke();
            ctx.strokeStyle = lite;
            ctx.beginPath();
            ctx.moveTo(u + 3, row * bh + bh * 0.5);
            ctx.lineTo(u + w - 3, row * bh + bh * 0.5 + 0.6);
            ctx.stroke();
          }
        }
      }
    } else if (type === 'destructible') {
      // Supply crate: straps, a stencilled hazard triangle and a crack.
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, faceW, 2);
      ctx.fillRect(0, hpx - 2, faceW, 2);
      ctx.fillStyle = 'rgba(30,26,20,0.75)';
      ctx.fillRect(faceW * 0.2, 0, 3, hpx);
      ctx.fillRect(faceW * 0.74, 0, 3, hpx);
      ctx.fillStyle = lite;
      ctx.fillRect(faceW * 0.2, 0, 0.7, hpx);
      ctx.fillRect(faceW * 0.74, 0, 0.7, hpx);
      if (which === 'l') {
        ctx.strokeStyle = 'rgba(245,190,60,0.92)';
        ctx.lineWidth = 1.3;
        const cx = faceW * 0.47;
        const cy = hpx * 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx + 6, cy + 5);
        ctx.lineTo(cx - 6, cy + 5);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = 'rgba(245,190,60,0.92)';
        ctx.fillRect(cx - 0.6, cy - 2.4, 1.2, 4);
        ctx.fillRect(cx - 0.6, cy + 2.4, 1.2, 1.2);
      } else {
        ctx.strokeStyle = 'rgba(10,6,4,0.8)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(faceW * 0.4, 0);
        ctx.lineTo(faceW * 0.46, hpx * 0.3);
        ctx.lineTo(faceW * 0.38, hpx * 0.55);
        ctx.lineTo(faceW * 0.47, hpx);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
  decor(L, true, 'l');
  decor(R, false, 'r');

  // Top face.
  tracePath(ctx, f.top);
  ctx.fillStyle = lin(ctx, f.top[3][0], 0, f.top[1][0], 0, [
    [0, rgb(shadeHex(base, 1.5))],
    [1, rgb(shadeHex(base, 1.0))],
  ]);
  ctx.fill();
  ctx.save();
  tracePath(ctx, f.top);
  ctx.clip();
  if (type === 'full') {
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 0.8;
    for (let k = 1; k < 7; k++) {
      const a = [
        f.top[0][0] + (f.top[3][0] - f.top[0][0]) * (k / 7),
        f.top[0][1] + (f.top[3][1] - f.top[0][1]) * (k / 7),
      ];
      const c = [
        f.top[1][0] + (f.top[2][0] - f.top[1][0]) * (k / 7),
        f.top[1][1] + (f.top[2][1] - f.top[1][1]) * (k / 7),
      ];
      ctx.beginPath();
      ctx.moveTo(a[0] as number, a[1] as number);
      ctx.lineTo(c[0] as number, c[1] as number);
      ctx.stroke();
    }
  } else if (type === 'half') {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 6; i++) {
      const p: Pt = [ox - 14 + rnd() * 28, oy - hpx - 5 + rnd() * 10];
      ctx.beginPath();
      ctx.ellipse(p[0], p[1], 3.5, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'destructible') {
    ctx.fillStyle = 'rgba(245,190,60,0.8)';
    ctx.beginPath();
    ctx.ellipse(ox, oy - hpx, 2.4, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Edge light: sun on the upper-left edges, cool rim on the right.
  ctx.lineJoin = 'round';
  tracePath(ctx, [f.top[3], f.top[0], f.top[1]], false);
  ctx.strokeStyle = 'rgba(255,225,185,0.8)';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  tracePath(ctx, [f.top[1], f.top[2], f.top[3]], false);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 0.9;
  tracePath(ctx, [L[0], L[1], L[2], L[3]]);
  ctx.stroke();
  tracePath(ctx, [R[0], R[1], R[2], R[3]]);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,225,185,0.5)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(f.left[1][0], f.left[1][1]);
  ctx.lineTo(f.left[2][0], f.left[2][1]);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(130,200,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(f.right[1][0], f.right[1][1]);
  ctx.lineTo(f.right[2][0], f.right[2][1]);
  ctx.stroke();
  return { canvas, scale: S, ox, oy };
}

// ---------------------------------------------------------------------------------------------
// Backdrop: sky, vignette, dust
// ---------------------------------------------------------------------------------------------

function ridge(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  amp: number,
  seed: number,
  fill: string,
): void {
  const r = rng(seed);
  const pts: Pt[] = [[0, baseY]];
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * w;
    const mesa = Math.floor(i / 3) % 2 === 0 ? 0 : 0.5;
    pts.push([x, baseY - amp * (0.3 + r() * 0.7 + mesa * 0.4)]);
  }
  pts.push([w, baseY], [w, baseY + 400], [0, baseY + 400]);
  tracePath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** The page sky: warm golden-hour daylight for the battle, or the dark dusk of the title. */
export function renderSky(
  w: number,
  h: number,
  dpr: number,
  mood: 'day' | 'dusk' | 'night' = 'day',
): HTMLCanvasElement {
  return mood === 'dusk' ? renderDuskSky(w, h, dpr) : renderDaySky(w, h, dpr);
}

/** The battle's sky for a lighting mood. Title art keeps calling renderSky directly. */
export function renderBattleSky(
  w: number,
  h: number,
  dpr: number,
  mood: LightMood,
  biome: ArtBiome = 'outskirts',
): HTMLCanvasElement {
  if (biome === 'vael_site') return renderVaelSky(w, h, dpr, mood);
  if (mood === 'night') return renderNightSky(w, h, dpr, biome);
  if (mood === 'dusk') return renderLowSunSky(w, h, dpr, biome);
  return renderDaySky(w, h, dpr, biome);
}

/** Night: dark blue-grey, a scatter of faint stars and a small pale moon, no colour. */
function renderNightSky(
  w: number,
  h: number,
  dpr: number,
  biome: ArtBiome = 'outskirts',
): HTMLCanvasElement {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = ctx2d(c);
  ctx.scale(dpr, dpr);
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [
    [0, '#0a1019'],
    [0.35, '#131c2a'],
    [0.7, '#1e2938'],
    [1, '#2a3340'],
  ]);
  ctx.fillRect(0, 0, w, h);
  const r = rng(7);
  for (let i = 0; i < 90; i++) {
    const y = r() * h * 0.6;
    const a = (0.15 + r() * 0.5) * (1 - y / (h * 0.7));
    ctx.fillStyle = `rgba(220,228,240,${a})`;
    const s = r() < 0.12 ? 2 : 1;
    ctx.fillRect(r() * w, y, s, s);
  }
  const mr = Math.min(w, h) * 0.03;
  const mx = w * 0.12;
  const my = h * 0.16;
  glowDot(ctx, mx, my, mr * 6, 0x9fb2d0, 0.1);
  ctx.fillStyle = 'rgba(190,202,222,0.5)';
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  if (biome !== 'outskirts') drawBiomeHorizon(ctx, w, h, biome, 'night');
  else {
    ridge(ctx, w, h * 0.74, h * 0.07, 5, 'rgba(40,48,60,0.7)');
    ridge(ctx, w, h * 0.84, h * 0.06, 11, 'rgba(26,30,38,0.85)');
    ridge(ctx, w, h * 0.93, h * 0.05, 17, 'rgba(14,16,20,0.92)');
  }
  return c;
}

/** Battle dusk: a warm low sun at the left horizon under a cooling sky. */
function renderLowSunSky(
  w: number,
  h: number,
  dpr: number,
  biome: ArtBiome = 'outskirts',
): HTMLCanvasElement {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = ctx2d(c);
  ctx.scale(dpr, dpr);
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [
    [0, '#2c3a52'],
    [0.35, '#55627a'],
    [0.6, '#8d8a92'],
    [0.82, '#c09a78'],
    [1, '#c8956a'],
  ]);
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, w * 0.06, h * 0.78, h * 1.0, 0xe8a868, 0.3);
  glowDot(ctx, w * 0.06, h * 0.78, h * 0.25, 0xffd8a0, 0.3);
  ctx.restore();
  if (biome !== 'outskirts') drawBiomeHorizon(ctx, w, h, biome, 'dusk');
  else {
    ridge(ctx, w, h * 0.72, h * 0.07, 5, 'rgba(96,92,100,0.6)');
    ridge(ctx, w, h * 0.82, h * 0.06, 11, 'rgba(70,66,70,0.75)');
    ridge(ctx, w, h * 0.92, h * 0.05, 17, 'rgba(46,42,42,0.85)');
  }
  return c;
}

/** Golden-hour daylight matching the baked board's sun: blue overhead, warm haze low, soft clouds, hazy ridges. */
function renderDaySky(
  w: number,
  h: number,
  dpr: number,
  biome: ArtBiome = 'outskirts',
): HTMLCanvasElement {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = ctx2d(c);
  ctx.scale(dpr, dpr);
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [
    [0, '#566a84'],
    [0.3, '#7b8fa6'],
    [0.55, '#a9b6c2'],
    [0.78, '#d3cbbc'],
    [1, '#d9ccb4'],
  ]);
  ctx.fillRect(0, 0, w, h);
  const r = rng(41);
  // Sun glow from the upper left, where the board's key light comes from.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, w * 0.1, h * 0.22, h * 0.9, 0xe8d6b4, 0.2);
  glowDot(ctx, w * 0.1, h * 0.22, h * 0.25, 0xf0e8d6, 0.22);
  ctx.restore();
  // Soft cloud banks.
  for (let i = 0; i < 9; i++) {
    const cx = r() * w;
    const cy = h * (0.12 + r() * 0.5);
    const cw = w * (0.16 + r() * 0.2);
    const ch = cw * (0.1 + r() * 0.07);
    ctx.fillStyle = rad(ctx, cx, cy, 0, cw, [
      [0, `rgba(255,252,246,${0.38 + r() * 0.2})`],
      [0.6, 'rgba(255,248,238,0.12)'],
      [1, 'rgba(255,248,238,0)'],
    ]);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ch / cw);
    ctx.translate(-cx, -cy);
    ctx.fillRect(cx - cw, cy - cw, cw * 2, cw * 2);
    ctx.restore();
  }
  if (biome !== 'outskirts') drawBiomeHorizon(ctx, w, h, biome, 'day');
  else {
    ridge(ctx, w, h * 0.72, h * 0.07, 5, 'rgba(120,128,138,0.55)');
    ridge(ctx, w, h * 0.82, h * 0.06, 11, 'rgba(98,102,108,0.68)');
    ridge(ctx, w, h * 0.92, h * 0.05, 17, 'rgba(76,76,76,0.8)');
  }
  return c;
}

function renderDuskSky(w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = ctx2d(c);
  ctx.scale(dpr, dpr);
  // Natural, desaturated dusk: deep steel-blue overhead, dusty warm haze at the horizon.
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [
    [0, '#141c27'],
    [0.3, '#26364a'],
    [0.55, '#4a5a6c'],
    [0.75, '#7d8088'],
    [0.9, '#a58f7d'],
    [1, '#b99c80'],
  ]);
  ctx.fillRect(0, 0, w, h);
  const r = rng(99);
  // A few faint stars in the upper sky only.
  for (let i = 0; i < 40; i++) {
    const y = r() * h * 0.3;
    ctx.fillStyle = `rgba(225,232,240,${0.08 + r() * 0.3 * (1 - y / (h * 0.32))})`;
    ctx.fillRect(r() * w, y, 1, 1);
  }
  // A small, pale, distant moon.
  const mr = Math.min(w, h) * 0.035;
  const mx = w * 0.82;
  const my = h * 0.17;
  glowDot(ctx, mx, my, mr * 4, 0xc8d2de, 0.07);
  ctx.fillStyle = 'rgba(205,212,222,0.4)';
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  // Low sun haze on the left horizon: broad and dusty, not a bright disc.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, w * 0.12, h * 0.9, h * 0.7, 0xb08460, 0.22);
  ctx.restore();
  // Layers of thin cloud banks.
  for (let i = 0; i < 5; i++) {
    const y = h * (0.3 + r() * 0.4);
    ctx.fillStyle = lin(ctx, 0, y - 12, 0, y + 12, [
      [0, 'rgba(150,160,170,0)'],
      [0.5, `rgba(150,160,170,${0.05 + r() * 0.05})`],
      [1, 'rgba(150,160,170,0)'],
    ]);
    ctx.fillRect(0, y - 12, w, 24);
  }
  ridge(ctx, w, h * 0.8, h * 0.06, 5, 'rgba(58,58,64,0.88)');
  ridge(ctx, w, h * 0.9, h * 0.05, 11, 'rgba(30,30,34,0.94)');
  return c;
}

/** Sky with the vignette baked in (one static layer). */
export function renderSkyVignette(w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = renderBattleSky(w, h, dpr, getLightMood(), getArtBiome());
  ctx2d(c).drawImage(renderVignette(w, h, dpr), 0, 0);
  return c;
}

export function renderVignette(w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = ctx2d(c);
  ctx.scale(dpr, dpr);
  const cx = w / 2;
  const cy = h * 0.5;
  const R = Math.hypot(cx, cy);
  ctx.fillStyle = rad(ctx, cx, cy, R * 0.45, R * 1.02, [
    [0, 'rgba(6,8,12,0)'],
    [0.6, 'rgba(6,8,12,0.16)'],
    [1, 'rgba(4,6,9,0.5)'],
  ]);
  ctx.fillRect(0, 0, w, h);
  // Light haze near the ground.
  ctx.fillStyle = lin(ctx, 0, h * 0.55, 0, h, [
    [0, 'rgba(190,170,150,0)'],
    [1, 'rgba(190,170,150,0.07)'],
  ]);
  ctx.fillRect(0, 0, w, h);
  return c;
}
