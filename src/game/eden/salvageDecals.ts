/**
 * 2D painters for Precursor salvage on the war table (M4a): the salvage-site decal on a hex that yields salvage (a
 * crewed Dig Site, a held Fabrication vault) and the pickup that pops over a hex when salvage is found there.
 * Shared by the 3D bake and the placeholder, like ./storyDecals: a context with an identity transform, `s` px per
 * nominal px, the whole frame drawn, no randomness. The shard is the colony's salvage icon (../colony/researchArt),
 * so the board, the top bar and the report all show the same object.
 */
import { salvageShard, RESEARCH_INK } from '../colony/researchArt';
import { DECAL, MODEL, SQUASH } from './art';
import { EDGE_R, corner, css, hexPath, onFrame } from './decals';

type Ctx = CanvasRenderingContext2D;

/** The salvage colours: Aegis pearl and teal seam (the board's restrained palette stays under them). */
export const SALVAGE_INK = {
  pearl: RESEARCH_INK.pearl,
  seam: RESEARCH_INK.seam,
  dark: 0x070b10,
} as const;

/**
 * DECAL. A hex that yields salvage: a dashed pearl ring just inside the hex edge, three shard glints on the rim
 * (front corners, never under the model) and a faint teal wash. Draw it with the zone edges, before the model; do
 * not tint.
 */
export function paintSalvageSite(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const R = EDGE_R - 5;
  hexPath(g, DECAL, R);
  g.fillStyle = css(SALVAGE_INK.seam, 0.08);
  g.fill();
  g.setLineDash([5, 4]);
  g.lineWidth = 3.5;
  g.strokeStyle = css(SALVAGE_INK.dark, 0.5);
  g.stroke();
  g.lineWidth = 1.6;
  g.strokeStyle = css(SALVAGE_INK.pearl, 0.9);
  g.stroke();
  g.setLineDash([]);
  // Glints at the three corners on the near (screen-front) side of the hex.
  const front = [0, 1, 2, 3, 4, 5].map((k) => corner(k, R)).filter(([, z]) => z > 0);
  for (const [x, z] of front) {
    const [px, py] = onFrame(DECAL, x, z);
    const gr = g.createRadialGradient(px, py, 0, px, py, 9);
    gr.addColorStop(0, css(SALVAGE_INK.seam, 0.55));
    gr.addColorStop(1, css(SALVAGE_INK.seam, 0));
    g.fillStyle = gr;
    g.fillRect(px - 9, py - 9, 18, 18);
    g.save();
    g.translate(px, py - 2);
    salvageShard(g, 11);
    g.restore();
  }
  g.restore();
}

/**
 * MODEL. Salvage found here (the `salvage_found` event with a hex): a pearl shard floating over a teal ground ring
 * with a short light column and four sparkles. Pop it on the marker layer over the hex for ~2.5 s: rise ~12 px and
 * fade out. Offset it (about +22, -6) when the hex has a model; do not tint.
 */
export function paintSalvagePickup(g: Ctx, s: number): void {
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  const { x: ax, y: ay } = MODEL.anchor;
  // Ground ring.
  g.save();
  g.translate(ax, ay);
  g.scale(1, SQUASH);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 24);
  glow.addColorStop(0, css(SALVAGE_INK.seam, 0.45));
  glow.addColorStop(1, css(SALVAGE_INK.seam, 0));
  g.fillStyle = glow;
  g.beginPath();
  g.arc(0, 0, 24, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(0, 0, 16, 0, Math.PI * 2);
  g.lineWidth = 3.4;
  g.strokeStyle = css(SALVAGE_INK.dark, 0.55);
  g.stroke();
  g.lineWidth = 1.6;
  g.strokeStyle = css(SALVAGE_INK.seam, 0.95);
  g.stroke();
  g.restore();
  // Column.
  const top = ay - 52;
  const col = g.createLinearGradient(0, ay, 0, top);
  col.addColorStop(0, css(SALVAGE_INK.seam, 0.45));
  col.addColorStop(1, css(SALVAGE_INK.seam, 0));
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(ax - 7, ay);
  g.lineTo(ax - 3, top);
  g.lineTo(ax + 3, top);
  g.lineTo(ax + 7, ay);
  g.closePath();
  g.fill();
  // The shard, with a halo, and sparkles round it.
  const sy = ay - 36;
  const halo = g.createRadialGradient(ax, sy, 2, ax, sy, 22);
  halo.addColorStop(0, css(0xffffff, 0.35));
  halo.addColorStop(1, css(SALVAGE_INK.pearl, 0));
  g.fillStyle = halo;
  g.fillRect(ax - 22, sy - 22, 44, 44);
  g.save();
  g.translate(ax, sy);
  g.rotate(-0.15);
  salvageShard(g, 30);
  g.restore();
  for (const [dx, dy, r] of [
    [-17, -10, 3.2],
    [16, -16, 2.6],
    [13, 8, 2],
    [-12, 12, 1.8],
  ] as const) {
    g.beginPath();
    g.moveTo(ax + dx, sy + dy - r * 1.6);
    g.lineTo(ax + dx + r * 0.4, sy + dy - r * 0.4);
    g.lineTo(ax + dx + r * 1.6, sy + dy);
    g.lineTo(ax + dx + r * 0.4, sy + dy + r * 0.4);
    g.lineTo(ax + dx, sy + dy + r * 1.6);
    g.lineTo(ax + dx - r * 0.4, sy + dy + r * 0.4);
    g.lineTo(ax + dx - r * 1.6, sy + dy);
    g.lineTo(ax + dx - r * 0.4, sy + dy - r * 0.4);
    g.closePath();
    g.fillStyle = css(0xf2fffd, 0.95);
    g.fill();
  }
  g.restore();
}
