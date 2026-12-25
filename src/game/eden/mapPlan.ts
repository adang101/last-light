/**
 * What the war table draws for each hex (pure, no Phaser): the art contract's draw order turned into a list of
 * texture layers per hex. The Eden scene builds sprites from these plans and the art lab draws them to a
 * canvas, so the composition rules live in one place. Layers per hex, in order: terrain (or fog), fills
 * (owned, zone), river arms, road hub and arms, border and zone edges, contested (M3d), pulse, mission overlays
 * (intel, route arms, target), model. A Wall's model is edge-aware (`wallLayers`): segments on the edges where its
 * settlement's land ends, round its watch post.
 */
import type {
  ColonyState,
  ConvoyRoute,
  EdenHex,
  ImprovementId,
  MissionKind,
} from '../../shared/colony/types';
import { AEGIS_ZONE_RADIUS, RESTORE_MINUTES } from '../../data/eden/balance';
import { hasRoad } from '../../shared/eden/roads';
import { HEX_DIRECTIONS, hexKey } from '../../shared/eden/hex';
import { restoreRefusal } from '../../shared/eden/restore';
import { aegisZoneKeys } from '../../shared/eden/rules';
import { hasNode } from '../../shared/research/effects';
import { PALETTE } from '../ui/theme';
import {
  AEGIS_INK,
  CONVOY_ROUTE_ART,
  HEX_DIRS,
  LOOK_VARIANTS,
  edenKeys,
  hexToScreen,
  lookVariant,
  restoreStage,
  terrainLook,
  terrainVariant,
  wallLayers,
} from './art';
import type { IntelOverlay, SettlementTier, StorySite } from './art';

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
  /** Intel the player has on revealed hexes (M3c): the scanline overlay, under the route and the target. */
  intel?: ReadonlyMap<string, IntelOverlay>;
  /** Squad routes by hex key: the arms to draw (edge directions) and the tint (a squad out, or on its way back). */
  routes?: ReadonlyMap<string, RouteMark>;
  /** Mission targets by hex key: the emblem of the kind, tinted for its state. */
  targets?: ReadonlyMap<string, TargetMark>;
  /** Strike lanes (M3d) by hex key: the arms of the lane an inbound counterattack follows, drawn red. */
  lanes?: ReadonlyMap<string, RouteMark>;
  /** Act I's story sites still to fight (M3e), by hex key: drawn as a model where the hex has none of its own. */
  story?: ReadonlyMap<string, StorySite>;
  /**
   * Act II's story models (M4g) by hex key, a contract key each: the probe wreck once the story has been at it (it
   * replaces the feature's model), Takeda's camp and the Plough.
   */
  actTwo?: ReadonlyMap<string, string>;
  /** The Long Convoy's lanes (M4g) by hex key: the arms of each route option, or of the road the column took. */
  convoy?: ReadonlyMap<string, ConvoyLanes>;
  /** Hex keys that yield Precursor salvage (M4a): the salvage-site decal, drawn with the zone edges. */
  salvage?: ReadonlySet<string>;
  /** Ash hexes the player may restore now (M4f): the survey-stake decal. */
  restorable?: ReadonlySet<string>;
  /**
   * The Kindling wing's marks on the board (M4j): a located wreck's marker by hex key (the Kindling's number), and the
   * hexes a heard beacon's fix circles. A fix is drawn even under fog: it says where to look.
   */
  kindlings?: { wrecks: ReadonlyMap<string, number>; fixes: ReadonlySet<string> };
}

/** The convoy's lanes over a hex: edge directions by route. */
export type ConvoyLanes = Readonly<Partial<Record<ConvoyRoute, readonly number[]>>>;

/** The squad's route over a hex: arms towards the previous and next hex. `back` is the way home (paler). */
export interface RouteMark {
  arms: readonly number[];
  back: boolean;
}

/** A mission's target hex: blue while the squad is under way or working, amber while a battle waits for the player. */
export interface TargetMark {
  kind: MissionKind;
  attention: boolean;
}

/** Tints of the mission decals (the art draws them white): squad blue, paler on the way back, amber for attention. */
export const MISSION_TINT = {
  get route(): number {
    return PALETTE.squad;
  },
  get routeBack(): number {
    return PALETTE.squadLight;
  },
  get target(): number {
    return PALETTE.squad;
  },
  get attention(): number {
    return PALETTE.amber;
  },
};

export interface Layer {
  key: string;
  alpha: number;
  /** Breathes in the scene (mines and the Foundry). */
  pulse?: boolean;
  /** Multiplies the (white) decal in the scene: mission routes and targets. */
  tint?: number;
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

/** The tile a hex stands on: its regional look (M4f) or its terrain's own art, cleared for a model on a `site`. */
export function tileKey(h: EdenHex, site: boolean): string {
  const look = terrainLook(h);
  if (look) {
    return site
      ? edenKeys.lookSite(look)
      : edenKeys.look(look, lookVariant(h.q, h.r, LOOK_VARIANTS[look]));
  }
  return site ? edenKeys.site(h.terrain) : edenKeys.terrain(h.terrain, terrainVariant(h.q, h.r));
}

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
  for (const h of input.hexes) if (hasRoad(h)) roads.add(hexKey(h.q, h.r));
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
    const add = (layerKey: string, alpha = 1, pulse = false, tint?: number) => {
      const layer: Layer = { key: layerKey, alpha };
      if (pulse) layer.pulse = true;
      if (tint !== undefined) layer.tint = tint;
      layers.push(layer);
    };

    if (!h.revealed) {
      add(edenKeys.fog((h.q + h.r) & 1));
      if (input.kindlings?.fixes.has(key)) add(edenKeys.kindlingFix);
    } else {
      const tier = centres.get(key);
      const building = input.building?.has(key) ?? false;
      const own = owner(h.q, h.r);
      // a held Uplink is a captured one: its light is out (M4f)
      const model =
        h.feature === 'uplink' && own >= 0 ? edenKeys.uplinkSilent : modelKey(h, tier, building);
      const site =
        model !== null ||
        input.story?.has(key) === true ||
        h.feature !== undefined ||
        h.restoring !== undefined ||
        (h.river && h.terrain !== 'flats');
      add(tileKey(h, site));
      if (h.restoring !== undefined) {
        add(edenKeys.restoring(restoreStage(h.restoring, RESTORE_MINUTES)));
      } else if (input.restorable?.has(key)) add(edenKeys.restorable);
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
        const arm = h.region === 'silverrun_basin' ? edenKeys.broadRiver : edenKeys.river;
        for (const d of arms) add(arm(d));
      }
      if (roads.has(key)) {
        // a Road past another improvement goes round it, so both read
        add(model !== null && tier === undefined ? edenKeys.roadLoop : edenKeys.roadHub);
        for (let d = 0; d < HEX_DIRS; d++) {
          const n = HEX_DIRECTIONS[d]!;
          const nk = hexKey(h.q + n.q, h.r + n.r);
          if (roads.has(nk) || centres.has(nk)) add(edenKeys.road(d));
        }
      }
      const open: number[] = [];
      for (let d = 0; d < HEX_DIRS; d++) {
        const n = HEX_DIRECTIONS[d]!;
        const nq = h.q + n.q;
        const nr = h.r + n.r;
        if (own >= 0 && owner(nq, nr) !== own) {
          add(edenKeys.border(d));
          open.push(d);
        }
        if (inZone && !zone.has(hexKey(nq, nr))) add(edenKeys.zone(d));
      }
      if (input.salvage?.has(key)) add(edenKeys.salvageSite);
      if (input.kindlings?.fixes.has(key)) add(edenKeys.kindlingFix);
      // Contested (M3d): the hazard overlay breathes like the pulse.
      if (h.contested) add(edenKeys.contested(0), 1, true);
      if (h.improvement === 'mine' || (h.feature === 'foundry' && model !== null)) {
        add(edenKeys.pulse, PULSE_ALPHA, true);
      }
      // War-table overlays of the missions: intel, then the route's arms, then the target (art.ts: draw order).
      const intel = input.intel?.get(key);
      if (intel) add(edenKeys.intel(intel));
      const route = input.routes?.get(key);
      if (route) {
        const tint = route.back ? MISSION_TINT.routeBack : MISSION_TINT.route;
        for (const d of route.arms) add(edenKeys.route(d), 1, false, tint);
      }
      const lanes = input.convoy?.get(key);
      for (const r of CONVOY_ROUTE_ART)
        for (const d of lanes?.[r] ?? []) add(edenKeys.convoyRoute(r, d));
      const lane = input.lanes?.get(key);
      if (lane) for (const d of lane.arms) add(edenKeys.strikeRoute(d), 1, false, AEGIS_INK.strike);
      const target = input.targets?.get(key);
      if (target) {
        add(
          edenKeys.target(target.kind),
          1,
          false,
          target.attention ? MISSION_TINT.attention : MISSION_TINT.target,
        );
      }
      const wreck = input.kindlings?.wrecks.get(key);
      const wreckLayer = wreck === undefined ? null : edenKeys.kindlingWreck(wreck, 0);
      const actTwo = input.actTwo?.get(key);
      if (model === edenKeys.improvement('wall')) for (const k of wallLayers(open)) add(k);
      else if (actTwo && (model === null || h.feature === 'probe')) add(actTwo);
      else if (model) add(model);
      else {
        const story = input.story?.get(key);
        if (story) add(edenKeys.storySite(story));
      }
      // the wreck's marker stands on top, like a beacon (never tinted)
      if (wreckLayer) add(wreckLayer);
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
        layers
          .map((l) => `${l.key}@${l.alpha}${l.tint !== undefined ? `#${l.tint}` : ''}`)
          .join('|') + (pips ? `|pips:${pips.need}${pips.crewed ? '+' : '-'}` : ''),
    };
    if (pips) plan.pips = pips;
    plans.push(plan);
  }
  return plans.sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * The ash hexes the player may restore now (M4f): every rule but the price, so a hex does not lose its stakes while the
 * colony saves up. Empty until the Ash Restoration node.
 */
export function restorableHexes(s: ColonyState): Set<string> {
  const out = new Set<string>();
  if (!hasNode(s, 'ash_restoration')) return out;
  for (const h of s.eden.hexes) {
    if (h.terrain !== 'ash' || !h.revealed) continue;
    const key = hexKey(h.q, h.r);
    const no = restoreRefusal(s, key);
    if (no === null || no === 'colony.error.cannot_afford') out.add(key);
  }
  return out;
}

/** The wing's marks for the board: located wrecks (with their numbers) and heard beacons' fixes. */
export function kindlingMarks(
  s: Pick<ColonyState, 'kindlings'>,
): NonNullable<MapInput['kindlings']> {
  const wrecks = new Map<string, number>();
  const fixes = new Set<string>();
  for (const k of s.kindlings.wing) {
    if (k.status === 'located' && k.hex) wrecks.set(k.hex, k.no);
    else if (k.status === 'heard' && k.fix) fixes.add(k.fix);
  }
  return { wrecks, fixes };
}
