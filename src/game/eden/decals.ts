/**
 * 2D painters for Eden's flat art: fog, river and road arms, border and zone edges, tints, selection rings,
 * the signature pulse and the holo-table backdrop. Shared by the 3D bake (src/game/art3d/eden), which
 * renders the models and terrain, and by the placeholder, so both sources draw these pieces identically.
 *
 * Every painter takes a context with an identity transform and `s`, the pixels per nominal px; it draws the
 * whole frame of its texture (see art.ts). Seeded noise only.
 */
import { PALETTE } from '../ui/theme';
import { rng } from '../art/draw';
import { DECAL, HEX_R, PLINTH_INSET, PLINTH_SIDE, SQUASH, TILE, type Frame } from './art';

type Ctx = CanvasRenderingContext2D;
type P = [number, number];

/** Colours of the table and its overlays (UI-side colours: none of these appear on the terrain). */
export const HOLO = {
  /** The table surface, deep slate-navy. */
  table: 0x0a1118,
  tableLift: 0x111d28,
  /** Projector line work on the table and the plinth rims. */
  grid: 0x2e6a8a,
  /** Settlement borders: the squad side's clean blue. */
  border: PALETTE.squad,
  /** Aegis zones. */
  zone: 0xa86cff,
  /** Selection: bright holo cyan. */
  select: 0x8ae6ff,
} as const;

export const css = (c: number, a = 1): string =>
  `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

/** Plan point (x east, z south; px from the hex centre) to frame px. */
export function onFrame(f: Frame, x: number, z: number): P {
  return [f.anchor.x + x, f.anchor.y + z * SQUASH];
}

/** Plan corner k (0..5) of a hex of radius `rad`; corner k sits between edges k-1... see edgeCorners. */
export function corner(k: number, rad: number): P {
  const a = ((-60 * k + 30) * Math.PI) / 180;
  return [Math.cos(a) * rad, Math.sin(a) * rad];
}

/** The two plan corners of edge `d` (facing HEX_DIRECTIONS[d]): at angles -60d +- 30 degrees. */
export function edgeCorners(d: number, rad: number): [P, P] {
  const a0 = ((-60 * d - 30) * Math.PI) / 180;
  const a1 = ((-60 * d + 30) * Math.PI) / 180;
  return [
    [Math.cos(a0) * rad, Math.sin(a0) * rad],
    [Math.cos(a1) * rad, Math.sin(a1) * rad],
  ];
}

/** Plan midpoint direction of edge d (unit vector). */
export function edgeDir(d: number): P {
  const a = (-60 * d * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a)];
}

export function hexPath(g: Ctx, f: Frame, rad: number, dy = 0): void {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const [x, z] = corner(k, rad);
    const [px, py] = onFrame(f, x, z);
    if (k === 0) g.moveTo(px, py + dy);
    else g.lineTo(px, py + dy);
  }
  g.closePath();
}

const PLINTH_R = HEX_R * (1 - PLINTH_INSET);

/** The hex plinth of the table in the TILE frame: a dark slate side band and a rim line (no top fill). */
export function plinth(g: Ctx, s: number, top: string | CanvasGradient, rim = 0.45): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  hexPath(g, TILE, PLINTH_R, PLINTH_SIDE);
  g.fillStyle = 'rgb(14,20,27)';
  g.fill();
  // A faint projector line along the foot of the plinth.
  g.strokeStyle = css(HOLO.grid, rim * 0.8);
  g.lineWidth = 0.8;
  g.stroke();
  hexPath(g, TILE, PLINTH_R);
  g.fillStyle = top;
  g.fill();
  g.strokeStyle = css(HOLO.grid, rim);
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}

// --- fog ----------------------------------------------------------------------------------------------------
/** Unrevealed hex: a dark plinth filled with grey-blue static and faint scan bands. */
export function paintFog(g: Ctx, s: number, variant: number): void {
  plinth(g, s, 'rgb(13,18,24)', 0.35);
  const W = g.canvas.width;
  const H = g.canvas.height;
  const noise = document.createElement('canvas');
  noise.width = W;
  noise.height = H;
  const ng = noise.getContext('2d') as Ctx;
  const img = ng.createImageData(W, H);
  const d = img.data;
  const r = rng(0x5f0 + variant * 977);
  const cy = TILE.anchor.y * s;
  const ry = HEX_R * SQUASH * s;
  for (let y = 0; y < H; y++) {
    // Scan bands roll with the variant so alternating frames crawl.
    const band = 0.5 + 0.5 * Math.sin((y / s) * 0.9 + variant * 2.1);
    const rows = 0.8 + 0.2 * band;
    const fade = Math.max(0.45, 1 - Math.abs(y - cy) / (ry * 1.3));
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const n = r();
      const v = (n > 0.985 ? 80 : n * 34) * rows * fade;
      d[i] = 10 + v * 0.78;
      d[i + 1] = 14 + v * 0.9;
      d[i + 2] = 19 + v;
      d[i + 3] = 255;
    }
  }
  ng.putImageData(img, 0, 0);
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  hexPath(g, TILE, PLINTH_R);
  g.clip();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(noise, 0, 0);
  g.setTransform(s, 0, 0, s, 0, 0);
  // A faint hologram sheen from the back edge.
  const sheen = g.createLinearGradient(
    0,
    TILE.anchor.y - HEX_R * SQUASH,
    0,
    TILE.anchor.y + HEX_R * SQUASH,
  );
  sheen.addColorStop(0, css(HOLO.grid, 0.16));
  sheen.addColorStop(1, css(HOLO.grid, 0));
  g.fillStyle = sheen;
  g.fillRect(0, 0, TILE.w, TILE.h);
  g.restore();
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  hexPath(g, TILE, PLINTH_R);
  g.strokeStyle = css(HOLO.grid, 0.4);
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}

// --- rivers and roads ---------------------------------------------------------------------------------------
/** Points of an arm from the centre to edge d's midpoint, meandering a little (zero offset at both ends). */
export function armPath(d: number, len: number, wiggle: number): P[] {
  const [ux, uz] = edgeDir(d);
  const nx = -uz;
  const nz = ux;
  const pts: P[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const off = Math.sin(Math.PI * t) * wiggle * (d % 2 ? -1 : 1);
    pts.push([ux * len * t + nx * off, uz * len * t + nz * off]);
  }
  return pts;
}

function strokePlan(
  g: Ctx,
  pts: P[],
  width: number,
  style: string,
  cap: CanvasLineCap = 'butt',
): void {
  // Draw in plan space with the vertical squash, so widths foreshorten like the ground.
  g.save();
  g.translate(DECAL.anchor.x, DECAL.anchor.y);
  g.scale(1, SQUASH);
  g.beginPath();
  pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  g.strokeStyle = style;
  g.lineWidth = width;
  g.lineCap = cap;
  g.lineJoin = 'round';
  g.stroke();
  // A round pool at the centre so arms in any directions join cleanly.
  const [x0, z0] = pts[0]!;
  g.beginPath();
  g.arc(x0, z0, width / 2, 0, Math.PI * 2);
  g.fillStyle = style;
  g.fill();
  g.restore();
}

export const APOTHEM = (HEX_R * Math.sqrt(3)) / 2;

/** River arm: banks of wet earth, muted slate-green water, a pale current line. */
export function paintRiverArm(g: Ctx, s: number, d: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const pts = armPath(d, APOTHEM + 1.5, 5);
  strokePlan(g, pts, 25, 'rgba(48,46,36,0.55)');
  strokePlan(g, pts, 19, 'rgb(66,70,58)');
  strokePlan(g, pts, 15, 'rgb(52,72,76)');
  strokePlan(g, pts, 9, 'rgb(64,90,94)');
  strokePlan(
    g,
    pts.map(([x, z]) => [x - 1.5, z - 1.5]),
    2,
    'rgba(170,196,196,0.35)',
  );
  g.restore();
}

/** Road arm: a graded gravel track with tyre ruts. */
export function paintRoadArm(g: Ctx, s: number, d: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const pts = armPath(d, APOTHEM + 1.5, 0);
  strokePlan(g, pts, 15, 'rgba(30,28,24,0.5)');
  strokePlan(g, pts, 12, 'rgb(112,104,90)');
  const [ux, uz] = edgeDir(d);
  for (const side of [-2.6, 2.6]) {
    strokePlan(
      g,
      pts.map(([x, z]) => [x - uz * side, z + ux * side]),
      1.6,
      'rgba(62,56,46,0.75)',
    );
  }
  g.restore();
}

export function paintRoadHub(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.translate(DECAL.anchor.x, DECAL.anchor.y);
  g.scale(1, SQUASH);
  g.fillStyle = 'rgba(30,28,24,0.5)';
  g.beginPath();
  g.arc(0, 0, 10, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgb(112,104,90)';
  g.beginPath();
  g.arc(0, 0, 8.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// --- borders, zones, fills ----------------------------------------------------------------------------------
export const EDGE_R = HEX_R * (1 - PLINTH_INSET) - 2.5;

/** One clean line on edge d, with a soft glow; `dash` for the zone's broken line. */
function paintEdge(g: Ctx, s: number, d: number, color: number, width: number, dash: number[]) {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const [a, b] = edgeCorners(d, EDGE_R);
  const [ax, ay] = onFrame(DECAL, a[0], a[1]);
  const [bx, by] = onFrame(DECAL, b[0], b[1]);
  g.lineCap = 'round';
  for (const [w, al] of [
    [width + 5, 0.14],
    [width + 2.5, 0.28],
  ] as const) {
    g.strokeStyle = css(color, al);
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  g.setLineDash(dash);
  g.strokeStyle = css(color, 1);
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(bx, by);
  g.stroke();
  g.restore();
}

export function paintBorder(g: Ctx, s: number, d: number): void {
  paintEdge(g, s, d, HOLO.border, 2.2, []);
}

export function paintZone(g: Ctx, s: number, d: number): void {
  paintEdge(g, s, d, HOLO.zone, 2.2, [6, 3.5]);
}

function decalHex(g: Ctx, rad: number): void {
  hexPath(g, DECAL, rad);
}

export function paintBorderFill(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  decalHex(g, EDGE_R);
  g.fillStyle = css(HOLO.border, 0.1);
  g.fill();
  g.restore();
}

export function paintZoneFill(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  decalHex(g, EDGE_R);
  g.fillStyle = css(HOLO.zone, 0.08);
  g.fill();
  g.clip();
  g.strokeStyle = css(HOLO.zone, 0.22);
  g.lineWidth = 1.2;
  for (let x = -DECAL.h; x < DECAL.w + DECAL.h; x += 7) {
    g.beginPath();
    g.moveTo(x, DECAL.h);
    g.lineTo(x + DECAL.h, 0);
    g.stroke();
  }
  g.restore();
}

// --- selection, hover, pulse --------------------------------------------------------------------------------
export function paintSelect(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  decalHex(g, EDGE_R + 1);
  g.strokeStyle = css(HOLO.select, 0.25);
  g.lineWidth = 7;
  g.stroke();
  g.strokeStyle = css(HOLO.select, 1);
  g.lineWidth = 2.4;
  g.stroke();
  decalHex(g, EDGE_R - 6);
  g.strokeStyle = css(HOLO.select, 0.6);
  g.lineWidth = 1;
  g.stroke();
  // Corner brackets just outside the ring.
  g.strokeStyle = css(0xffffff, 0.95);
  g.lineWidth = 2;
  for (let k = 0; k < 6; k++) {
    const [cx, cz] = corner(k, EDGE_R + 1);
    const [px, pz] = corner(k - 1, EDGE_R + 1);
    const [nx, nz] = corner(k + 1, EDGE_R + 1);
    const t = 0.18;
    const p = onFrame(DECAL, cx + (px - cx) * t, cz + (pz - cz) * t);
    const c = onFrame(DECAL, cx, cz);
    const n = onFrame(DECAL, cx + (nx - cx) * t, cz + (nz - cz) * t);
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.lineTo(c[0], c[1]);
    g.lineTo(n[0], n[1]);
    g.stroke();
  }
  g.restore();
}

export function paintHover(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  decalHex(g, EDGE_R);
  g.fillStyle = 'rgba(220,240,255,0.08)';
  g.fill();
  g.strokeStyle = 'rgba(220,240,255,0.7)';
  g.lineWidth = 1.4;
  g.stroke();
  g.restore();
}

export function paintPulse(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.translate(DECAL.anchor.x, DECAL.anchor.y);
  g.scale(1, SQUASH);
  const R = HEX_R * 0.92;
  const grad = g.createRadialGradient(0, 0, R * 0.35, 0, 0, R);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.35)');
  grad.addColorStop(0.86, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// --- backdrop -----------------------------------------------------------------------------------------------
/**
 * The war table: a deep slate surface with a fine projector grid of hexes in perspective, a glow pooled
 * under the map from the projector, a vignette, and the table's bevelled rim with stencilled corner marks.
 */
export function paintBackdrop(g: Ctx, s: number, w: number, h: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#070b10');
  bg.addColorStop(0.5, css(HOLO.table));
  bg.addColorStop(1, '#080d12');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2;
  // The projector's pool of light under the map.
  const pool = g.createRadialGradient(cx, cy, 40, cx, cy, Math.max(w, h) * 0.55);
  pool.addColorStop(0, 'rgba(46,106,138,0.30)');
  pool.addColorStop(0.45, 'rgba(32,74,100,0.14)');
  pool.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = pool;
  g.fillRect(0, 0, w, h);
  // Fine hex grid on the table, at half the map's hex size, fading out from the centre.
  const r = HEX_R / 2;
  const colW = r * Math.sqrt(3);
  const rowH = 1.5 * r * SQUASH;
  g.lineWidth = 0.7;
  for (let row = -Math.ceil(cy / rowH) - 1; row <= Math.ceil(cy / rowH) + 1; row++) {
    for (let col = -Math.ceil(cx / colW) - 2; col <= Math.ceil(cx / colW) + 2; col++) {
      const x = cx + colW * (col + (row & 1 ? 0.5 : 0));
      const y = cy + rowH * row;
      const dist = Math.hypot((x - cx) / (w * 0.5), (y - cy) / (h * 0.5));
      const a = 0.16 * Math.max(0, 1 - dist * 0.95);
      if (a < 0.01) continue;
      g.strokeStyle = css(HOLO.grid, a);
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const [px, pz] = corner(k, r * 0.96);
        const X = x + px;
        const Y = y + pz * SQUASH;
        if (k === 0) g.moveTo(X, Y);
        else g.lineTo(X, Y);
      }
      g.closePath();
      g.stroke();
    }
  }
  // Long survey lines across the table.
  g.strokeStyle = css(HOLO.grid, 0.12);
  g.lineWidth = 1;
  for (const f of [0.18, 0.82]) {
    g.beginPath();
    g.moveTo(0, h * f);
    g.lineTo(w, h * f);
    g.stroke();
    g.beginPath();
    g.moveTo(w * f, 0);
    g.lineTo(w * f, h);
    g.stroke();
  }
  // Tick marks along the survey lines.
  g.strokeStyle = css(HOLO.grid, 0.3);
  for (let x = w * 0.18; x <= w * 0.82; x += 32) {
    for (const f of [0.18, 0.82]) {
      g.beginPath();
      g.moveTo(x, h * f - 3);
      g.lineTo(x, h * f + 3);
      g.stroke();
    }
  }
  // Grain on the table surface.
  const rnd = rng(0x7ab1e);
  for (let i = 0; i < (w * h) / 90; i++) {
    g.fillStyle = `rgba(150,180,200,${rnd() * 0.035})`;
    g.fillRect(rnd() * w, rnd() * h, 1, 1);
  }
  // Vignette.
  const vig = g.createRadialGradient(cx, cy, Math.min(w, h) * 0.35, cx, cy, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);
  // The table rim: a bevelled steel frame with a blue inner light line and corner brackets.
  const m = 14;
  g.strokeStyle = 'rgba(70,82,94,0.9)';
  g.lineWidth = 10;
  g.strokeRect(m / 2, m / 2, w - m, h - m);
  g.strokeStyle = 'rgba(150,165,180,0.25)';
  g.lineWidth = 1;
  g.strokeRect(1.5, 1.5, w - 3, h - 3);
  g.strokeStyle = css(HOLO.grid, 0.55);
  g.lineWidth = 1.2;
  g.strokeRect(m + 2, m + 2, w - 2 * m - 4, h - 2 * m - 4);
  g.strokeStyle = 'rgba(216,154,60,0.55)';
  g.lineWidth = 3;
  const L = 40;
  for (const [x, y, sx, sy] of [
    [m + 8, m + 8, 1, 1],
    [w - m - 8, m + 8, -1, 1],
    [m + 8, h - m - 8, 1, -1],
    [w - m - 8, h - m - 8, -1, -1],
  ] as const) {
    g.beginPath();
    g.moveTo(x, y + sy * L);
    g.lineTo(x, y);
    g.lineTo(x + sx * L, y);
    g.stroke();
  }
  g.restore();
}
