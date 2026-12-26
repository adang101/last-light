/**
 * Flat, hand-drawn placeholder for every colony texture (see art.ts). It needs no WebGL, so it is the
 * fallback when the 3D bake is unavailable, and the art the scene runs on before the bake lands. It is a
 * simpler take on the same decks of the *Ember*: dark ribbed hull steel, gunmetal and olive modules, the
 * hull ring's windows onto Eden. Colonists are the 2D chibi figures of src/game/art2d/chibi (the same
 * sheets as the 3D path), which pop off the map.
 */
import { SHIP_COLUMNS } from '../../data/colony/shipGrid';
import { ROOMS } from '../../data/colony/rooms';
import { RESOURCE_IDS } from '../../shared/colony/types';
import type { ResourceId, RoomTypeId, Tier } from '../../shared/colony/types';
import { colonistVariantSpec } from '../art2d/chibi/colonist';
import { colonistFrameNames, paintColonistFrame } from '../art2d/chibi/sheet';
import { ctx2d, hash2, makeCanvas, rgb } from '../art/draw';
import {
  BACKDROP_H,
  BAY_INSET,
  CELL_H,
  CELL_W,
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
  defenseTextures,
  signalTextures,
  groundTextures,
  regionTextures,
  incidentTextures,
  labActiveTextures,
  medbayBeds,
  MEDBAY_BED,
  roomArtTiers,
  shieldCapacitors,
  stockTextures,
} from './art';
import { paintResearchRoomKey, RESEARCH_INK } from './researchArt';
import type { ColonistPose, ColonyArtSource } from './art';
import { paintIncidentKey } from './incidentArt';

export { colonistFrameNames };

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
  /** Vault incident art (M3e): painted by ./incidentArt, the same painters as the 3D source. */
  | { kind: 'incident'; key: string; w: number; h: number }
  /** M4a: the Lab's research overlay and the stock icons, painted by ./researchArt. */
  | { kind: 'research'; key: string; w: number; h: number }
  | { kind: 'colonist'; key: string; w: number; h: number; variant: number; frames: string[] };

const roomW = (cells: number) => cells * CELL_W + 2 * ROOM_PAD_X;
const roomH = CELL_H + ROOM_PAD_TOP;
export const TRAY_SIZE = 36;

/** Every texture the colony scene can ask for, in logical (CSS) pixels. */
export function placeholderSpecs(): TextureSpec[] {
  const out: TextureSpec[] = [];
  for (const def of ROOMS) {
    for (const tier of roomArtTiers(def)) {
      for (let cells = def.minCells; cells <= def.maxCells; cells++) {
        out.push({
          kind: 'room',
          key: colonyKeys.room(def.id, tier, cells),
          w: roomW(cells),
          h: roomH + ((def.decks ?? 1) - 1) * (CELL_H + SLAB_H),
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
      w: (SHIP_COLUMNS + 1) * CELL_W + SIDE_MARGIN_R,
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
  for (const t of incidentTextures()) out.push({ kind: 'incident', ...t });
  for (const t of defenseTextures()) out.push({ kind: 'incident', ...t });
  for (const t of signalTextures()) out.push({ kind: 'incident', ...t });
  for (const t of groundTextures()) out.push({ kind: 'incident', ...t });
  for (const t of regionTextures()) out.push({ kind: 'incident', ...t });
  for (const t of labActiveTextures()) out.push({ kind: 'research', ...t });
  for (const t of stockTextures()) out.push({ kind: 'research', key: t.key, w: t.w, h: t.h });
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
  hullDark: 0x1c2026,
  hull: 0x2c323a,
  hullLight: 0x46505a,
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

// --- sealed hull, cells, deck floors, backdrop --------------------------------------------------------
/** A heavy vertical frame (rib) centred on x. */
function rib(ctx: Ctx, x: number, h: number, wide = 14): void {
  box(ctx, x - wide / 2, 0, wide, h, C.hullLight);
  box(ctx, x - wide / 2, 0, 2, h, C.ink, 0.6);
  box(ctx, x + wide / 2 - 2, 0, 2, h, C.ink, 0.6);
  box(ctx, x - 2, 0, 4, h, C.ink, 0.25);
}

/** Sealed, unrestored hull interior: ribs at the cell edges, plates, conduit, an emergency lamp, frost. */
function drawRock(ctx: Ctx, w: number, h: number, variant: number): void {
  const seed = 3 + variant * 7;
  vgrad(ctx, 0, 0, w, h, C.hull, C.hullDark);
  // plate seams, a different stagger per variant
  const rows = [8, 40 + variant * 12, 98, h - 8];
  for (let r = 0; r + 1 < rows.length; r++) {
    box(ctx, 0, rows[r]!, w, 1.5, C.ink, 0.6);
    const sx = 30 + hash2(r, seed, 1) * (w - 60);
    box(ctx, sx, rows[r]!, 1.5, rows[r + 1]! - rows[r]!, C.ink, 0.6);
  }
  // conduit (shared by all variants, so neighbours meet)
  box(ctx, 0, 101, w, 6, 0x5c6468);
  box(ctx, 0, 101, w, 2, C.steel, 0.4);
  box(ctx, 0, 111, w, 4, C.rustDark);
  // emergency strip lamp and its glow
  const lx = variant === 1 ? 120 : 34;
  const ly = variant === 2 ? 118 : 14;
  const lamp = variant === 2 ? 0xd68c2c : 0xc8302a;
  box(ctx, lx - 14, ly - 10, 52, 20, lamp, 0.12);
  box(ctx, lx - 2, ly - 2, 28, 4, lamp, 0.95);
  // frost and a floating shard
  for (let i = 0; i < 14; i++) {
    const fx = 30 + hash2(i, seed, 2) * 40 + variant * 30;
    const fy = 20 + hash2(i, seed, 3) * 30;
    box(ctx, fx, fy, 2, 2, 0xc8d8e4, 0.35);
  }
  ctx.fillStyle = rgb(C.ink, 0.8);
  ctx.beginPath();
  const dx = 60 + variant * 30;
  const dy = 60 + variant * 6;
  ctx.moveTo(dx, dy);
  ctx.lineTo(dx + 10, dy - 4);
  ctx.lineTo(dx + 13, dy + 5);
  ctx.lineTo(dx + 3, dy + 8);
  ctx.fill();
  // stringers top and bottom, ribs on the edges
  box(ctx, 0, 0, w, 6, C.hullLight);
  box(ctx, 0, h - 6, w, 6, C.hullLight);
  rib(ctx, 0, h);
  rib(ctx, w, h);
}

/** An empty pressurized deck bay: panelled back wall with a rib, floor grating, a cold strip light. */
function drawEmpty(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, 0x3a424a, 0x262c32);
  for (let x = 22; x < w; x += 44) box(ctx, x, 14, 1.5, h - 40, C.ink, 0.4);
  box(ctx, 0, 52, w, 1.5, C.ink, 0.4);
  box(ctx, 0, h - 40, w, 22, 0x2a3036);
  box(ctx, 0, h - 40, w, 2, 0x8a8e7e, 0.7);
  box(ctx, 8, 0, 12, h, 0x4a525b);
  box(ctx, 0, 0, w, 12, C.hullDark);
  box(ctx, 0, 14, w, 3, C.rustDark, 0.8);
  box(ctx, 76, 20, 40, 3, 0xdbe8ff, 0.85);
  box(ctx, 36, 58, 22, 30, 0x4f5f58);
  // floor grating and a hazard lip
  box(ctx, 0, h - 16, w, 16, 0x1a1e22);
  for (let x = 2; x < w; x += 5) box(ctx, x, h - 16, 2, 12, C.steel, 0.45);
  for (let x = 0; x < w; x += 16) {
    box(ctx, x, h - 4, 8, 4, C.ochre, 0.8);
    box(ctx, x + 8, h - 4, 8, 4, C.ink);
  }
}

/** The hull ring's empty cell: only the deck floor; the backdrop's wall and windows show above it. */
function drawSurface(ctx: Ctx, w: number, h: number): void {
  box(ctx, 0, h - 30, w, 30, 0x1a1e22);
  for (let x = 2; x < w; x += 5) box(ctx, x, h - 30, 2, 24, C.steel, 0.4);
  box(ctx, 0, h - 30, w, 3, C.hullLight);
  for (let x = 20; x < w; x += 44) box(ctx, x, h - 12, 8, 2, C.glow, 0.85);
  for (let x = 0; x < w; x += 16) {
    box(ctx, x, h - 4, 8, 4, C.ochre, 0.8);
    box(ctx, x + 8, h - 4, 8, 4, C.ink);
  }
}

/** The ribbed steel deck floor between two decks: deck plate, girder with ribs, cable tray. */
function drawSlab(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, C.hullLight, C.hullDark);
  box(ctx, 0, 0, w, 5, C.steel, 0.55);
  box(ctx, 0, 5, w, 2, C.ink, 0.6);
  for (let x = 0; x <= w; x += 44) box(ctx, x - 2, 7, 4, h - 10, C.steel, 0.35);
  box(ctx, 0, h - 16, w, 4, C.concreteDark);
  for (let k = 0; k < 3; k++)
    box(ctx, 0, h - 12 + k * 2.5, w, 1.5, [0x1a1e22, 0x6a3c26, 0x2a3a2c][k]!);
  box(ctx, 0, h - 3, w, 3, C.ink, 0.55);
}

/** Space with Eden's limb, the hull's dorsal blocks, and the hull ring's wall with windows (lower band). */
function drawBackdrop(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, 0x05070b, 0x0b1018);
  for (let i = 0; i < 90; i++)
    box(ctx, hash2(i, 3, 1) * w, hash2(i, 3, 2) * h * 0.4, 1.5, 1.5, 0xdfe4ec, 0.5);
  // Eden: a huge disc below, olive land under a thin blue rim
  const cy = 118 + 5200;
  ctx.fillStyle = rgb(0x4e5a3e);
  ctx.beginPath();
  ctx.arc(w * 0.62, cy, 5200, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgb(0x7fa8d0, 0.7);
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 30; i++) {
    const x = hash2(i, 8, 1) * w;
    const y = 200 + hash2(i, 8, 2) * (h - 200);
    ctx.fillStyle = rgb(i % 3 ? 0x24404e : 0xc8ccd0, i % 3 ? 0.6 : 0.35);
    ctx.beginPath();
    ctx.ellipse(x, y, 40 + hash2(i, 8, 3) * 90, 8 + hash2(i, 8, 4) * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // dorsal blocks on the hull, then the hull top
  const ring = h - CELL_H;
  for (let i = 0; i < 9; i++) {
    const bx = 140 + i * 200 + hash2(i, 4, 1) * 60;
    const bh = 30 + hash2(i, 4, 2) * 60;
    box(ctx, bx, ring - 16 - bh, 90 + hash2(i, 4, 3) * 80, bh, 0x3a4048);
    box(ctx, bx + 10, ring - 16 - bh * 0.6, 40, 3, C.glow, 0.6);
  }
  box(ctx, 0, ring - 18, w, 18, C.hullLight);
  box(ctx, 0, ring - 2, w, 2, C.ink, 0.8);
  // the hull ring's wall: a window per cell between ribs
  box(ctx, 0, ring, w, CELL_H, 0x353c44);
  for (let i = 0; i < SHIP_COLUMNS; i++) {
    const x = i * CELL_W;
    if (i === 8) continue;
    const x1 = i === 7 ? x + 2 * CELL_W - 22 : x + CELL_W - 22;
    // Eden through the window: olive land, a stretch of sea and a band of cloud
    const ww = x1 - x - 30;
    box(ctx, x + 30, ring + 24, ww, 62, 0x4e5a3e);
    box(ctx, x + 30 + ww * hash2(i, 9, 1) * 0.5, ring + 40, ww * 0.45, 30, 0x24404e, 0.85);
    box(ctx, x + 30, ring + 30 + hash2(i, 9, 2) * 30, ww, 8, 0xc8ccd0, 0.35);
    ctx.strokeStyle = rgb(C.steel, 0.7);
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 30, ring + 24, x1 - x - 30, 62);
  }
  for (let i = 0; i <= SHIP_COLUMNS; i++) {
    if (i === 8) continue; // cells 7-8 share one long viewport
    box(ctx, i * CELL_W - 4, ring, 12, CELL_H, 0x4a525b);
  }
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
  medbay: [0x4c5a58, 0x2b3634],
  shield_array: [0x44505c, 0x262f38],
  sensor_suite: [0x485560, 0x28323a],
  barracks: [0x55543f, 0x34342a],
  training_range: [0x4c4b42, 0x2e2d27],
  armory: [0x4a5159, 0x2c3238],
  fabricator: [0x485560, 0x28323a],
  foundry: [0x4a4038, 0x2a241f],
  point_defense: [0x4a5159, 0x2c3238],
  chapel: [0x5a5448, 0x38342c],
  dampener_core: [0x3b4659, 0x252d3e],
  comms_array: [0x2e3748, 0x212837],
  drop_bay: [0x4a3a38, 0x2c2220],
  weapons_deck: [0x4a4636, 0x2c2a20],
  hangar: [0x3e4650, 0x262c34],
  rec_deck: [0x5c5145, 0x3a3128],
  precursor_vault: [0x485560, 0x28323a],
};

/** Furniture and machinery inside one cell; (x, y) is the cell's top-left in the texture. */
function decorate(
  ctx: Ctx,
  type: RoomTypeId,
  x: number,
  y: number,
  i: number,
  cells: number,
  tier: Tier = 1,
): void {
  const floor = y + CELL_H - 14;
  switch (type) {
    case 'command_bunker': {
      // the Bridge: a forward viewport onto Eden in the middle cell, screens and consoles elsewhere
      if (i === 1) {
        box(ctx, x + 10, y + 22, CELL_W - 20, 44, C.ink);
        vgrad(ctx, x + 14, y + 26, CELL_W - 28, 36, 0x0b1018, 0x0b1018);
        box(ctx, x + 14, y + 46, CELL_W - 28, 16, 0x4e5a3e);
        box(ctx, x + 14, y + 44, CELL_W - 28, 2, 0x7fa8d0, 0.8);
        box(ctx, x + CELL_W / 2 - 1, y + 26, 2, 36, C.steel, 0.7);
        box(ctx, x + 40, floor - 34, 40, 30, 0x3a3430); // the captain's chair
        box(ctx, x + 36, floor - 20, 48, 4, C.steel, 0.7);
      } else {
        box(ctx, x + 14, y + 20, CELL_W - 28, 34, C.ink, 0.7);
        box(ctx, x + 18, y + 24, CELL_W - 36, 26, C.screen, 0.28);
        for (let k = 0; k < 4; k++) box(ctx, x + 26 + k * 28, y + 30, 18, 3, C.screen, 0.7);
      }
      box(ctx, x + 30, floor - 28, CELL_W - 60, 14, C.concreteDark);
      box(ctx, x + 30, floor - 30, CELL_W - 60, 4, C.screen, 0.6);
      break;
    }
    case 'chapel':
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
    case 'mine_shaft': {
      // the Salvage Bay: a claw on a gantry over a wreckage pit, a cutting table with sparks
      box(ctx, x + 20, floor - 2, 70, 4, C.ink);
      box(ctx, x + 16, floor - 2, 78, 2, C.ochre, 0.8);
      box(ctx, x + 18, y + 18, 6, floor - y - 18, C.steel);
      box(ctx, x + 86, y + 18, 6, floor - y - 18, C.steel);
      box(ctx, x + 14, y + 16, 82, 6, C.steel);
      box(ctx, x + 54, y + 22, 2, 34, C.ink);
      box(ctx, x + 44, y + 56, 22, 10, C.ochre);
      for (const fx of [44, 52, 60]) box(ctx, x + fx, y + 66, 4, 16, C.concreteDark);
      box(ctx, x + 40, floor - 14, 34, 10, C.rust);
      box(ctx, x + 112, floor - 34, 48, 5, C.steel);
      box(ctx, x + 116, floor - 29, 4, 29, C.concreteDark);
      box(ctx, x + 152, floor - 29, 4, 29, C.concreteDark);
      box(ctx, x + 128, floor - 40, 3, 3, 0xffb060);
      box(ctx, x + 124, floor - 38, 10, 2, 0xffc878, 0.7);
      break;
    }
    case 'medbay':
      // Beds are drawn per room (see drawMedbayBeds); a wall cross and a cabinet per cell here.
      box(ctx, x + 10, y + 22, 18, 18, 0xe8ece6);
      box(ctx, x + 17, y + 25, 4, 12, 0x3fe07c);
      box(ctx, x + 13, y + 29, 12, 4, 0x3fe07c);
      if (tier < 3) box(ctx, x + CELL_W - 30, floor - 50, 20, 50, 0xc8cfd0);
      break;
    case 'shield_array': {
      // The projector coil in the room's middle (drawn once, on the first cell's right edge).
      if (i === 0) {
        const cx = x + CELL_W;
        box(ctx, cx - 30, floor - 14, 60, 14, C.concreteDark);
        for (let k = 0; k < 3; k++)
          box(ctx, cx - 24 + k * 4, floor - 34 - k * 22, 48 - k * 8, 8, C.steel);
        box(ctx, cx - 4, floor - 96, 8, 84, 0x5cc8e8, 0.85);
        box(ctx, cx - 18, y, 36, 16, C.concreteDark);
      }
      // Dark capacitor columns (the charge overlay lights them): one per cell, and tier 3's reserve.
      for (const cap of shieldCapacitors(tier)) {
        const capX = cap.x - i * CELL_W;
        if (capX < 0 || capX >= CELL_W) continue;
        box(ctx, x + capX - 10, floor - 70, 20, 70, 0x1a2430);
        box(ctx, x + capX - 12, floor - 8, 24, 8, C.concreteDark);
        box(ctx, x + capX - 12, floor - 72, 24, 6, C.concreteDark);
      }
      break;
    }
    case 'sensor_suite':
      // The plot scope with its rings and contacts, the array mast, two consoles.
      ctx.fillStyle = rgb(0x061418);
      ctx.beginPath();
      ctx.arc(x + 74, y + 46, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgb(C.screen, 0.7);
      ctx.lineWidth = 1.5;
      for (const r of [10, 20, 27]) {
        ctx.beginPath();
        ctx.arc(x + 74, y + 46, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      box(ctx, x + 84, y + 36, 3, 3, 0xd89a3a);
      box(ctx, x + 62, y + 52, 3, 3, C.screen);
      box(ctx, x + 132, y, 16, floor - y, C.hullLight);
      for (let k = 0; k < 5; k++) box(ctx, x + 135, y + 20 + k * 16, 10, 10, 0x5a6a78);
      for (const cx of [30, 92]) {
        box(ctx, x + cx, floor - 30, 40, 30, C.concreteDark);
        box(ctx, x + cx + 4, floor - 42, 32, 14, C.screen, 0.55);
      }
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
    // M4b: the military and craft rooms (two cells each), a flat version of the 3D dressing.
    case 'barracks': {
      // a bunk (three high from tier 2), two olive lockers; the CDC banner and a rifle rack in the first cell
      const levels = tier >= 2 ? 3 : 2;
      for (let l = 0; l < levels; l++) {
        const by = floor - 22 - l * 24;
        box(ctx, x + 12, by, 60, 4, C.steel);
        box(ctx, x + 14, by - 8, 56, 8, C.oliveDark);
        box(ctx, x + 16, by - 10, 16, 6, 0xb9b2a0);
      }
      box(ctx, x + 10, floor - 22 - levels * 24, 3, levels * 24 + 22, C.steel);
      for (let k = 0; k < 2; k++)
        box(ctx, x + 96 + k * 22, floor - 56, 20, 56, k ? 0x4c5638 : 0x56603f);
      if (i === 0) {
        box(ctx, x + CELL_W - 24, y + 36, 30, 36, 0x23314a);
        ctx.fillStyle = rgb(0xe0a040, 0.9);
        ctx.beginPath();
        ctx.arc(x + CELL_W - 9, y + 54, 8, Math.PI, 0);
        ctx.fill();
      } else
        for (let k = 0; k < (tier >= 2 ? 3 : 2); k++)
          box(ctx, x + 6, y + 46 + k * 10, 34, 3, GUNMETAL);
      if (tier >= 3) box(ctx, x + 12, y + 30, 60, 3, RESEARCH_INK.pearl);
      break;
    }
    case 'training_range':
      if (i === 0) {
        // the bench and sandbags
        box(ctx, x + 14, floor - 30, 50, 5, C.wood);
        box(ctx, x + 16, floor - 25, 4, 25, GUNMETAL);
        box(ctx, x + 58, floor - 25, 4, 25, GUNMETAL);
        for (let k = 0; k < 3; k++) box(ctx, x + 16 + k * 15, floor - 38, 14, 8, 0x8f7f56);
        box(ctx, x + 20, floor - 42, 40, 3, GUNMETAL);
        if (tier >= 2)
          for (let k = 0; k < 4; k++) box(ctx, x + 100 + k * 16, floor - 12, 15, 12, 0x8f7f56);
      } else {
        // target stands down range (an Aegis hologram target at tier 3)
        for (const [tx, far] of [
          [x + 60, false],
          [x + 120, true],
        ] as const) {
          const top = floor - (far ? 66 : 58);
          box(ctx, tx - 1, top + 30, 2, floor - top - 30, GUNMETAL);
          box(ctx, tx - 9, top + 8, 18, 24, tier >= 3 && far ? RESEARCH_INK.pearl : 0xc9b98a);
          box(ctx, tx - 5, top, 10, 9, tier >= 3 && far ? RESEARCH_INK.pearl : 0xc9b98a);
          box(ctx, tx - 3, top + 15, 6, 6, 0x9a3a2a);
        }
        if (tier >= 2) box(ctx, x + 10, y + 20, CELL_W - 20, 3, GUNMETAL);
        if (tier >= 3) box(ctx, x + 116, floor - 70, 8, 70, RESEARCH_INK.seam, 0.35);
      }
      for (let k = 0; k < 6; k++) box(ctx, x + 6 + k * 28, y + 24, 24, 70, 0x4c4a3e, 0.6);
      break;
    case 'dampener_core': {
      // M4d: the baffle column across the two cells' seam over a deep blue heart, a station with a scope per cell
      const cx = i === 0 ? x + CELL_W : x;
      if (i === 0) {
        box(ctx, cx - 10, y + 40, 20, floor - y - 52, 0x22559a);
        for (let k = 0; k < 6; k++)
          box(
            ctx,
            cx - (tier >= 2 ? 30 : 26),
            y + 44 + k * 10,
            tier >= 2 ? 60 : 52,
            4,
            tier >= 3 ? RESEARCH_INK.pearl : C.steel,
          );
        box(ctx, cx - 34, floor - 12, 68, 12, GUNMETAL);
      }
      const sx = i === 0 ? x + 52 : x + 78;
      box(ctx, sx, y + 36, 34, 20, 0x11505f);
      box(ctx, sx + 2, y + 45, 30, 1, 0x7fe59c);
      box(ctx, sx - 4, floor - 22, 42, 22, GUNMETAL);
      if (tier >= 2)
        for (let k = 0; k < 4; k++) box(ctx, x + 20 + k * 36, y + 22, 30, 30, 0x272c3a, 0.6);
      break;
    }
    case 'comms_array':
      // M4d: the window on the dish, the transmitter cabinet with its waveguide, the operator's desk
      box(ctx, x + 66, y + 22, 54, 34, 0x0a0d1a);
      box(ctx, x + 98, y + 28, 6, 24, tier >= 3 ? RESEARCH_INK.pearl : 0xd4d6d6);
      box(ctx, x + 22, y + 18, 6, 34, 0xa97f1f);
      box(ctx, x + 14, floor - 54, 26, 54, C.oliveDark);
      box(ctx, x + 18, floor - 34, 18, 7, 0xf5e6c0);
      box(ctx, x + 96, floor - 22, 38, 22, GUNMETAL);
      box(ctx, x + 100, y + 50, 30, 14, 0x11505f);
      break;
    case 'point_defense':
    case 'armory':
      if (i === 0) {
        // rifle racks on the back wall
        for (const rx of [x + 16, x + 96]) {
          box(ctx, rx, y + 40, 64, 64, GUNMETAL);
          for (let k = 0; k < 4; k++) {
            box(ctx, rx + 6, y + 48 + k * 14, 52, 4, C.ink);
            box(ctx, rx + 6, y + 48 + k * 14, 14, 6, C.oliveDark);
          }
        }
        if (tier >= 2) box(ctx, x + 2, floor - 56, 10, 56, C.steel, 0.7);
      } else {
        // the workbench, the attachment pegboard, ammo crates
        box(ctx, x + 10, floor - 32, 80, 5, C.wood);
        box(ctx, x + 12, floor - 27, 4, 27, GUNMETAL);
        box(ctx, x + 84, floor - 27, 4, 27, GUNMETAL);
        box(ctx, x + 10, y + 36, 80, 40, 0x5a5446);
        for (let k = 0; k < 6; k++)
          box(ctx, x + 18 + (k % 3) * 24, y + 44 + Math.floor(k / 3) * 16, 14, 4, C.ink);
        box(ctx, x + 120, floor - 22, 26, 22, C.oliveDark);
        box(ctx, x + 122, floor - 40, 22, 18, C.oliveDark);
        if (tier >= 3) {
          box(ctx, x + 100, y + 36, 20, 56, RESEARCH_INK.pearlDark);
          box(ctx, x + 102, y + 88, 16, 2, RESEARCH_INK.seam);
        }
      }
      break;
    case 'fabricator': {
      // a gantry printer with a lit bed (a second, smaller one from tier 2), parts bins
      const big = i === 0;
      if (big || tier >= 2) {
        const pw = big ? 90 : 64;
        const px = x + (big ? 40 : 90);
        box(ctx, px, floor - (big ? 92 : 76), 4, big ? 92 : 76, C.steel);
        box(ctx, px + pw - 4, floor - (big ? 92 : 76), 4, big ? 92 : 76, C.steel);
        box(ctx, px, floor - (big ? 92 : 76), pw, 4, C.steel);
        box(ctx, px + 2, floor - 18, pw - 4, 18, GUNMETAL);
        box(ctx, px + 6, floor - 20, pw - 12, 2, C.screen, 0.9);
        box(ctx, px + pw / 2, floor - (big ? 80 : 64), 10, 10, C.ochre);
        if (big && tier >= 3) box(ctx, px + pw / 2 + 2, floor - 70, 6, 48, RESEARCH_INK.seam, 0.5);
      }
      if (!big)
        for (let k = 0; k < 4; k++)
          box(ctx, x + 10 + k * 18, y + 54, 16, 10, k % 2 ? C.ochre : 0x3a5070);
      if (!big) box(ctx, x + 150, floor - 18, 20, 18, C.oliveDark);
      break;
    }
    case 'foundry':
      if (i === 0) {
        // the furnace with its glowing mouth
        box(ctx, x + 14, floor - 96, 52, 96, 0x5a4a40);
        box(ctx, x + 24, floor - 40, 32, 24, 0xff8a3a, 0.9);
        box(ctx, x + 30, y + 4, 20, floor - 96 - y - 4, GUNMETAL);
        if (tier >= 2) box(ctx, x + 86, floor - 22, 32, 22, 0x3a4048);
        if (tier >= 3) {
          box(ctx, x + 128, floor - 30, 18, 30, RESEARCH_INK.pearl);
          box(ctx, x + 128, floor - 31, 18, 2, RESEARCH_INK.seam);
        }
      } else {
        // the press and an armour stand (two from tier 2)
        box(ctx, x + 20, floor - 100, 6, 100, C.steel);
        box(ctx, x + 70, floor - 100, 6, 100, C.steel);
        box(ctx, x + 16, floor - 104, 64, 12, C.steel);
        box(ctx, x + 30, floor - 70, 36, 8, C.ochre);
        box(ctx, x + 24, floor - 24, 48, 24, GUNMETAL);
        for (let k = 0; k < (tier >= 2 ? 2 : 1); k++) {
          const ax = x + CELL_W - 30 - k * 36;
          box(ctx, ax - 1, floor - 40, 2, 40, GUNMETAL);
          box(ctx, ax - 10, floor - 64, 20, 26, k ? 0x4a4f43 : 0x52663a);
          box(ctx, ax - 6, floor - 76, 12, 11, k ? 0x4a4f43 : 0x52663a);
          box(ctx, ax - 4, floor - 72, 8, 2, tier >= 3 && !k ? RESEARCH_INK.seam : 0xffb84a);
        }
      }
      break;
  }
  if (cells > 1 && i > 0) box(ctx, x - 1, y, 2, CELL_H - 14, C.ink, 0.25);
}

/** The Medbay's beds at the spots the contract gives (`medbayBeds`), each with a vitals monitor above. */
function drawMedbayBeds(ctx: Ctx, cells: number, tier: Tier): void {
  const floor = ROOM_PAD_TOP + CELL_H - 14;
  const len = tier >= 3 ? 44 : tier === 2 ? 60 : 68;
  for (const b of medbayBeds(cells, tier)) {
    if (b.y === MEDBAY_BED.podBadgeY) {
      // tier 3's regeneration pod: an upright capsule with a face window under the badge
      box(ctx, b.x - 11, floor - 66, 22, 66, 0x2a3036);
      box(ctx, b.x - 9, floor - 62, 18, 56, 0x9fe0b8, 0.75);
      box(ctx, b.x - 5, b.y - 4, 10, 6, 0xeafff2);
      box(ctx, b.x - 11, floor - 66, 22, 2, RESEARCH_INK.seam, 0.8);
      continue;
    }
    const bx = b.x - 8;
    box(ctx, bx, floor - 30, len, 6, 0xb4bcc2);
    box(ctx, bx + 2, floor - 36, len - 4, 7, 0xd8dcd6);
    box(ctx, bx + len * 0.3, floor - 38, len * 0.66, 5, 0x8fb0a0);
    box(ctx, bx + 4, floor - 40, 14, 5, 0xeeeee6);
    box(ctx, bx, floor - 46, 4, 22, 0xb4bcc2);
    box(ctx, bx + 4, floor - 24, 3, 24, C.concreteDark);
    box(ctx, bx + len - 7, floor - 24, 3, 24, C.concreteDark);
    box(ctx, bx + 10, ROOM_PAD_TOP + 34, 26, 16, C.ink);
    box(ctx, bx + 13, ROOM_PAD_TOP + 42, 20, 2, 0x3fe07c);
  }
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
  medbay: 0x8ec4a8,
  shield_array: 0x8fd0e0,
  sensor_suite: 0x6fc4d8,
  barracks: 0xe0a64a,
  training_range: 0xd9a441,
  armory: 0xb7c0c8,
  fabricator: 0x8fd0e0,
  foundry: 0xc79a3a,
  point_defense: 0xb7c0c8,
  chapel: 0xe0a64a,
  dampener_core: 0x3478cc,
  comms_array: 0x5fd0e0,
  drop_bay: 0xd0603c,
  weapons_deck: 0xe6b84a,
  hangar: 0x8fa3b8,
  rec_deck: 0xe0a64a,
  precursor_vault: 0x8fd0e0,
};
const GUNMETAL = 0x30363c;

/** A pressure-door half in the bulkhead at one end of a room (its neighbour draws the other half). */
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
  if (h > roomH) {
    // a tall room (the Hangar): one plain bay, its floor where the bottom deck's is
    vgrad(ctx, 0, 0, w, h, C.hullLight, C.hullDark);
    vgrad(ctx, BAY_INSET, ROOM_PAD_TOP, w - 2 * BAY_INSET, h - ROOM_PAD_TOP, top, bot);
    box(ctx, BAY_INSET, h - 14, w - 2 * BAY_INSET, 14, 0x2a3036);
    box(ctx, BAY_INSET, ROOM_PAD_TOP + 20, w - 2 * BAY_INSET, 5, C.steel);
    drawDoor(ctx, 1, h);
    drawDoor(ctx, w - BAY_INSET + 1, h);
    return;
  }
  const mx0 = ROOM_PAD_X + BAY_INSET;
  const modW = cells * CELL_W - 2 * BAY_INSET;
  const mx1 = mx0 + modW;
  // the bay: the hull frame's bulkhead all round, a steel beam above
  vgrad(ctx, 0, 0, w, h, C.hullLight, C.hullDark);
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
  box(ctx, mx0, fy, modW, 14, 0x2a3036);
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
    decorate(ctx, type, ROOM_PAD_X + i * CELL_W, ROOM_PAD_TOP, i, cells, tier);
  }
  if (type === 'medbay') drawMedbayBeds(ctx, cells, tier);
  // bulkhead bands over the ends again so nothing spills into the bay; chamfered top corners
  for (const x of [ROOM_PAD_X, mx1]) {
    vgrad(ctx, x, ROOM_PAD_TOP, BAY_INSET, CELL_H, C.hullLight, C.hullDark);
    box(ctx, x === mx1 ? x : x + BAY_INSET - 1, ROOM_PAD_TOP, 1, CELL_H, C.ink, 0.5);
  }
  ctx.fillStyle = rgb(C.hullLight);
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
  if (tier >= 3) {
    // tier 3: the Precursor refit (pearl inlay with a thin teal seam on the frame) and three tier pips each side
    for (const x of [mx0 - 1, mx1 - 2]) {
      box(ctx, x, ROOM_PAD_TOP + 14, 3, CELL_H - 44, RESEARCH_INK.pearlDark);
      box(ctx, x + 1, ROOM_PAD_TOP + 20, 1, CELL_H - 56, RESEARCH_INK.seam, 0.7);
    }
    for (const x of [ROOM_PAD_X + 2, mx1 + 2])
      for (let k = 0; k < 3; k++)
        box(ctx, x, ROOM_PAD_TOP + 16 + k * 5, BAY_INSET - 6, 2, 0xe8e2c8);
    box(ctx, mx0 + 6, ROOM_PAD_TOP + 13, modW - 12, 1, RESEARCH_INK.seam, 0.55);
    if (type === 'lab' || type === 'mine_shaft' || type === 'storage_depot') {
      // salvage at work: a pearl shard on a lit cradle in the first cell
      const sx = ROOM_PAD_X + (type === 'storage_depot' ? CELL_W - 40 : 96);
      box(ctx, sx - 12, fy - 10, 24, 10, GUNMETAL);
      box(ctx, sx - 10, fy - 11, 20, 2, RESEARCH_INK.seam, 0.8);
      ctx.fillStyle = rgb(RESEARCH_INK.pearl);
      ctx.beginPath();
      ctx.ellipse(sx, fy - 22, 8, 5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (tier >= 2) {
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
  // one storey below the hull ring: the deck floor above it (SLAB_H), then the deck's cell height
  const y0 = SLAB_H;
  vgrad(ctx, 0, 0, w, h, C.hull, C.hullDark);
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
  box(ctx, 0, 0, sx, y0, C.hullLight, 0.5);
  box(ctx, w - sx, 0, sx, y0, C.hullLight, 0.5);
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

/** The lift machinery bay under the deepest restored deck: buffers and a hazard sill. */
function drawLiftPit(ctx: Ctx, w: number, h: number): void {
  vgrad(ctx, 0, 0, w, h, C.hull, C.ink);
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

/** The lift housing: the landing inside the hull ring and the armoured winch house above the hull. */
function drawLiftHead(ctx: Ctx, w: number, h: number): void {
  const ring = h - CELL_H;
  // the landing (the top of the shaft) inside the hull ring
  box(ctx, 0, ring, w, CELL_H, 0x14171a);
  box(ctx, 0, ring, 12, CELL_H, C.hullLight);
  box(ctx, w - 12, ring, 12, CELL_H, C.hullLight);
  for (const rx of [20, w - 25]) box(ctx, rx, ring, 5, CELL_H, C.concreteDark);
  box(ctx, 12, ring + 10, w - 24, 6, C.ochre, 0.8);
  // the winch house on the outer hull: chamfered armour, a port with the sheave, a beacon
  const top = 30;
  ctx.fillStyle = rgb(0x4a525b);
  ctx.beginPath();
  ctx.moveTo(4, ring);
  ctx.lineTo(4, top + 18);
  ctx.lineTo(22, top);
  ctx.lineTo(w - 22, top);
  ctx.lineTo(w - 4, top + 18);
  ctx.lineTo(w - 4, ring);
  ctx.fill();
  box(ctx, 4, ring - 4, w - 8, 4, C.ink, 0.6);
  box(ctx, w / 2 - 30, top + 26, 60, 32, C.ink);
  ctx.strokeStyle = rgb(C.steel);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(w / 2, top + 42, 11, 0, Math.PI * 2);
  ctx.stroke();
  for (let k = 0; k < 4; k++) box(ctx, 14, top + 66 + k * 5, 24, 2, C.ink, 0.7);
  box(ctx, w / 2 + 14, top - 6, 6, 6, C.glow);
  box(ctx, w / 2 - 22, top - 14, 2, 14, C.steel);
  box(ctx, w / 2 - 23, top - 17, 4, 3, 0xd84a3a);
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
    case 'incident':
      paintIncidentKey(ctx, spec.key);
      return;
    case 'research':
      paintResearchRoomKey(ctx, spec.key);
      return;
    case 'colonist': {
      // The same chibi figures as the 3D path: only the sheet baking differs (no WebGL needed here).
      spec.frames.forEach((name, i) => {
        const m = /^([a-z]+)(\d+)$/.exec(name);
        paintColonistFrame(
          ctx,
          colonistVariantSpec(spec.variant),
          m![1] as ColonistPose,
          Number(m![2]),
          i * COLONIST_W,
        );
      });
      return;
    }
  }
}

export const placeholderColonyArt: ColonyArtSource = {
  baked: false,
  async load(scene, dpr) {
    paintPlaceholderSpecs(scene, dpr, placeholderSpecs());
  },
};

/** Paint and register the given specs at the device pixel ratio (shared with the pixel source's UI markers). */
export function paintPlaceholderSpecs(
  scene: Phaser.Scene,
  dpr: number,
  specs: readonly TextureSpec[],
): void {
  for (const spec of specs) {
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
}
