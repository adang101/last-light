/** Shared helpers for the Signal tests. States are plain data, so tests place sources and dampeners directly. */
import { actTwoStart } from '../campaign/actTwoStart';
import type {
  ColonyAction,
  ColonyEvent,
  ColonyState,
  FeatureId,
  ImprovementId,
  RoomTypeId,
} from '../../src/shared/colony/types';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { generateKindlings } from '../../src/shared/kindlings';
import { signatureOf } from '../../src/shared/signal/signature';
import { ensureSignal } from '../../src/shared/signal/state';
import { addRoom } from '../colony/helpers';
import { founded, hexOf, settle } from '../eden/helpers';

export { hexOf };

/** The six hexes around the landing hex, in key form. */
export const AROUND = ['1,0', '1,-1', '0,-1', '-1,0', '-1,1', '0,1'] as const;

/** The Landfall Base founded on a uniform colony that is in Act II with the Signal begun (nobody lives down there yet). */
export function loud(seed = 1): { s: ColonyState; id: string } {
  const { s, id } = founded(seed, 0);
  s.aegis.act = 2;
  s.campaign.act = 2;
  ensureSignal(s, s.minute);
  return { s, id };
}

/** The same, with `n` colonists living in the settlement. */
export function populated(n: number, seed = 1): { s: ColonyState; id: string } {
  const r = loud(seed);
  settle(r.s, r.id, n);
  return r;
}

/** Act II's start for a seed, cached (each is a whole Act I played), and handed out as a copy. */
const starts = new Map<number, ColonyState>();
export function act2(seed: number): ColonyState {
  let s = starts.get(seed);
  if (!s) {
    s = actTwoStart(seed);
    starts.set(seed, s);
  }
  return structuredClone(s);
}

/** Finish an improvement on a hex (test setup: no job, no crew). */
export function improve(s: ColonyState, key: string, improvement: ImprovementId): void {
  hexOf(s, key).improvement = improvement;
}

/** Put an Aegis node on a hex, held by the first settlement (a captured node) or not. */
export function node(s: ColonyState, key: string, feature: FeatureId, held = true): void {
  hexOf(s, key).feature = feature;
  if (held && !s.eden.settlements[0]!.held.includes(key)) s.eden.settlements[0]!.held.push(key);
}

/** A finished room, on an open deck, nobody in it. */
export function room(s: ColonyState, type: RoomTypeId, cells: number, tier: 1 | 2 | 3 = 1) {
  // The rules never read where a room stands for Signature, so a deck past the open ones is as good as any.
  let layer = 1;
  let x = 0;
  search: for (layer = 1; layer <= 6; layer++) {
    for (x = 0; x + cells <= 10; x++) {
      const from = x;
      if (!s.rooms.some((r) => r.layer === layer && from < r.x + r.cells && r.x < from + cells)) {
        break search;
      }
    }
  }
  return addRoom(s, type, Math.min(layer, 6), x, cells, { tier });
}

/** Put the first idle colonists at the Core's posts, as Engineers (Engineering 9) or as hands (Engineering 5). */
export function crewCore(s: ColonyState, coreId: string, engineers: number, hands: number): void {
  const idle = s.colonists.filter((c) => c.roomId === null && c.settlementId === null);
  idle.slice(0, engineers).forEach((c) => {
    c.skills = { ...c.skills, engineering: 9 };
    c.roomId = coreId;
  });
  idle.slice(engineers, engineers + hands).forEach((c) => {
    c.skills = { ...c.skills, engineering: 4 };
    c.roomId = coreId;
  });
}

/** Give the colony its lost wing and mark wreck `no` Located on `hex`. */
export function locate(s: ColonyState, no: number, hex: string): void {
  if (s.kindlings.wing.length === 0) s.kindlings = generateKindlings(s.seed, s.eden, s.minute);
  const k = s.kindlings.wing[no - 1]!;
  k.status = 'located';
  k.hex = hex;
  k.locatedAt = s.minute;
}

/** An action that must succeed. */
export function must(s: ColonyState, a: ColonyAction, minute = s.minute): ColonyState {
  const r = applyAction(s, a, minute);
  if (!r.ok) throw new Error(`${a.type} failed: ${r.error}`);
  return r.state;
}

/** Simulate minute by minute (what a client ticking once a minute does), keeping the events. */
export function ticks(
  s: ColonyState,
  minute: number,
): { state: ColonyState; events: ColonyEvent[] } {
  let state = s;
  const events: ColonyEvent[] = [];
  while (state.minute < minute) {
    const r = simulate(state, state.minute + 1);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

export const DAY = 1440;

/**
 * The player's answer to a loud colony: a crewed Dampener Core (tier 2), a captured sensor-dampener node and `pylons`
 * Dampener Pylons, each put on the free hex that silences the most (a player would read the war-table overlay).
 */
export function dampened(start: ColonyState, pylons = 1, tier: 1 | 2 | 3 = 2): ColonyState {
  const s = structuredClone(start);
  const c = room(s, 'dampener_core', 2, tier);
  crewCore(s, c.id, 2, 0);
  const free = (): string[] =>
    s.eden.hexes.filter((h) => !h.improvement && !h.feature).map((h) => `${h.q},${h.r}`);
  const best = (apply: (t: ColonyState, key: string) => void): string | null => {
    let pick: string | null = null;
    let low = signatureOf(s);
    for (const key of free()) {
      const t = structuredClone(s);
      apply(t, key);
      const v = signatureOf(t);
      if (v < low) {
        low = v;
        pick = key;
      }
    }
    return pick;
  };
  const at = best((t, k) => node(t, k, 'dampener', true));
  if (at) node(s, at, 'dampener', true);
  for (let i = 0; i < pylons; i++) {
    const p = best((t, k) => improve(t, k, 'dampener_pylon'));
    if (p) improve(s, p, 'dampener_pylon');
  }
  return s;
}
