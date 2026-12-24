/**
 * What the missions add to the war table (pure): the overlay inputs of `planMap` (intel, routes, targets) and the
 * sprites that sit above all hexes (squads, dropships, battle beacons), all from the colony state and the server clock.
 */
import type { ColonyState, Mission } from '../../shared/colony';
import { intelOf, storySites } from '../../shared/colony';
import { hasRoad } from '../../shared/eden/roads';
import { hexKey, parseHexKey } from '../../shared/eden/hex';
import { edenKeys, hexToScreen } from '../eden/art';
import type { IntelOverlay, StorySite } from '../eden/art';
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
  for (const h of state.eden.hexes) if (hasRoad(h)) roads++;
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
  /** An Act I story site's own beacon (M3e): a warm pulse over the next story mission. */
  | 'story'
  /** A call from Eden (M4k): its marker, the time ring under it and the link and lead marks over it. */
  | 'call'
  | 'call_ring'
  | 'call_mark'
  /** The Long Convoy's column (M4g); a tap selects the hex it is on. */
  | 'convoy'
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
  /** A call's marker (M4k): a tap on it opens the call's card. */
  callId?: string;
}

/** What each story site looks like on the war table (the pod, the lander, and the Sentinel line twice over). */
const SITE_ART: Readonly<Record<string, StorySite>> = {
  pod: 'escape_pod',
  lander: 'lander_wreck',
  sentinel_line: 'sentinel_line',
  canyon_mouth: 'sentinel_line',
};

/** The story sites still to be fought, by hex key: the map draws their model. */
export function storySiteModels(state: ColonyState): Map<string, StorySite> {
  const out = new Map<string, StorySite>();
  for (const s of storySites(state)) {
    const art = SITE_ART[s.id];
    if (art && !s.won) out.set(s.hex, art);
  }
  return out;
}

/** The warm beacons over the open story sites; a battle beacon on the same hex draws alone. */
export function storyMarkers(state: ColonyState): MarkerSprite[] {
  const out: MarkerSprite[] = [];
  const fighting = new Set(state.missions.filter((m) => needsBattle(m)).map((m) => m.hex));
  for (const s of storySites(state)) {
    if (!s.open || s.won || fighting.has(s.hex)) continue;
    const at = parseHexKey(s.hex);
    if (!at) continue;
    const p = hexToScreen(at.q, at.r);
    out.push({
      id: `story:${s.id}`,
      missionId: '',
      kind: 'story',
      key: edenKeys.storyBeacon,
      x: p.x,
      y: p.y,
      alpha: 1,
      hex: s.hex,
    });
  }
  return out;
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
    story: 0,
    warn: 0,
    force: 1,
    squad: 1,
    convoy: 1,
    pods: 2,
    launch: 2,
    dropship: 2,
    // M4k: a call gives way to anything else under the same finger; its ring and marks are not tapped.
    call: 3,
    call_ring: 9,
    call_mark: 9,
  };
  let best: { m: MarkerSprite; d: number } | null = null;
  for (const m of markers) {
    if (m.alpha < 0.3 || m.kind === 'call_ring' || m.kind === 'call_mark') continue;
    const p = toScreen(m.x, m.y - MARKER_BODY_LIFT);
    const d = Math.hypot(p.x - sx, p.y - sy);
    if (d > radius) continue;
    if (!best || d + rank[m.kind] * 4 < best.d + rank[best.m.kind] * 4) best = { m, d };
  }
  return best?.m ?? null;
}
