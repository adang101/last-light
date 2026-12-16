/**
 * What an Aegis strike adds to the war table (pure): the warning ring and the inbound pods over the target hex, the
 * launch flare over the Foundry they came from, the strike lane between them, the force on the ground once it has
 * landed (with the amber battle beacon while the player must answer). All from the colony state and the server clock.
 *
 * The attack does not store where it was launched from. The origin is the nearest Foundry the player has seen
 * within reach of the target (the Foundries are what raise a hex's local pressure): none means no flare and no lane.
 */
import { FOUNDRY_REACH } from '../../data/aegis/balance';
import { warningMinutes } from '../../shared/aegis';
import type { Attack, ColonyState } from '../../shared/colony';
import { hexDistance, hexKey, parseHexKey } from '../../shared/eden/hex';
import type { Axial } from '../../shared/eden/hex';
import { edenKeys, hexToScreen } from '../eden/art';
import type { RouteMark } from '../eden/mapPlan';
import type { MarkerSprite } from '../squads/missionLayers';
import { dirBetween } from '../squads/routePath';

/** The landed force stands at the target hex's left, as the squad stands at its right (art handoff). */
export const FORCE_OFFSET = { x: -22, y: 10 } as const;
/** Reaching past this many hexes there is no launch we can name. */
const ORIGIN_REACH = FOUNDRY_REACH * 2;

/** The nearest revealed Foundry to a hex within reach (ties: the smaller key), or null. */
export function originFoundry(state: Pick<ColonyState, 'eden'>, target: Axial): Axial | null {
  let best: { at: Axial; d: number; key: string } | null = null;
  for (const h of state.eden.hexes) {
    if (h.feature !== 'foundry' || !h.revealed) continue;
    const d = hexDistance(h, target);
    if (d > ORIGIN_REACH) continue;
    const key = hexKey(h.q, h.r);
    if (!best || d < best.d || (d === best.d && key < best.key)) {
      best = { at: { q: h.q, r: h.r }, d, key };
    }
  }
  return best?.at ?? null;
}

/**
 * The origin of each target hex, kept per state object: the scan walks every hex, and the view asks every frame (only
 * the pods' slide changes with the minute). A new state (every tick or action builds one) starts a fresh memo.
 */
const origins = new WeakMap<object, Map<string, Axial | null>>();

function cachedOrigin(state: ColonyState, key: string, target: Axial): Axial | null {
  let memo = origins.get(state);
  if (!memo) {
    memo = new Map();
    origins.set(state, memo);
  }
  if (memo.has(key)) return memo.get(key) ?? null;
  const found = originFoundry(state, target);
  memo.set(key, found);
  return found;
}

const roundHex = (q: number, r: number): Axial => {
  // cube rounding of fractional axial coordinates
  const x = q;
  const z = r;
  const y = -x - z;
  let rx = Math.round(x);
  const ry = Math.round(y);
  let rz = Math.round(z);
  const dx = Math.abs(rx - x);
  const dy = Math.abs(ry - y);
  const dz = Math.abs(rz - z);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy <= dz) rz = -rx - ry;
  return { q: rx + 0, r: rz + 0 };
};

/** The hexes of the straight line from one hex to another, both ends included. */
export function hexLine(from: Axial, to: Axial): Axial[] {
  const n = hexDistance(from, to);
  if (n === 0) return [{ q: from.q, r: from.r }];
  const out: Axial[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    // the small nudge keeps a line along a hex edge from flipping side between runs
    out.push(roundHex(from.q + (to.q - from.q) * k + 1e-6, from.r + (to.r - from.r) * k + 2e-6));
  }
  return out;
}

/** The strike lanes of the attacks that are warning: arms to draw (as a squad route's) on the hexes between. */
export function strikeLanes(state: ColonyState): Map<string, RouteMark> {
  const out = new Map<string, RouteMark>();
  for (const a of state.aegis.attacks) {
    if (a.status !== 'warning' || a.hex === null) continue;
    const target = parseHexKey(a.hex);
    const from = target ? cachedOrigin(state, a.hex, target) : null;
    if (!target || !from) continue;
    const path = hexLine(from, target);
    path.forEach((p, i) => {
      const arms: number[] = [];
      const prev = path[i - 1];
      const next = path[i + 1];
      if (prev) arms.push(dirBetween(p, prev));
      if (next) arms.push(dirBetween(p, next));
      const key = hexKey(p.q, p.r);
      const known = out.get(key)?.arms ?? [];
      const merged = [...new Set([...known, ...arms.filter((d) => d >= 0)])];
      if (merged.length > 0) out.set(key, { arms: merged, back: false });
    });
  }
  return out;
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/**
 * The strike sprites at a (fractional) server minute. The pods slide from the Foundry along the lane as the landing
 * nears (they stay over the target when there is no known origin).
 */
export function strikeMarkers(state: ColonyState, minute: number): MarkerSprite[] {
  const out: MarkerSprite[] = [];
  const lead = warningMinutes(state);
  for (const a of state.aegis.attacks) {
    const at = a.hex === null ? null : parseHexKey(a.hex);
    if (!at || a.hex === null) continue;
    const p = hexToScreen(at.q, at.r);
    const base = { missionId: a.id, hex: a.hex, alpha: 1 } as const;
    if (a.status === 'warning') {
      out.push({
        ...base,
        id: `${a.id}:warn`,
        kind: 'warn',
        key: edenKeys.attackWarning,
        x: p.x,
        y: p.y,
      });
      const from = cachedOrigin(state, a.hex, at);
      const k = clamp01(1 - (a.landAt - minute) / Math.max(1, lead));
      let x = p.x;
      let y = p.y;
      if (from) {
        const o = hexToScreen(from.q, from.r);
        // the pods leave the Foundry in the first third of the warning and come down over the target
        const slide = clamp01(k * 1.5);
        x = o.x + (p.x - o.x) * slide;
        y = o.y + (p.y - o.y) * slide;
        out.push({
          ...base,
          id: `${a.id}:launch`,
          kind: 'launch',
          key: edenKeys.aegisLaunch,
          x: o.x,
          y: o.y,
        });
      }
      out.push({ ...base, id: `${a.id}:pods`, kind: 'pods', key: edenKeys.aegisInbound, x, y });
    } else if (a.status === 'awaiting_battle' || a.status === 'in_battle') {
      out.push({
        ...base,
        id: `${a.id}:force`,
        kind: 'force',
        key: edenKeys.aegisForce,
        x: p.x + FORCE_OFFSET.x,
        y: p.y + FORCE_OFFSET.y,
      });
      out.push({
        ...base,
        id: `${a.id}:beacon`,
        kind: 'beacon',
        key: edenKeys.battleBeacon,
        x: p.x,
        y: p.y,
      });
    }
  }
  return out;
}

/** The attack that is on a hex, if any (the hex sheet says so). */
export const attackAt = (state: Pick<ColonyState, 'aegis'>, hex: string): Attack | undefined =>
  state.aegis.attacks.find((a) => a.hex === hex && a.status !== 'waiting');
