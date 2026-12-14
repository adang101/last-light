/**
 * 2D painters for the colony art aboard the *Ember*: the sealed hull interior of unrestored decks (dark
 * ribbed steel frames, bulkhead plates, conduit, emergency lighting, frost and debris), plain dark steel
 * backings, and Eden from orbit (space, stars and the planet's limb with clouds) for the hull-ring windows
 * and the Bridge viewport. Everything here draws at the pixel size it is asked for.
 */
import { fbm, mulberry32 } from '../kit/noise';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D];
}

/** Design size of one sealed cell; the painter scales to whatever pixel size it is given. */
const DW = 176;
const DH = 136;
/** Hull steel: cold blue-grey, dark. */
const STEEL: readonly [number, number, number] = [52, 58, 66];

/**
 * Grimy steel as a pixel layer: periodic in x and y (tiles), with blotches and faint vertical streaks.
 * `seed` changes the blotches; the tile period stays the same, so different seeds still meet at the edges
 * with only a soft change in grime.
 */
function grime(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  seed: number,
  base: readonly [number, number, number],
  tone: number,
): void {
  const img = g.createImageData(W, H);
  const rnd = mulberry32(seed * 31 + 7);
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const n = fbm(u * 4, v * 3, 4, 4, 3 + seed) - 0.5;
      const streak = fbm(u * 24, v * 2, 2, 24, 11 + seed) - 0.5;
      const blot = Math.max(0, fbm(u * 3, v * 3, 3, 3, 40 + seed) - 0.6) * 1.4;
      const m = (1 + n * 0.32 + streak * 0.12 - blot + (rnd() - 0.5) * 0.05) * tone;
      const i = (y * W + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, base[0] * m));
      img.data[i + 1] = Math.max(0, Math.min(255, base[1] * m));
      img.data[i + 2] = Math.max(0, Math.min(255, base[2] * m));
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

/** A bevelled plate: light top-left edge, dark bottom-right edge, rivets inside the rim. */
function plate(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  shade: number,
  rivets = true,
): void {
  g.fillStyle = shade >= 0 ? `rgba(200,215,230,${shade})` : `rgba(0,0,0,${-shade})`;
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(x, y + h - 1.2, w, 1.2);
  g.fillRect(x + w - 1.2, y, 1.2, h);
  g.fillStyle = 'rgba(190,205,220,0.1)';
  g.fillRect(x, y, w, 0.8);
  g.fillRect(x, y, 0.8, h);
  if (!rivets) return;
  const dot = (px: number, py: number) => {
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.arc(px + 0.3, py + 0.4, 1.1, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(170,185,200,0.35)';
    g.beginPath();
    g.arc(px - 0.2, py - 0.2, 0.7, 0, Math.PI * 2);
    g.fill();
  };
  const step = 9;
  for (let k = x + 4; k <= x + w - 4; k += step) {
    dot(k, y + 3.5);
    dot(k, y + h - 4.5);
  }
  for (let k = y + 3.5 + step; k < y + h - 4.5; k += step) {
    dot(x + 3.5, k);
    dot(x + w - 4.5, k);
  }
}

/** A heavy vertical frame (rib) centred on x: flanges, a web with lightening holes and bolt rows. */
function rib(g: CanvasRenderingContext2D, x: number, h: number, wide = 16): void {
  const x0 = x - wide / 2;
  const grad = g.createLinearGradient(x0, 0, x0 + wide, 0);
  grad.addColorStop(0, 'rgb(28,32,38)');
  grad.addColorStop(0.18, 'rgb(86,96,108)');
  grad.addColorStop(0.32, 'rgb(64,72,82)');
  grad.addColorStop(0.68, 'rgb(54,61,70)');
  grad.addColorStop(0.84, 'rgb(74,83,94)');
  grad.addColorStop(1, 'rgb(22,25,30)');
  g.fillStyle = grad;
  g.fillRect(x0, 0, wide, h);
  // Lightening holes in the web, periodic in the cell height so the rib tiles vertically.
  for (let y = 22; y < h; y += 46) {
    g.fillStyle = 'rgba(6,8,11,0.9)';
    g.beginPath();
    g.ellipse(x, y, wide * 0.2, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(150,165,180,0.28)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.ellipse(x, y + 0.6, wide * 0.2 + 0.8, 9.8, 0, 0.1 * Math.PI, 0.9 * Math.PI);
    g.stroke();
  }
  g.fillStyle = 'rgba(160,175,190,0.3)';
  for (let y = 4; y < h; y += 7) {
    g.fillRect(x0 + 2, y, 1.2, 1.2);
    g.fillRect(x0 + wide - 3.2, y, 1.2, 1.2);
  }
}

/** A horizontal frame (stringer) band from y0 to y1, full width. */
function stringer(g: CanvasRenderingContext2D, y0: number, y1: number, w: number): void {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, 'rgb(84,94,106)');
  grad.addColorStop(0.3, 'rgb(58,66,76)');
  grad.addColorStop(1, 'rgb(24,28,33)');
  g.fillStyle = grad;
  g.fillRect(0, y0, w, y1 - y0);
}

/** A pipe along x at y with radius r, shaded as a cylinder, plus clamps at the given xs. */
function pipe(
  g: CanvasRenderingContext2D,
  y: number,
  r: number,
  w: number,
  col: readonly [number, number, number],
  clamps: number[],
): void {
  const grad = g.createLinearGradient(0, y - r, 0, y + r);
  const c = (k: number) =>
    `rgb(${Math.round(col[0] * k)},${Math.round(col[1] * k)},${Math.round(col[2] * k)})`;
  grad.addColorStop(0, c(0.6));
  grad.addColorStop(0.3, c(1.25));
  grad.addColorStop(0.55, c(0.9));
  grad.addColorStop(1, c(0.35));
  g.fillStyle = grad;
  g.fillRect(0, y - r, w, 2 * r);
  for (const x of clamps) {
    g.fillStyle = 'rgb(30,34,40)';
    g.fillRect(x - 2.2, y - r - 1.2, 4.4, 2 * r + 2.4);
    g.fillStyle = 'rgba(160,175,190,0.3)';
    g.fillRect(x - 2.2, y - r - 1.2, 4.4, 0.8);
  }
}

/** A glowing emergency lamp with a soft halo (red or amber). */
function emergencyLamp(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  col: readonly [number, number, number],
  power: number,
): void {
  const [r, gg, b] = col;
  const halo = g.createRadialGradient(x, y, 0, x, y, 30 + len * 0.6);
  halo.addColorStop(0, `rgba(${r},${gg},${b},${0.32 * power})`);
  halo.addColorStop(0.4, `rgba(${r},${gg},${b},${0.1 * power})`);
  halo.addColorStop(1, `rgba(${r},${gg},${b},0)`);
  g.fillStyle = halo;
  g.fillRect(x - 60 - len, y - 60, 120 + 2 * len, 120);
  g.fillStyle = 'rgb(20,22,26)';
  g.fillRect(x - len / 2 - 2, y - 3, len + 4, 6);
  g.fillStyle = `rgb(${Math.min(255, r + 60)},${Math.min(255, gg + 50)},${Math.min(255, b + 40)})`;
  g.fillRect(x - len / 2, y - 1.4, len, 2.8);
}

/** Frost: a soft pale crust with crystalline specks, kept inside a box. */
function frost(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  seed: number,
): void {
  const rnd = mulberry32(seed);
  g.save();
  const grad = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  grad.addColorStop(0, 'rgba(196,214,228,0.34)');
  grad.addColorStop(0.55, 'rgba(176,198,216,0.14)');
  grad.addColorStop(1, 'rgba(170,190,210,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 40; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    const px = x + Math.cos(a) * rx * d;
    const py = y + Math.sin(a) * ry * d;
    g.fillStyle = `rgba(225,236,245,${0.25 + rnd() * 0.35})`;
    g.fillRect(px, py, 0.8 + rnd() * 1.2, 0.8);
  }
  g.restore();
}

/** A floating shard of debris: a dark bent plate with a lit edge. */
function shard(g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = 'rgb(36,40,46)';
  g.beginPath();
  g.moveTo(-s, -s * 0.4);
  g.lineTo(s * 0.7, -s * 0.6);
  g.lineTo(s, s * 0.2);
  g.lineTo(-s * 0.3, s * 0.55);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(150,165,180,0.45)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.moveTo(-s, -s * 0.4);
  g.lineTo(s * 0.7, -s * 0.6);
  g.stroke();
  g.restore();
}

export interface HullPaint {
  /** Output size in pixels. */
  w: number;
  h: number;
  /** 0..2: the inside differs; the frames, conduit and edges are shared so any two variants tile. */
  variant: number;
  /** Brightness multiplier. */
  tone?: number;
}

/**
 * A sealed, unrestored stretch of the *Ember*'s hull interior, one cell: dark steel frames (ribs at the
 * cell edge and centre, stringers at top and bottom), bulkhead plates, a conduit run, emergency strip
 * lights, frost and floating debris. Periodic in x and y; all variants share their edges.
 */
export function paintHull(o: HullPaint): HTMLCanvasElement {
  const { w, h } = o;
  const v = ((o.variant % 3) + 3) % 3;
  const tone = o.tone ?? 1;
  const [c, g] = makeCanvas(w, h);
  grime(g, c.width, c.height, v, STEEL, 0.7 * tone);
  g.save();
  g.scale(c.width / DW, c.height / DH);
  const rnd = mulberry32(101 + v * 13);
  // Reference spots for features (left and right half of the span between the edge ribs).
  const bayA = { x: 8, w: 72 };
  const bayB = { x: 96, w: 72 };
  // Staggered bulkhead plating between the edge ribs (x 9..167): rows of plates, seams per variant.
  const rows = (
    [
      [
        [8, 40, [9, 70, 128, 167]],
        [40, 98, [9, 52, 112, 167]],
        [98, 128, [9, 88, 167]],
      ],
      [
        [8, 56, [9, 96, 167]],
        [56, 98, [9, 40, 120, 167]],
        [98, 128, [9, 64, 136, 167]],
      ],
      [
        [8, 30, [9, 56, 108, 167]],
        [30, 98, [9, 80, 167]],
        [98, 128, [9, 46, 120, 167]],
      ],
    ] as [number, number, number[]][][]
  )[v] as [number, number, number[]][];
  for (const [y0, y1, xs] of rows)
    for (let k = 0; k + 1 < xs.length; k++) {
      const x0 = xs[k] as number;
      const x1 = xs[k + 1] as number;
      plate(g, x0, y0, x1 - x0, y1 - y0, (rnd() - 0.6) * 0.1);
    }
  // Features inside the bays.
  if (v === 0) {
    // A sealed pressure hatch (dogged shut) with a hazard frame and a wheel.
    const hx = bayB.x + 36;
    const hy = 74;
    g.fillStyle = 'rgb(30,34,40)';
    roundRect(g, hx - 22, hy - 26, 44, 52, 9);
    g.fill();
    g.fillStyle = 'rgb(62,70,80)';
    roundRect(g, hx - 18, hy - 22, 36, 44, 7);
    g.fill();
    g.strokeStyle = 'rgba(185,143,44,0.55)';
    g.lineWidth = 2;
    g.setLineDash([4, 4]);
    roundRect(g, hx - 21, hy - 25, 42, 50, 8.5);
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = 'rgb(118,128,138)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(hx, hy, 8, 0, Math.PI * 2);
    g.stroke();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      g.beginPath();
      g.moveTo(hx - Math.cos(a) * 8, hy - Math.sin(a) * 8);
      g.lineTo(hx + Math.cos(a) * 8, hy + Math.sin(a) * 8);
      g.stroke();
    }
    frost(g, hx + 4, hy - 16, 26, 16, 5);
    frost(g, bayA.x + 14, 20, 20, 12, 6);
  } else if (v === 1) {
    // A vent grille and a junction box with a hanging, cut cable.
    const gx = bayA.x + 12;
    g.fillStyle = 'rgb(22,25,30)';
    g.fillRect(gx, 52, 48, 32);
    for (let k = 0; k < 7; k++) {
      g.fillStyle = 'rgb(70,79,90)';
      g.fillRect(gx + 2, 55 + k * 4.2, 44, 1.6);
    }
    g.fillStyle = 'rgb(40,46,54)';
    g.fillRect(bayB.x + 40, 26, 22, 18);
    g.fillStyle = 'rgba(160,175,190,0.25)';
    g.fillRect(bayB.x + 40, 26, 22, 1);
    g.strokeStyle = 'rgb(14,16,19)';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(bayB.x + 50, 44);
    g.bezierCurveTo(bayB.x + 46, 66, bayB.x + 58, 74, bayB.x + 52, 92);
    g.stroke();
    g.strokeStyle = 'rgb(125,76,48)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(bayB.x + 55, 44);
    g.bezierCurveTo(bayB.x + 60, 60, bayB.x + 50, 70, bayB.x + 58, 84);
    g.stroke();
    frost(g, bayA.x + 50, 112, 30, 12, 7);
    frost(g, bayB.x + 20, 90, 18, 14, 8);
  } else {
    // A buckled, scorched plate (battle damage) and a pressure gauge panel.
    const bx = bayB.x + 34;
    const by = 50;
    const scorch = g.createRadialGradient(bx, by, 0, bx, by, 34);
    scorch.addColorStop(0, 'rgba(6,6,8,0.75)');
    scorch.addColorStop(0.5, 'rgba(20,16,14,0.35)');
    scorch.addColorStop(1, 'rgba(20,16,14,0)');
    g.fillStyle = scorch;
    g.fillRect(bx - 36, by - 36, 72, 72);
    g.fillStyle = 'rgb(10,11,14)';
    g.beginPath();
    g.moveTo(bx - 12, by - 6);
    g.lineTo(bx - 2, by - 14);
    g.lineTo(bx + 10, by - 4);
    g.lineTo(bx + 6, by + 9);
    g.lineTo(bx - 8, by + 7);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(170,140,110,0.45)';
    g.lineWidth = 0.9;
    g.stroke();
    g.fillStyle = 'rgb(34,38,44)';
    g.fillRect(bayA.x + 14, 40, 26, 34);
    // One dim gauge over a row of breaker switches.
    g.fillStyle = 'rgb(120,126,122)';
    g.beginPath();
    g.arc(bayA.x + 27, 49, 4.2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgb(160,60,50)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(bayA.x + 27, 49);
    g.lineTo(bayA.x + 30, 47);
    g.stroke();
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgb(20,22,26)';
      g.fillRect(bayA.x + 17 + k * 5.5, 59, 3.4, 9);
      g.fillStyle = 'rgb(92,100,110)';
      g.fillRect(bayA.x + 17 + k * 5.5, k % 2 ? 59 : 64, 3.4, 4);
    }
    frost(g, bayA.x + 52, 30, 22, 14, 9);
    frost(g, bayB.x + 60, 112, 20, 10, 10);
  }
  // Conduit shared by every variant (crosses the cell edges), then the frames over the plates.
  pipe(g, 104, 3.2, DW, [92, 100, 104], [8, 52, 96, 140]);
  pipe(g, 113, 2.2, DW, [112, 74, 52], [30, 118]);
  stringer(g, 0, 6, DW);
  stringer(g, DH - 6, DH, DW);
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(0, 6, DW, 2);
  rib(g, 0, DH);
  rib(g, DW, DH);
  // Emergency strip lighting: red, one amber in a variant; placed inside a bay so edges stay clean.
  type Lamp = [number, number, number, readonly [number, number, number]];
  const lamps = (
    [
      [
        [44, 14, 26, [200, 48, 40]],
        [132, 120, 18, [200, 48, 40]],
      ],
      [
        [132, 14, 26, [200, 48, 40]],
        [36, 92, 14, [214, 140, 44]],
      ],
      [
        [44, 120, 22, [200, 48, 40]],
        [140, 14, 18, [214, 140, 44]],
      ],
    ] as Lamp[][]
  )[v] as Lamp[];
  for (const [lx, ly, len, col] of lamps) emergencyLamp(g, lx, ly, len, col, 0.9 * tone);
  // Floating debris: a few shards in the bays, away from the edges.
  for (let i = 0; i < 3; i++)
    shard(g, 22 + rnd() * 132, 24 + rnd() * 70, 2.5 + rnd() * 3.5, rnd() * Math.PI);
  // Darken the whole cell a little towards its corners (sealed decks read dark).
  const dim = g.createRadialGradient(DW / 2, DH / 2, 20, DW / 2, DH / 2, 110);
  dim.addColorStop(0, 'rgba(4,6,10,0)');
  dim.addColorStop(1, 'rgba(4,6,10,0.32)');
  g.fillStyle = dim;
  g.fillRect(0, 0, DW, DH);
  g.restore();
  return c;
}

function roundRect(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/** Plain dark grimy steel (periodic), e.g. behind the deck floors. */
export function paintSteel(w: number, h: number, seed = 0, tone = 0.7): HTMLCanvasElement {
  const [c, g] = makeCanvas(w, h);
  grime(g, c.width, c.height, seed, STEEL, tone);
  return c;
}

export interface EdenView {
  /** Output size in pixels. */
  w: number;
  h: number;
  /** The planet's centre and radius in output pixels (usually far below the frame: only the limb shows). */
  cx: number;
  cy: number;
  r: number;
  /** Pixels per painted planet pixel (the planet is soft, so it is painted small and scaled up). */
  coarse?: number;
  /** Star density multiplier. */
  stars?: number;
  seed?: number;
}

/**
 * Eden from orbit: black space with faint stars and the planet's limb. The planet is a lit sphere with
 * oceans, olive and sage land, grey ash scars and clouds, a thin blue atmosphere at the limb and the
 * night side falling off to the left. Restrained colours (the bible's palette rules).
 */
export function paintEden(o: EdenView): HTMLCanvasElement {
  const [c, g] = makeCanvas(o.w, o.h);
  const W = c.width;
  const H = c.height;
  const space = g.createLinearGradient(0, 0, 0, H);
  space.addColorStop(0, '#05070b');
  space.addColorStop(1, '#0b1018');
  g.fillStyle = space;
  g.fillRect(0, 0, W, H);
  const rnd = mulberry32(o.seed ?? 17);
  const starN = Math.round(((W * H) / 900) * (o.stars ?? 1));
  for (let i = 0; i < starN; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const b = rnd();
    const a = 0.25 + b * b * 0.7;
    const tint = rnd() < 0.2 ? '255,226,200' : rnd() < 0.3 ? '200,216,255' : '235,238,245';
    g.fillStyle = `rgba(${tint},${a})`;
    const s = b > 0.94 ? 1.6 : 1;
    g.fillRect(x, y, s * (W / 1000 + 0.6), s * (W / 1000 + 0.6));
  }
  // The planet, painted at a coarse resolution.
  const k = Math.max(1, o.coarse ?? 2);
  const pw = Math.ceil(W / k);
  const ph = Math.ceil(H / k);
  const [pc, pg] = makeCanvas(pw, ph);
  const img = pg.createImageData(pw, ph);
  const R = o.r / k;
  const cx = o.cx / k;
  const cy = o.cy / k;
  // Light from the upper right and a little in front.
  const L = norm3(0.55, -0.5, 0.67);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const rr = Math.sqrt(dx * dx + dy * dy);
      const i = (y * pw + x) * 4;
      // Atmosphere halo just outside the limb.
      if (rr > R) {
        const t = (rr - R) / (R * 0.012 + 3);
        if (t < 1) {
          const a = (1 - t) ** 2 * 0.65;
          img.data[i] = 120;
          img.data[i + 1] = 170;
          img.data[i + 2] = 220;
          img.data[i + 3] = a * 255;
        }
        continue;
      }
      const nx = dx / R;
      const ny = dy / R;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      // Surface coordinates for the noise, with the sphere's pole facing the viewer so the visible upper
      // cap has no singularity (longitude along the limb, latitude in from it).
      const lon = Math.atan2(nx, -ny);
      const lat = Math.asin(Math.min(1, nz));
      const su = lon * 14 + 10;
      const sv = lat * 14 + 10;
      const land = fbm(su, sv, 5, 4096, 61);
      const ash = fbm(su * 2.2, sv * 2.2, 3, 4096, 83);
      const cloud = fbm(
        su * 1.5 + 4 + fbm(su * 0.7, sv * 0.7, 2, 4096, 5) * 3,
        sv * 1.9,
        5,
        4096,
        97,
      );
      let r: number;
      let gg: number;
      let b: number;
      if (land < 0.43) {
        // Oceans: deep teal-blue, a little lighter on the shelves.
        const s = Math.max(0, (land - 0.37) / 0.06);
        r = 22 + s * 18;
        gg = 42 + s * 22;
        b = 52 + s * 14;
      } else {
        // Land: olive and sage, darker forests, grey ash scars.
        const f = fbm(su * 4, sv * 4, 3, 4096, 71);
        r = 84 + (f - 0.5) * 44;
        gg = 92 + (f - 0.5) * 36;
        b = 62 + (f - 0.5) * 18;
        if (land > 0.62) {
          r *= 0.82;
          gg *= 0.86;
          b *= 0.86;
        }
        if (ash > 0.64) {
          const t = Math.min(1, (ash - 0.64) / 0.06);
          r = r * (1 - t) + 108 * t;
          gg = gg * (1 - t) + 106 * t;
          b = b * (1 - t) + 102 * t;
        }
      }
      const cl = Math.max(0, Math.min(1, (cloud - 0.56) / 0.12)) * 0.7;
      r = r * (1 - cl) + 196 * cl;
      gg = gg * (1 - cl) + 202 * cl;
      b = b * (1 - cl) + 208 * cl;
      // Lighting: lambert with a soft terminator; the rim picks up atmosphere blue.
      const lam = nx * L[0] + ny * L[1] + nz * L[2];
      const day = Math.max(0, Math.min(1, (lam + 0.12) / 0.5));
      const light = 0.05 + 0.8 * day * (0.55 + 0.45 * Math.max(0, lam));
      const rim = Math.pow(1 - nz, 3);
      r = r * light + 50 * rim * day;
      gg = gg * light + 84 * rim * day;
      b = b * light + 130 * rim * day;
      img.data[i] = Math.min(255, r);
      img.data[i + 1] = Math.min(255, gg);
      img.data[i + 2] = Math.min(255, b);
      img.data[i + 3] = 255;
    }
  }
  pg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(pc, 0, 0, pw * k, ph * k);
  return c;
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

/** Draw `src` (any size) into `dst` scaled by `k`, e.g. a 3D layer over a painted background. */
export function layer(dst: HTMLCanvasElement, src: HTMLCanvasElement, x = 0, y = 0): void {
  const g = dst.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(src, x, y);
}
