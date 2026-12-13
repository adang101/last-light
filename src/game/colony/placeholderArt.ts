/**
 * Flat, hand-drawn placeholder for every colony texture (see art.ts). It needs no WebGL, so it is the
 * fallback when the 3D bake is unavailable, and the art the scene runs on before the bake lands. The
 * look follows the art direction: concrete greys, rust and earth browns, muted olive; colonists carry the
 * saturated colour so they stand out from the map.
 */
import { GRID_WIDTH } from '../../data/colony/balance';
import { ROOMS } from '../../data/colony/rooms';
import { RESOURCE_IDS } from '../../shared/colony/types';
import type { ResourceId, RoomTypeId, Tier } from '../../shared/colony/types';
import { ctx2d, hash2, makeCanvas, rgb } from '../art/draw';
import {
  BACKDROP_H,
  BAY_INSET,
  CELL_H,
  CELL_W,
  COLONIST_FRAMES,
  COLONIST_H,
  COLONIST_VARIANTS,
  COLONIST_W,
  LIFT_CAR_H,
  LIFT_CAR_W,
  LIFT_HEAD_H,
  LIFT_W,
  ROCK_VARIANTS,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  SIDE_MARGIN_R,
  SLAB_H,
  colonyKeys,
} from './art';
import type { ColonistPose, ColonyArtSource } from './art';

/** Frame names of one colonist spritesheet, in sheet order (left to right). */
export function colonistFrameNames(): string[] {
  const names: string[] = [];
  for (const pose of ['idle', 'walk', 'work'] as const) {
    for (let i = 0; i < COLONIST_FRAMES[pose]; i++) names.push(`${pose}${i}`);
  }
  return names;
}

export type TextureSpec =
  | { kind: 'room'; key: string; w: number; h: number; type: RoomTypeId; tier: Tier; cells: number }
  | { kind: 'construction'; key: string; w: number; h: number; cells: number }
  | { kind: 'rock'; key: string; w: number; h: number; variant: number }
  | {
      kind:
        | 'empty'
        | 'surface'
        | 'slab'
        | 'backdrop'
        | 'liftShaft'
        | 'liftPit'
        | 'liftCar'
        | 'liftHead';
      key: string;
      w: number;
      h: number;
    }
  | { kind: 'tray'; key: string; w: number; h: number; resource: ResourceId }
  | { kind: 'colonist'; key: string; w: number; h: number; variant: number; frames: string[] };

const roomW = (cells: number) => cells * CELL_W + 2 * ROOM_PAD_X;
const roomH = CELL_H + ROOM_PAD_TOP;
export const TRAY_SIZE = 36;

/** Every texture the colony scene can ask for, in logical (CSS) pixels. */
export function placeholderSpecs(): TextureSpec[] {
  const out: TextureSpec[] = [];
  for (const def of ROOMS) {
    for (const tier of [1, 2] as const) {
      for (let cells = def.minCells; cells <= def.maxCells; cells++) {
        out.push({
          kind: 'room',
          key: colonyKeys.room(def.id, tier, cells),
          w: roomW(cells),
          h: roomH,
          type: def.id,
          tier,
          cells,
        });
      }
    }
  }
  for (let cells = 1; cells <= 3; cells++) {
    out.push({
      kind: 'construction',
      key: colonyKeys.construction(cells),
      w: roomW(cells),
      h: roomH,
      cells,
    });
  }
  for (let variant = 0; variant < ROCK_VARIANTS; variant++) {
    out.push({ kind: 'rock', key: colonyKeys.rock(variant), w: CELL_W, h: CELL_H, variant });
  }
  out.push(
    { kind: 'empty', key: colonyKeys.empty, w: CELL_W, h: CELL_H },
    { kind: 'surface', key: colonyKeys.surface, w: CELL_W, h: CELL_H },
    { kind: 'slab', key: colonyKeys.slab, w: CELL_W, h: SLAB_H },
    {
      kind: 'backdrop',
      key: colonyKeys.backdrop,
      w: LIFT_W + GRID_WIDTH * CELL_W + SIDE_MARGIN_R,
      h: BACKDROP_H + CELL_H,
    },
    { kind: 'liftShaft', key: colonyKeys.liftShaft, w: LIFT_W, h: CELL_H + SLAB_H },
    { kind: 'liftPit', key: colonyKeys.liftPit, w: LIFT_W, h: SLAB_H },
    { kind: 'liftCar', key: colonyKeys.liftCar, w: LIFT_CAR_W, h: LIFT_CAR_H },
    { kind: 'liftHead', key: colonyKeys.liftHead, w: LIFT_W, h: LIFT_HEAD_H },
  );
  for (const resource of RESOURCE_IDS) {
    out.push({
      kind: 'tray',
      key: colonyKeys.tray(resource),
      w: TRAY_SIZE,
      h: TRAY_SIZE,
      resource,
    });
  }
  const frames = colonistFrameNames();
  for (let variant = 0; variant < COLONIST_VARIANTS; variant++) {
    out.push({
      kind: 'colonist',
      key: colonyKeys.colonist(variant),
      w: COLONIST_W * frames.length,
      h: COLONIST_H,
      variant,
      frames,
    });
  }
  return out;
}

// --- palette -------------------------------------------------------------------------------------------
const C = {
  ink: 0x0d0f12,
  rockDark: 0x2b2824,
  rock: 0x3d3730,
  rockLight: 0x544b40,
  concrete: 0x6b6f70,
  concreteDark: 0x474b4d,
  steel: 0x8a929a,
  rust: 0x8a4f2c,
  rustDark: 0x5a3320,
  olive: 0x6b7a4a,
  oliveDark: 0x3f4a2c,
  ochre: 0xc79a3a,
  glow: 0xe8b04a,
  screen: 0x6fc4d8,
  wood: 0x7a5a3a,
};

type Ctx = CanvasRenderingContext2D;

function box(ctx: Ctx, x: number, y: number, w: number, h: number, color: number, a = 1): void {
  ctx.fillStyle = rgb(color, a);
  ctx.fillRect(x, y, w, h);
}

function vgrad(ctx: Ctx, x: number, y: number, w: number, h: number, top: number, bot: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, rgb(top));
  g.addColorStop(1, rgb(bot));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

// --- rock, cells, slab, backdrop -----------------------------------------------------------------------
function drawRock(ctx: Ctx, w: number, h: number, variant: number): void {
  const seed = 3 + variant * 7;
  vgrad(ctx, 0, 0, w, h, C.rock, C.rockDark);
  // strata: a few wavy bands of lighter and darker rock, different per variant
  const bands = 3 + (variant % 2);
  for (let b = 0; b < bands; b++) {
    const y0 = ((b + 0.4 + hash2(b, seed, 6) * 0.5) * h) / bands;
    ctx.fillStyle = rgb(b % 2 === 0 ? C.rockLight : C.ink, 0.22);
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (let x = 0; x <= w; x += 22) ctx.lineTo(x, y0 + Math.sin(x / 31 + seed + b) * 4);
    ctx.lineTo(w, y0 + 7 + hash2(b, seed, 7) * 8);
    ctx.lineTo(0, y0 + 9);
    ctx.fill();
  }
  for (let i = 0; i < 22; i++) {
    const x = hash2(i, seed, 1) * w;
    const y = hash2(i, seed, 2) * h;
    const r = 5 + hash2(i, seed, 3) * 14;
    ctx.fillStyle = rgb(hash2(i, seed, 4) > 0.5 ? C.rockLight : C.ink, 0.3);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.6, hash2(i, seed, 5) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // rock bolts and mesh in a loose grid
  ctx.fillStyle = rgb(C.steel, 0.55);
  for (let gy = 0; gy < 3; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const bx = 18 + gx * (w / 4) + hash2(gx, gy + variant * 3, 8) * 8;
      const by = 16 + gy * (h / 3) + hash2(gx, gy + variant * 3, 9) * 8;
      ctx.fillRect(bx, by, 4, 4);
    }
  }
  ctx.strokeStyle = rgb(C.ink, 0.5);
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

function drawEmpty(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, C.rockDark, 0x1c1a17);
  box(ctx, 0, h - 14, w, 14, C.concreteDark);
  box(ctx, 0, h - 14, w, 2, C.concrete, 0.6);
  ctx.strokeStyle = rgb(C.concrete, 0.18);
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(5.5, 5.5, w - 11, h - 11);
  ctx.setLineDash([]);
}

function drawSurface(ctx: Ctx, w: number, h: number): void {
  // open air above (the backdrop shows through); only the ground strip is drawn: earth and a concrete apron
  vgrad(ctx, 0, h - 26, w, 26, C.rustDark, 0x2e1c12);
  box(ctx, 0, h - 26, w, 4, C.concrete);
  box(ctx, 0, h - 22, w, 2, C.ink, 0.35);
  for (let i = 0; i < 7; i++) {
    box(ctx, 8 + i * 22, h - 46, 3, 24, C.concreteDark);
  }
  box(ctx, 6, h - 40, w - 12, 2, C.concreteDark);
  box(ctx, 6, h - 30, w - 12, 2, C.concreteDark);
}

function drawSlab(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, C.rockLight, C.rockDark);
  box(ctx, 0, 0, w, 2, C.concrete, 0.7);
  box(ctx, 0, h - 3, w, 3, C.ink, 0.55);
  for (let i = 0; i < 6; i++)
    box(ctx, hash2(i, 9, 1) * w, 4 + hash2(i, 9, 2) * 8, 10, 2, C.ink, 0.3);
}

function drawBackdrop(ctx: Ctx, w: number, h: number): void {
  // low dusk sky, desaturated: slate to a rust horizon
  vgrad(ctx, 0, 0, w, h, 0x2a3138, 0x6a4a3a);
  for (let i = 0; i < 40; i++) {
    box(ctx, hash2(i, 3, 1) * w, hash2(i, 3, 2) * h * 0.5, 2, 2, 0xc4cacf, 0.35);
  }
  // far canyon walls
  ctx.fillStyle = rgb(0x3a2e29);
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 40) {
    ctx.lineTo(x, h - 150 - hash2(x / 40, 5, 1) * 90);
  }
  ctx.lineTo(w, h);
  ctx.fill();
  // near rim with ash drifts
  ctx.fillStyle = rgb(0x2b2420);
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 30) {
    ctx.lineTo(x, h - 60 - hash2(x / 30, 6, 1) * 40);
  }
  ctx.lineTo(w, h);
  ctx.fill();
  // smoke column
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, rgb(0x1a1d20, 0));
  g.addColorStop(1, rgb(0x1a1d20, 0.5));
  ctx.fillStyle = g;
  ctx.fillRect(w * 0.7, 0, 46, h - 90);
}

// --- rooms ---------------------------------------------------------------------------------------------
const WALL: Record<RoomTypeId, [number, number]> = {
  command_bunker: [0x4a5159, 0x2c3238],
  quarters: [0x5a5448, 0x38342c],
  mess_hall: [0x5c5145, 0x3a3128],
  reactor: [0x4c5254, 0x2a2f31],
  hydroponics: [0x445042, 0x252d24],
  mine_shaft: [0x4a4038, 0x2a241f],
  lab: [0x485560, 0x28323a],
  storage_depot: [0x55524c, 0x34312c],
};

/** Furniture and machinery inside one cell; (x, y) is the cell's top-left in the texture. */
function decorate(
  ctx: Ctx,
  type: RoomTypeId,
  x: number,
  y: number,
  i: number,
  cells: number,
): void {
  const floor = y + CELL_H - 14;
  switch (type) {
    case 'command_bunker': {
      box(ctx, x + 14, y + 20, CELL_W - 28, 34, C.ink, 0.7);
      box(ctx, x + 18, y + 24, CELL_W - 36, 26, C.screen, 0.28);
      for (let k = 0; k < 4; k++) box(ctx, x + 26 + k * 28, y + 30, 18, 3, C.screen, 0.7);
      box(ctx, x + 30, floor - 28, CELL_W - 60, 14, C.concreteDark);
      box(ctx, x + 30, floor - 30, CELL_W - 60, 4, C.concrete);
      if (i === 1) box(ctx, x + CELL_W / 2 - 3, y + 6, 6, 14, C.ochre);
      break;
    }
    case 'quarters':
      for (let b = 0; b < 2; b++) {
        const bx = x + 14 + b * 70;
        box(ctx, bx, floor - 64, 56, 4, C.steel);
        box(ctx, bx, floor - 64, 56, 22, C.oliveDark);
        box(ctx, bx + 3, floor - 60, 20, 10, 0xb9b2a0);
        box(ctx, bx, floor - 30, 56, 22, C.oliveDark);
        box(ctx, bx + 3, floor - 26, 20, 10, 0xb9b2a0);
        box(ctx, bx, floor - 8, 56, 3, C.steel);
        box(ctx, bx - 2, floor - 64, 3, 60, C.steel);
      }
      break;
    case 'mess_hall':
      box(ctx, x + 12, floor - 26, CELL_W - 24, 6, C.wood);
      box(ctx, x + 22, floor - 20, 5, 20, C.wood);
      box(ctx, x + CELL_W - 27, floor - 20, 5, 20, C.wood);
      for (let k = 0; k < 3; k++) box(ctx, x + 28 + k * 36, floor - 32, 14, 6, 0xb9b2a0);
      box(ctx, x + 16, y + 22, CELL_W - 32, 14, C.rustDark);
      break;
    case 'reactor': {
      box(ctx, x + CELL_W / 2 - 22, floor - 78, 44, 74, C.concreteDark);
      box(ctx, x + CELL_W / 2 - 14, floor - 70, 28, 58, C.glow, 0.85);
      box(ctx, x + CELL_W / 2 - 14, floor - 70, 28, 8, 0xfff0c0, 0.7);
      box(ctx, x + 10, floor - 40, 20, 4, C.steel);
      box(ctx, x + CELL_W - 30, floor - 54, 20, 4, C.steel);
      box(ctx, x + 10, y + 16, 4, floor - y - 20, C.rust);
      break;
    }
    case 'hydroponics':
      box(ctx, x + 8, y + 14, CELL_W - 16, 4, 0xcfd6b0, 0.9);
      for (let r = 0; r < 2; r++) {
        const ry = floor - 56 + r * 30;
        box(ctx, x + 10, ry + 14, CELL_W - 20, 6, C.concreteDark);
        for (let k = 0; k < 7; k++) {
          const px = x + 16 + k * 20;
          box(ctx, px, ry + 2 - (k % 3) * 2, 8, 14 + (k % 3) * 2, C.olive);
          box(ctx, px + 2, ry - 2 - (k % 3) * 2, 4, 6, 0x9bb35c);
        }
      }
      break;
    case 'mine_shaft':
      box(ctx, x + 20, floor - 76, CELL_W - 40, 76, C.ink, 0.85);
      box(ctx, x + 14, floor - 80, 8, 80, C.wood);
      box(ctx, x + CELL_W - 22, floor - 80, 8, 80, C.wood);
      box(ctx, x + 14, floor - 84, CELL_W - 28, 8, C.wood);
      box(ctx, x + 6, floor - 4, CELL_W - 12, 3, C.steel);
      box(ctx, x + 50, floor - 22, 40, 16, C.rust);
      box(ctx, x + 56, floor - 8, 8, 8, C.ink);
      box(ctx, x + 76, floor - 8, 8, 8, C.ink);
      break;
    case 'lab':
      box(ctx, x + 10, floor - 30, CELL_W - 20, 8, C.concrete);
      box(ctx, x + 14, floor - 22, 6, 22, C.concreteDark);
      box(ctx, x + CELL_W - 20, floor - 22, 6, 22, C.concreteDark);
      for (let k = 0; k < 3; k++) {
        box(ctx, x + 18 + k * 44, floor - 64, 32, 30, C.ink);
        box(ctx, x + 21 + k * 44, floor - 61, 26, 24, C.screen, 0.55);
      }
      break;
    case 'storage_depot':
      for (let r = 0; r < 3; r++) {
        for (let k = 0; k < 3 - r; k++) {
          const bx = x + 12 + k * 46 + r * 23;
          const by = floor - 40 * (r + 1);
          box(ctx, bx, by, 42, 38, C.wood);
          box(ctx, bx, by + 17, 42, 4, C.rustDark);
          box(ctx, bx + 19, by, 4, 38, C.rustDark);
        }
      }
      break;
  }
  if (cells > 1 && i > 0) box(ctx, x - 1, y, 2, CELL_H - 14, C.ink, 0.25);
}

/** The thin light strip under each room's ceiling: the room family's muted colour. */
const FAMILY: Record<RoomTypeId, number> = {
  command_bunker: 0x6fc4d8,
  quarters: 0xe0a64a,
  mess_hall: 0xe0a64a,
  reactor: 0xd9a441,
  hydroponics: 0x9bb35c,
  mine_shaft: 0xc79a3a,
  lab: 0x8fd0e0,
  storage_depot: 0xb7c0c8,
};
const GUNMETAL = 0x30363c;

/** A bulkhead door half in the rock band at one end of a room (its neighbour draws the other half). */
function drawDoor(ctx: Ctx, x: number, floorY: number): void {
  const dw = BAY_INSET - 2;
  box(ctx, x, floorY - 54, dw, 54, GUNMETAL);
  box(ctx, x + 1, floorY - 52, dw - 2, 50, C.oliveDark);
  box(ctx, x + 1, floorY - 36, dw - 2, 3, C.ochre, 0.8);
  box(ctx, x + dw / 2 - 1, floorY - 52, 2, 50, C.ink, 0.45);
}

function drawRoom(ctx: Ctx, spec: Extract<TextureSpec, { kind: 'room' }>): void {
  const { type, tier, cells, w, h } = spec;
  const [top, bot] = WALL[type];
  const mx0 = ROOM_PAD_X + BAY_INSET;
  const modW = cells * CELL_W - 2 * BAY_INSET;
  const mx1 = mx0 + modW;
  // the bay: reinforced rock all round, a steel beam above
  vgrad(ctx, 0, 0, w, h, C.rock, C.rockDark);
  for (let k = 0; k < 4; k++)
    box(
      ctx,
      hash2(k, cells, 3) * w,
      ROOM_PAD_TOP + hash2(k, type.length, 4) * (h - 40),
      3,
      3,
      C.steel,
      0.5,
    );
  box(ctx, 0, 0, w, ROOM_PAD_TOP, C.concreteDark);
  box(ctx, 0, 0, w, 2, C.concrete, 0.7);
  box(ctx, 0, ROOM_PAD_TOP - 2, w, 2, C.ink, 0.6);
  // module: gunmetal frame, wall, floor
  box(ctx, mx0 - 2, ROOM_PAD_TOP, modW + 4, CELL_H, GUNMETAL);
  vgrad(ctx, mx0, ROOM_PAD_TOP + 5, modW, CELL_H - 5, top, bot);
  const fy = ROOM_PAD_TOP + CELL_H - 14;
  box(ctx, mx0, fy, modW, 14, C.concreteDark);
  box(ctx, mx0, fy, modW, 2, C.steel, 0.5);
  // ceiling lamps and the family light strip (the middle stays plain for the live sign plate)
  for (let i = 0; i < cells; i++) {
    box(ctx, ROOM_PAD_X + i * CELL_W + CELL_W / 2 - 14, ROOM_PAD_TOP + 5, 28, 3, 0xe8e2c8, 0.8);
  }
  const mid = (mx0 + mx1) / 2;
  box(ctx, mx0 + 6, ROOM_PAD_TOP + 7, Math.max(0, mid - 72 - mx0 - 6), 2, FAMILY[type], 0.6);
  box(ctx, mid + 72, ROOM_PAD_TOP + 7, Math.max(0, mx1 - 6 - mid - 72), 2, FAMILY[type], 0.6);
  box(ctx, mid - 70, ROOM_PAD_TOP + 11, 140, 22, C.ink, 0.28);
  for (let i = 0; i < cells; i++) {
    decorate(ctx, type, ROOM_PAD_X + i * CELL_W, ROOM_PAD_TOP, i, cells);
  }
  // rock bands over the ends again so nothing spills into the bay; chamfered top corners
  for (const x of [ROOM_PAD_X, mx1]) {
    vgrad(ctx, x, ROOM_PAD_TOP, BAY_INSET, CELL_H, C.rock, C.rockDark);
    box(ctx, x === mx1 ? x : x + BAY_INSET - 1, ROOM_PAD_TOP, 1, CELL_H, C.ink, 0.5);
  }
  ctx.fillStyle = rgb(C.rock);
  for (const [cx, dir] of [
    [mx0 - 2, 1],
    [mx1 + 2, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx, ROOM_PAD_TOP);
    ctx.lineTo(cx + dir * 12, ROOM_PAD_TOP);
    ctx.lineTo(cx, ROOM_PAD_TOP + 12);
    ctx.fill();
  }
  drawDoor(ctx, ROOM_PAD_X + 1, ROOM_PAD_TOP + CELL_H);
  drawDoor(ctx, ROOM_PAD_X + cells * CELL_W - BAY_INSET + 1, ROOM_PAD_TOP + CELL_H);
  if (tier === 2) {
    // tier 2: armour plates and a reinforced frame in the one muted accent
    box(ctx, mx0, fy - 2, modW, 3, C.ochre);
    box(ctx, mx0 - 2, ROOM_PAD_TOP + 12, 3, CELL_H - 40, C.ochre, 0.7);
    box(ctx, mx1 - 1, ROOM_PAD_TOP + 12, 3, CELL_H - 40, C.ochre, 0.7);
  }
  ctx.strokeStyle = rgb(C.ink, 0.8);
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

function drawConstruction(ctx: Ctx, w: number, h: number): void {
  const x0 = ROOM_PAD_X + BAY_INSET;
  const inner = w - 2 * (ROOM_PAD_X + BAY_INSET);
  box(ctx, x0, ROOM_PAD_TOP, inner, h - ROOM_PAD_TOP, C.ink, 0.38);
  ctx.strokeStyle = rgb(C.ochre, 0.9);
  ctx.lineWidth = 3;
  const posts = Math.max(2, Math.round(inner / 56));
  for (let i = 0; i <= posts; i++) {
    const px = x0 + (inner * i) / posts;
    ctx.beginPath();
    ctx.moveTo(px, ROOM_PAD_TOP);
    ctx.lineTo(px, h);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  for (let i = 0; i < posts; i++) {
    const xa = x0 + (inner * i) / posts;
    const xb = x0 + (inner * (i + 1)) / posts;
    ctx.beginPath();
    ctx.moveTo(xa, h - 16);
    ctx.lineTo(xb, ROOM_PAD_TOP + 8);
    ctx.moveTo(xa, ROOM_PAD_TOP + 8);
    ctx.lineTo(xb, h - 16);
    ctx.stroke();
  }
  // hazard stripe along the bottom
  for (let x = x0; x < x0 + inner - 8; x += 16) {
    box(ctx, x, h - 8, 8, 6, C.ochre);
    box(ctx, x + 8, h - 8, 8, 6, C.ink);
  }
}

// --- the lift ------------------------------------------------------------------------------------------
function drawLiftShaft(ctx: Ctx, w: number, h: number): void {
  // one underground storey: the deck above it (SLAB_H), then the layer's cell height
  const y0 = SLAB_H;
  vgrad(ctx, 0, 0, w, h, C.rock, C.rockDark);
  const sx = 12;
  const sw = w - 2 * sx;
  box(ctx, sx, 0, sw, h, 0x14171a);
  // guide rails with cross braces
  for (const rx of [sx + 8, sx + sw - 13]) {
    box(ctx, rx, 0, 5, h, C.concreteDark);
    box(ctx, rx, 0, 1, h, C.steel, 0.5);
  }
  ctx.strokeStyle = rgb(C.concreteDark, 0.7);
  ctx.lineWidth = 1.5;
  for (let y = 10; y < h; y += 34) {
    ctx.beginPath();
    ctx.moveTo(sx + 13, y);
    ctx.lineTo(sx + sw - 13, y + 18);
    ctx.stroke();
  }
  box(ctx, w / 2 - 0.5, 0, 1, h, C.steel, 0.5); // the car's cable
  // the deck collar the shaft passes through
  box(ctx, 0, 0, sx, y0, C.rockLight, 0.5);
  box(ctx, w - sx, 0, sx, y0, C.rockLight, 0.5);
  box(ctx, sx - 3, 0, 3, y0, C.concrete);
  box(ctx, w - sx, 0, 3, y0, C.concrete);
  // walkway across the shaft at the layer's floor, so people waiting for the car stand on something
  const fl = y0 + CELL_H;
  box(ctx, sx, fl - 13, sw, 5, C.concreteDark);
  box(ctx, sx, fl - 13, sw, 1, C.steel, 0.6);
  // landing sills where the layer's floor meets the shaft
  box(ctx, 0, fl - 14, sx + 4, 14, C.concreteDark);
  box(ctx, w - sx - 4, fl - 14, sx + 4, 14, C.concreteDark);
  box(ctx, 0, fl - 14, sx + 4, 2, C.steel, 0.6);
  box(ctx, w - sx - 4, fl - 14, sx + 4, 2, C.steel, 0.6);
  box(ctx, w - sx + 3, fl - 60, 4, 8, 0x6fd37a, 0.9); // a call lamp
}

function drawLiftPit(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, C.concreteDark, C.ink);
  box(ctx, 0, 0, w, 3, C.concrete, 0.6);
  for (let x = 14; x < w - 14; x += 16) {
    box(ctx, x, h - 8, 8, 5, C.ochre);
    box(ctx, x + 8, h - 8, 8, 5, C.ink);
  }
  for (const bx of [w / 2 - 26, w / 2 + 14]) {
    box(ctx, bx, 6, 12, 14, C.steel);
    for (let k = 0; k < 3; k++) box(ctx, bx - 2, 9 + k * 4, 16, 1.5, C.ink, 0.6);
  }
}

function drawLiftCar(ctx: Ctx, w: number, h: number): void {
  // a steel cage with an open front: riders stand in it
  box(ctx, 0, 0, w, h, C.ink, 0.5);
  box(ctx, 0, 0, w, 8, GUNMETAL);
  box(ctx, 0, 0, w, 2, C.steel, 0.7);
  box(ctx, w / 2 - 3, -0, 6, 3, C.ink);
  box(ctx, 0, 0, 5, h, GUNMETAL);
  box(ctx, w - 5, 0, 5, h, GUNMETAL);
  box(ctx, 0, h - 12, w, 12, C.concreteDark);
  box(ctx, 0, h - 12, w, 2, C.steel, 0.7);
  for (let x = 8; x < w - 14; x += 12) {
    box(ctx, x, h - 8, 6, 3, C.ochre, 0.8);
  }
  box(ctx, 4, 36, w - 8, 3, C.steel, 0.8); // handrail
  box(ctx, w / 2 - 14, 9, 28, 3, 0xe8e2c8, 0.9); // lamp
  box(ctx, w - 12, 20, 4, 8, 0x6fd37a, 0.9);
  ctx.strokeStyle = rgb(C.ink, 0.8);
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

function drawLiftHead(ctx: Ctx, w: number, h: number): void {
  // an open steel tower over the lift column; everything around the lattice stays transparent
  const cx = w / 2;
  const ground = h;
  box(ctx, 8, ground - 8, w - 16, 8, C.concreteDark); // footing
  box(ctx, 8, ground - 8, w - 16, 2, C.concrete);
  const topY = 34;
  ctx.strokeStyle = rgb(C.concreteDark);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx - 40, ground - 8);
  ctx.lineTo(cx - 10, topY);
  ctx.moveTo(cx + 40, ground - 8);
  ctx.lineTo(cx + 10, topY);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgb(C.steel, 0.75);
  for (let y = ground - 28; y > topY + 20; y -= 26) {
    const k = (ground - 8 - y) / (ground - 8 - topY);
    const hw = 40 - 30 * k;
    ctx.beginPath();
    ctx.moveTo(cx - hw, y);
    ctx.lineTo(cx + hw, y - 26);
    ctx.moveTo(cx + hw, y);
    ctx.lineTo(cx - hw, y - 26);
    ctx.stroke();
    box(ctx, cx - hw, y, 2 * hw, 2, C.concreteDark);
  }
  // ladder on one leg
  box(ctx, cx + 24, topY + 40, 2, ground - topY - 60, C.steel, 0.6);
  for (let y = topY + 46; y < ground - 24; y += 10) box(ctx, cx + 20, y, 10, 1.5, C.steel, 0.6);
  // sheave wheel and cable
  ctx.fillStyle = rgb(C.ink);
  ctx.beginPath();
  ctx.arc(cx, topY - 4, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgb(C.steel);
  ctx.lineWidth = 3;
  ctx.stroke();
  box(ctx, cx - 0.5, topY - 4, 1.5, ground - topY - 4, C.steel, 0.6);
  // floodlight on a bracket
  box(ctx, cx + 10, 6, 22, 7, GUNMETAL);
  box(ctx, cx + 12, 9, 18, 3, 0xf0e6c8, 0.9);
  const glow = ctx.createLinearGradient(0, 12, 0, 90);
  glow.addColorStop(0, rgb(0xf0e6c8, 0.2));
  glow.addColorStop(1, rgb(0xf0e6c8, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.moveTo(cx + 12, 13);
  ctx.lineTo(cx + 30, 13);
  ctx.lineTo(cx + 52, 90);
  ctx.lineTo(cx + 2, 90);
  ctx.fill();
}

// --- trays ---------------------------------------------------------------------------------------------
const TRAY_COLOR: Record<ResourceId, number> = {
  rations: 0x9bb35c,
  alloys: 0xb7c0c8,
  data: 0x6fc4d8,
  cryo: 0xa8dcff,
};

function drawTray(ctx: Ctx, size: number, resource: ResourceId): void {
  const c = size / 2;
  ctx.fillStyle = rgb(C.ink, 0.92);
  ctx.beginPath();
  ctx.arc(c, c, c - 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgb(0xf0e6c8);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = rgb(TRAY_COLOR[resource]);
  switch (resource) {
    case 'rations': // a sprig
      ctx.fillRect(c - 1, c - 2, 2, 11);
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(c - 7, c - 9 + k * 5, 6, 3);
        ctx.fillRect(c + 1, c - 7 + k * 5, 6, 3);
      }
      break;
    case 'alloys': // an ingot
      ctx.beginPath();
      ctx.moveTo(c - 10, c + 6);
      ctx.lineTo(c - 6, c - 6);
      ctx.lineTo(c + 6, c - 6);
      ctx.lineTo(c + 10, c + 6);
      ctx.closePath();
      ctx.fill();
      break;
    case 'data': // a chip
      ctx.fillRect(c - 7, c - 7, 14, 14);
      for (let k = 0; k < 3; k++) {
        ctx.fillRect(c - 10, c - 5 + k * 5, 3, 2);
        ctx.fillRect(c + 7, c - 5 + k * 5, 3, 2);
      }
      break;
    case 'cryo': // a diamond flask
      ctx.beginPath();
      ctx.moveTo(c, c - 10);
      ctx.lineTo(c + 7, c);
      ctx.lineTo(c, c + 10);
      ctx.lineTo(c - 7, c);
      ctx.closePath();
      ctx.fill();
      break;
  }
}

// --- colonists -----------------------------------------------------------------------------------------
const OUTFITS = [0xd89a3c, 0x2fa5b0, 0x5a9ad8, 0xc65a6b, 0x8f74cf, 0x9ac43a, 0xd9dcdf, 0xe07a3a];
const SKINS = [0xe2b48f, 0xc48a62, 0x8d5b3a, 0x5e3b27];
const HAIR = [0x2a1d14, 0x6b4a2a, 0xb8923a, 0x2c2c30];

/** One colonist frame, feet at (x + COLONIST_W / 2, y + COLONIST_H). */
function drawColonist(
  ctx: Ctx,
  ox: number,
  variant: number,
  pose: ColonistPose,
  index: number,
): void {
  const outfit = OUTFITS[variant % OUTFITS.length]!;
  const skin = SKINS[(variant >> 1) % SKINS.length]!;
  const hair = HAIR[(variant >> 2) % HAIR.length]!;
  const cx = ox + COLONIST_W / 2;
  const feet = COLONIST_H - 2;
  let bob: number;
  let legSwing = 0;
  let armFront = 0; // forward swing, px
  let armUp = 0; // raised arm (work)
  if (pose === 'idle') bob = index % 2;
  else if (pose === 'walk') {
    const ph = (index / COLONIST_FRAMES.walk) * Math.PI * 2;
    legSwing = Math.sin(ph) * 7;
    armFront = -Math.sin(ph) * 6;
    bob = Math.abs(Math.cos(ph)) * -1.5;
  } else {
    armUp = index % 2 === 0 ? 10 : 18;
    bob = index % 2;
  }
  ctx.lineJoin = 'round';
  const part = (x: number, y: number, w: number, h: number, color: number) => {
    ctx.fillStyle = rgb(color);
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = rgb(C.ink, 0.9);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  };
  // back arm and legs
  part(cx - 4 + legSwing, feet - 22, 7, 22, 0x2d3036);
  part(cx - 3 - legSwing, feet - 22, 7, 22, 0x3a3e46);
  // torso
  const ty = feet - 46 + bob;
  part(cx - 9, ty, 18, 26, outfit);
  box(ctx, cx - 9, ty + 18, 18, 3, C.ink, 0.4); // belt
  // arm
  const ay = ty + 3;
  if (pose === 'work') {
    part(cx + 6, ay - armUp, 6, 16, outfit);
    part(cx + 8, ay - armUp - 4, 9, 5, C.steel); // tool
  } else part(cx + 6 + armFront, ay, 6, 18, outfit);
  // head
  const hy = ty - 17;
  part(cx - 7, hy, 14, 15, skin);
  if (variant % 2 === 0) {
    part(cx - 8, hy - 3, 16, 7, outfit === 0xd9dcdf ? C.concrete : 0xd9dcdf); // helmet
  } else {
    part(cx - 7, hy - 2, 14, 6, hair);
  }
  box(ctx, cx + 1, hy + 6, 3, 2, C.ink); // eye
}

// --- drawing and registering ---------------------------------------------------------------------------
/** Draw one texture onto a context already scaled to logical pixels. */
export function drawSpec(ctx: Ctx, spec: TextureSpec): void {
  switch (spec.kind) {
    case 'room':
      return drawRoom(ctx, spec);
    case 'construction':
      return drawConstruction(ctx, spec.w, spec.h);
    case 'rock':
      return drawRock(ctx, spec.w, spec.h, spec.variant);
    case 'liftShaft':
      return drawLiftShaft(ctx, spec.w, spec.h);
    case 'liftPit':
      return drawLiftPit(ctx, spec.w, spec.h);
    case 'liftCar':
      return drawLiftCar(ctx, spec.w, spec.h);
    case 'liftHead':
      return drawLiftHead(ctx, spec.w, spec.h);
    case 'empty':
      return drawEmpty(ctx, spec.w, spec.h);
    case 'surface':
      return drawSurface(ctx, spec.w, spec.h);
    case 'slab':
      return drawSlab(ctx, spec.w, spec.h);
    case 'backdrop':
      return drawBackdrop(ctx, spec.w, spec.h);
    case 'tray':
      return drawTray(ctx, spec.w, spec.resource);
    case 'colonist': {
      spec.frames.forEach((name, i) => {
        const m = /^([a-z]+)(\d+)$/.exec(name);
        drawColonist(ctx, i * COLONIST_W, spec.variant, m![1] as ColonistPose, Number(m![2]));
      });
      return;
    }
  }
}

export const placeholderColonyArt: ColonyArtSource = {
  baked: false,
  async load(scene, dpr) {
    for (const spec of placeholderSpecs()) {
      if (scene.textures.exists(spec.key)) scene.textures.remove(spec.key);
      const canvas = makeCanvas(spec.w * dpr, spec.h * dpr);
      const ctx = ctx2d(canvas);
      ctx.scale(dpr, dpr);
      drawSpec(ctx, spec);
      const tex = scene.textures.addCanvas(spec.key, canvas);
      if (spec.kind === 'colonist' && tex) {
        spec.frames.forEach((name, i) => {
          tex.add(name, 0, i * COLONIST_W * dpr, 0, COLONIST_W * dpr, COLONIST_H * dpr);
        });
      }
    }
  },
};
