import { ctx2d, glowDot, lin, makeCanvas, rad, rgb, rng, tracePath, type Pt } from './draw';
import { ANCHOR_X, ANCHOR_Y, FRAME_H, FRAME_W, UNIT_SCALE } from './unitArt';
import { renderSky } from './envArt';

/** Source canvases of the unit sheets (for the squad silhouettes). */
export type SheetLookup = (kind: string) => HTMLCanvasElement | null;

function silhouette(
  ctx: CanvasRenderingContext2D,
  sheet: HTMLCanvasElement,
  frame: number,
  x: number,
  y: number,
  size: number,
  darkness: number,
  rim: string,
): void {
  const fw = FRAME_W * UNIT_SCALE;
  const fh = FRAME_H * UNIT_SCALE;
  const m = size / 62; // display px per logical sprite px
  const tmp = makeCanvas(fw, fh);
  const t = ctx2d(tmp);
  t.drawImage(sheet, frame * fw, 0, fw, fh, 0, 0, fw, fh);
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = `rgba(7,5,14,${darkness})`;
  t.fillRect(0, 0, fw, fh);
  ctx.save();
  ctx.shadowColor = rim;
  ctx.shadowBlur = 10;
  ctx.drawImage(tmp, x - ANCHOR_X * m, y - ANCHOR_Y * m, FRAME_W * m, FRAME_H * m);
  ctx.restore();
}

/** The Meridian: a long brutalist ark, drawn as a dark silhouette lit from below by the sun. */
function drawArk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  angle: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  const s = len / 100;
  ctx.scale(s, s);
  const hull: Pt[] = [
    [-50, -2],
    [-44, -5],
    [-30, -6],
    [-28, -9],
    [-14, -9],
    [-12, -6],
    [20, -7],
    [24, -10],
    [38, -9],
    [44, -4],
    [50, -1],
    [44, 3],
    [30, 4],
    [26, 8],
    [10, 8],
    [8, 5],
    [-18, 6],
    [-22, 9],
    [-36, 8],
    [-40, 4],
    [-48, 3],
  ];
  tracePath(ctx, hull);
  ctx.fillStyle = lin(ctx, 0, -10, 0, 9, [
    [0, '#2a2a3e'],
    [0.55, '#14141f'],
    [1, '#2a1a1e'],
  ]);
  ctx.fill();
  ctx.lineWidth = 0.35;
  ctx.strokeStyle = 'rgba(255,170,100,0.7)';
  ctx.stroke();
  // Ribs and module seams.
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 0.3;
  for (let x = -40; x < 44; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, -6);
    ctx.lineTo(x, 5);
    ctx.stroke();
  }
  // Cold windows along the spine and warning-orange beacons.
  const r = rng(5);
  for (let x = -38; x < 40; x += 2.4) {
    if (r() > 0.55) continue;
    ctx.fillStyle = `rgba(140,205,255,${0.4 + r() * 0.5})`;
    ctx.fillRect(x, -1 + r() * 2, 0.9, 0.5);
  }
  ctx.fillStyle = 'rgba(255,140,40,0.95)';
  for (const x of [-28, 8, 38]) ctx.fillRect(x, -9.4, 0.8, 0.8);
  ctx.restore();
  // Engine glow at the tail.
  const ex = cx - Math.cos(angle) * len * 0.5;
  const ey = cy - Math.sin(angle) * len * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, ex, ey, len * 0.12, 0x6fe9ff, 0.8);
  glowDot(ctx, ex, ey, len * 0.04, 0xffffff, 0.9);
  ctx.restore();
}

/**
 * Title key art, drawn procedurally for a viewport (CSS px): dusk sky and moon, the Meridian over a
 * rust planet's curved horizon, a distant Vael patrol and a CDC squad in silhouette.
 */
export function renderTitleArt(
  w: number,
  h: number,
  dpr: number,
  sheet: SheetLookup,
): HTMLCanvasElement {
  const c = renderSky(w, h, dpr, 'dusk');
  const ctx = ctx2d(c);
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const portrait = h > w;
  const horizon = h * (portrait ? 0.5 : 0.64);

  // The Meridian hangs high, lit by the low sun.
  const arkLen = Math.min(w * 0.82, h * 0.75, 520);
  drawArk(ctx, portrait ? w * 0.54 : w * 0.62, h * (portrait ? 0.3 : 0.4), arkLen, -0.12);

  // Distant ridge line and the planet's curved limb.
  ctx.save();
  const R = Math.max(w, h) * 2.2;
  ctx.beginPath();
  ctx.arc(w * 0.5, horizon + R, R, 0, Math.PI * 2);
  ctx.fillStyle = lin(ctx, 0, horizon, 0, h, [
    [0, '#7a3a2c'],
    [0.12, '#3d1d22'],
    [1, '#0d070c'],
  ]);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,170,110,0.8)';
  ctx.shadowColor = 'rgba(255,140,70,0.9)';
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.restore();
  // Atmosphere haze over the horizon.
  ctx.fillStyle = lin(ctx, 0, horizon - h * 0.12, 0, horizon + h * 0.04, [
    [0, 'rgba(255,150,80,0)'],
    [0.7, 'rgba(255,130,70,0.28)'],
    [1, 'rgba(255,120,60,0)'],
  ]);
  ctx.fillRect(0, horizon - h * 0.12, w, h * 0.16);

  // Rock outcrops with a lit upper edge.
  const rr = rng(21);
  const ridge: Pt[] = [[0, h]];
  const baseY = horizon + h * 0.06;
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * w;
    ridge.push([
      x,
      baseY + Math.sin(i * 0.6) * h * 0.012 + rr() * h * 0.02 - (i > 6 && i < 17 ? 0 : h * 0.035),
    ]);
  }
  ridge.push([w, h]);
  tracePath(ctx, ridge);
  ctx.fillStyle = lin(ctx, 0, baseY, 0, h, [
    [0, '#1c0f14'],
    [1, '#07050a'],
  ]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,150,90,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Vael patrol far away, in the haze: a warden and three motes with teal glows.
  const far = sheet('warden');
  const mote = sheet('mote');
  const farY = horizon + h * 0.012;
  ctx.save();
  ctx.globalAlpha = 0.7;
  if (far) silhouette(ctx, far, 1, w * 0.82, farY, h * 0.075, 0.55, 'rgba(47,224,204,0.9)');
  if (mote) {
    silhouette(ctx, mote, 1, w * 0.9, farY - h * 0.03, h * 0.04, 0.5, 'rgba(47,224,204,0.9)');
    silhouette(ctx, mote, 1, w * 0.72, farY - h * 0.045, h * 0.035, 0.5, 'rgba(47,224,204,0.9)');
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glowDot(ctx, w * 0.82, farY - h * 0.045, h * 0.05, 0x2fe0cc, 0.25);
  ctx.restore();

  // The squad, seen from behind and above the ridge, looking toward the Vael.
  const squad: [string, number, number][] = [
    ['marksman', 0.62, 0.0],
    ['heavy', 0.7, 0.012],
    ['rifleman', 0.78, 0.004],
    ['medic', 0.85, 0.014],
  ];
  const size = Math.min(h * 0.2, w * 0.3);
  for (const [kind, fx, dy] of squad) {
    const s = sheet(kind);
    if (!s) continue;
    const x = portrait ? w * (0.18 + (fx - 0.62) * 1.5) : w * (fx - 0.5);
    const y = baseY + h * 0.035 + dy * h;
    silhouette(ctx, s, 3, x, y, size, 0.9, 'rgba(255,170,100,0.85)');
  }
  // Darken top and bottom so the title and buttons stay readable.
  ctx.fillStyle = lin(ctx, 0, 0, 0, h * 0.3, [
    [0, 'rgba(4,5,14,0.6)'],
    [1, 'rgba(4,5,14,0)'],
  ]);
  ctx.fillRect(0, 0, w, h * 0.3);
  ctx.fillStyle = lin(ctx, 0, h * 0.62, 0, h, [
    [0, 'rgba(4,5,12,0)'],
    [0.6, 'rgba(4,5,12,0.55)'],
    [1, 'rgba(4,5,12,0.85)'],
  ]);
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
  const cx = w / 2;
  const cy = h * 0.5;
  const RR = Math.hypot(cx, cy);
  ctx.fillStyle = rad(ctx, cx, cy, RR * 0.5, RR * 1.02, [
    [0, 'rgba(3,4,12,0)'],
    [1, 'rgba(2,3,9,0.7)'],
  ]);
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  void rgb;
  return c;
}
