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
 * World x (bible: "The rooms follow the ship"): column 0 starts at GRID_X0, an armored bulkhead one cell wide stands
 * between columns 9 and 10 with the lift shaft (LIFT_W) in the middle of it, and SIDE_MARGIN_R of sealed hull closes
 * the right edge. The lift is scenery only: it takes no cell and the rules never see it.
 */
import type {
  IncidentKind,
  ResourceId,
  RoomDef,
  RoomTypeId,
  StockId,
  Tier,
} from '../../shared/colony/types';
import { STOCK_IDS } from '../../shared/colony/types';

/** One cell of the cutaway in screen pixels at zoom 1. */
export const CELL_W = 176;
export const CELL_H = 136;
/** Deck floor between two layers: ribbed steel, a girder and cable trays (about a third of a room's height). */
export const SLAB_H = 44;
/** The lift shaft's width: it stands amidships, in the bulkhead between columns 9 and 10 (see ./layout.ts). */
export const LIFT_W = 112;
/** World x of column 0, the aftmost. */
export const GRID_X0 = 0;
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
/**
 * Shield Array charge states (bible: Defensive rooms; data SHIELD_CHARGES): 0 empty .. 3 full. A tier 1 array holds
 * 1, tier 2 holds 2 and tier 3 (M4a) holds 3: draw `shieldCharge(min(charges, shieldCapacitors(tier).length))`.
 */
export const SHIELD_CHARGE_STATES = [0, 1, 2, 3] as const;
export type ShieldCharge = (typeof SHIELD_CHARGE_STATES)[number];
/**
 * Where the Shield Array's charge capacitors stand inside its (two-cell) room texture, in nominal px from the
 * texture's top-left: the 3D room puts its capacitors there and `shieldCharge` lights them, in this order. The
 * first two stand either side of the projector at every tier; the third (tier 3 only, the reserve capacitor
 * the Shield Capacitors node adds) stands at the far left, beyond the first.
 */
export const SHIELD_CAPACITORS: readonly { x: number; y: number }[] = [
  { x: 74, y: 96 },
  { x: 2 * CELL_W - 74, y: 96 },
  { x: 34, y: 96 },
];
/** The capacitors a Shield Array of this tier has (two below tier 3, three at tier 3). */
export const shieldCapacitors = (tier: Tier): readonly { x: number; y: number }[] =>
  SHIELD_CAPACITORS.slice(0, tier >= 3 ? 3 : 2);
/**
 * The Medbay's beds (data MEDBAY_CAPACITY_PER_CELL: 1 / 2 / 3 patients per cell by tier): one bed per cell at
 * tier 1, two at tier 2, and at tier 3 two shorter beds and an upright regeneration pod. Returns, in patient
 * order, where the injured badge goes over each bed's pillow (the pod's face window), in nominal px from the
 * room texture's top-left (the 3D room and the placeholder put their beds there).
 */
export function medbayBeds(cells: number, tier: Tier): { x: number; y: number }[] {
  const inner = cells * CELL_W - 2 * MEDBAY_BED.inset;
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < cells; i++) {
    const a = MEDBAY_BED.inset + (i * inner) / cells;
    if (tier >= 3) {
      for (const off of MEDBAY_BED.tier3)
        out.push({ x: Math.round(a + off - MEDBAY_BED.pillow3), y: MEDBAY_BED.badgeY });
      out.push({ x: Math.round(a + MEDBAY_BED.pod), y: MEDBAY_BED.podBadgeY });
      continue;
    }
    for (const off of tier >= 2 ? MEDBAY_BED.tier2 : MEDBAY_BED.tier1)
      out.push({ x: Math.round(a + off - MEDBAY_BED.pillow), y: MEDBAY_BED.badgeY });
  }
  return out;
}
/**
 * Bed layout shared by the Medbay art: bed centres from each cell slot's start (px), the pillow end, the badge
 * row; at tier 3 two shorter beds (`tier3`, pillow `pillow3` from the centre) and the regeneration pod's centre
 * (`pod`) with its face window at `podBadgeY`.
 */
export const MEDBAY_BED = {
  inset: 24,
  tier1: [77] as readonly number[],
  tier2: [51, 123] as readonly number[],
  tier3: [33, 85] as readonly number[],
  pillow: 22,
  pillow3: 17,
  pod: 128,
  badgeY: 70,
  podBadgeY: 64,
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
 * in the space over the hull's terraces. Frames: 0 watching, 1 charging (the lance
 * focus lit), 2 firing (the focus and a beam stub pointing down).
 */
export const VIGIL_W = 260;
export const VIGIL_H = 120;
export const VIGIL_FRAMES = 3;

// --- tier 3 rooms, research and salvage (M4a) ------------------------------------------------------------
/**
 * The tiers a room type has art for: every room has tiers 1 to 3 (tier 3 behind research, M4a). The fixed rooms (the
 * Bridge) are upgraded on their sheets and reach tier 3 from M4b (the Bridge tiers: squads in the field).
 */
export const roomArtTiers = (def: Pick<RoomDef, 'fixed'>): readonly Tier[] => {
  void def;
  return [1, 2, 3];
};

/**
 * Stock icons, one per stocked resource including Precursor salvage (`STOCK_IDS`), in the tray icons' family
 * (the same objects: a ration pack, ingots, a data chip, a cryo vial, a salvage shard), in two sizes: `bar` for
 * the top bar's chips (STOCK_ICON.bar px square) and `inline` for text rows and costs (STOCK_ICON.inline px).
 * Draw at the nominal size; they carry their own outline, no backing.
 */
export const STOCK_ICON = { bar: 28, inline: 16 } as const;
export type StockIconSize = keyof typeof STOCK_ICON;
export const STOCK_ICON_SIZES: readonly StockIconSize[] = ['bar', 'inline'];

/**
 * The Lab at work (research running, M4a): a holographic overlay sized like the Lab room (cells 1..3), drawn
 * over the room texture like `shieldCharge`. Each cell's sample chamber glows and a slowly turning holo of
 * research rings floats over the bench at LAB_HOLO. Two frames (`LAB_ACTIVE_FRAMES`): alternate every ~600 ms.
 * Show it while the Lab is crewed and a node is running.
 */
export const LAB_ACTIVE_FRAMES = 2;
/** Where each cell's research holo floats (nominal px from a Lab texture's top-left), one per cell. */
export function labHolos(cells: number): { x: number; y: number }[] {
  return Array.from({ length: cells }, (_, i) => ({ x: Math.round(i * CELL_W + 62), y: 74 }));
}

// --- ship defense (M4c) -----------------------------------------------------------------------------------------
/**
 * The Memorial Wall in the Chapel (a one-cell room): a framed slate panel with name plates, in nominal px from the
 * Chapel texture's top-left (the frame included): a tap target for "visit the wall". The names are an overlay sized
 * like the Chapel (`memorial(step)`), drawn over the room texture like `shieldCharge`; `memorialStep(fallen)` picks
 * the step for a count of the fallen. MEMORIAL_FILL[step] plates are lit; the wall holds 30, then stays full.
 */
export const MEMORIAL_WALL = { x: 39, y: 33, w: 58, h: 63 } as const;
export const MEMORIAL_FILL: readonly number[] = [
  0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 21, 24, 27, 30,
];
export const MEMORIAL_STEPS = MEMORIAL_FILL.length;
export function memorialStep(fallen: number): number {
  let step = 0;
  MEMORIAL_FILL.forEach((n, i) => {
    if (fallen >= n) step = i;
  });
  return step;
}
/**
 * The boarding party in a room: three Aegis constructs, FX_W x FX_H, drawn like a fire frame (origin at a cell's
 * top-left offset by -ROOM_PAD_TOP), once per party, on the room's middle cell. They face right: flip the image when
 * the Bridge (where they head) is to the left. Frames BOARDERS_IDLE loop while nobody fights them (~400 ms), and
 * BOARDERS_ATTACK while they fight (~180 ms). Draw them over the room and under the crew.
 */
export const BOARDER_FRAMES = 4;
export const BOARDERS_IDLE: readonly number[] = [0, 1];
export const BOARDERS_ATTACK: readonly number[] = [2, 3];
/**
 * The Skiff clamped to the outer hull above the boarded room (SKIFF_W x SKIFF_H). Its nose meets the hull at
 * SKIFF_ANCHOR: put that point at (the room's centre x, her back there: shipHull.ts `deckY`), so it sits on the outer hull
 * whatever deck the room is on. Loop the SKIFF_FRAMES cutting-glow frames ~140 ms. Drawn in the backdrop band.
 */
export const SKIFF_W = 160;
export const SKIFF_H = 112;
export const SKIFF_ANCHOR = { x: 80, y: 100 } as const;
export const SKIFF_FRAMES = 3;
/**
 * Point Defense firing (FLAK_W x FLAK_H): tracers climbing from the hull and flak bursts. Draw it with its bottom
 * centre at the turret over a Point Defense room (shipHull.ts `mountX`, `deckY`); loop the
 * FLAK_FRAMES ~90 ms while a boarding craft is engaged, or while the shuttle flies with Covering fire.
 */
export const FLAK_W = 192;
export const FLAK_H = 240;
export const FLAK_FRAMES = 4;
/** An Aegis Skiff shot down (KILL_W x KILL_H, centred where it dies, inside the flak); play the frames once, ~110 ms. */
export const KILL_W = 96;
export const KILL_H = 72;
export const KILL_FRAMES = 4;
/**
 * Ship defense icons (DEFENSE_ICON nominal px square, like the incident icons): the defensive rooms of the Ship status
 * sheet, the Pressure doors upgrade, the Covering fire order, armed crew and boarders markers, the fallen (Memorial
 * Wall), a Vigil pass and a region.
 */
export const DEFENSE_ICON = 32;
export const DEFENSE_ICONS = [
  'point_defense',
  'chapel',
  'shield_array',
  'sensor_suite',
  'armory',
  'command_bunker',
  'medbay',
  'pressure_doors',
  'covering',
  'armed',
  'boarders',
  'fallen',
  'vigil',
  'region',
] as const;
export type DefenseIcon = (typeof DEFENSE_ICONS)[number];

// --- the Signal (M4d) -------------------------------------------------------------------------------------------
/**
 * The Dampener Core at work (two cells, the room's only width): an overlay sized like the room, drawn over the room
 * texture like `labActive` while the Core is powered, standing and crewed (it is dampening). Ripples of the ship's
 * noise close in on the column, its heart lights with a pulse running down it, and the stations' scopes show the
 * noise and its inverse cancelling. Loop CORE_FRAMES ~180 ms; frame 0 under reduced motion.
 */
export const CORE_FRAMES = 4;
/**
 * The Comms Array on the air (one cell): `broadcast` (wide arcs from the dish into space, the amber lamp; it adds
 * Signature) or `tight` (one narrow green beam with packets running up it, the green lamp; tight-beam). Drawn over
 * the room while it is powered and standing; loop COMMS_FRAMES ~220 ms; frame 0 under reduced motion.
 */
export const COMMS_FRAMES = 3;
export const COMMS_MODES = ['broadcast', 'tight'] as const;
export type CommsMode = (typeof COMMS_MODES)[number];
/**
 * Signal icons (SIGNAL_ICON nominal px square, like the defense icons): Signature and Detection for the top bar's
 * meter, a spike, the doctrines (Silent, Overwhelming force) and the Suppressor for the briefing, the Quiet priority,
 * Go quiet for the Kindling log, tight-beam for the Comms Array's sheet, and one per Signature source of the Signal
 * sheet as `source.<id>` (the rules' line ids: `signal.source.<id>` is its label).
 */
export const SIGNAL_ICON = 32;
export const SIGNAL_SOURCE_IDS = [
  'convoy',
  'ember',
  'reactor',
  'comms',
  'shuttle',
  'core',
  'settlement',
  'mine',
  'habitat',
  'landing_pad',
  'turret_nest',
  'sensor_mast',
  'node_relay',
  'node_vault',
  'wreck',
  'pylon',
  'dampener_node',
  'calls',
] as const;
export const SIGNAL_ICONS = [
  'signature',
  'detection',
  'spike',
  'silent',
  'overwhelming',
  'suppressor',
  'quiet',
  'go_quiet',
  'tight_beam',
  ...SIGNAL_SOURCE_IDS.map((id) => `source.${id}` as const),
] as const;
export type SignalIcon = (typeof SIGNAL_ICONS)[number];

// --- the ground war (M4e) -------------------------------------------------------------------------------------
/**
 * The Drop Bay's tubes (one overlay a tube, DROP_TUBE_W x ROOM_H, drawn at the tube's x in the two-cell room: the
 * pixel art's `DROP_BAY.tubes`; a tier opens tubes 0..tier-1): `racked` a pod in its cradle (loop), `arming` the
 * clamps hot before a drop (loop), `launch` the drop (DROP_TUBE_FRAMES.launch frames ~120 ms, played once), `empty`
 * the cradle bare while a pod is re-racked.
 */
export const DROP_TUBE_W = 48;
export const DROP_TUBE_STATES = ['racked', 'arming', 'launch', 'empty'] as const;
export type DropTubeState = (typeof DROP_TUBE_STATES)[number];
export const DROP_TUBE_FRAMES: Readonly<Record<DropTubeState, number>> = {
  racked: 2,
  arming: 2,
  launch: 4,
  empty: 1,
};
/**
 * The Weapons Deck's Charge (a two-cell overlay): `level` 0..5 capacitor columns lit, CHARGE_FRAMES shimmer (~200 ms);
 * and the orbital strike leaving the gun, WEAPONS_FIRE_FRAMES (~100 ms, played once).
 */
export const CHARGE_LEVELS = 6;
export const CHARGE_FRAMES = 2;
export const WEAPONS_FIRE_FRAMES = 3;
/**
 * A support unit parked in the Hangar (HANGAR_UNIT_W x HANGAR_UNIT_H, its ground point at (W / 2, H - 2): draw it on
 * the pixel art's `HANGAR.slots`, filled in order, one per unit held).
 */
export const HANGAR_UNIT_W = 80;
export const HANGAR_UNIT_H = 52;
export const HANGAR_UNITS = ['drone', 'turret_kit', 'mule', 'bulldog'] as const;
/** The number plate over a Hangar's door (its place in the tall picture: pixel/ship/tallHangar.ts `NUMBER`). */
export const HANGAR_NO = { w: 76, h: 59 } as const;
export const HANGAR_NUMBERS = 16;
export type HangarUnitId = (typeof HANGAR_UNITS)[number];
/** Ground war icons (GROUND_ICON nominal px square): see src/game/pixel/icons/groundIcons.ts for the ids. */
export const GROUND_ICON = 32;
export const GROUND_ICONS = [
  'mod.night',
  'mod.storm',
  'mod.elite',
  'mod.timed',
  'mod.hostages',
  'mod.contested',
  'mod.ambush_site',
  'mod.relic',
  'event.ambush',
  'event.stranded',
  'event.cache',
  'event.castellan',
  'support.orbital_strike',
  'support.cinders',
  'support.extraction',
  'support.medevac',
  'unit.drone',
  'unit.turret_kit',
  'unit.mule',
  'unit.bulldog',
  'cinder',
  'charge',
  'charge_empty',
  'take_command',
] as const;
export type GroundIcon = (typeof GROUND_ICONS)[number];

// --- the Act II regions (M4f) -----------------------------------------------------------------------------------
/** The Precursor Vault waking (a two-cell overlay on its room, in place of the ordinary surge): loop ~130 ms. */
export const VAULT_SURGE_FRAMES = 4;
/**
 * The hull bays, standing on the outer hull in the backdrop band (`HULL_BAYS` places them; their foot sits HULL_BAY_SINK
 * into the hull): the Cryo Bay, `idle` or thawing a wake (CRYO_THAW_FRAMES, ~420 ms), and the Shuttle Bay, with its
 * shuttle `home` or `lost`. Both change with their tier.
 */
export const CRYO_STATES = ['idle', 'thaw'] as const;
export type CryoState = (typeof CRYO_STATES)[number];
export const CRYO_THAW_FRAMES = 3;
export const BAY_STATES = ['home', 'lost'] as const;
export type BayState = (typeof BAY_STATES)[number];
export const HULL_BAY_SINK = 6;
/** The size of each hull bay (where they stand: shipHull.ts `bayX`; the Skiffs clamp on in front of them). */
export const HULL_BAYS = {
  cryo: { w: 200, h: 78 },
  shuttle: { w: 264, h: 86 },
} as const;
/** Act II icons (REGION_ICON nominal px square): see src/game/pixel/icons/regionIcons.ts for the ids. */
export const REGION_ICON = 32;
export const REGION_ICONS = [
  'wake',
  'thaw',
  'restore',
  'restored',
  'link',
  'unlinked',
  'zoom.region',
  'zoom.continent',
  'region.ashfall_canyon',
  'region.silverrun_basin',
  'region.glass_flats',
  'uplink',
  'uplink_silent',
  'probe',
  'pylon',
  'shuttle_first',
  'shuttle_second',
  'bay.cryo',
  'bay.shuttle',
  'room.rec_deck',
  'room.precursor_vault',
  'reactivation',
  'carry',
  // Act II's story (M4g): src/game/pixel/icons/actTwoIcons.ts
  'convoy',
  'convoy.moving',
  'convoy.halted',
  'convoy.ambush',
  'convoy.arrived',
  'route.river',
  'route.highway',
  'wreck.strip',
  'wreck.bury',
  'wreck.skiff',
  'trust',
  'trust.up',
  'trust.down',
  'plough',
  'boarding',
  'drop',
  'sweep',
  'survey',
  // the calls from Eden (M4k): src/game/pixel/icons/callIcons.ts
  'calls',
  'call.time',
  'call.pair',
  'call.lead',
  'call.twist.second_wave',
  'call.twist.double_prize',
  'call.twist.scattered',
  'call.twist.borrowed_ground',
  'call.twist.guest',
  'call.twist.false_call',
  'call.twist.already_looted',
  'call.twist.hard_light',
  'call.twist.no_dropship',
  'call.pay.colonists',
  'call.pay.intel',
  'call.pay.gear',
  'call.pay.detection',
  'call.pay.signature',
  'call.pay.no_strike',
  'call.cost.gone',
  'call.cost.strike_boost',
  'call.cost.noise',
  'call.cost.seals',
  'call.cost.signature',
  'call.cost.strike',
  'call.cost.region_garrisons',
  'call.cost.buried',
  'call.cost.nothing',
] as const;
export type RegionIcon = (typeof REGION_ICONS)[number];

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
   * hull ring (`surface` is transparent above its deck floor). The scene shows only that band of it: the hull and the sky
   * are the same whichever source draws the rooms, and the pixel source paints the band alone (pixelArt.ts RING_KEY).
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
  /** The lift housing (hull-ring landing and the winch house on the outer hull), LIFT_W x LIFT_HEAD_H: only the landing is shown. */
  liftHead: 'colony.lift.head',
  /** Spritesheet per variant; frame names `${pose}${index}` (e.g. walk2), facing right. Flip for left. */
  colonist: (variant: number) => `colony.colonist.${variant}`,
  /** Small icon floating above a room whose tray holds something. */
  tray: (resource: ResourceId) => `colony.tray.${resource}`,
  /** A stock icon (M4a): every stocked resource, salvage included, at STOCK_ICON[size] px square. */
  stock: (id: StockId, size: StockIconSize) => `colony.stock.${id}.${size}`,
  /** The Lab's research-running overlay (M4a), sized like a Lab of `cells` cells, frame 0..LAB_ACTIVE_FRAMES-1. */
  labActive: (cells: number, frame: number) => `colony.lab.active.${cells}.${frame}`,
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
  /**
   * The Shield Array's charge lights (0..3), sized like the two-cell room; draw over the room texture. States 0..2
   * light the two capacitors every tier has; state 3 also lights tier 3's reserve capacitor (SHIELD_CAPACITORS).
   */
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
  // Ship defense (M4c).
  /** The Memorial Wall's names over the Chapel, step 0..MEMORIAL_STEPS-1 (`memorialStep`). */
  memorial: (step: number) => `colony.memorial.${step}`,
  /** The boarding party, frame 0..BOARDER_FRAMES-1. */
  boarders: (frame: number) => `colony.fx.boarders.${frame}`,
  /** The Skiff clamped to the hull, frame 0..SKIFF_FRAMES-1. */
  skiff: (frame: number) => `colony.fx.skiff.${frame}`,
  /** Point Defense flak, frame 0..FLAK_FRAMES-1. */
  flak: (frame: number) => `colony.fx.flak.${frame}`,
  /** A Skiff shot down, frame 0..KILL_FRAMES-1. */
  skiffDown: (frame: number) => `colony.fx.skiffdown.${frame}`,
  /** A ship defense icon. */
  defenseIcon: (id: DefenseIcon) => `colony.icon.defense.${id}`,
  // The Signal (M4d).
  /** The Dampener Core at work, frame 0..CORE_FRAMES-1 (a two-cell room overlay). */
  coreActive: (frame: number) => `colony.signal.core.${frame}`,
  /** The Comms Array on the air in a mode, frame 0..COMMS_FRAMES-1 (a one-cell room overlay). */
  commsActive: (mode: CommsMode, frame: number) => `colony.signal.comms.${mode}.${frame}`,
  /** A Signal icon. */
  signalIcon: (id: SignalIcon) => `colony.icon.signal.${id}`,
  // The ground war (M4e).
  /** A Drop Bay tube in a state, frame 0..DROP_TUBE_FRAMES[state]-1. */
  dropTube: (state: DropTubeState, frame: number) => `colony.ground.tube.${state}.${frame}`,
  /** The Weapons Deck holding `level` Charge (0..5), frame 0..CHARGE_FRAMES-1 (a two-cell room overlay). */
  weaponsCharge: (level: number, frame: number) => `colony.ground.charge.${level}.${frame}`,
  /** An orbital strike leaving the Weapons Deck, frame 0..WEAPONS_FIRE_FRAMES-1 (a two-cell room overlay). */
  weaponsFire: (frame: number) => `colony.ground.fire.${frame}`,
  /** A support unit parked in the Hangar. */
  hangarUnit: (unit: HangarUnitId) => `colony.ground.hangar.${unit}`,
  /** The number over a Hangar's door, 1 up. */
  hangarNo: (n: number) => `colony.ground.hangarno.${n}`,
  /** A ground war icon. */
  groundIcon: (id: GroundIcon) => `colony.icon.ground.${id}`,
  // The Act II regions (M4f).
  /** The Precursor Vault's reactivation surge, frame 0..VAULT_SURGE_FRAMES-1 (a two-cell room overlay). */
  vaultSurge: (frame: number) => `colony.region.vault.${frame}`,
  /** The Cryo Bay on the hull; `idle` has frame 0 only. */
  cryoBay: (tier: Tier, state: CryoState, frame: number) =>
    `colony.region.cryo.${tier}.${state}.${frame}`,
  /** The Shuttle Bay on the hull. */
  shuttleBay: (tier: Tier, state: BayState) => `colony.region.bay.${tier}.${state}`,
  /** An Act II icon. */
  regionIcon: (id: RegionIcon) => `colony.icon.region.${id}`,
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

/** Every ship defense texture (M4c) with its nominal size: every source paints them from the pixel art. */
export function defenseTextures(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  const add = (key: string, w: number, h: number) => out.push({ key, w, h });
  for (let i = 0; i < MEMORIAL_STEPS; i++) add(colonyKeys.memorial(i), CELL_W, ROOM_H);
  for (let i = 0; i < BOARDER_FRAMES; i++) add(colonyKeys.boarders(i), FX_W, FX_H);
  for (let i = 0; i < SKIFF_FRAMES; i++) add(colonyKeys.skiff(i), SKIFF_W, SKIFF_H);
  for (let i = 0; i < FLAK_FRAMES; i++) add(colonyKeys.flak(i), FLAK_W, FLAK_H);
  for (let i = 0; i < KILL_FRAMES; i++) add(colonyKeys.skiffDown(i), KILL_W, KILL_H);
  for (const id of DEFENSE_ICONS) add(colonyKeys.defenseIcon(id), DEFENSE_ICON, DEFENSE_ICON);
  return out;
}

/** Every Signal texture (M4d) with its nominal size: every source paints them from the pixel art. */
export function signalTextures(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  const add = (key: string, w: number, h: number) => out.push({ key, w, h });
  for (let i = 0; i < CORE_FRAMES; i++)
    add(colonyKeys.coreActive(i), 2 * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (const m of COMMS_MODES)
    for (let i = 0; i < COMMS_FRAMES; i++)
      add(colonyKeys.commsActive(m, i), CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (const id of SIGNAL_ICONS) add(colonyKeys.signalIcon(id), SIGNAL_ICON, SIGNAL_ICON);
  return out;
}

/** Every ground war texture (M4e) with its nominal size: every source paints them from the pixel art. */
export function groundTextures(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  const add = (key: string, w: number, h: number) => out.push({ key, w, h });
  for (const st of DROP_TUBE_STATES)
    for (let i = 0; i < DROP_TUBE_FRAMES[st]; i++)
      add(colonyKeys.dropTube(st, i), DROP_TUBE_W, ROOM_H);
  for (let lv = 0; lv < CHARGE_LEVELS; lv++)
    for (let i = 0; i < CHARGE_FRAMES; i++)
      add(colonyKeys.weaponsCharge(lv, i), 2 * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (let i = 0; i < WEAPONS_FIRE_FRAMES; i++)
    add(colonyKeys.weaponsFire(i), 2 * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  for (const u of HANGAR_UNITS) add(colonyKeys.hangarUnit(u), HANGAR_UNIT_W, HANGAR_UNIT_H);
  for (let n = 1; n <= HANGAR_NUMBERS; n++) add(colonyKeys.hangarNo(n), HANGAR_NO.w, HANGAR_NO.h);
  for (const id of GROUND_ICONS) add(colonyKeys.groundIcon(id), GROUND_ICON, GROUND_ICON);
  return out;
}

/** Every Act II region texture (M4f) with its nominal size: every source paints them from the pixel art. */
export function regionTextures(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  const add = (key: string, w: number, h: number) => out.push({ key, w, h });
  for (let i = 0; i < VAULT_SURGE_FRAMES; i++)
    add(colonyKeys.vaultSurge(i), 2 * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  const { cryo, shuttle } = HULL_BAYS;
  for (const t of [1, 2, 3] as const) {
    add(colonyKeys.cryoBay(t, 'idle', 0), cryo.w, cryo.h);
    for (let i = 0; i < CRYO_THAW_FRAMES; i++)
      add(colonyKeys.cryoBay(t, 'thaw', i), cryo.w, cryo.h);
    for (const st of BAY_STATES) add(colonyKeys.shuttleBay(t, st), shuttle.w, shuttle.h);
  }
  for (const id of REGION_ICONS) add(colonyKeys.regionIcon(id), REGION_ICON, REGION_ICON);
  return out;
}

/**
 * The M4a overlays and icons painted in 2D (both art sources use the same painters, ./researchArt): the
 * Lab's research overlay for every Lab width, in bake order. The stock icons are listed by `stockTextures`.
 */
export function labActiveTextures(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  for (let n = 1; n <= 3; n++)
    for (let f = 0; f < LAB_ACTIVE_FRAMES; f++)
      out.push({ key: colonyKeys.labActive(n, f), w: n * CELL_W + 2 * ROOM_PAD_X, h: ROOM_H });
  return out;
}

export interface StockTexture {
  key: string;
  w: number;
  h: number;
  id: StockId;
  size: StockIconSize;
}

/** Every stock icon of the contract with its nominal size. */
export function stockTextures(): StockTexture[] {
  const out: StockTexture[] = [];
  for (const id of STOCK_IDS)
    for (const size of STOCK_ICON_SIZES)
      out.push({
        key: colonyKeys.stock(id, size),
        w: STOCK_ICON[size],
        h: STOCK_ICON[size],
        id,
        size,
      });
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
