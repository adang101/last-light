/**
 * Silhouette separation for baked unit frames: a soft dark outline, tinted toward the unit's side, drawn
 * just outside the solid body so a unit lifts off any ground at every zoom level. Only units use it
 * (never ground or cover), and the contact shadow is left out of the silhouette.
 */
import type { ArtKind } from '../art/unitArt';
import { PALETTE } from '../ui/theme';

/** Outline thickness in world px (1 to 2 px at the default zoom). */
const OUTLINE_WORLD_PX = 1.35;
const OUTLINE_ALPHA = 0.82;
/** A faint side-coloured halo just outside the dark outline: tells blue squad from red Vael at a glance. */
const HALO_ALPHA = { squad: 0.42, vael: 0.3 };
const HALO_K = 2.1;
/** Actors are the most colourful things on screen: a little more saturation and a lift in the shadows. */
const GRADE = {
  // The squad wears dark fatigues, so it gets the bigger lift; the Vael are already vivid.
  squad: { sat: 1.1, gamma: 0.94, gain: 1.02 },
  vael: { sat: 1.06, gamma: 0.96, gain: 1.02 },
};
/** Pixels at or above this alpha count as body (the soft contact shadow stays below it). */
const SOLID_ALPHA = 250;

type Side = 'squad' | 'vael';

const SQUAD_KINDS: ReadonlySet<ArtKind> = new Set<ArtKind>([
  'rifleman',
  'marksman',
  'heavy',
  'medic',
  'engineer',
  'scout',
  'turret',
]);

export function sideOfKind(kind: ArtKind): Side {
  return SQUAD_KINDS.has(kind) ? 'squad' : 'vael';
}

function scratch(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
}

/** Draw `src` into `g` at (dx, dy, w, h) with the unit outline underneath it. */
export function drawOutlined(
  g: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  dx: number,
  dy: number,
  w: number,
  h: number,
  side: Side,
  scale: number,
): void {
  const sw = src.width;
  const sh = src.height;
  const probe = scratch(sw, sh);
  probe.drawImage(src, 0, 0);
  const img = probe.getImageData(0, 0, sw, sh);
  const px = img.data;
  const tint = side === 'squad' ? PALETTE.outlineSquad : PALETTE.outlineVael;
  const sx = new Uint8ClampedArray(px.length);
  let any = false;
  const lift = new Uint8Array(256);
  for (let v = 0; v < 256; v++)
    lift[v] = Math.min(255, Math.pow(v / 255, GRADE[side].gamma) * 255 * GRADE[side].gain);
  const graded = scratch(sw, sh);
  const gimg = graded.createImageData(sw, sh);
  const gp = gimg.data;
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3] as number;
    const R = px[i] as number;
    const G = px[i + 1] as number;
    const B = px[i + 2] as number;
    // Saturation about the luma, then the shadow lift.
    const y = 0.299 * R + 0.587 * G + 0.114 * B;
    gp[i] = lift[Math.max(0, Math.min(255, y + (R - y) * GRADE[side].sat)) | 0] as number;
    gp[i + 1] = lift[Math.max(0, Math.min(255, y + (G - y) * GRADE[side].sat)) | 0] as number;
    gp[i + 2] = lift[Math.max(0, Math.min(255, y + (B - y) * GRADE[side].sat)) | 0] as number;
    gp[i + 3] = a;
    if (a >= SOLID_ALPHA) {
      sx[i + 3] = 255;
      any = true;
    }
  }
  graded.putImageData(gimg, 0, 0);
  if (any) {
    const ring = (rgb: number, rad: number): HTMLCanvasElement => {
      for (let i = 0; i < px.length; i += 4) {
        px[i] = (rgb >> 16) & 255;
        px[i + 1] = (rgb >> 8) & 255;
        px[i + 2] = rgb & 255;
        px[i + 3] = sx[i + 3] as number;
      }
      probe.putImageData(img, 0, 0);
      const out = scratch(sw, sh);
      const steps = rad > 2.2 ? 16 : 8;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        out.drawImage(probe.canvas, Math.cos(a) * rad, Math.sin(a) * rad);
      }
      return out.canvas;
    };
    const rad = Math.max(1, OUTLINE_WORLD_PX * scale);
    g.globalAlpha = HALO_ALPHA[side];
    g.drawImage(ring(side === 'squad' ? PALETTE.squad : PALETTE.vael, rad * HALO_K), dx, dy, w, h);
    g.globalAlpha = OUTLINE_ALPHA;
    g.drawImage(ring(tint, rad), dx, dy, w, h);
    g.globalAlpha = 1;
  }
  g.drawImage(graded.canvas, dx, dy, w, h);
}
