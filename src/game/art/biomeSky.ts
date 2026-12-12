/**
 * Horizon art for the biome themes: what lies beyond the battlefield edge. The outskirts keep the shared
 * hazy ridges (see envArt.ts); the others draw their own silhouettes over the same mood gradient.
 *
 *  - canyon: flat-topped mesas and cliff walls in a warm dusty haze;
 *  - farmland: rolling low hills with faint hedge lines and tree clumps;
 *  - Vael site: a glassy flat that mirrors the sky, with a distant Spire silhouette.
 */
import type { LightMood } from '../../shared/battle/types';
import { ctx2d, glowDot, lin, makeCanvas, rng, tracePath, type Pt } from './draw';
import type { ArtBiome } from './biome';

/** Silhouette colours, far to near, for a mood (day tones are hazy and pale, night tones near black). */
function layerTones(mood: LightMood): readonly [string, string, string] {
  if (mood === 'night')
    return ['rgba(40,48,60,0.72)', 'rgba(26,30,38,0.86)', 'rgba(14,16,20,0.93)'];
  if (mood === 'dusk') return ['rgba(96,88,94,0.62)', 'rgba(70,62,64,0.78)', 'rgba(46,40,40,0.88)'];
  return ['rgba(142,128,116,0.55)', 'rgba(118,104,94,0.7)', 'rgba(92,80,72,0.82)'];
}

/** Stepped mesas and buttes: flat tops, near-vertical sides, a few narrow towers. */
function mesas(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  amp: number,
  seed: number,
  fill: string,
): void {
  const r = rng(seed);
  const pts: Pt[] = [[0, baseY + 40]];
  let x = -w * 0.02;
  let h = amp * (0.4 + r() * 0.4);
  while (x < w * 1.02) {
    const run = w * (0.03 + r() * 0.07);
    const tower = r() < 0.18;
    const top = tower ? amp * (0.9 + r() * 0.4) : h;
    const slope = Math.max(2, amp * 0.06 * (1 + r()));
    pts.push(
      [x, baseY - h * 0.35],
      [x + slope, baseY - top],
      [x + run - slope, baseY - top - (r() - 0.5) * 4],
      [x + run, baseY - h * 0.35],
    );
    x += run;
    h = amp * (0.3 + r() * 0.55);
    // A lower ledge between mesas.
    if (r() < 0.5) {
      const ledge = w * (0.02 + r() * 0.04);
      pts.push([x, baseY - h * 0.3], [x + ledge, baseY - h * 0.3]);
      x += ledge;
    }
  }
  pts.push([w, baseY + 40]);
  tracePath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Smooth rolling hills: a few summed sines, so the line never has a hard corner. */
function hills(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  amp: number,
  seed: number,
  fill: string,
  hedges = false,
): void {
  const r = rng(seed);
  const f1 = 0.8 + r() * 0.8;
  const f2 = 1.9 + r() * 1.5;
  const p1 = r() * 6.28;
  const p2 = r() * 6.28;
  const at = (x: number): number =>
    baseY -
    amp *
      (0.55 +
        0.32 * Math.sin((x / w) * f1 * 6.28 + p1) +
        0.13 * Math.sin((x / w) * f2 * 6.28 + p2));
  const pts: Pt[] = [];
  for (let x = 0; x <= w; x += Math.max(4, w / 160)) pts.push([x, at(x)]);
  pts.push([w, baseY + 400], [0, baseY + 400]);
  tracePath(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (hedges) {
    // Field boundaries: thin dark dashes along the slope and a few tree clumps on the crest.
    ctx.fillStyle = 'rgba(30,34,24,0.22)';
    for (let i = 0; i < 9; i++) {
      const x = r() * w;
      const y = at(x) + amp * (0.12 + r() * 0.25);
      ctx.fillRect(x, y, w * (0.04 + r() * 0.08), 1.5);
    }
    for (let i = 0; i < 14; i++) {
      const x = r() * w;
      const y = at(x);
      ctx.beginPath();
      ctx.ellipse(x, y - 1, 3 + r() * 4, 2 + r() * 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(34,40,28,0.3)';
      ctx.fill();
    }
  }
}

/** Draw the biome's horizon layers over a finished mood gradient. */
export function drawBiomeHorizon(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  biome: ArtBiome,
  mood: LightMood,
): void {
  const [far, mid, near] = layerTones(mood);
  if (biome === 'canyon') {
    const warm = mood === 'night' ? 0.04 : mood === 'dusk' ? 0.2 : 0.16;
    mesas(ctx, w, h * 0.72, h * 0.11, 5, far);
    // Dusty haze between the far and the near walls.
    ctx.fillStyle = lin(ctx, 0, h * 0.5, 0, h * 0.86, [
      [0, 'rgba(206,160,112,0)'],
      [1, `rgba(206,160,112,${warm * 1.6})`],
    ]);
    ctx.fillRect(0, h * 0.5, w, h * 0.4);
    mesas(ctx, w, h * 0.83, h * 0.1, 11, mid);
    mesas(ctx, w, h * 0.94, h * 0.08, 17, near);
    return;
  }
  if (biome === 'farmland') {
    hills(ctx, w, h * 0.74, h * 0.07, 5, far);
    hills(ctx, w, h * 0.84, h * 0.07, 11, mid, true);
    hills(ctx, w, h * 0.94, h * 0.06, 17, near, true);
  }
}

/** The Vael site's sky: dusk or night over a glassy flat, with the distant Spire. */
export function renderVaelSky(
  w: number,
  h: number,
  dpr: number,
  mood: LightMood,
): HTMLCanvasElement {
  const c = makeCanvas(w * dpr, h * dpr);
  const ctx = ctx2d(c);
  ctx.scale(dpr, dpr);
  const night = mood === 'night';
  const hz = h * 0.72;
  const stops: [number, string][] = night
    ? [
        [0, '#090b16'],
        [0.4, '#141729'],
        [0.8, '#2a2c42'],
        [1, '#3b3a52'],
      ]
    : [
        [0, '#1e2138'],
        [0.35, '#3c3d5c'],
        [0.7, '#78708a'],
        [1, '#a69598'],
      ];
  ctx.fillStyle = lin(ctx, 0, 0, 0, hz, stops);
  ctx.fillRect(0, 0, w, hz);
  const r = rng(61);
  // Stars, more of them at night.
  for (let i = 0; i < (night ? 110 : 45); i++) {
    const y = r() * hz * 0.7;
    ctx.fillStyle = `rgba(226,228,244,${(night ? 0.2 : 0.1) + r() * 0.4 * (1 - y / hz)})`;
    ctx.fillRect(r() * w, y, r() < 0.1 ? 2 : 1, 1);
  }
  // Low light on the horizon, broad and cool.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, w * 0.2, hz, h * 0.7, night ? 0x4a4a6c : 0xb08c8c, night ? 0.12 : 0.2);
  ctx.restore();
  // Thin cloud streaks.
  for (let i = 0; i < 4; i++) {
    const y = hz * (0.3 + r() * 0.5);
    ctx.fillStyle = lin(ctx, 0, y - 10, 0, y + 10, [
      [0, 'rgba(150,140,170,0)'],
      [0.5, `rgba(150,140,170,${0.05 + r() * 0.05})`],
      [1, 'rgba(150,140,170,0)'],
    ]);
    ctx.fillRect(0, y - 10, w, 20);
  }
  // The Spire: a tall, thin, slightly swept silhouette far away, with a faint teal point at its tip.
  const sx = w * 0.74;
  const sh = h * 0.5;
  const sw = Math.max(10, h * 0.03);
  const dark = night ? 'rgba(8,9,16,0.95)' : 'rgba(40,36,56,0.9)';
  tracePath(ctx, [
    [sx - sw * 1.6, hz],
    [sx - sw * 0.7, hz - sh * 0.25],
    [sx - sw * 0.5, hz - sh * 0.62],
    [sx - sw * 0.18, hz - sh * 0.9],
    [sx + sw * 0.1, hz - sh],
    [sx + sw * 0.3, hz - sh * 0.86],
    [sx + sw * 0.55, hz - sh * 0.5],
    [sx + sw * 0.8, hz - sh * 0.22],
    [sx + sw * 1.7, hz],
  ]);
  ctx.fillStyle = dark;
  ctx.fill();
  // Two shorter companions.
  for (const [dx, k] of [
    [-3.4, 0.34],
    [2.8, 0.26],
  ] as const) {
    tracePath(ctx, [
      [sx + dx * sw - sw * 0.9, hz],
      [sx + dx * sw - sw * 0.2, hz - sh * k],
      [sx + dx * sw + sw * 0.9, hz],
    ]);
    ctx.fillStyle = dark;
    ctx.fill();
  }
  glowDot(ctx, sx + sw * 0.1, hz - sh, sw * 1.6, 0x2fe0cc, night ? 0.35 : 0.2);
  // Distant low shards along the flat.
  ctx.fillStyle = night ? 'rgba(12,12,22,0.9)' : 'rgba(54,48,70,0.7)';
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const hh = h * (0.006 + r() * 0.02);
    tracePath(ctx, [
      [x - 3, hz],
      [x + (r() - 0.5) * 4, hz - hh],
      [x + 3, hz],
    ]);
    ctx.fill();
  }
  // The glassy flat: the sky mirrored and darkened, banded by faint streaks.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, hz, w, h - hz);
  ctx.clip();
  ctx.translate(0, hz * 2);
  ctx.scale(1, -1);
  ctx.drawImage(c, 0, 0, w * dpr, hz * dpr, 0, 0, w, hz);
  ctx.restore();
  ctx.fillStyle = lin(ctx, 0, hz, 0, h, [
    [0, night ? 'rgba(10,10,20,0.35)' : 'rgba(24,22,36,0.3)'],
    [1, night ? 'rgba(6,6,12,0.85)' : 'rgba(16,14,24,0.82)'],
  ]);
  ctx.fillRect(0, hz, w, h - hz);
  for (let i = 0; i < 14; i++) {
    const y = hz + (h - hz) * Math.pow(r(), 1.6);
    ctx.fillStyle = `rgba(190,180,215,${0.025 + r() * 0.04})`;
    ctx.fillRect(r() * w * 0.5, y, w * (0.2 + r() * 0.5), 1 + r() * 1.5);
  }
  return c;
}
