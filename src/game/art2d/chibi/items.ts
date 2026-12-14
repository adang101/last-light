/**
 * Hand tools of the colonists, drawn in 2D around the grip: the grip is at the origin and +x runs along the
 * forearm (the tool's handle continues the forearm line). `paintItem` places and rotates one.
 */
import type { Ctx, Pt } from './geom';
import {
  boxShape,
  ngonShape,
  slabShape,
  fillFlat,
  mix,
  paint,
  polyShape,
  strokeLine,
} from './geom';
import { LEATHER, STEEL } from './palette';
import type { Tool } from './types';

const WOOD = 0x8a5a34;
const DARK = 0x3a3a40;

function wrench(ctx: Ctx): void {
  const handle = slabShape({ x: -4, y: 0 }, { x: 13, y: 0 }, 1.9, 1.9, 0.3);
  const head = polyShape(
    [
      { x: 12, y: -4.6 },
      { x: 18, y: -5 },
      { x: 18, y: -1.6 },
      { x: 15, y: -1.4 },
      { x: 15, y: 1.4 },
      { x: 18, y: 1.6 },
      { x: 18, y: 5 },
      { x: 12, y: 4.6 },
    ],
    0.5,
  );
  paint(ctx, [handle, head], STEEL, { k: 0.8, h: 0.8 });
  fillFlat(ctx, slabShape({ x: -3, y: 0 }, { x: 6, y: 0 }, 1.9, 1.9, 0.3), 0xc8482c, handle);
}

function clipboard(ctx: Ctx): void {
  paint(ctx, boxShape(5, 4, 11, 14, 1.2, 0.2), LEATHER, { k: 0.8, h: 0.6 });
  paint(ctx, boxShape(5, 4.6, 9, 11.5, 0.6, 0.2), 0xf2ead8, { flat: true, lw: 0.5 });
  for (let i = 0; i < 4; i++) {
    const y = 1 + i * 2.6;
    strokeLine(
      ctx,
      [
        { x: 2.2 - y * 0.2 + 0.4, y },
        { x: 7.8 - y * 0.2 + 0.4, y: y + 1.1 },
      ],
      0x8a8478,
      0.5,
    );
  }
  paint(ctx, boxShape(4.2, -2.6, 4.5, 2, 0.4, 0.2), STEEL, { k: 0.3, h: 0.3, lw: 0.6 });
}

function ladle(ctx: Ctx): void {
  paint(ctx, slabShape({ x: -3, y: 0 }, { x: 15, y: 0 }, 1.2, 1.2, 0.3), STEEL, { k: 0.4, h: 0.4 });
  paint(ctx, ngonShape(18.5, 1.5, 4.2, 8, Math.PI / 8, 0.8), STEEL, { k: 1, h: 0.8 });
}

function trowel(ctx: Ctx): void {
  paint(ctx, slabShape({ x: -3, y: 0 }, { x: 5, y: 0 }, 1.9, 1.9, 0.3), WOOD, { k: 0.6, h: 0.6 });
  paint(
    ctx,
    polyShape(
      [
        { x: 6, y: -3 },
        { x: 16, y: 0 },
        { x: 6, y: 3 },
      ],
      0.4,
    ),
    STEEL,
    { k: 0.7, h: 0.7 },
  );
}

function pick(ctx: Ctx): void {
  paint(ctx, slabShape({ x: -4, y: 0 }, { x: 19, y: 0 }, 1.7, 1.7, 0.3), WOOD, { k: 0.6, h: 0.6 });
  const head = polyShape(
    [
      { x: 17, y: -1.8 },
      { x: 18, y: -9 },
      { x: 22, y: -3 },
      { x: 22, y: 3 },
      { x: 18, y: 9 },
      { x: 17, y: 1.8 },
    ],
    0.6,
  );
  paint(ctx, head, STEEL, { k: 0.8, h: 0.8 });
}

function tablet(ctx: Ctx): void {
  paint(ctx, boxShape(4, 3, 9, 13, 1.4, 0.15), DARK, { k: 0.5, h: 0.5 });
  fillFlat(ctx, boxShape(4, 2.6, 7, 10, 0.6, 0.15), 0x58c8d8);
  fillFlat(ctx, boxShape(3, 0, 4, 1, 0.3, 0.15), 0xe8fbff);
  fillFlat(ctx, boxShape(3.6, 3, 5, 1, 0.3, 0.15), 0xe8fbff, undefined, 0.7);
}

function rifle(ctx: Ctx): void {
  paint(ctx, boxShape(8, 0, 26, 3.6, 1, 0), DARK, { k: 0.6, h: 0.6 });
  paint(ctx, boxShape(-5, 1, 8, 4.4, 1.2, 0.1), WOOD, { k: 0.6, h: 0.6 });
  paint(ctx, boxShape(6, 4, 3, 6, 0.6, 0.2), DARK, { k: 0.4, h: 0.4 });
}

/** A carried crate, centred on `c`. */
export function paintCrate(ctx: Ctx, c: Pt): void {
  const box = boxShape(c.x, c.y, 18, 13, 1.4);
  paint(ctx, box, 0x9a7648, { k: 1.2, h: 1 });
  strokeLine(
    ctx,
    [
      { x: c.x - 9, y: c.y - 2 },
      { x: c.x + 9, y: c.y - 2 },
    ],
    mix(0x9a7648, 0x000000, 0.3),
    0.8,
    { clip: box },
  );
  strokeLine(
    ctx,
    [
      { x: c.x - 9, y: c.y + 3 },
      { x: c.x + 9, y: c.y + 3 },
    ],
    mix(0x9a7648, 0x000000, 0.3),
    0.8,
    { clip: box },
  );
  fillFlat(ctx, ngonShape(c.x, c.y - 4.4, 1.6, 4, Math.PI / 4), 0xd8c8a0, box);
}

/** Draws a tool held in the hand at `hand`, along direction `dir` (radians, screen space). */
export function paintItem(ctx: Ctx, tool: Tool, hand: Pt, dir: number): void {
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(dir);
  // a tool held towards the left is flipped so it is never upside down
  if (Math.cos(dir) < 0) ctx.scale(1, -1);
  switch (tool) {
    case 'wrench':
      wrench(ctx);
      break;
    case 'clipboard':
      clipboard(ctx);
      break;
    case 'ladle':
      ladle(ctx);
      break;
    case 'trowel':
      trowel(ctx);
      break;
    case 'pick':
      pick(ctx);
      break;
    case 'tablet':
      tablet(ctx);
      break;
    case 'rifle':
      rifle(ctx);
      break;
    case 'none':
    case 'crate':
      break;
  }
  ctx.restore();
}
