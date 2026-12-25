/**
 * Parcel stage: fill every plot zone with a parcel from the library, then pick the landing zone.
 *
 * A parcel fits a zone when its footprint equals the zone's (rotated by quarter turns if the parcel allows),
 * and some orientation puts an entrance on a side of the zone that touches a road. Choice is weighted by the
 * biome's kind weights and the parcel's own weight, with variety rules on top:
 *   - never the same parcel next to itself (zones within a street's width of each other),
 *   - the same parcel at most twice or so per map, same non-building kind next to itself is discouraged,
 *   - landmark parcels keep their distance from each other,
 *   - parcels that provide a point-of-interest tag the map still lacks are favoured.
 */
import { Rng } from '../rng';
import { socketCentre, socketTiles, stampParcel, isSolidChar } from './blueprint';
import type { Rotation } from './blueprint';
import type {
  BiomeDef,
  Blueprint,
  ParcelDef,
  PlacedParcel,
  PlacedSocket,
  PoiTag,
  Side,
  Zone,
} from './types';
import { mirrorSide, rotateSide } from './blueprint';

/** How many sockets of each POI tag a map should offer to the mission layer. */
export const POI_SUPPLY_TARGETS: Readonly<Partial<Record<PoiTag, number>>> = {
  terminal: 3,
  cache: 2,
  extraction: 2,
  defend: 2,
  landmark: 2,
  captive: 1,
};

/** Minimum centre-to-centre distance between landmark parcels. */
const LANDMARK_SPACING = 22;
/** Zones closer than this (in tiles, edge to edge) count as neighbours for the variety rules. */
const NEIGHBOUR_GAP = 6;

interface Candidate {
  def: ParcelDef;
  rotation: Rotation;
  mirrored: boolean;
  weight: number;
}

function parcelSize(def: ParcelDef): { w: number; h: number } {
  return { w: def.rows[0]?.length ?? 0, h: def.rows.length };
}

function orientedEntrances(def: ParcelDef, rotation: Rotation, mirrored: boolean): Side[] {
  return def.entrances.map((s) => rotateSide(mirrored ? mirrorSide(s) : s, rotation));
}

function rectsNear(a: Zone, b: Zone, gap: number): boolean {
  return (
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
  );
}

function providedTags(def: ParcelDef): PoiTag[] {
  return def.sockets.filter((s) => s.kind === 'poi').map((s) => s.tags[0] as PoiTag);
}

export function fillParcels(
  bp: Blueprint,
  biome: BiomeDef,
  library: readonly ParcelDef[],
  seed: number,
  /** Extra socket counts the mission type wants (merged with the defaults by taking the larger). */
  needs: Readonly<Partial<Record<PoiTag, number>>> = {},
): void {
  const rng = new Rng(seed);
  const lib = library.filter(
    (p) => p.biomes.includes(biome.id) && (!p.onlyForPoi || (needs[p.onlyForPoi] ?? 0) > 0),
  );
  const priority = (z: Zone) => (z.tags.includes('plaza') ? 0 : z.tags.includes('lz') ? 1 : 2);
  const order = [...rng.shuffle(bp.zones)].sort((a, b) => priority(a) - priority(b));

  const placedZones: { zone: Zone; def: ParcelDef }[] = [];
  const used = new Map<string, number>();
  const supply = new Map<PoiTag, number>();
  const landmarks: { cx: number; cy: number }[] = [];

  for (const zone of order) {
    const wantLz = zone.tags.includes('lz');
    const wantPlaza = zone.tags.includes('plaza');
    const centre = zone.tags.includes('centre');
    const wantClasses = zone.tags.filter((t) => t.startsWith('zone:')).map((t) => t.slice(5));
    const cands: Candidate[] = [];
    for (const def of lib) {
      if (wantLz !== (def.kind === 'lz')) continue;
      if (wantPlaza && def.kind !== 'plaza') continue;
      if (!wantLz) {
        const classes = def.zones ?? [];
        if (
          wantClasses.length > 0
            ? !classes.some((c) => wantClasses.includes(c))
            : classes.length > 0
        )
          continue;
      }
      let w = (def.weight ?? 1) * (biome.parcelWeights[def.kind] ?? 0);
      if (def.kind === 'plaza' && !wantPlaza) w *= centre ? 6 : 0.4;
      if (
        zone.tags.includes('yard') &&
        ['yard', 'carpark', 'park', 'ruin', 'graveyard', 'wilds'].includes(def.kind)
      )
        w *= 2.5;
      if (zone.tags.includes('town') && def.kind === 'building') w *= 1.5;
      if (w <= 0) continue;

      // Variety.
      let neighbourSame = false;
      let neighbourKind = false;
      for (const o of placedZones) {
        if (!rectsNear(zone, o.zone, NEIGHBOUR_GAP)) continue;
        if (o.def.id === def.id) neighbourSame = true;
        if (o.def.kind === def.kind && def.kind !== 'building') neighbourKind = true;
      }
      if (neighbourSame) w *= 0.02;
      if (neighbourKind) w *= 0.35;
      const n = used.get(def.id) ?? 0;
      if (n >= 1) w *= 0.45;
      if (n >= 2) w *= 0.15;
      const tags = providedTags(def);
      if (tags.includes('landmark')) {
        const zc = { cx: zone.x + zone.w / 2, cy: zone.y + zone.h / 2 };
        const tooClose = landmarks.some(
          (l) => Math.hypot(l.cx - zc.cx, l.cy - zc.cy) < LANDMARK_SPACING,
        );
        if (tooClose) w *= 0.04;
        else if (landmarks.length < 2) w *= 2.5;
        if (centre && landmarks.length === 0) w *= 2;
      }
      for (const t of new Set(tags)) {
        const target = Math.max(POI_SUPPLY_TARGETS[t] ?? 0, needs[t] ?? 0) || undefined;
        const have = supply.get(t) ?? 0;
        if (target !== undefined && have < target) w *= have < Math.ceil(target / 2) ? 3.5 : 1.8;
      }

      // Orientation: must fit, and an entrance should face a road.
      const size = parcelSize(def);
      const orients: [Rotation, boolean][] = [];
      for (const m of def.fixedOrientation ? [false] : [false, true])
        for (const r of def.fixedOrientation ? [0 as const] : ([0, 1, 2, 3] as const)) {
          const fit =
            r % 2 === 0
              ? size.w === zone.w && size.h === zone.h
              : size.h === zone.w && size.w === zone.h;
          if (fit) orients.push([r, m]);
        }
      for (const [r, m] of orients) {
        const ent = orientedEntrances(def, r, m);
        const facing = ent.filter((s) => zone.roadSides.includes(s)).length;
        if (zone.roadSides.length > 0 && ent.length > 0 && facing === 0) continue;
        if (def.strict && !zone.roadSides.every((s) => ent.includes(s))) continue;
        // Doors that open onto the edge of the map lead nowhere: prefer orientations with fewer of them.
        const outward = ent.filter((s) => zone.tags.includes(`edge:${s}`)).length;
        cands.push({
          def,
          rotation: r,
          mirrored: m,
          weight: (w * (1 + facing)) / (1 + 2 * outward) / (orients.length || 1),
        });
      }
    }
    if (cands.length === 0) throw new Error(`no parcel fits zone ${zone.id} (${zone.w}x${zone.h})`);
    const total = cands.reduce((s, c) => s + c.weight, 0);
    let roll = rng.next() * total;
    let pick = cands[cands.length - 1] as Candidate;
    for (const c of cands) {
      roll -= c.weight;
      if (roll < 0) {
        pick = c;
        break;
      }
    }
    stampParcel(bp, pick.def, zone, zone.x, zone.y, pick.rotation, pick.mirrored);
    placedZones.push({ zone, def: pick.def });
    used.set(pick.def.id, (used.get(pick.def.id) ?? 0) + 1);
    for (const t of providedTags(pick.def)) supply.set(t, (supply.get(t) ?? 0) + 1);
    if (providedTags(pick.def).includes('landmark'))
      landmarks.push({ cx: zone.x + zone.w / 2, cy: zone.y + zone.h / 2 });
  }
  bp.log.push(`parcels: ${bp.parcels.map((p) => p.parcelId).join(',')}`);
}

/** Landing zone: the `lz` socket's walkable tiles, with up to eight soldier spawns round its centre. */
export function placeLandingZone(bp: Blueprint): void {
  const sock = bp.sockets.find((s): s is PlacedSocket => s.kind === 'lz');
  if (!sock) throw new Error('no lz socket placed');
  const tiles = socketTiles(sock).filter((p) => !isSolidChar(bp.terrain[p.y]?.[p.x]));
  const c = socketCentre(sock);
  const byCentre = [...tiles].sort(
    (a, b) =>
      (a.x - c.x) ** 2 + (a.y - c.y) ** 2 - ((b.x - c.x) ** 2 + (b.y - c.y) ** 2) ||
      a.y - b.y ||
      a.x - b.x,
  );
  bp.landingZone = tiles;
  bp.soldierSpawns = byCentre.slice(0, Math.min(8, byCentre.length));
}

export function parcelOf(bp: Blueprint, x: number, y: number): PlacedParcel | undefined {
  return bp.parcels.find((p) => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h);
}
