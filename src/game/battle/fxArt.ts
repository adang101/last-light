/**
 * The seam between the battle board's ability effects (M4b) and their art: status markers over units, ground decals
 * per tile, aura rings, the Bastion's shield dome, the scan pulse, the mortar's splash, the Skiff's call-in beam,
 * rebuilt cover and turret deployment, a broken shield, a Breaker's legs giving way. The board only draws Phaser
 * textures under the keys below, painted in Canvas 2D (./fxPaint) by one source, `battleFxArt` (./fxArtSource), so
 * the 3D and the 2D builds share them. Sizes are nominal (board px at zoom 1: a tile is TILE_W x TILE_H = 64 x 32);
 * textures are painted at `dpr` px per nominal px, so use `setDisplaySize(w, h)` (scaled with the board's zoom).
 * Colours follow the bible's colour hierarchy: UI colours (squad blue, amber, red, heal green) for the squad's
 * effects, Aegis teal for theirs; no texture carries text, and each marker differs in shape, not only colour.
 */
import { TILE_H, TILE_W } from './iso';

// --- status markers over a unit -------------------------------------------------------------------------------------
/**
 * Status markers, 28 x 28, transparent: draw them in a row over the unit's health strip (UnitSprite's overlay, ~16 px
 * apart at zoom 1, display 20 x 20 there; full 28 px in the target panel). Each sits on a small dark backing disc.
 *  - suppressed: a down chevron pinned under three tracer dashes (amber): `suppressed` until its next turn.
 *  - marked:     a red diamond reticle (every attacker gains aim).
 *  - revealed:   scan brackets round a teal eye (a cloaked unit scanned out).
 *  - cloaked:    a dashed teal outline of a figure (a Stalker under its cloak, as far as the squad knows).
 *  - stim:       a green syringe with an up chevron (+1 AP).
 *  - enraged:    a hot orange double chevron with heat lines (a Bulwark whose partner fell).
 *  - legs_down:  a broken leg strut with sparks (a Breaker's legs destroyed, mobility halved).
 *  - hacking:    a chip with a progress arc (an Engineer's Hack under way; interruptible).
 *  - kill_zone:  a cone with three ticks (a Warden's Kill Zone overwatch).
 *  - rallied:    an amber banner (a command ability's buff this turn).
 *  - covering:   a shield with a forward arrow (Covering Advance: +Mobility, +Defense).
 *  - shield_broken: a cracked teal hex (Shield Break, or a shield knocked out).
 *  - guest:      a green figure with a hand up (M4k: the survivor who fights with the squad for this call).
 *  - courier:    a gold running dart (M4k: the courier that must fall before the clock runs out).
 */
export const STATUS_ICON = { w: 28, h: 28 } as const;
export const STATUS_IDS = [
  'suppressed',
  'marked',
  'revealed',
  'cloaked',
  'stim',
  'enraged',
  'legs_down',
  'hacking',
  'kill_zone',
  'rallied',
  'covering',
  'shield_broken',
  'guest',
  'courier',
] as const;
export type StatusId = (typeof STATUS_IDS)[number];

// --- ground decals, one tile -----------------------------------------------------------------------------------------
/**
 * Tile decals, TILE_W x TILE_H (a 2:1 diamond, transparent outside it): draw one on every tile of the area, centred on
 * the tile's ground point (`gridToScreen(x + 0.5, y + 0.5, z)`), under units, above the ground. Alpha ~0.85.
 *  - overwatch:      a blue hatched tile with an inner rim (a soldier's overwatch cone, per tile in sight).
 *  - kill_zone:      an amber hatched tile with corner ticks (Kill Zone: overwatch at up to 3 movers).
 *  - suppress_cone:  amber tracer stripes (the Heavy's Suppressing Cone, 3-tile cone).
 *  - dome:           teal hex cells (a Shield Dome's footprint, under the dome sprite).
 *  - scan:           a teal ring segment (inside a Scout's Scan radius, while the pulse plays).
 *  - mortar_target:  a red dashed diamond with a centre cross (a Breaker's mortar landing next turn: 3 x 3).
 *  - scorch:         a soot burn with cracks (where a mortar or rocket landed; leave it for the battle).
 *  - drop_zone:      a teal landing ring with chevrons (where a Skiff will land its units).
 *  - rebuilt:        fresh plates with an amber rim (a cover tile an Engineer rebuilt, for a turn).
 *  - field_turret:   a blue deploy circle (where a Field Turret is being placed, the targeting preview).
 */
export const TILE_DECAL = { w: TILE_W, h: TILE_H } as const;
export const DECAL_IDS = [
  'overwatch',
  'kill_zone',
  'suppress_cone',
  'dome',
  'scan',
  'mortar_target',
  'scorch',
  'drop_zone',
  'rebuilt',
  'field_turret',
] as const;
export type DecalId = (typeof DECAL_IDS)[number];

// --- aura rings ------------------------------------------------------------------------------------------------------
/**
 * Aura rings, 128 x 64 (a ground ellipse, the iso circle of radius 2 tiles at native size): draw centred on the
 * soldier's ground point and scale to the aura's radius r in tiles: `setDisplaySize(r * TILE_W, r * TILE_H)`.
 * Each class aura has its own dash pattern and tick shape, in its class colour: steady (Rifleman, short dashes),
 * spotter (Marksman, long dashes with eye ticks), anchor (Heavy, solid double ring), tinker (Engineer, cog teeth),
 * field_care (Medic, crosses), pathfinding (Scout, chevrons), command (the Lieutenant's abilities, amber, star
 * ticks), enraged (an enraged Bulwark's heat, orange, jagged).
 */
export const AURA_RING = { w: 128, h: 64 } as const;
export const AURA_IDS = [
  'steady',
  'spotter',
  'anchor',
  'tinker',
  'field_care',
  'pathfinding',
  'command',
  'enraged',
] as const;
export type AuraId = (typeof AURA_IDS)[number];

// --- one-off sprites ---------------------------------------------------------------------------------------------------
/**
 * The Bastion's Shield Dome, 208 x 136: a translucent teal-blue hex-lattice hemisphere over 3 x 3 tiles (radius 1).
 * Origin (0.5, DOME_ORIGIN_Y / h): the dome's ground centre; draw it at the dome tile's ground point, above units
 * (it is translucent), for `state.domes` while `turns` > 0. For a larger radius scale by (2r + 1) / 3.
 */
export const DOME = { w: 208, h: 136 } as const;
export const DOME_ORIGIN_Y = 104;
/**
 * The scan pulse, 256 x 128: a bright ring with a soft trailing band. Draw centred on the Scout's ground point and
 * tween its display size from 0 to (2 * 6 + 1) tiles (`13 * TILE_W x 13 * TILE_H`) over ~600 ms, fading out.
 */
export const SCAN_PULSE = { w: 256, h: 128 } as const;
/**
 * The mortar / rocket splash, SPLASH_FRAMES frames of 192 x 128 (3 x 3 tiles and the plume above): flash, fireball,
 * smoke, settling dust. Origin (0.5, SPLASH_ORIGIN_Y / h) on the centre tile's ground point; ~90 ms a frame, then
 * leave `scorch` decals. Also fits a grenade (scale 2/3).
 */
export const SPLASH = { w: 192, h: 128 } as const;
export const SPLASH_ORIGIN_Y = 96;
export const SPLASH_FRAMES = 4;
/**
 * The Skiff's call-in (`enemy_called`), CALL_IN_FRAMES frames of 96 x 200: a teal drop beam with the landing flare.
 * Origin (0.5, 1) on each called unit's ground point; play ~110 ms a frame before the unit appears (frame 1 is the
 * flash in which to show it), with a `drop_zone` decal under it.
 */
export const CALL_IN = { w: 96, h: 200 } as const;
export const CALL_IN_FRAMES = 3;
/**
 * Build sparks, BUILD_FRAMES frames of 80 x 72: welding sparks and a rising amber scan grid. Origin (0.5, 0.8) on the
 * tile's ground point: play it on `cover_built` (then the cover sprite and a `rebuilt` decal) and on `turret_built`
 * (then the turret unit).
 */
export const BUILD = { w: 80, h: 72 } as const;
export const BUILD_FRAMES = 3;
/** A shield shattering (Shield Break, an EMP), 80 x 80: teal hex shards flying out. Centre it on the unit's chest. */
export const SHIELD_SHATTER = { w: 80, h: 80 } as const;
/** A Breaker's leg giving way (`legs_destroyed`), 96 x 64: a spray of sparks and a hot joint flash. Origin (0.5, 0.75). */
export const LEG_SPARKS = { w: 96, h: 64 } as const;
/** An ability cast flash, 64 x 64: a ring of short rays (tint it with the class colour) at the soldier's chest. */
export const CAST_FLASH = { w: 64, h: 64 } as const;

// --- keys ------------------------------------------------------------------------------------------------------------
export const fxKeys = {
  status: (id: StatusId) => `battlefx.status.${id}`,
  decal: (id: DecalId) => `battlefx.decal.${id}`,
  aura: (id: AuraId) => `battlefx.aura.${id}`,
  dome: 'battlefx.dome',
  scanPulse: 'battlefx.scan',
  splash: (frame: number) => `battlefx.splash.${frame}`,
  callIn: (frame: number) => `battlefx.callin.${frame}`,
  build: (frame: number) => `battlefx.build.${frame}`,
  shieldShatter: 'battlefx.shatter',
  legSparks: 'battlefx.legs',
  cast: 'battlefx.cast',
} as const;

/** The aura of each aura ability. */
export const ABILITY_AURA: Readonly<Record<string, AuraId>> = {
  steady: 'steady',
  spotter: 'spotter',
  anchor: 'anchor',
  tinker: 'tinker',
  field_care: 'field_care',
  pathfinding: 'pathfinding',
  rally: 'command',
  coordinated_fire: 'command',
  fall_back: 'command',
};

export interface FxTexture {
  key: string;
  w: number;
  h: number;
}

export function battleFxTextures(): FxTexture[] {
  const out: FxTexture[] = [];
  for (const id of STATUS_IDS) out.push({ key: fxKeys.status(id), ...STATUS_ICON });
  for (const id of DECAL_IDS) out.push({ key: fxKeys.decal(id), ...TILE_DECAL });
  for (const id of AURA_IDS) out.push({ key: fxKeys.aura(id), ...AURA_RING });
  out.push({ key: fxKeys.dome, ...DOME }, { key: fxKeys.scanPulse, ...SCAN_PULSE });
  for (let f = 0; f < SPLASH_FRAMES; f++) out.push({ key: fxKeys.splash(f), ...SPLASH });
  for (let f = 0; f < CALL_IN_FRAMES; f++) out.push({ key: fxKeys.callIn(f), ...CALL_IN });
  for (let f = 0; f < BUILD_FRAMES; f++) out.push({ key: fxKeys.build(f), ...BUILD });
  out.push(
    { key: fxKeys.shieldShatter, ...SHIELD_SHATTER },
    { key: fxKeys.legSparks, ...LEG_SPARKS },
    { key: fxKeys.cast, ...CAST_FLASH },
  );
  return out;
}

export interface BattleFxArtSource {
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
}
