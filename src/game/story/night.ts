/** Hold the Landfall's night look (./art): the grade, a flare's pool and a searchlight's beam, laid over the pixel art. */
import { NIGHT_BEAM, NIGHT_FLARE, NIGHT_GRADE } from './art';
import { glow } from './paintKit';

type Ctx = CanvasRenderingContext2D;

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

export const NIGHT_PAINTERS = {
  nightGrade,
  nightFlare,
  nightBeam,
} as const;
