/**
 * Hangar actions: a craft's post, and starting a Kindling's repair. Like the other rule modules they run inside colony
 * `applyAction`, which simulates first, validates on a copy and applies.
 */
import { KINDLING_REPAIR, BERTHS } from '../../data/hangar/balance';
import { isAboard } from '../colony/colonists';
import type {
  Colonist,
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
} from '../colony/types';
import { flightRating } from '../kindlings/pilots';
import { bankedWakes } from '../kindlings/states';
import { hasNode } from '../research/effects';
import { isWrecked } from '../vault/rooms';
import { berthsTotal, berthsUsed, fliesKindling, postsFor } from './rules';

export type HangarAction = Extract<ColonyAction, { type: 'setPost' | 'repairKindling' }>;
export const HANGAR_ACTION_TYPES: readonly HangarAction['type'][] = ['setPost', 'repairKindling'];
export const isHangarAction = (a: ColonyAction): a is HangarAction =>
  (HANGAR_ACTION_TYPES as readonly string[]).includes(a.type);

export type HangarOutcome = { error: ColonyErrorKey } | { events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): HangarOutcome => ({ error });

/** Why this colonist cannot take a Kindling up, or null. */
export function kindlingPilotError(s: ColonyState, c: Colonist | undefined): ColonyErrorKey | null {
  if (!c) return 'colony.error.unknown_colonist';
  if (flightRating(c) <= 0) return 'colony.error.kindling_needs_pilot';
  if (s.eden.shuttle.pilot === c.id || fliesKindling(s, c.id)) return 'colony.error.pilot_taken';
  if ((c.injuredUntil ?? 0) > s.minute) return 'colony.error.injured';
  if (c.soldier?.active) return 'colony.error.soldier_enlisted';
  if (c.building) return 'colony.error.builder_busy';
  if (s.eden.shuttle.down.includes(c.id) || s.eden.shuttle.up.includes(c.id)) {
    return 'colony.error.eden_queued';
  }
  if (!isAboard(s, c)) return 'colony.error.eden_away';
  if (s.vault.responders.some((r) => r.id === c.id)) return 'colony.error.responding';
  return null;
}

/** Is there a working Hangar big enough to repair a Kindling in. */
export const repairHangar = (s: Pick<ColonyState, 'rooms'>): boolean =>
  s.rooms.some(
    (r) =>
      r.type === 'hangar' &&
      r.tier >= KINDLING_REPAIR.hangarTier &&
      r.construction?.kind !== 'build' &&
      !r.down &&
      r.powered &&
      !isWrecked(r),
  );

/**
 * What keeps the repair of K-`no` from starting, pilot aside: the research, a tier 2 Hangar, four free berths, no
 * other repair under way, the materials and a crew (Cryo-stock or banked wakes, as `wakes` says).
 */
export function repairError(s: ColonyState, no: number, wakes: boolean): ColonyErrorKey | null {
  const k = s.hangar.kindlings.find((x) => x.no === no);
  if (!k) return 'colony.error.unknown_craft';
  if (k.status === 'lost') return 'colony.error.kindling_lost';
  if (k.status !== 'wreck') return 'colony.error.kindling_not_wreck';
  if (!hasNode(s, 'kindling_refit')) return 'colony.error.kindling_needs_refit';
  if (!repairHangar(s)) return 'colony.error.kindling_needs_hangar';
  if (s.hangar.kindlings.some((x) => x.status === 'repair'))
    return 'colony.error.kindling_one_at_a_time';
  if (berthsUsed(s) + BERTHS.kindling > berthsTotal(s)) return 'colony.error.hangar_full';
  if (
    s.resources.alloys < KINDLING_REPAIR.alloys ||
    s.resources.salvage < KINDLING_REPAIR.salvage ||
    s.resources.data < KINDLING_REPAIR.data
  ) {
    return 'colony.error.cannot_afford';
  }
  if (
    wakes
      ? bankedWakes(s.kindlings) < KINDLING_REPAIR.wakes
      : s.resources.cryo < KINDLING_REPAIR.cryo
  ) {
    return 'colony.error.kindling_needs_crew';
  }
  return null;
}

function repair(
  s: ColonyState,
  a: Extract<HangarAction, { type: 'repairKindling' }>,
): HangarOutcome {
  const wakes = a.wakes === true;
  const why = repairError(s, a.no, wakes);
  if (why) return fail(why);
  const c = s.colonists.find((x) => x.id === a.pilotId);
  const pilot = kindlingPilotError(s, c);
  if (pilot) return fail(pilot);
  s.resources.alloys -= KINDLING_REPAIR.alloys;
  s.resources.salvage -= KINDLING_REPAIR.salvage;
  s.resources.data -= KINDLING_REPAIR.data;
  // The crew of 300 are a headcount like every Kindling's: they live aboard her, take no bed and draw no rations.
  if (wakes) s.kindlings.wakesUsed += KINDLING_REPAIR.wakes;
  else s.resources.cryo -= KINDLING_REPAIR.cryo;
  const k = s.hangar.kindlings.find((x) => x.no === a.no)!;
  k.status = 'repair';
  k.pilot = c!.id;
  k.until = s.minute + KINDLING_REPAIR.minutes;
  c!.roomId = null;
  c!.locked = true;
  return { events: [] };
}

function setPost(s: ColonyState, a: Extract<HangarAction, { type: 'setPost' }>): HangarOutcome {
  const k = s.hangar.kindlings.find((x) => `k${x.no}` === a.craftId);
  const small = s.hangar.craft.find((x) => x.id === a.craftId);
  const craft = k ?? small;
  if (!craft || (k && k.status !== 'ready')) return fail('colony.error.unknown_craft');
  if (!postsFor(k ? 'kindling' : small!.kind).includes(a.post))
    return fail('colony.error.bad_post');
  craft.post = a.post;
  return { events: [] };
}

export function performHangar(s: ColonyState, a: HangarAction): HangarOutcome {
  switch (a.type) {
    case 'setPost':
      return setPost(s, a);
    case 'repairKindling':
      return repair(s, a);
  }
}
