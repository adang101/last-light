/** Held items: drawn in a local frame with the grip at the origin and +x along the forearm. */
import type { Ctx, Pt, Shape } from '../geom';
import { boxShape, capsuleShape, circleShape, fillFlat, mix, paint, polyShape } from '../geom';
import { STEEL } from '../palette';
import type { Tool } from '../types';

const WOOD = 0x8a5e3a;

function wrench(c: Ctx): void {
  const cx = 17;
  const pts: Pt[] = [];
  const N = 9;
  for (let k = 0; k <= N; k++) {
    const a = (32 + (k / N) * 296) * (Math.PI / 180);
    pts.push({ x: cx + 5.4 * Math.cos(a), y: 5.4 * Math.sin(a) });
  }
  pts.push({ x: cx + 1.2, y: -2.7 }, { x: cx + 1.2, y: 2.7 });
  paint(c, [boxShape(7, 0, 20, 3.4, 1.5), polyShape(pts, 0)], STEEL, { k: 1, h: 0.8, lw: 1.1 });
}

function clipboard(c: Ctx): void {
  paint(c, boxShape(6, 0, 15, 11.5, 1.2), 0x8a6a46, { k: 1.2, h: 0.9, lw: 1.1 });
  fillFlat(c, boxShape(7, 0, 12, 8.6, 0.6), 0xe9e4d2);
  for (const y of [-2.4, 0, 2.4]) fillFlat(c, boxShape(7.6, y, 8.2, 0.7, 0.3), 0x8a8478);
  paint(c, boxShape(0.2, 0, 2.8, 5.2, 0.8), STEEL, { flat: true, lw: 0.9 });
}

function ladle(c: Ctx): void {
  paint(c, [capsuleShape({ x: -2, y: 0 }, { x: 17, y: 0 }, 1.25, 1.25)], WOOD, {
    k: 0.8,
    h: 0.6,
    lw: 1,
  });
  paint(c, circleShape(19.5, 0, 4.6), STEEL, { k: 1.2, h: 1, lw: 1.1 });
  fillFlat(c, circleShape(19.9, 0, 2.9), mix(STEEL, 0x000000, 0.4));
}

function trowel(c: Ctx): void {
  paint(c, [capsuleShape({ x: -2, y: 0 }, { x: 6, y: 0 }, 1.5, 1.5)], WOOD, {
    k: 0.8,
    h: 0.6,
    lw: 1,
  });
  paint(
    c,
    polyShape(
      [
        { x: 6, y: -2.8 },
        { x: 11, y: -3.4 },
        { x: 18, y: 0 },
        { x: 11, y: 3.4 },
        { x: 6, y: 2.8 },
      ],
      0.3,
    ),
    STEEL,
    { k: 1, h: 0.8, lw: 1.1 },
  );
}

function pick(c: Ctx): void {
  paint(c, [capsuleShape({ x: -3, y: 0 }, { x: 19, y: 0 }, 1.5, 1.5)], WOOD, {
    k: 1,
    h: 0.7,
    lw: 1.1,
  });
  const arc: Pt[] = [];
  for (let k = 0; k <= 6; k++) {
    const t = (k / 6) * 2 - 1;
    arc.push({ x: 19.5 - t * t * 4.2, y: t * 10 });
  }
  const shapes: Shape[] = [];
  for (let k = 0; k < arc.length - 1; k++)
    shapes.push(
      capsuleShape(
        arc[k]!,
        arc[k + 1]!,
        1.9 - Math.abs(k - 3) * 0.1,
        1.9 - Math.abs(k - 2.5) * 0.1,
      ),
    );
  paint(c, shapes, STEEL, { k: 1, h: 0.8, lw: 1.1 });
}

function tablet(c: Ctx): void {
  paint(c, boxShape(6, 0, 12, 9.2, 1.2), 0x3a3f48, { k: 1, h: 0.8, lw: 1.1 });
  fillFlat(c, boxShape(6.4, 0, 9.6, 7, 0.6), 0x5fd4de);
  fillFlat(c, boxShape(5.4, -1.4, 5, 0.9, 0.3), 0xd8f6f8);
}

function rifle(c: Ctx): void {
  const dark = 0x3a3f46;
  paint(
    c,
    [
      boxShape(-5.5, 1.2, 11, 4.4, 1.2),
      boxShape(4, 0, 12, 4.6, 1),
      boxShape(16.5, -0.4, 13, 2, 0.6),
      boxShape(2.4, 4.4, 3.6, 6, 0.8),
    ],
    dark,
    { k: 1, h: 0.8, lw: 1.1 },
  );
  fillFlat(c, boxShape(6, -1.2, 8, 0.9, 0.3), mix(dark, 0xffffff, 0.2));
}

export function paintItem(c: Ctx, tool: Tool, at: Pt, angle: number): void {
  if (tool === 'none' || tool === 'crate') return;
  c.save();
  c.translate(at.x, at.y);
  c.rotate(angle);
  switch (tool) {
    case 'wrench':
      wrench(c);
      break;
    case 'clipboard':
      clipboard(c);
      break;
    case 'ladle':
      ladle(c);
      break;
    case 'trowel':
      trowel(c);
      break;
    case 'pick':
      pick(c);
      break;
    case 'tablet':
      tablet(c);
      break;
    case 'rifle':
      rifle(c);
      break;
  }
  c.restore();
}

/** A wooden crate centred at `at` (carried with both hands). */
export function paintCrate(c: Ctx, at: Pt): void {
  paint(c, boxShape(at.x, at.y, 19, 14, 1.4), WOOD, { k: 1.6, h: 1.1 });
  for (const dy of [-3.6, 0, 3.6])
    fillFlat(c, boxShape(at.x, at.y + dy, 17, 0.9, 0.3), mix(WOOD, 0x000000, 0.35));
  fillFlat(c, boxShape(at.x - 7, at.y, 1.4, 12, 0.3), mix(WOOD, 0x000000, 0.25));
  fillFlat(c, boxShape(at.x + 7, at.y, 1.4, 12, 0.3), mix(WOOD, 0x000000, 0.25));
}
