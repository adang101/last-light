/**
 * The Act I ending (./art: ENDING, PULSE_RING) and Hold the Landfall's night look (NIGHT_GRADE,
 * NIGHT_FLARE, NIGHT_BEAM), painted in Canvas 2D.
 *
 * The ending is quiet: night at the canyon mouth after the battle. Kel-Vas lies fallen among the broken
 * Sentinel pylons, its armour dark, only its heart-core still lit; the first rings of its pulse spread over
 * the ground and up into a sky full of stars. No figures of the squad: the screen belongs to the word.
 */
import { paintVael } from '../art2d/chibi/vael';
import { unitWorldScale } from '../art2d/chibi/battle';
import { ENDING, ENDING_CORE, NIGHT_BEAM, NIGHT_FLARE, NIGHT_GRADE, PULSE_RING } from './art';
import { bottomFade, glow, grain, ridge, rgba, rng, sky, stars, vignette } from './paintKit';

type Ctx = CanvasRenderingContext2D;

const TEAL = 0x2fe0cc;
const PEARL = 0x6a5a80;

/** A broken pylon: a blade snapped part way, lying or leaning; dark, its seam out. */
function brokenPylon(g: Ctx, x: number, y: number, h: number, lean: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(lean);
  const w = h * 0.13;
  g.fillStyle = rgba(0x1c1626);
  g.beginPath();
  g.moveTo(-w, 0);
  g.lineTo(-w * 0.3, -h);
  g.lineTo(w * 0.4, -h * 0.92);
  g.lineTo(w, 0);
  g.closePath();
  g.fill();
  g.fillStyle = rgba(PEARL, 0.8);
  g.beginPath();
  g.moveTo(-w, 0);
  g.lineTo(-w * 0.3, -h);
  g.lineTo(-w * 0.1, 0);
  g.closePath();
  g.fill();
  g.restore();
}

/** ENDING. */
function ending(g: Ctx): void {
  const { w: W, h: H } = ENDING;
  const { x: cx, y: cy } = ENDING_CORE;
  sky(g, W, H, [
    [0, 0x03040a],
    [0.45, 0x0a1020],
    [0.72, 0x121a30],
    [1, 0x05060a],
  ]);
  stars(g, 71, 0, 0, W, H * 0.72, 420);
  // A faint band of the galaxy across the sky.
  g.save();
  g.translate(W / 2, H * 0.3);
  g.rotate(-0.5);
  const band = g.createLinearGradient(0, -60, 0, 60);
  band.addColorStop(0, rgba(0x8aa0d0, 0));
  band.addColorStop(0.5, rgba(0x8aa0d0, 0.08));
  band.addColorStop(1, rgba(0x8aa0d0, 0));
  g.fillStyle = band;
  g.fillRect(-W, -60, W * 2, 120);
  g.restore();
  stars(g, 72, 0, H * 0.15, W, H * 0.3, 160, 0.5);
  // The pulse rising into the sky: wide, faint rings centred on the core, fading upward.
  for (let i = 0; i < 6; i++) {
    const r = 90 + i * 70;
    g.strokeStyle = rgba(TEAL, 0.16 - i * 0.022);
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(cx, cy, r, r * 0.92, 0, Math.PI * 1.04, Math.PI * 1.96);
    g.stroke();
  }
  // The canyon mouth: two dark walls, a ridge of rock between, the ground.
  const wall = rgba(0x0d0a10);
  ridge(g, 73, -10, W + 10, 600, 12, H, rgba(0x181420), 22, (t) => Math.abs(t - 0.5) ** 1.5 * 900);
  ridge(g, 74, -10, W + 10, 640, 8, H, wall, 26, (t) => Math.abs(t - 0.5) ** 1.8 * 1100);
  // The ground pulse: squashed rings across the canyon floor.
  for (let i = 0; i < 4; i++) {
    const r = 40 + i * 46;
    g.strokeStyle = rgba(TEAL, 0.45 - i * 0.1);
    g.lineWidth = 2 - i * 0.35;
    g.beginPath();
    g.ellipse(cx, cy + 6, r, r * 0.28, 0, 0, Math.PI * 2);
    g.stroke();
  }
  glow(g, cx, cy, 170, TEAL, 0.18);
  // The broken Sentinel line.
  brokenPylon(g, 70, 652, 70, -0.25);
  brokenPylon(g, 112, 646, 44, 0.1);
  brokenPylon(g, 290, 648, 58, 0.4);
  brokenPylon(g, 330, 658, 82, 0.12);
  g.save();
  g.translate(250, 666);
  g.rotate(1.35);
  brokenPylon(g, 0, 0, 60, 0);
  g.restore();
  // Kel-Vas, fallen, dark but for its core.
  g.save();
  g.globalAlpha = 0.78;
  paintVael(g, 'kel_vas', 'downed', 'front3q', cx - 6, cy + 10, unitWorldScale('kel_vas') * 3.2, {
    lie: -1.6,
    noShadow: true,
  });
  g.restore();
  // The core's last light.
  glow(g, cx, cy, 60, TEAL, 0.55);
  glow(g, cx, cy, 14, 0xe0fffa, 1);
  // Dust and drifting motes in the light.
  const r = rng(75);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const d = 20 + r() * 140;
    g.fillStyle = rgba(0xbff8ee, 0.2 + r() * 0.4);
    g.fillRect(cx + Math.cos(a) * d, cy - 10 + Math.sin(a) * d * 0.5 - r() * 60, 1.2, 1.2);
  }
  vignette(g, W, H, 0x020308, 0.7);
  bottomFade(g, W, H, 120, 0.85);
  grain(g, 76, W, H, 2400, 0.03);
}

/** PULSE_RING. A thin bright ring with a soft halo, white-teal, for tinting. */
function pulseRing(g: Ctx): void {
  const { w, h } = PULSE_RING;
  const c = w / 2;
  const R = w / 2 - 10;
  const halo = g.createRadialGradient(c, h / 2, R - 14, c, h / 2, R + 8);
  halo.addColorStop(0, rgba(0xbff8ee, 0));
  halo.addColorStop(0.7, rgba(0xbff8ee, 0.35));
  halo.addColorStop(1, rgba(0xbff8ee, 0));
  g.fillStyle = halo;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = rgba(0xeafffb, 0.95);
  g.lineWidth = 2;
  g.beginPath();
  g.arc(c, h / 2, R - 2, 0, Math.PI * 2);
  g.stroke();
}

/** NIGHT_GRADE. A deep blue vignette with a cold glow from the sky at the top. */
function nightGrade(g: Ctx): void {
  const { w, h } = NIGHT_GRADE;
  g.fillStyle = 'rgba(10,18,48,0.42)';
  g.fillRect(0, 0, w, h);
  const top = g.createLinearGradient(0, 0, 0, h * 0.4);
  top.addColorStop(0, 'rgba(70,96,150,0.22)');
  top.addColorStop(1, 'rgba(70,96,150,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, w, h * 0.4);
  const v = g.createRadialGradient(w / 2, h * 0.52, w * 0.35, w / 2, h / 2, h * 0.62);
  v.addColorStop(0, 'rgba(4,6,16,0)');
  v.addColorStop(1, 'rgba(4,6,16,0.82)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
}

/** NIGHT_FLARE. A warm pool of light. */
function nightFlare(g: Ctx): void {
  const { w, h } = NIGHT_FLARE;
  const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(255,240,210,0.9)');
  grad.addColorStop(0.12, 'rgba(255,190,110,0.55)');
  grad.addColorStop(0.5, 'rgba(255,150,70,0.18)');
  grad.addColorStop(1, 'rgba(255,140,60,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}

/** NIGHT_BEAM. A searchlight cone from the bottom centre, brightest at its source. */
function nightBeam(g: Ctx): void {
  const { w, origin } = NIGHT_BEAM;
  const grad = g.createLinearGradient(0, origin.y, 0, 0);
  grad.addColorStop(0, 'rgba(240,246,255,0.75)');
  grad.addColorStop(0.3, 'rgba(220,234,255,0.3)');
  grad.addColorStop(1, 'rgba(220,234,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(origin.x - 3, origin.y);
  g.lineTo(0, 0);
  g.lineTo(w, 0);
  g.lineTo(origin.x + 3, origin.y);
  g.closePath();
  g.fill();
  glow(g, origin.x, origin.y, 8, 0xffffff, 0.9);
}

export const ENDING_PAINTERS = {
  ending,
  pulseRing,
  nightGrade,
  nightFlare,
  nightBeam,
} as const;
