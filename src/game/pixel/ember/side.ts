/**
 * P7: the UTSC Ember in the Dark, side-on (bow to the right), as pixel art at any length (bible: Pixel art
 * direction, The Ember). One description in "master" units (the hull 448 units from the stern face to the upper
 * jaw's tip) is painted straight at the asked size, with detail that steps down as the ship gets smaller, so the hero
 * view (~440 px), the title (~120 to 300 px), the plot strip (96 px) and the war table's 24 px model all come from it:
 *   prow     a flat-bottomed wedge split into two armoured jaws (the tongs), the Dawnbreaker's muzzle recessed between them;
 *   midships three dorsal armour terraces stepping up toward the tower, the flank Kindling gallery (eight cradles,
 *            hazard-banded doors) and under it the cryo keel, an armoured strongbox with rows of amber lights;
 *   tower    four decks, each narrower and set back so the stack leans aft, a band of bridge windows, masts and a dish,
 *            the shuttle clamp and the hull ring's windows at its foot;
 *   aft      an engine block taller than the hull, four drive bells (two show side-on) and two outriggers, ribbed
 *            radiators and gill fins, a short blue-white plume.
 * Finish: gunmetal plate (the ROCK ramp: cool neutral grey) with seams and worn edges, oxide-primer panels, hazard
 * orange on the cradles and clamp, white stencils (CV-77, EMBER IN THE DARK) and the Undying Flame on the tower. Light
 * from the upper left, a 1 px outline, no gradients. DOM-free and deterministic.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  EMBER,
  GREEN,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  STAR,
  TRANSPARENT,
  WARM,
  type Ramp,
} from '../palette';
import { hash } from '../tiles';
import { undyingFlame, stencil, stencilWidth, tn } from './marks';

/** Gunmetal plate: the cool neutral grey ramp, darkest first. */
export const PLATE: Ramp = ROCK;

/** The master extents (units): stern plume to bow tip, mast tops to the outriggers. */
const XMIN = -60;
const XMAX = 452;
const YMIN = -104;
const YMAX = 66;
/** Hull length in master units (stern face to the upper jaw's tip). */
export const EMBER_MASTER_LEN = 448;

export interface EmberSideOpt {
  /** The Dawnbreaker's charge, 0 (dark) to 1 (glowing). Default 0.6. */
  charge?: number;
  /** Cradles with a Kindling still docked (seen tail-on), counted from the bow. Default 0 (the wing is gone). */
  docked?: number;
  /** The drive plume (default true). */
  plume?: boolean;
  /** Plume length factor (default 1). */
  burn?: number;
  /** A warm planet-lit rim along the undersides (the title's dusk). */
  underlight?: boolean;
}

export interface EmberSide {
  buf: PixelBuffer;
  /** Pixel of the upper jaw's tip (the bow) and of the hull's centre line at the stern face. */
  bow: { x: number; y: number };
  stern: { x: number; y: number };
  /** Units to px. */
  scale: number;
}

type Pt = readonly [number, number];

/** Zones of the painted ship, for the finishing passes. */
const Z_PLATE = 1;
const Z_RECESS = 2;
const Z_GLOW = 3;

/**
 * The Ember side-on, `len` px from the stern face to the bow tip (24 to ~480). The buffer has room for the masts, the
 * outriggers and the plume; `bow` and `stern` locate the hull in it.
 */
export function emberSide(len: number, o: EmberSideOpt = {}): EmberSide {
  const s = len / EMBER_MASTER_LEN;
  const PAD = 2;
  const W = Math.ceil((XMAX - XMIN) * s) + PAD * 2;
  const H = Math.ceil((YMAX - YMIN) * s) + PAD * 2;
  const b = new PixelBuffer(W, H);
  const zone = new Uint8Array(W * H);
  const fx = (x: number): number => (x - XMIN) * s + PAD;
  const fy = (y: number): number => (y - YMIN) * s + PAD;
  const X = (x: number): number => Math.round(fx(x));
  const Y = (y: number): number => Math.round(fy(y));
  const mx = (px: number): number => (px + 0.5 - PAD) / s + XMIN;
  const my = (py: number): number => (py + 0.5 - PAD) / s + YMIN;
  const big = s >= 0.7;
  const mid = s >= 0.38;
  const tiny = s < 0.2;
  const G = (t: number): number => tn(PLATE, t);

  const put = (x: number, y: number, c: number, z: number): void => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    b.px[y * W + x] = c;
    zone[y * W + x] = z;
  };
  /** Fill a master-space polygon, colouring each pixel by its master position. */
  const poly = (pts: readonly Pt[], col: (x: number, y: number) => number, z = Z_PLATE): void => {
    const ys = pts.map((p) => fy(p[1]));
    const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)));
    for (let py = y0; py <= y1; py++) {
      const yc = py + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i] as Pt;
        const d = pts[(i + 1) % pts.length] as Pt;
        const ay = fy(a[1]);
        const dy = fy(d[1]);
        if (ay <= yc !== dy <= yc)
          xs.push(fx(a[0]) + ((yc - ay) / (dy - ay)) * (fx(d[0]) - fx(a[0])));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (
          let px = Math.ceil((xs[k] as number) - 0.5);
          px <= Math.floor((xs[k + 1] as number) - 0.5);
          px++
        ) {
          const c = col(mx(px), my(py));
          if (c !== TRANSPARENT) put(px, py, c, z);
        }
    }
  };
  /** A master-space rectangle [x0, x1) x [y0, y1), at least 1 px each way. */
  const rect = (x0: number, y0: number, x1: number, y1: number, c: number, z = Z_PLATE): void => {
    const a = X(x0);
    const t = Y(y0);
    const w = Math.max(1, X(x1) - a);
    const h = Math.max(1, Y(y1) - t);
    for (let j = t; j < t + h; j++) for (let i = a; i < a + w; i++) put(i, j, c, z);
  };
  const hl = (x0: number, x1: number, y: number, c: number, z = Z_PLATE): void => {
    const yy = Y(y);
    for (let i = X(x0); i <= X(x1); i++) put(i, yy, c, z);
  };
  const vl = (x: number, y0: number, y1: number, c: number, z = Z_PLATE): void => {
    const xx = X(x);
    for (let j = Y(y0); j <= Y(y1); j++) put(xx, j, c, z);
  };
  /** Only over plate already painted (seams, panels, stencils stay on the hull). */
  const onPlate = (px: number, py: number, c: number): void => {
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    if (zone[py * W + px] === Z_PLATE) b.px[py * W + px] = c;
  };
  const tonePlate = (px: number, py: number, d: number): void => {
    if (px < 0 || py < 0 || px >= W || py >= H || zone[py * W + px] !== Z_PLATE) return;
    const c = b.px[py * W + px] as number;
    const t = PLATE.indexOf(c);
    if (t >= 0) b.px[py * W + px] = G(t + d);
  };

  // --- geometry (master units) ------------------------------------------------------------------------------------
  /** The dorsal line: three terraces stepping down toward the bow, then the prow's slope. */
  const dorsal = (x: number): number => {
    if (x < 206) return -44;
    if (x < 214) return -44 + (x - 206);
    if (x < 276) return -36;
    if (x < 284) return -36 + (x - 276);
    if (x < 340) return -28;
    return -28 + ((x - 340) / 108) * 10;
  };
  const HULL_BOT = 16;
  /** The armour belt along the flank. */
  const BELT = -20;
  /** A slab's band shading: a lit chamfer on top, the flank, a shaded chamfer under. */
  const band = (top: number, bot: number, y: number, flank = 3): number => {
    const k = (y - top) / Math.max(1, bot - top);
    if (y - top < 4) return G(4);
    if (bot - y < 6 || k > 0.86) return G(flank - 1);
    return G(flank);
  };

  // --- aft: outriggers, the engine block, its fins and bells ---------------------------------------------------
  const outriggers: [number, number][] = [
    [-72, -60],
    [52, 64],
  ];
  for (const [y0, y1] of outriggers) {
    poly(
      [
        [-2, y0 + 1],
        [2, y0],
        [22, y0],
        [26, y0 + 3],
        [26, y1 - 3],
        [22, y1],
        [-2, y1],
      ],
      (_x, y) => band(y0, y1, y, 2),
    );
    const yc = (y0 + y1) / 2;
    poly(
      [
        [-2, yc - 4],
        [-10, yc - 6],
        [-10, yc + 6],
        [-2, yc + 4],
      ],
      (_x, y) => (y < yc - 2 ? G(2) : G(1)),
    );
  }
  // gill fins over and under the block, leaning aft
  for (let i = 0; i < 4; i++) {
    const x0 = 24 + i * 13;
    poly(
      [
        [x0, -61],
        [x0 + 8, -61],
        [x0 + 4, -69],
        [x0 - 3, -69],
      ],
      (x) => (x < x0 + 1 ? G(4) : G(3)),
    );
    poly(
      [
        [x0, 47],
        [x0 + 8, 47],
        [x0 + 4, 55],
        [x0 - 3, 55],
      ],
      () => G(1),
    );
  }
  const EB: Pt[] = [
    [2, -54],
    [10, -62],
    [66, -62],
    [80, -52],
    [80, 38],
    [66, 48],
    [10, 48],
    [2, 40],
  ];
  poly(EB, (_x, y) => (y > 30 ? G(2) : band(-62, 48, y)));
  // the drive bells: the near pair of the square of four
  const BELLS: readonly number[] = [-30, 16];
  for (const yc of BELLS)
    poly(
      [
        [3, yc - 10],
        [-12, yc - 14],
        [-12, yc + 14],
        [3, yc + 10],
      ],
      (_x, y) => (y < yc - 8 ? G(3) : y > yc + 6 ? G(1) : G(2)),
    );

  // --- the hull, neck to prow, with the prow split ----------------------------------------------------------------
  const HULLP: Pt[] = [
    [76, -44],
    [206, -44],
    [214, -36],
    [276, -36],
    [284, -28],
    [340, -28],
    [446, -18],
    [452, -12],
    [450, -4],
    [394, -4],
    [394, 5],
    [442, 5],
    [444, 10],
    [438, 16],
    [76, 16],
  ];
  poly(HULLP, (x, y) => {
    if (x > 394 && y > -4) return band(5, HULL_BOT, y, 2); // the lower jaw
    if (y > BELT) return y > HULL_BOT - 5 ? G(1) : y < BELT + 4 ? G(3) : G(2);
    return band(dorsal(x), BELT, y);
  });
  // the cryo keel: a deep armoured strongbox under the hull
  poly(
    [
      [120, 16],
      [312, 16],
      [312, 32],
      [302, 42],
      [130, 42],
      [120, 32],
    ],
    (_x, y) => (y < 19 ? G(1) : y > 35 ? G(1) : G(2)),
  );

  // --- the command tower: four decks, each set back so the stack leans aft ---------------------------------------
  const decks: Pt[][] = [
    [
      [112, -44],
      [108, -55],
      [200, -55],
      [208, -44],
    ],
    [
      [108, -55],
      [105, -64],
      [186, -64],
      [194, -55],
    ],
    [
      [105, -64],
      [102, -72],
      [174, -72],
      [180, -64],
    ],
    [
      [102, -72],
      [98, -85],
      [156, -85],
      [167, -77],
      [168, -72],
    ],
  ];
  decks.forEach((d) => {
    const top = (d[1] as Pt)[1];
    const bot = (d[0] as Pt)[1];
    const front = (y: number): number => {
      // x of the deck's forward face at master y
      const a = d[d.length - 1] as Pt;
      const c = d[d.length - 2] as Pt;
      const k = (y - a[1]) / (c[1] - a[1] || 1);
      return a[0] + (c[0] - a[0]) * Math.max(0, Math.min(1, k));
    };
    poly(d, (x, y) => {
      if (front(y) - x < 4) return G(2); // the forward faces turn away from the light
      if (y - top < 2.5) return G(4);
      if (bot - y < 2) return G(2);
      return G(3);
    });
  });
  // the crown: masts and a dish
  if (!tiny) {
    vl(116, -102, -85, G(4));
    if (big) hl(112, 120, -98, G(3));
    vl(134, -96, -85, G(3));
    vl(148, -91, -85, G(4));
    poly(
      [
        [118, -92],
        [130, -89],
        [128, -87],
        [121, -87],
      ],
      () => G(4),
    );
    vl(124, -87, -85, G(2));
  }

  // --- dorsal point-defence turrets and the shuttle clamp ----------------------------------------------------------
  const turrets = mid ? [232, 258, 300, 324] : [244, 312];
  for (const tx of turrets) {
    const top = dorsal(tx);
    rect(tx - 6, top - 3, tx + 6, top, G(2));
    rect(tx - 5, top - 7, tx + 4, top - 3, G(3));
    rect(tx + 4, top - 6, tx + 14, top - 5, G(4));
  }
  // the shuttle's docking clamp at the tower's aft foot
  rect(82, -50, 104, -44, G(2));
  rect(86, -54, 98, -50, G(3));

  // --- finishing the plate ---------------------------------------------------------------------------------------
  // rim light: top edges catch the light, aft-facing (left) edges a tone up, undersides a tone down
  const snapshot = b.px.slice();
  const filled = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < W && y < H && snapshot[y * W + x] !== TRANSPARENT;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (zone[y * W + x] !== Z_PLATE) continue;
      if (!filled(x, y - 1)) {
        const t = PLATE.indexOf(snapshot[y * W + x] as number);
        b.px[y * W + x] = G(t >= 2 ? 5 : t + 1);
      } else if (!filled(x - 1, y)) tonePlate(x, y, 1);
      else if (!filled(x, y + 1)) tonePlate(x, y, -1);
    }

  // the armour belt: a raised strake with a lit top and a shadow under it
  if (!tiny) {
    hl(76, 392, BELT - 1, G(5));
    hl(76, 392, BELT, G(4));
    if (mid) hl(76, 392, BELT + 2, G(1));
  }
  if (mid) {
    // plate seams: irregular vertical joints; every few panels a tone lighter or darker, a few in oxide primer
    let x = 82;
    let k = 0;
    while (x < 392) {
      const w = 16 + Math.floor(hash(k, 3, 41) * 18);
      const tag = hash(k, 5, 41);
      const upper = hash(k, 7, 41) < 0.6;
      const yA = upper ? dorsal(x + w / 2) + 4 : BELT + 3;
      const yB = upper ? BELT - 1 : HULL_BOT - 6;
      for (let py = Y(dorsal(x) + 4); py < Y(BELT - 1); py++) onPlate(X(x), py, G(2));
      for (let py = Y(BELT + 3); py < Y(HULL_BOT - 2); py++) onPlate(X(x), py, G(2));
      if (tag < 0.16 || tag > 0.92)
        for (let px = X(x) + 1; px < X(x + w); px++)
          for (let py = Y(yA); py < Y(yB); py++) tonePlate(px, py, tag < 0.16 ? -1 : 1);
      else if (big && tag > 0.85 && x < 196 && !upper)
        for (let px = X(x) + 1; px < X(x + w); px++)
          for (let py = Y(yA); py < Y(yB); py++)
            onPlate(px, py, py === Y(yB) - 1 ? tn(RUST, 2) : tn(RUST, 3));
      x += w;
      k++;
    }
    // a horizontal plate joint on the upper flank
    for (let px = X(80); px < X(392); px++) {
      const m = mx(px);
      if (dorsal(m) < -40 || m > 214) onPlate(px, Y(Math.max(dorsal(m) + 10, -32)), G(2));
    }
    // missile hatches along the terraces' edges
    for (let hx = 222; hx < 380; hx += 7) {
      if (hx > 212 && hx < 296 && big) continue;
      const top = dorsal(hx) + 5;
      rect(hx, top, hx + 4, top + 2, G(1));
      if (big) hl(hx, hx + 3, top + 2, G(4));
    }
    // vent slots on the upper flank forward of the tower
    for (const [vx, vy, vw] of [
      [314, -25, 22],
      [120, -36, 60],
    ] as const) {
      for (let r = 0; r < (big ? 2 : 1); r++) {
        hl(vx, vx + vw, vy + r * 3, G(1));
        if (big) hl(vx, vx + vw, vy + r * 3 + 1, G(4));
      }
    }
    // the engine block's radiator ribs and its belt
    for (let rx = 16; rx < 56; rx += 4) {
      vl(rx, -52, -12, G(1));
      vl(rx + 1, -52, -12, G(4));
      vl(rx, -4, 36, G(1));
      vl(rx + 1, -4, 36, G(4));
    }
    hl(6, 78, -9, G(1));
    hl(6, 78, -7, G(4));
    if (big) {
      // oxide primer on the block where the yard never finished the paint
      rect(60, -48, 74, -26, tn(RUST, 3));
      hl(60, 73, -27, tn(RUST, 2));
      vl(60, -48, -27, tn(RUST, 4));
      rect(62, 10, 76, 28, tn(RUST, 2));
      vl(62, 10, 27, tn(RUST, 3));
    }
    // keel ribs
    for (let kx = 142; kx < 304; kx += 22) vl(kx, 19, 39, G(1));
  }

  // --- the hull ring under the tower: a darker band of paired windows (the colony's top deck) ------------------
  if (!tiny) {
    rect(86, -15, 196, -6, G(1), Z_RECESS);
    hl(86, 196, -6, G(4));
    for (let wx = 90; wx < 192; wx += mid ? 7 : 12) {
      const h = hash(wx, 21, 3);
      const c = h < 0.25 ? tn(HULL, 1) : h < 0.85 ? tn(LAMP, 1) : tn(LAMP, 2);
      rect(wx, -12, wx + (mid ? 4 : 3), -9, c, Z_GLOW);
    }
  }

  // --- the recessed Kindling gallery ---------------------------------------------------------------------------
  const GX0 = 200;
  const GX1 = 354;
  const gTop = -15;
  const gBot = 8;
  rect(GX0, gTop, GX1, gBot, G(1), Z_RECESS);
  hl(GX0, GX1, gBot, G(4)); // the sill catches the light
  const docked = o.docked ?? 0;
  for (let i = 0; i < 8; i++) {
    const bx = GX0 + 4 + i * 19;
    // the opening
    rect(bx, gTop + 3, bx + 15, gBot - 1, tn(HULL, 0), Z_RECESS);
    if (mid) {
      // the empty cradle: a rail and two claws, a dim lamp at the back
      hl(bx + 2, bx + 12, gBot - 3, tn(HULL, 3), Z_RECESS);
      vl(bx + 3, gBot - 6, gBot - 3, tn(HULL, 3), Z_RECESS);
      vl(bx + 11, gBot - 6, gBot - 3, tn(HULL, 3), Z_RECESS);
      if (hash(i, 2, 9) < 0.6) rect(bx + 6, gTop + 5, bx + 9, gTop + 6, tn(LAMP, 0), Z_GLOW);
    }
    if (docked > i) {
      // a Kindling tail-on: a blunt grey wedge, twin engine glows
      rect(bx + 3, gTop + 7, bx + 12, gBot - 3, G(3), Z_PLATE);
      hl(bx + 3, bx + 11, gTop + 7, G(5));
      rect(bx + 4, gBot - 6, bx + 6, gBot - 5, tn(ACCENT, 4), Z_GLOW);
      rect(bx + 9, gBot - 6, bx + 11, gBot - 5, tn(ACCENT, 4), Z_GLOW);
    }
    // hazard-banded door lintel and jambs
    for (let px = X(bx); px < X(bx + 15); px++)
      for (let py = Y(gTop); py < Y(gTop + 3); py++)
        put(px, py, ((px + py) >> 1) % 2 ? tn(ORANGE, 3) : tn(HULL, 0), Z_RECESS);
    if (mid) {
      vl(bx, gTop + 3, gBot - 1, tn(ORANGE, 2), Z_RECESS);
      vl(bx + 15, gTop + 3, gBot - 1, tn(ORANGE, 1), Z_RECESS);
    }
  }

  // --- the split prow: the gap between the jaws and the Dawnbreaker's muzzle ----------------------------------------------
  const charge = Math.max(0, Math.min(1, o.charge ?? 0.6));
  rect(394, -4, 412, 5, tn(HULL, 1), Z_RECESS);
  for (let gx = 398; gx < 412; gx += 4) vl(gx, -4, 4, tn(HULL, 2), Z_RECESS);
  const glow = charge > 0.66 ? 4 : charge > 0.33 ? 3 : charge > 0 ? 2 : 0;
  if (glow) {
    rect(394, -3, 397, 4, tn(EMBER, glow), Z_GLOW);
    vl(394, -2, 3, tn(EMBER, Math.min(4, glow + 1)), Z_GLOW);
    if (charge > 0.5) for (let gx = 398; gx < 412; gx += 4) vl(gx, -3, 3, tn(EMBER, 2), Z_GLOW);
  } else rect(394, -3, 397, 4, tn(HULL, 0), Z_RECESS);
  hl(412, 449, -5, G(1));
  hl(412, 442, 5, G(4));
  if (mid) {
    // the spine of the Dawnbreaker's housing running aft from the throat
    hl(356, 393, -4, G(1));
    hl(356, 393, -3, G(4));
  }

  // --- windows, lights and stencils ------------------------------------------------------------------------------
  for (let px = X(110); px <= X(164); px++) {
    const m = mx(px);
    const wy = m > 157 ? -81 + (m - 157) * 0.75 : -81;
    const py = Y(wy);
    if (mid && (px - X(110)) % 5 === 4) continue;
    put(px, py, tn(LAMP, 2), Z_GLOW);
    if (big) put(px, py + 1, tn(LAMP, 1), Z_GLOW);
  }
  const ports = (x0: number, x1: number, y: number, step: number, seed: number): void => {
    for (let wx = x0; wx < x1; wx += step) {
      const h = hash(Math.round(wx), seed, 13);
      if (h < 0.3) continue;
      rect(wx, y, wx + (big ? 2 : 1), y + 1, h < 0.85 ? tn(LAMP, 1) : tn(LAMP, 2), Z_GLOW);
    }
  };
  if (!tiny) {
    ports(114, 198, -50, mid ? 4 : 8, 1);
    if (mid) ports(150, 182, -60, 5, 2);
    if (mid) ports(130, 172, -68, 6, 3);
    ports(84, 200, -40, mid ? 5 : 10, 4);
  }
  // the keel's sleepers: rows of tiny amber lights
  const rows: readonly (readonly [number, number])[] = mid
    ? [
        [24, 5],
        [30, 6],
      ]
    : [[28, 5]];
  for (const [ky, seed] of rows)
    for (let kx = 130; kx < 302; kx += mid ? 4 : 6) {
      const h = hash(kx, seed, 17);
      if (h < 0.3) continue;
      if (zone[Y(ky) * W + X(kx)] !== Z_PLATE) continue;
      put(X(kx), Y(ky), h > 0.9 ? tn(AMBER, 2) : tn(AMBER, 1), Z_GLOW);
    }
  // navigation lights: green to starboard at the bow, red on the mast, amber at the stern
  put(X(448), Y(-16), tn(GREEN, 4), Z_GLOW);
  if (!tiny) put(X(116), Y(-102), tn(ALERT, 2), Z_GLOW);
  put(X(4), Y(-53), tn(AMBER, 2), Z_GLOW);

  if (mid) {
    // CV-77 large on the bow
    const k = Math.max(1, Math.round(s * 2));
    stencil(
      b,
      'CV-77',
      X(394) - stencilWidth('CV-77', k) - Math.max(1, Math.round(s * 2)),
      Y(-15),
      tn(IVORY, 5),
      k,
    );
    // the Undying Flame on the tower
    undyingFlame(b, X(112), Y(big ? -71 : -68), big ? 15 : 9, { backing: G(1) });
    if (big) {
      stencil(b, 'CV-77', X(138), Y(-62), tn(IVORY, 4));
      const name = 'EMBER IN THE DARK';
      stencil(b, name, X(222), Y(-30), tn(IVORY, 4));
      for (const [fxm, lab] of [
        [150, '12'],
        [216, '14'],
        [282, '16'],
      ] as const)
        stencil(b, lab, X(fxm) + 2, Y(33), G(4));
      for (let px = X(86); px < X(98); px++)
        put(px, Y(-51), (px >> 1) % 2 ? tn(ORANGE, 3) : OUTLINE, Z_PLATE);
    }
  } else if (!tiny) undyingFlame(b, X(112), Y(-70), 7);

  // worn edges: chips in the lit rims
  if (big)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (b.px[y * W + x] === G(5) && hash(x, y, 77) < 0.12) b.px[y * W + x] = G(3);

  if (o.underlight) {
    // the dusk below catches the undersides: plate whose next pixel down is open sky turns warm
    const snap = b.px.slice();
    for (let y = 0; y < H - 1; y++)
      for (let x = 0; x < W; x++)
        if (zone[y * W + x] === Z_PLATE && snap[(y + 1) * W + x] === TRANSPARENT)
          b.px[y * W + x] = tn(WARM, 3);
  }

  outline(b, OUTLINE);

  // --- the drive plume: short and blue-white, drawn over the outline (it is light) -------------------------------
  if (o.plume ?? true) {
    const burn = o.burn ?? 1;
    const plume = (yc: number, mouth: number, length: number): void => {
      const L = Math.max(2, length * burn);
      for (let px = X(-12) - 1; px >= X(-12 - L); px--) {
        const k = (X(-12) - px) / Math.max(1, L * s);
        const half = mouth * (1 - k * 0.8);
        for (let py = Y(yc - half); py <= Y(yc + half); py++) {
          const d = Math.abs(my(py) - yc) / Math.max(0.5, half);
          let c: number;
          if (k < 0.35 && d < 0.45) c = tn(IVORY, 5);
          else if (k < 0.6 && d < 0.75) c = tn(STAR, 2);
          else if (d < 0.9 && k < 0.85) c = tn(STAR, 1);
          else c = tn(ACCENT, 4);
          b.set(px, py, c);
        }
      }
      vl(-12, yc - mouth + 1, yc + mouth - 1, tn(STAR, 2), Z_GLOW);
    };
    for (const yc of BELLS) plume(yc, 12, 28);
    for (const [y0, y1] of outriggers) plume((y0 + y1) / 2, 5, 14);
  }

  return {
    buf: b,
    bow: { x: X(450), y: Y(-8) },
    stern: { x: X(0), y: Y(-7) },
    scale: s,
  };
}
