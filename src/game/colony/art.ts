/**
 * The seam between the colony view and its art (bible: "M2 plan", slice M2c). The colony scene only
 * ever draws Phaser textures under the keys below; a `ColonyArtSource` makes them. The 3D source
 * (src/game/art3d/colony) bakes them with the foundry; the placeholder source draws flat shapes so the
 * scene works before the bake lands, without WebGL, and in tests.
 *
 * Layout (screen pixels at zoom 1, before DPR): the colony is a side-on cutaway with a slight 3/4 tilt.
 * Every cell is CELL_W x CELL_H. Layers (the decks of the *Ember*) are stacked with a SLAB_H deck floor
 * (ribbed steel, a girder, cable trays) between them. Layer 0 is the hull ring, the outermost deck; the
 * backdrop (the outer hull against space, Eden turning below) sits above it.
 *
 * World x (bible: "Colony look and feel", slice M2c2): [0, LIFT_W) is the lift shaft column, the 10-cell
 * grid starts at GRID_X0 = LIFT_W, and SIDE_MARGIN_R of sealed hull closes the right edge. The lift is
 * scenery only: it takes no cell and the rules never see it.
 */
import type { IncidentKind, ResourceId, RoomTypeId, Tier } from '../../shared/colony/types';

/** One cell of the cutaway in screen pixels at zoom 1. */
export const CELL_W = 176;
export const CELL_H = 136;
/** Deck floor between two layers: ribbed steel, a girder and cable trays (about a third of a room's height). */
export const SLAB_H = 44;
/** The lift shaft column on the left of the grid, and where the grid starts. */
export const LIFT_W = 112;
export const GRID_X0 = LIFT_W;
/** Sealed hull to the right of the grid. */
export const SIDE_MARGIN_R = 56;
/** The lift car (drawn inside the shaft; its floor lines up with a layer's floor when stopped). */
export const LIFT_CAR_W = 88;
export const LIFT_CAR_H = 104;
/**
 * The lift housing over the lift column: the landing inside the hull ring and the armoured winch house on
 * the outer hull. LIFT_W x LIFT_HEAD_H, drawn with its bottom-left at (0, layerTop(0) + CELL_H); it rises
 * CELL_H through the hull ring and a further ~114 px above it.
 */
export const LIFT_HEAD_H = 250;
/**
 * Rooms sit in bays: inside its texture a room's module is inset BAY_INSET from each end, so two
 * neighbouring rooms are separated by 2 x BAY_INSET of bulkhead with a pressure door. Cells of
 * one (merged) room stay one continuous module.
 */
export const BAY_INSET = 12;
/** Sealed-hull texture variants (the `rock` keys), picked per cell by `rockVariant`. */
export const ROCK_VARIANTS = 3;
/**
 * How far the room art reaches beyond its cells: the 3/4 tilt shows a strip of the ceiling slab above
 * and the room's side walls. Room textures are (cells * CELL_W + 2 * ROOM_PAD_X) x (CELL_H + ROOM_PAD_TOP)
 * and are drawn with their origin at the cell area's top-left, offset by (-ROOM_PAD_X, -ROOM_PAD_TOP).
 */
export const ROOM_PAD_X = 0;
export const ROOM_PAD_TOP = 12;
/** Backdrop above the hull ring (the outer hull, space and Eden), full grid width. */
export const BACKDROP_H = 360;

/** Colonist frame in screen pixels at zoom 1; the feet are at (COLONIST_W / 2, COLONIST_H). */
export const COLONIST_W = 48;
export const COLONIST_H = 72;
/** Distinct colonist looks (outfit colours, hair, helmet or none). */
export const COLONIST_VARIANTS = 8;
export type ColonistPose = 'idle' | 'walk' | 'work';
export const COLONIST_FRAMES: Readonly<Record<ColonistPose, number>> = {
  idle: 2,
  walk: 4,
  work: 2,
};

// --- vault incidents (M3e) ------------------------------------------------------------------------------
/** Height of a room texture (the cell plus the ceiling strip above it): every room-sized overlay matches it. */
export const ROOM_H = CELL_H + ROOM_PAD_TOP;
/**
 * Incident effect frames, one cell wide: FX_W x FX_H, drawn like a room texture (origin at the cell's top-left,
 * offset by -ROOM_PAD_TOP), once per cell of the struck room. Loop the frames every ~120 ms (fire, surge) or
 * ~160 ms (breach); start each cell at a different frame so a wide room never pulses in step.
 */
export const FX_W = CELL_W;
export const FX_H = ROOM_H;
export const FIRE_FRAMES = 4;
export const BREACH_FRAMES = 3;
export const SURGE_FRAMES = 3;
/**
 * The Vigil lance hit, one cell wide and two rooms tall (LANCE_W x LANCE_H): the beam comes down through the
 * deck above. Draw it with its bottom on the struck room's floor (origin at the cell's top-left offset by
 * -(LANCE_H - CELL_H)). Play frames 0..LANCE_FRAMES-1 once, ~90 ms each: beam, flash, bloom, scorch.
 */
export const LANCE_W = CELL_W;
export const LANCE_H = 2 * CELL_H + SLAB_H;
export const LANCE_FRAMES = 4;
/** Shield Array charge states (bible: Defensive rooms; data SHIELD_CHARGES): 0 empty .. 2 full. */
export const SHIELD_CHARGE_STATES = [0, 1, 2] as const;
export type ShieldCharge = (typeof SHIELD_CHARGE_STATES)[number];
/**
 * Where the Shield Array's two charge capacitors stand inside its (two-cell) room texture, in nominal px from
 * the texture's top-left: the 3D room puts its capacitors there and `shieldCharge` lights them.
 */
export const SHIELD_CAPACITORS: readonly { x: number; y: number }[] = [
  { x: 74, y: 96 },
  { x: 2 * CELL_W - 74, y: 96 },
];
/**
 * The Medbay's beds (bible: the Medbay treats 1 patient per cell at tier 1, 2 at tier 2): one bed per cell at
 * tier 1, two at tier 2. Returns, in patient order, where the injured badge goes over each bed's pillow, in
 * nominal px from the room texture's top-left (the 3D room and the placeholder put their beds there).
 */
export function medbayBeds(cells: number, tier: Tier): { x: number; y: number }[] {
  const inner = cells * CELL_W - 2 * MEDBAY_BED.inset;
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < cells; i++) {
    const a = MEDBAY_BED.inset + (i * inner) / cells;
    for (const off of tier >= 2 ? MEDBAY_BED.tier2 : MEDBAY_BED.tier1)
      out.push({ x: Math.round(a + off - MEDBAY_BED.pillow), y: MEDBAY_BED.badgeY });
  }
  return out;
}
/** Bed layout shared by the Medbay art: bed centres from each cell slot's start (px), the pillow end, the badge row. */
export const MEDBAY_BED = {
  inset: 24,
  tier1: [77] as readonly number[],
  tier2: [51, 123] as readonly number[],
  pillow: 22,
  badgeY: 70,
} as const;

/**
 * The incident warning marker (WARN_W x WARN_H): a hazard beacon over the struck room with an empty dark plate
 * under it for the countdown (WARN_PLATE, in the marker's px). Anchor (WARN_W / 2, WARN_H) on the room's top
 * edge, centred. Two frames: 0 lit, 1 dim (blink every ~500 ms).
 */
export const WARN_W = 72;
export const WARN_H = 92;
export const WARN_FRAMES = 2;
export const WARN_PLATE = { x: 6, y: 62, w: 60, h: 22 } as const;
/**
 * The responders badge (RESP_W x RESP_H): a blue pill with a crew-and-wrench glyph on the left and an empty
 * plate on the right (RESP_PLATE) for the count ("+3"). Draw it at the room's top-left inside corner.
 */
export const RESP_W = 76;
export const RESP_H = 30;
export const RESP_PLATE = { x: 34, y: 5, w: 38, h: 20 } as const;
/** The injured badge (INJ x INJ): a medic-green cross on a white disc; over a hurt colonist or a Medbay bed. */
export const INJ = 26;
/** Incident icons (ICON_INC x ICON_INC): the room sheet, the report and the warning marker. */
export const ICON_INC = 32;
/** The kinds with an icon: every incident kind plus the Vigil lance strike. */
export type IncidentIcon = IncidentKind | 'lance';
export const INCIDENT_ICONS: readonly IncidentIcon[] = [
  'fire',
  'breach',
  'surge',
  'lance',
  'boarding',
  'lamprey',
  'probe',
];
/**
 * The Vigil overhead (VIGIL_W x VIGIL_H): the Aegis orbital platform's silhouette, drawn in the backdrop's
 * space band above the hull (between y 40 and BACKDROP_H - 140). Frames: 0 watching, 1 charging (the lance
 * focus lit), 2 firing (the focus and a beam stub pointing down).
 */
export const VIGIL_W = 260;
export const VIGIL_H = 120;
export const VIGIL_FRAMES = 3;

/** Texture keys. Rooms: one per type, tier and width (1..3 cells; fixed-width rooms only their own). */
export const colonyKeys = {
  room: (type: RoomTypeId, tier: Tier, cells: number) => `colony.room.${type}.${tier}.${cells}`,
  /** Scaffolding drawn over a room under construction or upgrade, sized like a room of that width. */
  construction: (cells: number) => `colony.construction.${cells}`,
  /** Sealed, unrestored hull below the restored decks and in the side margins: variant 0..ROCK_VARIANTS-1. */
  rock: (variant: number) => `colony.cell.rock.${variant}`,
  /** An empty, excavated cell where a room can be built. */
  empty: 'colony.cell.empty',
  /** An empty hull-ring cell: a deck floor at the bottom, transparent above it (the backdrop's windows show). */
  surface: 'colony.cell.surface',
  /** The steel deck floor between layers, one cell wide (tiled). */
  slab: 'colony.slab',
  /**
   * Space, Eden and the outer hull, with the hull ring's inner wall and its windows in the lower CELL_H band:
   * (LIFT_W + grid + SIDE_MARGIN_R) x (BACKDROP_H + CELL_H), drawn from world y 0, so it also shows behind the
   * hull ring (`surface` is transparent above its deck floor).
   */
  backdrop: 'colony.backdrop',
  /**
   * One storey of the lift shaft below the hull ring, LIFT_W x LAYER_PITCH: the top SLAB_H crosses a deck, the
   * rest is the layer. Storey k (k >= 1) is drawn from y = layerTop(k) - SLAB_H, down to the deepest open layer.
   */
  liftShaft: 'colony.lift.shaft',
  /** The lift machinery bay (the shaft's pit) below the deepest open layer: LIFT_W x SLAB_H. */
  liftPit: 'colony.lift.pit',
  /** The lift car, LIFT_CAR_W x LIFT_CAR_H; riders are drawn on top of it. */
  liftCar: 'colony.lift.car',
  /** The lift housing (hull-ring landing and the winch house on the outer hull), LIFT_W x LIFT_HEAD_H. */
  liftHead: 'colony.lift.head',
  /** Spritesheet per variant; frame names `${pose}${index}` (e.g. walk2), facing right. Flip for left. */
  colonist: (variant: number) => `colony.colonist.${variant}`,
  /** Small icon floating above a room whose tray holds something. */
  tray: (resource: ResourceId) => `colony.tray.${resource}`,
  // Vault incidents (M3e).
  /** FX frame of a fire (flames along the floor, smoke under the ceiling, a hot glow), 0..FIRE_FRAMES-1. */
  fire: (frame: number) => `colony.fx.fire.${frame}`,
  /** FX frame of a hull breach (a torn plate, venting frost and debris streaming out), 0..BREACH_FRAMES-1. */
  breach: (frame: number) => `colony.fx.breach.${frame}`,
  /** FX frame of a power surge (arcs jumping between conduits, a blown lamp, sparks), 0..SURGE_FRAMES-1. */
  surge: (frame: number) => `colony.fx.surge.${frame}`,
  /** LANCE frame of a Vigil lance hit, 0..LANCE_FRAMES-1 (see LANCE_H for placement). */
  lance: (frame: number) => `colony.fx.lance.${frame}`,
  /**
   * A Wrecked room, sized like the room (cells 1..3): soot, a fallen beam, buckled plates, debris and a
   * sparking cable over a dark wash. Draw it over the room texture (keep the room's own image under it).
   */
  wrecked: (cells: number) => `colony.wrecked.${cells}`,
  /** Repair scaffolding over a Wrecked room being repaired, sized like the room (cells 1..3). */
  repair: (cells: number) => `colony.repair.${cells}`,
  /** The Shield Array's charge lights (0..2), sized like the two-cell room; draw over the room texture. */
  shieldCharge: (charge: ShieldCharge) => `colony.shield.charge.${charge}`,
  /** The incident warning marker, frame 0..WARN_FRAMES-1 (lit, dim). */
  warning: (frame: number) => `colony.marker.warning.${frame}`,
  /** The responders badge (see RESP_PLATE for the count). */
  responders: 'colony.marker.responders',
  /** The injured badge. */
  injured: 'colony.marker.injured',
  /** An incident icon. */
  incident: (kind: IncidentIcon) => `colony.icon.incident.${kind}`,
  /** The Vigil overhead, frame 0..VIGIL_FRAMES-1 (watching, charging, firing). */
  vigil: (frame: number) => `colony.vigil.${frame}`,
} as const;

/** Every incident texture of the contract with its nominal size, in bake order (both art sources use it). */
export function incidentTextures(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  const add = (key: string, w: number, h: number) => out.push({ key, w, h });
  for (let i = 0; i < FIRE_FRAMES; i++) add(colonyKeys.fire(i), FX_W, FX_H);
  for (let i = 0; i < BREACH_FRAMES; i++) add(colonyKeys.breach(i), FX_W, FX_H);
  for (let i = 0; i < SURGE_FRAMES; i++) add(colonyKeys.surge(i), FX_W, FX_H);
  for (let i = 0; i < LANCE_FRAMES; i++) add(colonyKeys.lance(i), LANCE_W, LANCE_H);
  for (let n = 1; n <= 3; n++) add(colonyKeys.wrecked(n), n * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (let n = 1; n <= 3; n++) add(colonyKeys.repair(n), n * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (const c of SHIELD_CHARGE_STATES)
    add(colonyKeys.shieldCharge(c), 2 * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (let i = 0; i < WARN_FRAMES; i++) add(colonyKeys.warning(i), WARN_W, WARN_H);
  add(colonyKeys.responders, RESP_W, RESP_H);
  add(colonyKeys.injured, INJ, INJ);
  for (const k of INCIDENT_ICONS) add(colonyKeys.incident(k), ICON_INC, ICON_INC);
  for (let i = 0; i < VIGIL_FRAMES; i++) add(colonyKeys.vigil(i), VIGIL_W, VIGIL_H);
  return out;
}

export interface ColonyArtSource {
  /** Registers every texture above on the scene's texture manager (at the given device pixel ratio). */
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
  /** True for the 3D bake: frames carry their own lighting and shadows. */
  readonly baked: boolean;
}

/** Stable sealed-hull variant for a cell (world column index, layer), so it never visibly repeats in a row. */
export function rockVariant(layer: number, col: number): number {
  const h = Math.imul(layer * 73856093 + col * 19349663 + 0x9e3779b9, 0x85ebca6b) >>> 0;
  return (h >>> 7) % ROCK_VARIANTS;
}

/** Stable look for a colonist: the same colonist always gets the same variant. */
export function colonistVariant(colonistId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < colonistId.length; i++) {
    h ^= colonistId.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % COLONIST_VARIANTS;
}
