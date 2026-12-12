/**
 * Validation stage: structural checks on a finished blueprint. Returns a list of failures (empty = pass).
 * The battle-engine checks (landing zone out of sight of every pod, spawn counts...) run separately through
 * `validateMap` from the battle module on the assembled map.
 */
import { socketCentre, walkDistances, isSolidChar } from './blueprint';
import { MIN_OUTDOOR_OPEN, MIN_REGION_COVER, REGION } from './dressing';
import type { Blueprint, PoiTag } from './types';

export const MIN_LZ_TILES = 12;
export const MIN_SPAWNS = 6;
/** Share of the map that must be walkable ground. */
export const OPEN_SHARE_BAND: readonly [number, number] = [0.45, 0.85];
/** Poi sockets every generated map must offer, with counts. */
export const REQUIRED_POI_SOCKETS: Readonly<Partial<Record<PoiTag, number>>> = {
  terminal: 2,
  extraction: 1,
  cache: 1,
  defend: 1,
  landmark: 2,
};
/** At least one terminal socket this many steps from the landing zone (a "deep in the map" objective). */
export const FAR_TERMINAL_DIST = 28;
/** Largest share of an open-air parcel (yard, plaza...) that may be cover. */
export const MAX_PARCEL_COVER_SHARE = 0.4;
/** Band for the share of street tiles that carry loose cover. */
export const STREET_COVER_BAND: readonly [number, number] = [0.02, 0.15];

export function validateBlueprint(
  bp: Blueprint,
  /** Per-biome overrides (BiomeDef.openShareBand). */
  opts: { openShareBand?: readonly [number, number] } = {},
): string[] {
  const band = opts.openShareBand ?? OPEN_SHARE_BAND;
  const fail: string[] = [];
  const { width, height, terrain } = bp;
  const solid = (x: number, y: number) => isSolidChar(terrain[y]?.[x]);

  if (terrain.length !== height || terrain.some((r) => r.length !== width))
    fail.push('terrain grid has the wrong size');
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (!'.hF^~D'.includes(terrain[y]?.[x] ?? '?')) fail.push(`bad terrain char at ${x},${y}`);

  // Parcels: inside the map, filling every zone, never overlapping.
  for (const z of bp.zones)
    if (!bp.parcels.some((p) => p.zoneId === z.id)) fail.push(`zone ${z.id} has no parcel`);
  for (let i = 0; i < bp.parcels.length; i++) {
    const a = bp.parcels[i];
    if (!a) continue;
    if (a.x < 0 || a.y < 0 || a.x + a.w > width || a.y + a.h > height)
      fail.push(`parcel ${a.parcelId} leaves the map`);
    for (let j = i + 1; j < bp.parcels.length; j++) {
      const b = bp.parcels[j];
      if (b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        fail.push(`parcels ${a.parcelId} and ${b.parcelId} overlap`);
    }
  }
  for (let i = 0; i < bp.buildings.length; i++) {
    const a = bp.buildings[i];
    if (!a) continue;
    for (let j = i + 1; j < bp.buildings.length; j++) {
      const b = bp.buildings[j];
      if (b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        fail.push(`buildings ${i} and ${j} overlap`);
    }
  }

  // Landing zone.
  if (bp.landingZone.length < MIN_LZ_TILES)
    fail.push(`landing zone has ${bp.landingZone.length} tiles, needs ${MIN_LZ_TILES}`);
  if (bp.soldierSpawns.length < MIN_SPAWNS)
    fail.push(`only ${bp.soldierSpawns.length} soldier spawns, needs ${MIN_SPAWNS}`);
  for (const s of bp.soldierSpawns) {
    if (solid(s.x, s.y)) fail.push(`spawn ${s.x},${s.y} is not walkable`);
    if (!bp.landingZone.some((p) => p.x === s.x && p.y === s.y))
      fail.push(`spawn ${s.x},${s.y} is outside the landing zone`);
  }

  // Open share.
  let walkable = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (!solid(x, y)) walkable++;
  const share = walkable / (width * height);
  if (share < band[0] || share > band[1])
    fail.push(`walkable share ${share.toFixed(2)} outside ${band.join('-')}`);

  // Connectivity from the landing zone.
  const dist = walkDistances(bp, bp.soldierSpawns.slice(0, 1));
  const reach = (x: number, y: number) => dist[y * width + x] !== -1;
  let unreachable = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) if (!solid(x, y) && !reach(x, y)) unreachable++;
  if (unreachable > 0)
    fail.push(`${unreachable} walkable tiles cannot be reached from the landing zone`);
  for (const s of bp.sockets) {
    if (s.kind !== 'poi' && s.kind !== 'pod') continue;
    const c = socketCentre(s);
    if (solid(c.x, c.y) || !reach(c.x, c.y))
      fail.push(`socket ${s.id} (${s.tags[0]}) is unreachable`);
  }
  for (const p of bp.pois) {
    if (!reach(p.pos.x, p.pos.y)) fail.push(`poi ${p.id} is unreachable`);
    for (const a of p.area)
      if (solid(a.x, a.y) || !reach(a.x, a.y))
        fail.push(`poi ${p.id} area tile ${a.x},${a.y} is unreachable`);
  }

  // Poi supply.
  for (const [tag, need] of Object.entries(REQUIRED_POI_SOCKETS)) {
    const have = bp.sockets.filter((s) => s.kind === 'poi' && s.tags[0] === tag).length;
    if (have < (need as number)) fail.push(`only ${have} ${tag} sockets, needs ${need}`);
  }
  const terminals = bp.sockets.filter((s) => s.kind === 'poi' && s.tags[0] === 'terminal');
  if (
    terminals.length > 0 &&
    !terminals.some((s) => {
      const c = socketCentre(s);
      return (dist[c.y * width + c.x] ?? -1) >= FAR_TERMINAL_DIST;
    })
  )
    fail.push(`no terminal socket is ${FAR_TERMINAL_DIST}+ steps from the landing zone`);

  // Cover density per region.
  const inside = new Uint8Array(width * height);
  for (const b of bp.buildings)
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) inside[y * width + x] = 1;
  for (let ry = 0; ry < height; ry += REGION) {
    for (let rx = 0; rx < width; rx += REGION) {
      let cover = 0;
      let outdoorOpen = 0;
      let lz = false;
      for (let y = ry; y < Math.min(height, ry + REGION); y++)
        for (let x = rx; x < Math.min(width, rx + REGION); x++) {
          const ch = terrain[y]?.[x];
          if (ch === 'h' || ch === 'F' || ch === 'D') cover++;
          else if (!inside[y * width + x]) outdoorOpen++;
          if (bp.landingZone.some((p) => p.x === x && p.y === y)) lz = true;
        }
      const label = `region ${rx / REGION},${ry / REGION}`;
      if (!lz && outdoorOpen >= MIN_OUTDOOR_OPEN && cover < MIN_REGION_COVER)
        fail.push(`${label} has too little cover (${cover})`);
    }
  }

  // Open-air parcels must not be choked with cover, and streets keep a lane: cover share on street tiles.
  for (const p of bp.parcels) {
    if (
      p.parcelId.startsWith('lz_') ||
      bp.buildings.some((b) => b.x >= p.x && b.y >= p.y && b.x < p.x + p.w && b.y < p.y + p.h)
    )
      continue;
    // Loose cover only: half-cover objects and full-cover tiles with at most two solid neighbours
    // (wall masses and container stacks do not count).
    let cover = 0;
    let open = 0;
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        const ch = terrain[y]?.[x];
        if (!isSolidChar(ch)) open++;
        else if (ch === 'h') cover++;
        else {
          const around = [solid(x + 1, y), solid(x - 1, y), solid(x, y + 1), solid(x, y - 1)];
          if (around.filter(Boolean).length <= 2) cover++;
        }
      }
    if (open >= 8 && cover / (cover + open) > MAX_PARCEL_COVER_SHARE)
      fail.push(`parcel ${p.parcelId} at ${p.x},${p.y} is over-covered (${cover}/${cover + open})`);
  }
  let streetTiles = 0;
  let streetCover = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (bp.surfaces[y]?.[x] === '=') {
        streetTiles++;
        const ch = terrain[y]?.[x];
        if (ch === 'h' || ch === 'F' || ch === 'D') streetCover++;
      }
  if (streetTiles > 0) {
    const share = streetCover / streetTiles;
    if (share < STREET_COVER_BAND[0] || share > STREET_COVER_BAND[1])
      fail.push(`street cover share ${share.toFixed(3)} outside ${STREET_COVER_BAND.join('-')}`);
  }
  return fail;
}
