/**
 * P7: the Ember's outer hull as the colony cutaway sees it, above the decks (the backdrop's band over the hull ring;
 * src/game/pixel/ship/cells.ts). The cutaway is a slice of the ship's port flank amidships, so the band shows the
 * side view's (side.ts) language at the cutaway's 1 art px per world unit: the dorsal edge (flat along `top`, where
 * the Skiffs clamp on: HULL_TOP_ABOVE), the upper flank with seams, missile hatches, oxide-primer panels and the
 * stencils, the armour belt, and the Kindling gallery below it with its eight empty cradles (the port side's odd
 * numbers, K-01 to K-15, stencilled on the lintels). Over the lift stands the command tower: four decks stepping back,
 * the bridge's window band, masts and a dish, CV-77 and the Undying Flame; point-defence turrets ride the dorsal edge.
 * DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { ALERT, AMBER, HULL, IVORY, LAMP, ORANGE, OUTLINE, RUST } from '../palette';
import { hash } from '../tiles';
import { stencil, stencilWidth, tn, undyingFlame } from './marks';
import { PLATE } from './side';

const G = (t: number): number => tn(PLATE, t);

/**
 * Paint the outer hull into `b` between `top` (the dorsal edge, flat) and `bottom` (where the hull ring's wall
 * starts), `w` wide. `towerX0`/`towerX1` place the command tower's foot (it rises above `top`).
 */
export function paintOuterHull(
  b: PixelBuffer,
  w: number,
  top: number,
  bottom: number,
  towerX0 = 6,
  towerX1 = 170,
): void {
  const belt = top + 17;
  const gTop = belt + 4;
  const gBot = bottom - 6;
  // --- the command tower (behind everything on the hull) -------------------------------------------------------
  const decks: [number, number, number, number][] = [
    // [aft x, fore x, top y, bottom y]; each deck set back and narrower, leaning aft
    [towerX0 + 4, towerX1, top - 34, top],
    [towerX0 + 2, towerX1 - 26, top - 64, top - 34],
    [towerX0, towerX1 - 50, top - 90, top - 64],
    [towerX0, towerX1 - 74, top - 120, top - 90],
  ];
  decks.forEach(([x0, x1, y0, y1], i) => {
    const rake = Math.round((y1 - y0) * 0.35);
    for (let y = y0; y < y1; y++) {
      const fx = x1 - Math.round(((y1 - y) / (y1 - y0)) * rake);
      for (let x = x0; x <= fx; x++) {
        let c = G(3);
        if (fx - x < 5) c = G(2);
        else if (y - y0 < 3) c = G(4);
        else if (y1 - y < 3) c = G(2);
        if (x === x0) c = G(4);
        b.set(x, y, c);
      }
      b.set(fx + 1, y, OUTLINE);
      b.set(x0 - 1, y, OUTLINE);
    }
    for (let x = x0 - 1; x <= x1 + 1 - rake; x++) b.set(x, y0 - 1, OUTLINE);
    for (let x = x0; x < x1 - rake; x++) b.set(x, y0, G(5));
    // ports along each deck
    for (let x = x0 + 8; x < x1 - rake - 8; x += 7)
      if (hash(x, i, 23) > 0.3)
        b.rect(x, y0 + 9, 3, 2, hash(x, i, 24) > 0.85 ? tn(LAMP, 2) : tn(LAMP, 1));
    // seams
    for (let x = x0 + 24; x < x1 - rake - 6; x += 26 + i * 3) b.vline(x, y0 + 4, y1 - 3, G(2));
  });
  // the bridge's window band on the top deck
  const [bx0, bx1, by0] = decks[3] as [number, number, number, number];
  b.rect(bx0 + 6, by0 + 8, bx1 - bx0 - 16, 4, OUTLINE);
  for (let x = bx0 + 7; x < bx1 - 11; x++)
    if ((x - bx0) % 6 !== 0) {
      b.set(x, by0 + 9, tn(LAMP, 2));
      b.set(x, by0 + 10, tn(LAMP, 1));
    }
  // the crown: masts and a dish, a red light on the tallest
  const mx = bx0 + 14;
  b.vline(mx, by0 - 34, by0 - 1, G(4));
  b.hline(mx - 5, mx + 5, by0 - 28, G(3));
  b.set(mx, by0 - 35, tn(ALERT, 2));
  b.vline(mx + 22, by0 - 20, by0 - 1, G(3));
  b.vline(mx + 40, by0 - 14, by0 - 1, G(4));
  for (let i = -6; i <= 6; i++) {
    const d = Math.round((i * i) / 8);
    b.set(mx + 30 + i, by0 - 10 + d, G(4));
    b.set(mx + 30 + i, by0 - 9 + d, G(2));
  }
  b.vline(mx + 30, by0 - 7, by0 - 1, G(2));
  // CV-77 and the Undying Flame on the tower's second deck
  const [d1x0, , d1y0] = decks[1] as [number, number, number, number];
  undyingFlame(b, d1x0 + 10, d1y0 + 6, 19, { backing: G(1) });
  stencil(b, 'CV-77', d1x0 + 38, d1y0 + 10, tn(IVORY, 5), 2);
  stencil(b, '04', d1x0 + 40, d1y0 + 24, G(1));

  // --- the flank band ------------------------------------------------------------------------------------------
  for (let x = 0; x < w; x++) {
    b.set(x, top - 1, b.get(x, top - 1) === 0 || x > towerX1 + 2 ? OUTLINE : b.get(x, top - 1));
    b.set(x, top, G(5));
    for (let y = top + 1; y < top + 4; y++) b.set(x, y, G(4));
    for (let y = top + 4; y < belt; y++) b.set(x, y, G(3));
    b.set(x, belt - 1, G(5));
    b.set(x, belt, G(4));
    b.set(x, belt + 1, G(3));
    b.set(x, belt + 2, G(1));
    for (let y = belt + 3; y < bottom; y++) b.set(x, y, y > bottom - 4 ? G(1) : G(2));
  }
  // point-defence turrets riding the dorsal edge
  for (let tx = towerX1 + 260; tx < w - 40; tx += 520) {
    b.rect(tx - 13, top - 7, 26, 7, OUTLINE);
    b.rect(tx - 12, top - 6, 24, 6, G(2));
    b.hline(tx - 12, tx + 11, top - 6, G(4));
    b.rect(tx - 9, top - 13, 18, 7, OUTLINE);
    b.rect(tx - 8, top - 12, 16, 6, G(3));
    b.hline(tx - 8, tx + 7, top - 12, G(5));
    for (const dy of [-11, -8]) {
      b.rect(tx + 8, dy + top - 1, 20, 3, OUTLINE);
      b.hline(tx + 8, tx + 26, dy + top, G(4));
    }
  }
  // chipped rim
  for (let x = 0; x < w; x++) if (hash(x, 3, 71) < 0.1) b.set(x, top, G(3));
  // plate seams on the upper flank, with a few panels in a lighter or darker tone, a few in oxide primer
  let x = 0;
  let k = 0;
  while (x < w) {
    const pw = 34 + Math.floor(hash(k, 1, 51) * 40);
    b.vline(x, top + 4, belt - 2, G(2));
    const t = hash(k, 2, 51);
    if (t < 0.12 || t > 0.9)
      for (let px = x + 1; px < Math.min(w, x + pw); px++)
        for (let py = top + 4; py < belt - 1; py++) b.set(px, py, t < 0.12 ? G(2) : G(4));
    else if (t > 0.8) {
      for (let px = x + 1; px < Math.min(w, x + pw); px++)
        for (let py = top + 5; py < belt - 1; py++)
          b.set(px, py, py === belt - 2 ? tn(RUST, 2) : tn(RUST, 3));
    }
    x += pw;
    k++;
  }
  // missile hatches in runs along the upper flank
  for (let hx = towerX1 + 30; hx < w - 8; hx += 7) {
    if (Math.floor(hx / 140) % 3 === 1) continue;
    b.rect(hx, top + 6, 4, 2, G(1));
    b.hline(hx, hx + 3, top + 8, G(4));
  }
  // the name, small along the flank, and no-step marks by the tower
  const name = 'EMBER IN THE DARK';
  for (let nx = towerX1 + 70; nx + stencilWidth(name) < w - 20; nx += 900) {
    b.rect(nx - 3, top + 4, stencilWidth(name) + 6, 9, G(3));
    stencil(b, name, nx, top + 6, tn(IVORY, 4));
  }
  stencil(b, 'NO STEP', towerX1 + 8, top + 6, G(5));

  // --- the Kindling gallery: eight empty cradles, hazard-banded --------------------------------------------------
  b.rect(0, gTop, w, gBot - gTop, G(1));
  b.hline(0, w - 1, gBot, G(4));
  const n = 8;
  const span = w / n;
  for (let i = 0; i < n; i++) {
    const cx = Math.round(span * (i + 0.5));
    const cw = Math.min(160, Math.round(span * 0.72));
    const x0 = cx - (cw >> 1);
    const y0 = gTop + 4;
    const h = gBot - y0 - 1;
    // the opening
    b.rect(x0, y0, cw, h, tn(HULL, 0));
    // hazard lintel with the cradle's number, jambs
    for (let px = x0; px < x0 + cw; px++)
      for (let py = y0 - 3; py < y0; py++)
        b.set(px, py, ((px + py) >> 2) % 2 ? tn(ORANGE, 3) : OUTLINE);
    b.vline(x0, y0, y0 + h - 1, tn(ORANGE, 2));
    b.vline(x0 + cw - 1, y0, y0 + h - 1, tn(ORANGE, 1));
    const label = `K-${String(i * 2 + 1).padStart(2, '0')}`;
    const lw = stencilWidth(label);
    b.rect(cx - (lw >> 1) - 2, y0 + 2, lw + 4, 9, tn(HULL, 1));
    stencil(b, label, cx - (lw >> 1), y0 + 4, tn(IVORY, 4));
    // the empty cradle: a floor rail, two claws open, an umbilical hanging, a dim work lamp
    const fy = y0 + h - 4;
    b.hline(x0 + 8, x0 + cw - 9, fy, tn(HULL, 3));
    b.hline(x0 + 8, x0 + cw - 9, fy + 1, tn(HULL, 2));
    for (const ax of [x0 + 18, x0 + cw - 19]) {
      b.vline(ax, fy - 6, fy - 1, tn(HULL, 3));
      b.set(ax + (ax < cx ? 1 : -1), fy - 6, tn(HULL, 3));
      b.set(ax + (ax < cx ? 2 : -2), fy - 7, tn(HULL, 3));
    }
    for (let j = 0; j < 9; j++)
      b.set(cx + 10 + Math.round(Math.sin(j * 0.5) * 2), y0 + 12 + j, tn(HULL, 2));
    b.rect(cx - 30, y0 + 12, 3, 2, i % 3 === 1 ? tn(HULL, 2) : tn(AMBER, 1));
    // chevrons on the cradle floor
    for (let px = x0 + 4; px < x0 + cw - 4; px++)
      if (((px >> 2) & 1) === 0) b.set(px, fy + 2, tn(ORANGE, 1));
  }
}
