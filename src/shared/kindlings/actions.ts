/**
 * Kindling actions: post a recovered pilot at the shuttle's stick, and spend a banked free wake. Like the other rule
 * modules they run inside colony `applyAction`, which simulates first, validates on a copy and applies.
 */
import { WAKE_SIZE } from '../../data/kindlings/balance';
import { bedCountOf } from '../campaign/beds';
import { nextColonistNo } from '../campaign/people';
import { autoAssignColonists } from '../colony/autoassign';
import { isAboard } from '../colony/colonists';
import { generateColonists } from '../colony/colonists';
import type { ColonyAction, ColonyErrorKey, ColonyEvent, ColonyState } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { flightRating } from './pilots';
import { bankedWakes } from './states';

export type KindlingAction = Extract<ColonyAction, { type: 'assignPilot' | 'freeWake' }>;
export const KINDLING_ACTION_TYPES: readonly KindlingAction['type'][] = ['assignPilot', 'freeWake'];
export const isKindlingAction = (a: ColonyAction): a is KindlingAction =>
  (KINDLING_ACTION_TYPES as readonly string[]).includes(a.type);

export type KindlingOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): KindlingOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): KindlingOutcome => ({ ok: true, events });

function assignPilot(
  s: ColonyState,
  a: Extract<KindlingAction, { type: 'assignPilot' }>,
): KindlingOutcome {
  const shuttle = s.eden.shuttle;
  const before = shuttle.pilot ?? null;
  if (a.colonistId === null) {
    const old = before === null ? undefined : s.colonists.find((c) => c.id === before);
    if (old) old.locked = false;
    shuttle.pilot = null;
    return ok();
  }
  const c = s.colonists.find((x) => x.id === a.colonistId);
  if (!c) return fail('colony.error.unknown_colonist');
  if (flightRating(c) <= 0) return fail('colony.error.kindling_not_pilot');
  if ((c.injuredUntil ?? 0) > s.minute) return fail('colony.error.injured');
  if (c.soldier?.active) return fail('colony.error.soldier_enlisted');
  if (c.building) return fail('colony.error.builder_busy');
  if (shuttle.down.includes(c.id) || shuttle.up.includes(c.id)) {
    return fail('colony.error.eden_queued');
  }
  if (!isAboard(s, c)) return fail('colony.error.eden_away');
  if (s.vault.responders.some((r) => r.id === c.id)) return fail('colony.error.responding');
  if (before !== null && before !== c.id) {
    const old = s.colonists.find((x) => x.id === before);
    if (old) old.locked = false;
  }
  c.roomId = null; // at the stick, not at a room's workstation
  c.locked = true; // and auto-assign leaves them there
  shuttle.pilot = c.id;
  return ok();
}

/** Spend one banked free wake: five colonists thaw from the survivors home (no Cryo-stock), if the beds are there. */
function freeWake(s: ColonyState, now: number): KindlingOutcome {
  if (bankedWakes(s.kindlings) < 1) return fail('colony.error.kindling_no_wake');
  const promised = s.military.hull.cryo_bay.thawing?.count ?? 0; // beds a standard wake is thawing into
  if (bedCountOf(s) - s.colonists.length - promised < WAKE_SIZE) {
    return fail('colony.error.kindling_no_beds');
  }
  const rng = new Rng(seedFromString(`${s.seed}:freewake:${s.kindlings.wakesUsed}`));
  const fresh = generateColonists(rng, WAKE_SIZE, nextColonistNo(s));
  s.colonists.push(...fresh);
  s.kindlings.wakesUsed++;
  autoAssignColonists(s, new Set(fresh.map((c) => c.id)));
  return ok([{ type: 'free_wake', minute: now, n: fresh.length }]);
}

export function performKindling(s: ColonyState, a: KindlingAction, now: number): KindlingOutcome {
  switch (a.type) {
    case 'assignPilot':
      return assignPilot(s, a);
    case 'freeWake':
      return freeWake(s, now);
  }
}
