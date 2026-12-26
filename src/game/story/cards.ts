/**
 * Act I's chapter title cards (./art: CHAPTER_CARD), painted in Canvas 2D: wide-open skies over Ashfall
 * Canyon's layered rust rock, the UTSC in cold blue-grey with warm lamps, the Aegis in pearl-violet with teal
 * light (and one red eye where it watches). Every card leaves its bottom TITLE_BAND dark for the UI's text.
 *
 *  0  The Last Burn: the Ember over Eden's limb, the Vigil above, three lances striking at once.
 *  1  First Light: dawn over the canyon, the shuttle settling on the first hex.
 *  2  Eyes Out: dusk in the canyon, the squad's lamps finding the escape pod's blinker.
 *  3  Scrap and Steel: the old lander on its ridge, drifted over with ash, Aegis drones keeping watch.
 *  4  The Canyon Mouth: the Sentinel line across the gap, the spire's red eye, the squad behind cover.
 *  5  Hold the Landfall: night, the base lit and walled, flares and tracers, the Aegis coming down.
 */
import { paintVael } from '../art2d/chibi/vael';
import { unitWorldScale } from '../art2d/chibi/battle';
import { paintVigil } from '../colony/incidentArt';
import { VIGIL_W } from '../colony/art';
import { CHAPTER_CARD, TITLE_BAND, type ChapterCard } from './art';
import {
  bottomFade,
  glow,
  grain,
  lampCone,
  mix,
  ridge,
  rgba,
  rng,
  sky,
  stars,
  trooper,
  vignette,
} from './paintKit';

type Ctx = CanvasRenderingContext2D;

const W = CHAPTER_CARD.w;
const H = CHAPTER_CARD.h;

/** Canyon rock, far to near, and Aegis colours. */
const ROCK = { far: 0x6a4a44, mid: 0x5a3a30, near: 0x3a2620, dark: 0x1e1512 } as const;
const AEGIS = { pearl: 0xb4a2cc, shell: 0x4a3a60, teal: 0x2fe0cc, violet: 0xa86cff, red: 0xff4636 };
const UTSC = { hull: 0x7a8694, dark: 0x2e353e, warm: 0xffb35a, blue: 0x5aa0ff, orange: 0xc0622c };

// --- shared pieces ------------------------------------------------------------------------------------------
/** The Ember, side-on, nose right: a long brutalist carrier hull with a dorsal tower and warm windows. */
function ember(g: Ctx, x: number, y: number, len: number, hurt: boolean): void {
  const u = len / 100;
  g.save();
  g.translate(x, y);
  // Engine glow at the stern.
  glow(g, -48 * u, 2 * u, 16 * u, 0x9fd4ff, 0.7);
  g.fillStyle = rgba(0x3a434e);
  g.beginPath();
  g.moveTo(-50 * u, -6 * u);
  g.lineTo(30 * u, -7 * u);
  g.lineTo(50 * u, -2 * u);
  g.lineTo(52 * u, 1 * u);
  g.lineTo(34 * u, 6 * u);
  g.lineTo(-50 * u, 8 * u);
  g.closePath();
  g.fill();
  // Upper hull plating, lit from the sun at the upper left.
  g.fillStyle = rgba(UTSC.hull);
  g.beginPath();
  g.moveTo(-50 * u, -6 * u);
  g.lineTo(30 * u, -7 * u);
  g.lineTo(50 * u, -2 * u);
  g.lineTo(-50 * u, -1 * u);
  g.closePath();
  g.fill();
  // The dorsal tower and two ribs.
  g.fillStyle = rgba(0x5d6874);
  g.fillRect(-24 * u, -14 * u, 18 * u, 8 * u);
  g.fillRect(-20 * u, -18 * u, 8 * u, 5 * u);
  for (const rx of [-38, 6, 20]) {
    g.fillStyle = rgba(0x4a535e);
    g.fillRect(rx * u, -8 * u, 3 * u, 15 * u);
  }
  // Engines.
  g.fillStyle = rgba(UTSC.dark);
  g.fillRect(-56 * u, -4 * u, 7 * u, 4 * u);
  g.fillRect(-56 * u, 2 * u, 7 * u, 4 * u);
  g.fillStyle = rgba(0xbfe4ff, 0.95);
  g.fillRect(-57 * u, -3.4 * u, 1.6 * u, 2.8 * u);
  g.fillRect(-57 * u, 2.6 * u, 1.6 * u, 2.8 * u);
  // Window rows.
  const r = rng(11);
  for (let i = 0; i < 26; i++) {
    const wx = -44 + i * 3.2;
    if (r() < 0.3) continue;
    g.fillStyle = rgba(UTSC.warm, 0.6 + r() * 0.4);
    g.fillRect(wx * u, (1.5 + (i % 2) * 2.2) * u, 1.4 * u, 0.9 * u);
  }
  if (hurt) {
    // Fires breaking out of three hull sections and a debris trail.
    for (const [fx, fy, k] of [
      [-30, -4, 1.1],
      [-4, -6, 1],
      [18, 2, 0.9],
    ] as const) {
      glow(g, fx * u, fy * u, 9 * u * k, 0xff7a3a, 0.85);
      glow(g, fx * u, fy * u, 3.5 * u * k, 0xffe0a0, 1);
    }
    g.fillStyle = rgba(0x9aa4ae, 0.8);
    for (let i = 0; i < 10; i++)
      g.fillRect((-30 - i * 4) * u, (-8 - r() * 8) * u, 1.2 * u, 1.2 * u);
  }
  g.restore();
}

/** The shuttle side-on, nose right, with its orange stripe and blue-white downward thrust. */
function shuttle(g: Ctx, x: number, y: number, len: number, thrust = true): void {
  const u = len / 40;
  g.save();
  g.translate(x, y);
  if (thrust) {
    for (const tx of [-9, 9]) {
      const grad = g.createLinearGradient(0, 4 * u, 0, 26 * u);
      grad.addColorStop(0, rgba(0xdff2ff, 0.85));
      grad.addColorStop(1, rgba(0x9fd4ff, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo((tx - 2.5) * u, 4 * u);
      g.lineTo((tx + 2.5) * u, 4 * u);
      g.lineTo((tx + 5) * u, 26 * u);
      g.lineTo((tx - 5) * u, 26 * u);
      g.closePath();
      g.fill();
    }
  }
  g.fillStyle = rgba(UTSC.hull);
  g.beginPath();
  g.moveTo(-20 * u, -2 * u);
  g.lineTo(10 * u, -4 * u);
  g.lineTo(20 * u, 0);
  g.lineTo(12 * u, 3 * u);
  g.lineTo(-20 * u, 3 * u);
  g.closePath();
  g.fill();
  g.fillStyle = rgba(0x4a535e);
  g.fillRect(-20 * u, 1 * u, 32 * u, 2 * u);
  g.fillStyle = rgba(UTSC.orange);
  g.fillRect(-12 * u, -2.6 * u, 18 * u, 1 * u);
  g.fillStyle = rgba(0x2a3a48);
  g.fillRect(10 * u, -3 * u, 5 * u, 1.6 * u);
  g.fillStyle = rgba(UTSC.dark);
  for (const tx of [-9, 9]) g.fillRect((tx - 3) * u, 2 * u, 6 * u, 3 * u);
  g.fillStyle = rgba(0xff4a3a);
  g.fillRect(-20 * u, -2.2 * u, 1 * u, 1 * u);
  g.restore();
}

/** An Aegis drone: a pearl orb with a teal eye and a glow. */
function drone(g: Ctx, x: number, y: number, r: number, eye = AEGIS.teal): void {
  glow(g, x, y, r * 3.2, eye, 0.35);
  const grad = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  grad.addColorStop(0, rgba(0xe8def4));
  grad.addColorStop(1, rgba(AEGIS.shell));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgba(eye);
  g.beginPath();
  g.arc(x + r * 0.3, y + r * 0.1, r * 0.38, 0, Math.PI * 2);
  g.fill();
}

/** A Sentinel pylon: a tall faceted blade with a teal seam and a node at the top. */
function pylon(g: Ctx, x: number, y: number, h: number, lit = 1): void {
  const w = h * 0.12;
  g.fillStyle = rgba(AEGIS.shell);
  g.beginPath();
  g.moveTo(x - w, y);
  g.lineTo(x, y - h);
  g.lineTo(x + w, y);
  g.closePath();
  g.fill();
  g.fillStyle = rgba(AEGIS.pearl, 0.9);
  g.beginPath();
  g.moveTo(x - w, y);
  g.lineTo(x, y - h);
  g.lineTo(x - w * 0.15, y);
  g.closePath();
  g.fill();
  g.strokeStyle = rgba(AEGIS.teal, 0.9 * lit);
  g.lineWidth = Math.max(1, h * 0.015);
  g.beginPath();
  g.moveTo(x + w * 0.2, y - 2);
  g.lineTo(x + w * 0.05, y - h * 0.85);
  g.stroke();
  glow(g, x, y - h, h * 0.18, AEGIS.teal, 0.7 * lit);
}

/** Canyon layers: far mesas, mid walls, a near floor, each a ridge. */
function canyon(g: Ctx, seed: number, tint: number, t: number, floorY: number): void {
  const far = mix(ROCK.far, tint, t);
  const mid = mix(ROCK.mid, tint, t * 0.8);
  const near = mix(ROCK.near, tint, t * 0.5);
  const walls = (k: number) => (s: number) =>
    k * (Math.max(0, 1 - s / 0.28) ** 1.3 + Math.max(0, (s - 0.72) / 0.28) ** 1.3);
  ridge(g, seed, -10, W + 10, floorY - 70, 18, H, rgba(far), 18, walls(90));
  ridge(g, seed + 1, -10, W + 10, floorY - 34, 14, H, rgba(mid), 22, walls(130));
  ridge(g, seed + 2, -10, W + 10, floorY, 8, H, rgba(near), 26, walls(60));
}

function finish(g: Ctx, seed: number): void {
  vignette(g, W, H, 0x05070b, 0.55);
  bottomFade(g, W, H, H - TITLE_BAND.y + 40);
  grain(g, seed, W, H, 900, 0.035);
}

// --- the cards ----------------------------------------------------------------------------------------------
/** 0. The Last Burn. */
function lastBurn(g: Ctx): void {
  sky(g, W, H, [
    [0, 0x05070d],
    [0.6, 0x0b1020],
    [1, 0x0d1424],
  ]);
  stars(g, 3, 0, 0, W, H * 0.8, 220);
  // Eden's limb: a blue-green world with rust and ash bands, its atmosphere glowing.
  const cx = W * 0.75;
  const cy = H * 1.02;
  const R = 330;
  glow(g, cx, cy, R * 1.12, 0x6fb8ff, 0.4);
  const planet = g.createRadialGradient(cx - R * 0.4, cy - R * 0.6, R * 0.2, cx, cy, R);
  planet.addColorStop(0, rgba(0x6a9a8c));
  planet.addColorStop(0.55, rgba(0x3e5a58));
  planet.addColorStop(1, rgba(0x14202a));
  g.fillStyle = planet;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.clip();
  for (const [dy, c, a] of [
    [-300, 0xa8643a, 0.35],
    [-262, 0x8a8a84, 0.25],
    [-230, 0xa8643a, 0.2],
  ] as const) {
    g.strokeStyle = rgba(c, a);
    g.lineWidth = 9;
    g.beginPath();
    g.ellipse(cx, cy, R + dy * 0.02, -dy, -0.3, Math.PI * 1.05, Math.PI * 1.7);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = rgba(0xa8dcff, 0.7);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, R, Math.PI * 1.05, Math.PI * 1.75);
  g.stroke();
  // The Vigil above, firing.
  g.save();
  g.translate(W * 0.5, 26);
  const vs = 0.8;
  g.scale(vs, vs);
  g.translate(-VIGIL_W / 2, 0);
  paintVigil(g, 2);
  g.restore();
  // The Ember under fire, three lances converging on it.
  const ex = W * 0.42;
  const ey = 238;
  const vy = 26 + 90 * 0.8;
  for (const [tx, ty] of [
    [ex - 30, ey - 4],
    [ex - 4, ey - 6],
    [ex + 18, ey + 2],
  ] as const) {
    const sx = W * 0.5 + (tx - ex) * 0.3;
    g.strokeStyle = rgba(AEGIS.violet, 0.35);
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(sx, vy);
    g.lineTo(tx, ty);
    g.stroke();
    g.strokeStyle = rgba(0xf4e8ff, 0.95);
    g.lineWidth = 1.8;
    g.stroke();
  }
  ember(g, ex, ey, 200, true);
  finish(g, 101);
}

/** 1. First Light. */
function firstLight(g: Ctx): void {
  sky(g, W, H, [
    [0, 0x1c2440],
    [0.35, 0x5a4a6a],
    [0.55, 0xd0806a],
    [0.68, 0xf2c08a],
    [1, 0x6a4a44],
  ]);
  stars(g, 5, 0, 0, W, H * 0.3, 60, 0.6);
  // The sun breaking over the far mesas.
  glow(g, W * 0.62, 300, 160, 0xffd8a0, 0.7);
  glow(g, W * 0.62, 300, 26, 0xfff4dc, 1);
  canyon(g, 21, 0xf0a070, 0.25, 360);
  // Long light across the canyon floor.
  g.fillStyle = rgba(0xffc890, 0.12);
  g.beginPath();
  g.moveTo(W * 0.62, 300);
  g.lineTo(0, 380);
  g.lineTo(0, 400);
  g.closePath();
  g.fill();
  // The landing beacon and the shuttle settling, dust kicked up.
  glow(g, 170, 352, 46, 0xd6c0a0, 0.45);
  glow(g, 170, 348, 6, UTSC.blue, 1);
  shuttle(g, 172, 300, 96);
  trooper(g, 112, 366, 18, rgba(ROCK.dark), 1);
  trooper(g, 238, 368, 17, rgba(ROCK.dark), -1, false);
  finish(g, 102);
}

/** 2. Eyes Out. */
function eyesOut(g: Ctx): void {
  sky(g, W, H, [
    [0, 0x0d1424],
    [0.4, 0x23304a],
    [0.62, 0x5a5a6a],
    [1, 0x2a2026],
  ]);
  stars(g, 7, 0, 0, W, H * 0.45, 110, 0.8);
  canyon(g, 31, 0x2a3a5a, 0.45, 330);
  // The escape pod in its furrow, the distress blinker.
  g.fillStyle = rgba(0x15100e, 0.8);
  g.beginPath();
  g.ellipse(214, 330, 58, 8, -0.06, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(238, 318);
  g.rotate(-0.3);
  g.fillStyle = rgba(0x8b96a1);
  g.beginPath();
  g.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = rgba(UTSC.orange);
  g.fillRect(-4, -13, 6, 26);
  g.fillStyle = rgba(UTSC.dark);
  g.fillRect(9, -6, 8, 9);
  g.restore();
  g.strokeStyle = rgba(ROCK.dark);
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(266, 322);
  g.lineTo(268, 286);
  g.stroke();
  glow(g, 268, 284, 26, 0xff7a3a, 0.75);
  glow(g, 268, 284, 4, 0xffe0c0, 1);
  // The squad in the foreground, lamps on the pod.
  const fill = rgba(0x0c0a0c);
  const lamps: [number, number, number][] = [
    [70, 392, 22],
    [116, 384, 20],
    [36, 402, 24],
  ];
  for (const [x, y, h] of lamps) {
    const lx = x + h * 0.25;
    const ly = y - h * 0.86;
    lampCone(g, lx, ly, Math.atan2(318 - ly, 236 - lx), 210, 0.07, 0xe8f0ff, 0.28);
  }
  ridge(g, 33, -10, 180, 404, 6, H, fill, 10);
  for (const [x, y, h] of lamps) {
    trooper(g, x, y, h, fill, 1);
    glow(g, x + h * 0.25, y - h * 0.86, 3, 0xeaf4ff, 1);
  }
  finish(g, 103);
}

/** 3. Scrap and Steel. */
function scrapAndSteel(g: Ctx): void {
  sky(g, W, H, [
    [0, 0x2a2a30],
    [0.5, 0x5a504a],
    [0.75, 0x8a6a54],
    [1, 0x3a2a24],
  ]);
  // Overcast bands.
  const r = rng(41);
  for (let i = 0; i < 9; i++) {
    const cx = r() * W;
    const cy = 40 + r() * 160;
    g.save();
    g.translate(cx, cy);
    g.scale(1, 0.12);
    glow(g, 0, 0, 140 + r() * 80, 0x1e1e24, 0.22);
    g.restore();
  }
  canyon(g, 43, 0x8a7a6a, 0.2, 370);
  // A ridge the lander came down on.
  ridge(
    g,
    44,
    -10,
    W + 10,
    316,
    6,
    H,
    rgba(0x2e201a),
    24,
    (t) => Math.sin(t * Math.PI) ** 0.7 * 40,
  );
  // The lander: two broken hull halves and a torn wing. It fell years ago: cold, rusted, and half under the ash.
  g.fillStyle = rgba(0x6a7480);
  g.beginPath();
  g.moveTo(110, 276);
  g.lineTo(124, 244);
  g.lineTo(178, 240);
  g.lineTo(186, 272);
  g.closePath();
  g.fill();
  g.fillStyle = rgba(0x4a525c);
  g.beginPath();
  g.moveTo(196, 274);
  g.lineTo(204, 250);
  g.lineTo(250, 258);
  g.lineTo(256, 278);
  g.closePath();
  g.fill();
  g.fillStyle = rgba(0x353c45);
  g.beginPath();
  g.moveTo(168, 244);
  g.lineTo(186, 200);
  g.lineTo(196, 204);
  g.lineTo(180, 246);
  g.closePath();
  g.fill();
  g.fillStyle = rgba(UTSC.orange, 0.9);
  g.fillRect(130, 252, 30, 3);
  // Rust run down from every seam, and holes the weather has been through.
  for (let i = 0; i < 11; i++) {
    const x = 122 + r() * 122;
    if (x > 178 && x < 206) continue;
    g.fillStyle = rgba(0x5a3222, 0.55);
    g.fillRect(x, 250 + r() * 8, 1.5 + r() * 2, 10 + r() * 14);
  }
  g.fillStyle = rgba(0x14100f);
  for (const [x, y, w] of [
    [146, 260, 13],
    [168, 256, 7],
    [222, 262, 11],
  ] as const)
    g.fillRect(x, y, w, 6);
  // The ash: laid along whatever faces up, and drifted against the hull on the side the wind comes from.
  g.fillStyle = rgba(0xa39a90);
  for (const [x0, y0, x1, y1] of [
    [122, 244, 179, 240],
    [203, 250, 251, 258],
    [184, 200, 197, 204],
  ] as const) {
    g.beginPath();
    g.moveTo(x0, y0 + 2.5);
    g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 5, x1, y1 + 2.5);
    g.closePath();
    g.fill();
  }
  for (const [x, w, h, c] of [
    [128, 74, 20, 0x6e655e],
    [214, 70, 17, 0x6e655e],
    [112, 52, 13, 0x8d847b],
    [198, 48, 12, 0x8d847b],
    [168, 80, 9, 0x8d847b],
  ] as const) {
    g.fillStyle = rgba(c);
    g.beginPath();
    g.moveTo(x - w, 288);
    g.quadraticCurveTo(x - w * 0.3, 284, x - w * 0.12, 284 - h);
    g.quadraticCurveTo(x + w * 0.2, 280, x + w * 0.8, 290);
    g.closePath();
    g.fill();
  }
  // The Aegis guard: drones keeping watch, a warden's silhouette on the ridge.
  drone(g, 96, 196, 7);
  drone(g, 268, 214, 6);
  drone(g, 300, 170, 5);
  g.save();
  g.globalAlpha = 0.9;
  paintVael(g, 'warden', 'idle', 'front3q', 282, 292, unitWorldScale('warden') * 1.3, {
    noShadow: true,
  });
  g.restore();
  trooper(g, 40, 410, 26, rgba(0x0c0a0c), 1);
  trooper(g, 76, 416, 24, rgba(0x0c0a0c), 1);
  finish(g, 104);
}

/** 4. The Canyon Mouth. */
function canyonMouth(g: Ctx): void {
  sky(g, W, H, [
    [0, 0x0e1222],
    [0.45, 0x2a2440],
    [0.7, 0x6a4a5a],
    [1, 0x2a1a1c],
  ]);
  stars(g, 9, 0, 0, W, H * 0.4, 90, 0.7);
  // The canyon narrows to a mouth: two high walls with a bright gap between.
  glow(g, W / 2, 260, 120, 0xc8a0d0, 0.45);
  ridge(g, 51, -10, W + 10, 300, 10, H, rgba(0x4a3038), 20, (t) => Math.abs(t - 0.5) ** 1.4 * 520);
  ridge(g, 52, -10, W + 10, 340, 8, H, rgba(0x2e1e22), 24, (t) => Math.abs(t - 0.5) ** 1.6 * 560);
  // The Sentinel line across the mouth, the fence and the spire.
  const base = 304;
  const xs = [128, 152, 208, 232];
  for (const x of xs) pylon(g, x, base, 46);
  g.strokeStyle = rgba(AEGIS.teal, 0.8);
  g.lineWidth = 1.2;
  for (const y of [base - 12, base - 24]) {
    g.beginPath();
    g.moveTo(128, y);
    g.lineTo(166, y);
    g.moveTo(194, y);
    g.lineTo(232, y);
    g.stroke();
  }
  pylon(g, 180, base + 4, 120);
  glow(g, 180, base - 56, 18, AEGIS.red, 0.9);
  glow(g, 180, base - 56, 3, 0xffd0c0, 1);
  // Kel-Vas at the line, small against it.
  paintVael(g, 'kel_vas', 'idle', 'front', 180, base + 10, unitWorldScale('kel_vas') * 0.7, {
    noShadow: true,
  });
  // The squad behind a boulder in the foreground.
  const dark = rgba(0x0a0809);
  g.fillStyle = dark;
  g.beginPath();
  g.moveTo(-10, H);
  g.lineTo(-10, 380);
  g.quadraticCurveTo(70, 352, 150, 384);
  g.lineTo(170, H);
  g.closePath();
  g.fill();
  trooper(g, 112, 372, 22, dark, 1);
  trooper(g, 140, 380, 20, dark, 1);
  glow(g, 112 + 6, 372 - 19, 2.6, UTSC.blue, 1);
  glow(g, 140 + 5, 380 - 17, 2.6, UTSC.blue, 1);
  finish(g, 105);
}

/** 5. Hold the Landfall. */
function holdTheLandfall(g: Ctx): void {
  sky(g, W, H, [
    [0, 0x05070f],
    [0.5, 0x0e1630],
    [0.8, 0x1a2240],
    [1, 0x0a0c14],
  ]);
  stars(g, 13, 0, 0, W, H * 0.6, 200);
  // Aegis drop pods coming down, red-hot trails.
  for (const [x, y, k] of [
    [70, 70, 1],
    [210, 40, 0.8],
    [300, 110, 0.9],
    [150, 130, 0.7],
  ] as const) {
    const grad = g.createLinearGradient(x - 30 * k, y - 80 * k, x, y);
    grad.addColorStop(0, rgba(AEGIS.red, 0));
    grad.addColorStop(1, rgba(0xff8a4a, 0.85));
    g.strokeStyle = grad;
    g.lineWidth = 3 * k;
    g.beginPath();
    g.moveTo(x - 30 * k, y - 80 * k);
    g.lineTo(x, y);
    g.stroke();
    glow(g, x, y, 10 * k, 0xff8a4a, 0.8);
    g.fillStyle = rgba(AEGIS.pearl);
    g.beginPath();
    g.ellipse(x + 1, y + 2, 3.5 * k, 5 * k, -0.35, 0, Math.PI * 2);
    g.fill();
  }
  canyon(g, 61, 0x1a2a50, 0.65, 350);
  // The Landfall Base: prefab silhouettes with warm windows behind a wall, the mast's blue beacon.
  const by = 336; // the base sits above the title band, not in it
  g.fillStyle = rgba(0x161c26);
  for (const [x, w, h] of [
    [92, 48, 22],
    [142, 36, 30],
    [182, 56, 20],
    [242, 30, 26],
  ] as const)
    g.fillRect(x, by - h, w, h);
  const r = rng(63);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = rgba(UTSC.warm, 0.6 + r() * 0.4);
    g.fillRect(96 + r() * 170, by - 8 - r() * 14, 3, 2);
  }
  g.fillStyle = rgba(0x161c26);
  g.fillRect(168, by - 66, 2, 44);
  glow(g, 169, by - 68, 14, UTSC.blue, 0.9);
  // The wall and sandbags, and the searchlights.
  // The wall fades into the ground instead of ending in a hard bar across the title band.
  const ground = g.createLinearGradient(0, by - 14, 0, by + 34);
  ground.addColorStop(0, rgba(0x0c0e14, 0));
  ground.addColorStop(0.4, rgba(0x0c0e14, 0.9));
  ground.addColorStop(1, rgba(0x0c0e14, 0));
  g.fillStyle = ground;
  g.fillRect(0, by - 14, W, 48);
  for (const [x, a] of [
    [86, -1.2],
    [276, -1.95],
  ] as const) {
    const grad = g.createLinearGradient(
      x,
      by - 6,
      x + Math.cos(a) * 260,
      by - 6 + Math.sin(a) * 260,
    );
    grad.addColorStop(0, rgba(0xdfeaff, 0.35));
    grad.addColorStop(1, rgba(0xdfeaff, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x, by - 6);
    g.lineTo(x + Math.cos(a - 0.06) * 260, by - 6 + Math.sin(a - 0.06) * 260);
    g.lineTo(x + Math.cos(a + 0.06) * 260, by - 6 + Math.sin(a + 0.06) * 260);
    g.closePath();
    g.fill();
  }
  // Flares and a tracer line.
  glow(g, 300, 220, 60, 0xffb46a, 0.45);
  glow(g, 300, 220, 4, 0xfff0d0, 1);
  g.strokeStyle = rgba(0xffd08a, 0.9);
  g.lineWidth = 1.2;
  g.setLineDash([6, 10]);
  g.beginPath();
  g.moveTo(240, by - 10);
  g.lineTo(330, 260);
  g.stroke();
  g.setLineDash([]);
  // Defenders on the wall.
  for (const x of [110, 150, 210, 250]) trooper(g, x, by - 6, 14, rgba(0x06080c), x < 180 ? -1 : 1);
  finish(g, 106);
}

const CARDS: Readonly<Record<ChapterCard, (g: Ctx) => void>> = {
  0: lastBurn,
  1: firstLight,
  2: eyesOut,
  3: scrapAndSteel,
  4: canyonMouth,
  5: holdTheLandfall,
};

/** CHAPTER_CARD. One card at `s` px per nominal px (identity transform on entry). */
export function paintChapterCard(g: Ctx, s: number, n: ChapterCard): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  CARDS[n](g);
  g.restore();
}
