/**
 * Act II's story on the war table (M4g, pure): the models the story puts on hexes (the probe wreck's state, Takeda's
 * camp, the Plough), the Long Convoy's lanes and its column, all read from the colony state. The column moves with its
 * own minutes on the road, so it moves with reduced motion too; only its two rolling frames are motion.
 */
import { loopFrame } from '../motion';
import type { ColonyState } from '../../shared/colony';
import { convoyView, storySites, wreckView } from '../../shared/colony';
import { hexKey, parseHexKey } from '../../shared/eden/hex';
import { CONVOY_FRAMES, edenKeys, hexToScreen } from '../eden/art';
import type { ConvoyLook } from '../eden/art';
import type { ConvoyLanes } from '../eden/mapPlan';
import type { MarkerSprite } from './missionLayers';
import { routeArms } from './routePath';

/** A rolling frame is up this long, ms. */
export const CONVOY_FRAME_MS = 320;
/** Where the parked or unloaded column stands beside a settlement's model, table px. */
const BESIDE = { x: -30, y: 30 };

/** The Act II models by hex key (a contract key each). */
export function actTwoModels(s: ColonyState): Map<string, string> {
  const out = new Map<string, string>();
  if (s.campaign.mode !== 'story' || s.campaign.act < 2) return out;
  for (const site of storySites(s)) {
    if (site.id === 'survey_team' && site.open)
      out.set(site.hex, edenKeys.actTwoSite('survey_team'));
    if (site.id === 'plough' && (site.open || site.won))
      out.set(site.hex, edenKeys.actTwoSite(site.won ? 'plough_down' : 'plough'));
  }
  const wreck = wreckView(s);
  if (wreck?.hex) {
    if (wreck.choice) {
      out.set(wreck.hex, edenKeys.probe(wreck.choice === 'strip' ? 'stripped' : 'buried'));
    } else if (wreck.skiff && !wreck.reached) out.set(wreck.hex, edenKeys.probe('skiff'));
  }
  return out;
}

function armsOf(path: readonly string[]): Map<string, number[]> {
  const hexes = path.map(parseHexKey).filter((h) => h !== null);
  return routeArms({ path: hexes } as Parameters<typeof routeArms>[0]);
}

/** The lanes: both route options while the column waits, then the one it took until it is there. */
export function convoyLanes(s: ColonyState): Map<string, ConvoyLanes> {
  const out = new Map<string, ConvoyLanes>();
  const v = convoyView(s);
  if (!v || v.status === 'arrived') return out;
  const roads = v.status === 'ready' ? v.routes : v.route ? [{ route: v.route, path: v.path }] : [];
  for (const r of roads)
    for (const [key, arms] of armsOf(r.path))
      if (arms.length) out.set(key, { ...out.get(key), [r.route]: arms });
  return out;
}

/** What the column is doing, or null when it is not on the table (before chapter 8 is done, or after the finale). */
export function convoyLook(s: ColonyState): ConvoyLook | null {
  const v = convoyView(s);
  if (!v) return null;
  if (v.status === 'ready') return 'ready';
  if (v.status === 'arrived') return s.campaign.phase === 'plough' ? 'arrived' : null;
  return v.attackId !== null ? 'ambushed' : v.waiting ? 'halted' : 'moving';
}

/** The column itself: beside the base while it waits, along its road, beside its new home when it is there. */
export function convoyMarkers(s: ColonyState, time = 0, still = false): MarkerSprite[] {
  const look = convoyLook(s);
  const v = s.campaign.act2?.convoy;
  if (!look || !v) return [];
  const mark = (hex: string, x: number, y: number, key: string): MarkerSprite[] => [
    { id: 'convoy', missionId: '', kind: 'convoy', key, x, y, alpha: 1, hex },
  ];
  if (look === 'ready' || look === 'arrived') {
    const home = s.eden.settlements[0];
    const hex =
      look === 'arrived'
        ? v.path[v.path.length - 1]
        : home
          ? hexKey(home.q, home.r)
          : s.eden.landing;
    const at = hex ? parseHexKey(hex) : null;
    if (!hex || !at) return [];
    const p = hexToScreen(at.q, at.r);
    return mark(hex, p.x + BESIDE.x, p.y + BESIDE.y, edenKeys.convoy(look));
  }
  let left = v.progress;
  let i = 0;
  while (i < v.costs.length && left >= v.costs[i]!) left -= v.costs[i++]!;
  const hex = v.path[Math.min(i, v.path.length - 1)];
  const at = hex ? parseHexKey(hex) : null;
  if (!hex || !at) return [];
  const a = hexToScreen(at.q, at.r);
  const next = v.path[i + 1] ? parseHexKey(v.path[i + 1]!) : null;
  const b = next ? hexToScreen(next.q, next.r) : a;
  const k = next ? left / v.costs[i]! : 0;
  const rolling = look === 'moving';
  const frame = rolling && !still ? loopFrame(time, CONVOY_FRAME_MS, CONVOY_FRAMES) : 0;
  return mark(
    hex,
    a.x + (b.x - a.x) * k,
    a.y + (b.y - a.y) * k,
    edenKeys.convoy(look, frame, rolling && b.x < a.x),
  );
}
