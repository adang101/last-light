/**
 * What the missions add to the war table (pure): the overlay inputs of `planMap` (intel, routes, targets) and the
 * sprites that sit above all hexes (squads, dropships, battle beacons), all from the colony state and the server clock.
 */
import type { ColonyState, Mission } from '../../shared/colony';
import { intelOf } from '../../shared/colony';
import { hexKey, parseHexKey } from '../../shared/eden/hex';
import { edenKeys, hexToScreen } from '../eden/art';
import type { IntelOverlay } from '../eden/art';
import type { RouteMark, TargetMark } from '../eden/mapPlan';
import { poseOf, routeArms, routeOf } from './routePath';
import type { MissionRoute } from './routePath';

export interface MissionOverlays {
  intel: Map<string, IntelOverlay>;
  routes: Map<string, RouteMark>;
  targets: Map<string, TargetMark>;
}

const routeCache = new Map<string, { sig: string; route: MissionRoute }>();

/**
 * The route of a mission, worked out once and kept while the mission, its colony's roads and its colony stay the
 * same (the war table asks every frame; a route is a handful of hex lookups but an index of the whole map).
 */
export function cachedRoute(state: ColonyState, m: Mission): MissionRoute {
  let roads = 0;
  for (const h of state.eden.hexes) if (h.improvement === 'road') roads++;
  const sig = `${state.seed}|${m.hex}|${m.origin?.q},${m.origin?.r}|${m.originId}|${m.departAt}|${m.arriveAt}|${roads}`;
  const hit = routeCache.get(m.id);
  if (hit && hit.sig === sig) return hit.route;
  const route = routeOf(state, m);
  routeCache.set(m.id, { sig, route });
  return route;
}

/** A battle is waiting for the player: the target is drawn amber and the beacon stands over it. */
export const needsBattle = (m: Pick<Mission, 'status'>): boolean =>
  m.status === 'awaiting_battle' || m.status === 'in_battle';

/** Intel overlays on revealed hexes, routes and targets of the missions in the field. */
export function missionOverlays(state: ColonyState, minute: number): MissionOverlays {
  const intel = new Map<string, IntelOverlay>();
  for (const h of state.eden.hexes) {
    if (!h.revealed) continue;
    const key = hexKey(h.q, h.r);
    const level = intelOf(state, key, minute);
    if (level !== 'none') intel.set(key, level);
  }
  const routes = new Map<string, RouteMark>();
  const targets = new Map<string, TargetMark>();
  for (const m of state.missions) {
    const route = cachedRoute(state, m);
    const back = m.status === 'returning';
    for (const [key, arms] of routeArms(route)) {
      if (arms.length > 0) routes.set(key, { arms, back });
    }
    if (!back) targets.set(m.hex, { kind: m.kind, attention: needsBattle(m) });
  }
  return { intel, routes, targets };
}

export type MarkerKind =
  | 'squad'
  | 'dropship'
  | 'beacon'
  /** The Aegis strike (M3d): the warning ring, the inbound pods, the landed force and the launch flare. */
  | 'warn'
  | 'pods'
  | 'force'
  | 'launch';

export interface MarkerSprite {
  /** Stable per mission and kind (the scene keeps one image for each). */
  id: string;
  missionId: string;
  kind: MarkerKind;
  key: string;
  x: number;
  y: number;
  alpha: number;
  /** A strike marker's target hex: a tap on it selects that hex (it belongs to no mission). */
  hex?: string;
}

/** The squad, dropship and beacon sprites for the missions in the field at a (fractional) server minute. */
export function missionMarkers(state: ColonyState, minute: number): MarkerSprite[] {
  const out: MarkerSprite[] = [];
  for (const m of state.missions) {
    const pose = poseOf(cachedRoute(state, m), m, minute);
    if (pose.squad) {
      out.push({
        id: `${m.id}:squad`,
        missionId: m.id,
        kind: 'squad',
        key: edenKeys.squad,
        x: pose.squad.x,
        y: pose.squad.y,
        alpha: 1,
      });
    }
    if (pose.ship) {
      out.push({
        id: `${m.id}:ship`,
        missionId: m.id,
        kind: 'dropship',
        key: edenKeys.dropship,
        x: pose.ship.x,
        y: pose.ship.y,
        alpha: pose.ship.alpha,
      });
    }
    const at = parseHexKey(m.hex);
    if (needsBattle(m) && at) {
      const p = hexToScreen(at.q, at.r);
      out.push({
        id: `${m.id}:beacon`,
        missionId: m.id,
        kind: 'beacon',
        key: edenKeys.battleBeacon,
        x: p.x,
        y: p.y,
        alpha: 1,
      });
    }
  }
  return out;
}

/** How far above its anchor a marker's body is centred, in table px (the squad, the beacon and the dropship alike). */
export const MARKER_BODY_LIFT = 26;

/**
 * The marker under a screen point: the nearest body centre within `radius` px, beacons before squads before dropships
 * when two are about as near (a tap on a pile picks the thing that needs the player).
 */
export function markerAt(
  markers: readonly MarkerSprite[],
  toScreen: (x: number, y: number) => { x: number; y: number },
  sx: number,
  sy: number,
  radius: number,
): MarkerSprite | null {
  const rank: Record<MarkerKind, number> = {
    beacon: 0,
    warn: 0,
    force: 1,
    squad: 1,
    pods: 2,
    launch: 2,
    dropship: 2,
  };
  let best: { m: MarkerSprite; d: number } | null = null;
  for (const m of markers) {
    if (m.alpha < 0.3) continue;
    const p = toScreen(m.x, m.y - MARKER_BODY_LIFT);
    const d = Math.hypot(p.x - sx, p.y - sy);
    if (d > radius) continue;
    if (!best || d + rank[m.kind] * 4 < best.d + rank[best.m.kind] * 4) best = { m, d };
  }
  return best?.m ?? null;
}
