/**
 * 2D painters for the colony's M4a pieces (see ./art): the Lab's research-running overlay (shared by the 3D bake
 * and the placeholder, like ./incidentArt) and the flat stock icons the placeholder draws (the 3D bake renders
 * the stock icons as small models in the tray icons' family, src/game/art3d/colony/icons). Every painter draws on
 * a context already scaled to nominal px, the whole texture, no randomness.
 */
import type { StockId } from '../../shared/colony/types';
import { rgb } from '../art/draw';
import { CELL_W, LAB_ACTIVE_FRAMES, STOCK_ICON, labHolos, type StockIconSize } from './art';

type Ctx = CanvasRenderingContext2D;

/** Research holo cyan, the chamber's glow, and the Aegis pearl and seam (salvage). */
export const RESEARCH_INK = {
  holo: 0x7fe0ff,
  holoHot: 0xe0faff,
  pearl: 0xd6cce4,
  pearlDark: 0x8a7fa0,
  seam: 0x2fe0cc,
  ink: 0x070b10,
} as const;

function glowDot(g: Ctx, x: number, y: number, r: number, col: number, a: number): void {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgb(col, a));
  gr.addColorStop(1, rgb(col, 0));
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * The Lab at work, over a Lab of `cells` cells: per cell a holo of three tilted research rings with a node glyph
 * at the centre over the bench (labHolos), a column of light rising from the bench into it, and the sample
 * chamber's glow. Frame 0 and 1 turn the rings and swap which ring is lit.
 */
export function paintLabActive(g: Ctx, cells: number, frame: number): void {
  const f = frame % LAB_ACTIVE_FRAMES;
  labHolos(cells).forEach((p, i) => {
    const chamberX = i * CELL_W + 132;
    glowDot(g, chamberX, 92, 40, RESEARCH_INK.holo, 0.22 + f * 0.06);
    // The beam from the bench up into the holo.
    const col = g.createLinearGradient(0, p.y + 34, 0, p.y);
    col.addColorStop(0, rgb(RESEARCH_INK.holo, 0.35));
    col.addColorStop(1, rgb(RESEARCH_INK.holo, 0));
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(p.x - 12, p.y + 34);
    g.lineTo(p.x - 4, p.y);
    g.lineTo(p.x + 4, p.y);
    g.lineTo(p.x + 12, p.y + 34);
    g.closePath();
    g.fill();
    glowDot(g, p.x, p.y, 26, RESEARCH_INK.holo, 0.35);
    // Three rings at different tilts; one is lit per frame.
    for (let k = 0; k < 3; k++) {
      const lit = (k + f) % 3 === 0;
      g.save();
      g.translate(p.x, p.y);
      g.rotate((k * Math.PI) / 3 + f * 0.35);
      g.strokeStyle = rgb(lit ? RESEARCH_INK.holoHot : RESEARCH_INK.holo, lit ? 0.75 : 0.4);
      g.lineWidth = lit ? 1.2 : 0.8;
      g.beginPath();
      g.ellipse(0, 0, 17, 6, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    // The node at the centre: a small hex with a bright core.
    g.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const x = p.x + Math.cos(a) * 5;
      const y = p.y + Math.sin(a) * 5;
      if (k) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    g.fillStyle = rgb(RESEARCH_INK.holoHot, 0.9);
    g.fill();
    // Data ticks drifting up out of the holo.
    for (let k = 0; k < 4; k++) {
      const y = p.y - 14 - ((k * 7 + f * 4) % 22);
      g.fillStyle = rgb(RESEARCH_INK.holoHot, 0.7 - k * 0.12);
      g.fillRect(p.x - 10 + k * 6, y, 3, 1.5);
    }
  });
}

// --- stock icons (placeholder) ------------------------------------------------------------------------------------
/** The stock icons' object colours (the tray icons' family). */
export const STOCK_COLOR: Readonly<Record<StockId, number>> = {
  rations: 0x2f9a46,
  alloys: 0x8896a6,
  data: 0x5cc8e8,
  cryo: 0xa8dcff,
  salvage: RESEARCH_INK.pearl,
};

/** The salvage shard: a curved pearl shell fragment with a teal seam, centred on (0, 0) in a 1-unit box. */
export function salvageShard(g: Ctx, k: number): void {
  g.save();
  g.scale(k, k);
  g.beginPath();
  g.moveTo(-0.42, 0.18);
  g.quadraticCurveTo(-0.4, -0.3, 0.02, -0.42);
  g.quadraticCurveTo(0.36, -0.36, 0.44, -0.06);
  g.lineTo(0.3, 0.12);
  g.quadraticCurveTo(0.06, 0.02, -0.04, 0.38);
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = rgb(RESEARCH_INK.ink, 0.85);
  g.lineWidth = 0.12;
  g.stroke();
  const gr = g.createLinearGradient(-0.4, -0.4, 0.4, 0.3);
  gr.addColorStop(0, rgb(0xf4eefa));
  gr.addColorStop(0.55, rgb(RESEARCH_INK.pearl));
  gr.addColorStop(1, rgb(RESEARCH_INK.pearlDark));
  g.fillStyle = gr;
  g.fill();
  // The seam: a thin teal line across the fragment, and a glint.
  g.beginPath();
  g.moveTo(-0.3, 0.02);
  g.quadraticCurveTo(0.0, -0.16, 0.33, -0.1);
  g.strokeStyle = rgb(RESEARCH_INK.seam);
  g.lineWidth = 0.06;
  g.lineCap = 'round';
  g.stroke();
  g.fillStyle = rgb(0xffffff, 0.85);
  g.beginPath();
  g.ellipse(-0.14, -0.26, 0.08, 0.035, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A flat stock icon at its contract size (the placeholder's take on the 3D icons). */
export function paintStockFlat(g: Ctx, id: StockId, size: StockIconSize): void {
  const S = STOCK_ICON[size];
  const c = S / 2;
  const k = S;
  const col = STOCK_COLOR[id];
  g.save();
  g.translate(c, c);
  g.lineJoin = 'round';
  const fillRim = (color: number) => {
    g.strokeStyle = rgb(RESEARCH_INK.ink, 0.85);
    g.lineWidth = Math.max(1, k * 0.07);
    g.stroke();
    g.fillStyle = rgb(color);
    g.fill();
  };
  switch (id) {
    case 'rations':
      g.beginPath();
      g.roundRect(-k * 0.28, -k * 0.34, k * 0.56, k * 0.68, k * 0.06);
      fillRim(col);
      g.fillStyle = rgb(0xf3efd8);
      g.fillRect(-k * 0.2, -k * 0.08, k * 0.4, k * 0.2);
      break;
    case 'alloys':
      for (const dy of [0.12, -0.12]) {
        g.beginPath();
        g.moveTo(-k * 0.38, k * (dy + 0.12));
        g.lineTo(-k * 0.24, k * (dy - 0.1));
        g.lineTo(k * 0.24, k * (dy - 0.1));
        g.lineTo(k * 0.38, k * (dy + 0.12));
        g.closePath();
        fillRim(dy > 0 ? 0x6e7c8c : col);
      }
      break;
    case 'data':
      g.beginPath();
      g.rect(-k * 0.26, -k * 0.26, k * 0.52, k * 0.52);
      fillRim(0x1c2a36);
      g.fillStyle = rgb(col);
      g.fillRect(-k * 0.14, -k * 0.14, k * 0.28, k * 0.28);
      g.fillStyle = rgb(0xe0b45a);
      for (let i = 0; i < 3; i++) {
        g.fillRect(-k * 0.4, -k * 0.18 + i * k * 0.15, k * 0.12, k * 0.06);
        g.fillRect(k * 0.28, -k * 0.18 + i * k * 0.15, k * 0.12, k * 0.06);
      }
      break;
    case 'cryo':
      g.beginPath();
      g.roundRect(-k * 0.16, -k * 0.3, k * 0.32, k * 0.62, k * 0.12);
      fillRim(col);
      g.fillStyle = rgb(0x3a4a5a);
      g.fillRect(-k * 0.18, -k * 0.4, k * 0.36, k * 0.12);
      break;
    case 'salvage':
      salvageShard(g, k * 0.95);
      break;
  }
  g.restore();
}

/** Draws any M4a colony key painted in 2D (the Lab overlay; the stock icons in their flat form). */
export function paintResearchRoomKey(g: Ctx, key: string): boolean {
  let m = /^colony\.lab\.active\.(\d)\.(\d)$/.exec(key);
  if (m) {
    paintLabActive(g, Number(m[1]), Number(m[2]));
    return true;
  }
  m = /^colony\.stock\.([a-z]+)\.(bar|inline)$/.exec(key);
  if (m) {
    paintStockFlat(g, m[1] as StockId, m[2] as StockIconSize);
    return true;
  }
  return false;
}
