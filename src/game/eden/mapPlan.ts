/**
 * What the war table draws for each hex (pure, no Phaser): the art contract's draw order turned into a list of
 * texture layers per hex. The Eden scene builds sprites from these plans and the art lab draws them to a
 * canvas, so the composition rules live in one place. Layers per hex, in order: terrain (or fog), fills
 * (owned, zone), river arms, road hub and arms, border and zone edges, pulse, model.
 */
import type { EdenHex, ImprovementId } from '../../shared/colony/types';
import { AEGIS_ZONE_RADIUS } from '../../data/eden/balance';
import { HEX_DIRECTIONS, hexKey } from '../../shared/eden/hex';
import { aegisZoneKeys } from '../../shared/eden/rules';
import { HEX_DIRS, edenKeys, hexToScreen, terrainVariant } from './art';
import type { SettlementTier } from './art';

/** Aegis zones surround a Foundry (bible: "Eden: the territory board"); the rules and the table share the radius. */
export { AEGIS_ZONE_RADIUS };

export interface MapSettlement {
  q: number;
  r: number;
  /** Hex keys the settlement holds: drawn as the blue territory (fill, and an edge where land ends). */
  held: readonly string[];
}

/** Held hexes at which a settlement's model grows a tier (7 at founding, then 12 and 20). */
export const TIER_AT_HELD: readonly [number, number] = [12, 20];

/** The model tier of a settlement: it grows with the land it holds. */
export function settlementTier(held: number): SettlementTier {
  return held >= TIER_AT_HELD[1] ? 3 : held >= TIER_AT_HELD[0] ? 2 : 1;
}

/** A crewed improvement's crew, drawn as small pips on its hex. */
export interface CrewPips {
  /** Colonists a full crew has (one pip each). */
  need: number;
  /** Staffed (pips lit) or idle (pips hollow). */
  crewed: boolean;
}

export interface MapInput {
  hexes: readonly EdenHex[];
  /** In founding order: a tie between borders goes to the older one. */
  settlements: readonly MapSettlement[];
  /** Improvements that need a crew, by hex key, and whether each is crewed now. */
  crew?: ReadonlyMap<string, CrewPips>;
  /** Hex keys with a build job under way (drawn as construction). */
  building?: ReadonlySet<string>;
  /** Hex keys drawn as road besides those whose improvement is a road (the art lab). */
  roads?: ReadonlySet<string>;
}

export interface Layer {
  key: string;
  alpha: number;
  /** Breathes in the scene (mines and the Foundry). */
  pulse?: boolean;
}

export interface HexPlan {
  q: number;
  r: number;
  key: string;
  /** Screen position of the hex centre on the table (nominal px). */
  x: number;
  y: number;
  layers: Layer[];
  /** Crew pips to draw over the model (improvements that take a crew only). */
  pips?: CrewPips;
  /** Changes when (and only when) the picture of this hex changes. */
  sig: string;
}

const PULSE_ALPHA = 0.45;

/** Who holds each hex: the index of the settlement in founding order. A hex is held by one settlement only. */
function ownerMap(settlements: readonly MapSettlement[]): Map<string, number> {
  const out = new Map<string, number>();
  settlements.forEach((s, i) => {
    for (const key of s.held) if (!out.has(key)) out.set(key, i);
  });
  return out;
}

/** Keys of every hex inside an Aegis zone: radius 2 around each Foundry the player has seen. */
export const aegisZone = (hexes: readonly EdenHex[]): Set<string> => aegisZoneKeys(hexes);

/** The model that stands on a hex, or null: settlement, construction, feature, then improvement. */
export function modelKey(
  h: EdenHex,
  settlementTier: SettlementTier | undefined,
  building: boolean,
): string | null {
  if (settlementTier !== undefined) return edenKeys.settlement(settlementTier);
  if (building) return edenKeys.construction;
  if (h.feature !== undefined && h.improvement !== 'dig_site') return edenKeys.feature(h.feature);
  if (h.improvement !== undefined && h.improvement !== 'road') {
    return edenKeys.improvement(h.improvement as Exclude<ImprovementId, 'road'>);
  }
  return null;
}

/** One plan per hex, back to front (ascending screen y, then x). */
export function planMap(input: MapInput): HexPlan[] {
  const at = new Map(input.hexes.map((h) => [hexKey(h.q, h.r), h]));
  const zone = aegisZone(input.hexes);
  const roads = new Set<string>(input.roads ?? []);
  for (const h of input.hexes) if (h.improvement === 'road') roads.add(hexKey(h.q, h.r));
  const centres = new Map(
    input.settlements.map((s) => [hexKey(s.q, s.r), settlementTier(s.held.length)]),
  );
  const owners = ownerMap(input.settlements);
  const owner = (q: number, r: number) => owners.get(hexKey(q, r)) ?? -1;
  const isRiver = (q: number, r: number) => {
    const n = at.get(hexKey(q, r));
    return n !== undefined && n.revealed && n.river;
  };

  const plans: HexPlan[] = [];
  for (const h of input.hexes) {
    const key = hexKey(h.q, h.r);
    const { x, y } = hexToScreen(h.q, h.r);
    const layers: Layer[] = [];
    const add = (layerKey: string, alpha = 1, pulse = false) =>
      layers.push(pulse ? { key: layerKey, alpha, pulse } : { key: layerKey, alpha });

    if (!h.revealed) {
      add(edenKeys.fog((h.q + h.r) & 1));
    } else {
      const tier = centres.get(key);
      const building = input.building?.has(key) ?? false;
      const model = modelKey(h, tier, building);
      const site = model !== null || h.feature !== undefined || (h.river && h.terrain !== 'flats');
      add(site ? edenKeys.site(h.terrain) : edenKeys.terrain(h.terrain, terrainVariant(h.q, h.r)));
      const own = owner(h.q, h.r);
      if (own >= 0) add(edenKeys.borderFill);
      const inZone = zone.has(key);
      if (inZone) add(edenKeys.zoneFill);
      if (h.river) {
        const arms: number[] = [];
        for (let d = 0; d < HEX_DIRS; d++) {
          const n = HEX_DIRECTIONS[d]!;
          if (isRiver(h.q + n.q, h.r + n.r)) arms.push(d);
        }
        // a river end with one neighbour runs off the map the other way
        if (arms.length === 1) arms.push((arms[0]! + 3) % 6);
        for (const d of arms) add(edenKeys.river(d));
      }
      if (roads.has(key)) {
        add(edenKeys.roadHub);
        for (let d = 0; d < HEX_DIRS; d++) {
          const n = HEX_DIRECTIONS[d]!;
          const nk = hexKey(h.q + n.q, h.r + n.r);
          if (roads.has(nk) || centres.has(nk)) add(edenKeys.road(d));
        }
      }
      for (let d = 0; d < HEX_DIRS; d++) {
        const n = HEX_DIRECTIONS[d]!;
        const nq = h.q + n.q;
        const nr = h.r + n.r;
        if (own >= 0 && owner(nq, nr) !== own) add(edenKeys.border(d));
        if (inZone && !zone.has(hexKey(nq, nr))) add(edenKeys.zone(d));
      }
      if (h.improvement === 'mine' || (h.feature === 'foundry' && model !== null)) {
        add(edenKeys.pulse, PULSE_ALPHA, true);
      }
      if (model) add(model);
    }
    const pips = h.revealed ? input.crew?.get(key) : undefined;
    const plan: HexPlan = {
      q: h.q,
      r: h.r,
      key,
      x,
      y,
      layers,
      sig:
        layers.map((l) => `${l.key}@${l.alpha}`).join('|') +
        (pips ? `|pips:${pips.need}${pips.crewed ? '+' : '-'}` : ''),
    };
    if (pips) plan.pips = pips;
    plans.push(plan);
  }
  return plans.sort((a, b) => a.y - b.y || a.x - b.x);
}
