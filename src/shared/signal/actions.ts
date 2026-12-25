/**
 * The Signal's actions (M4d, Act II): set a Comms Array to tight-beam, order a located wreck's crew to go quiet, and set
 * the ship-wide production priorities. Like the other rule modules they run inside colony `applyAction`, which simulates
 * first, validates on a copy and applies.
 */
import { MAX_PRIORITIES, PRIORITY_FROM_ACT, PRIORITY_IDS } from '../../data/signal/priorities';
import { autoAssignColonists } from '../colony/autoassign';
import type { ColonyAction, ColonyErrorKey, ColonyEvent, ColonyState } from '../colony/types';
import { kindlingById } from '../kindlings/states';
import { addFlag } from '../campaign/state';
import { actOfState, signalOn } from './state';

export type SignalAction = Extract<
  ColonyAction,
  { type: 'tightBeam' | 'goQuiet' | 'setPriorities' | 'tellSignal' }
>;
export const SIGNAL_ACTION_TYPES: readonly SignalAction['type'][] = [
  'tightBeam',
  'goQuiet',
  'setPriorities',
  'tellSignal',
];
export const isSignalAction = (a: ColonyAction): a is SignalAction =>
  (SIGNAL_ACTION_TYPES as readonly string[]).includes(a.type);

export type SignalOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
/** The campaign flag that Wren has told this colony's commander about the Signal. */
export const WREN_SIGNAL_FLAG = 'wren_signal_told';
const fail = (error: ColonyErrorKey): SignalOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): SignalOutcome => ({ ok: true, events });

export function performSignal(s: ColonyState, a: SignalAction): SignalOutcome {
  switch (a.type) {
    case 'tightBeam': {
      if (!signalOn(s)) return fail('colony.error.signal_locked');
      const room = s.rooms.find((r) => r.id === a.roomId);
      if (!room || room.type !== 'comms_array') return fail('colony.error.signal_no_comms');
      if (typeof a.on !== 'boolean') return fail('colony.error.signal_no_comms');
      if (a.on) room.tightBeam = true;
      else delete room.tightBeam;
      return ok();
    }
    case 'tellSignal': {
      if (!signalOn(s)) return fail('colony.error.signal_locked');
      addFlag(s.campaign, WREN_SIGNAL_FLAG);
      return ok();
    }
    case 'goQuiet': {
      if (!signalOn(s)) return fail('colony.error.signal_locked');
      const k = kindlingById(s, a.kindlingId);
      if (!k || k.status !== 'located' || typeof a.on !== 'boolean') {
        return fail('colony.error.kindling_not_quiet');
      }
      if (a.on) k.quiet = true;
      else delete k.quiet;
      return ok();
    }
    case 'setPriorities': {
      const list = a.priorities;
      const act = actOfState(s);
      if (
        !Array.isArray(list) ||
        list.length > MAX_PRIORITIES ||
        new Set(list).size !== list.length ||
        !list.every((id) => PRIORITY_IDS.includes(id) && act >= PRIORITY_FROM_ACT[id])
      ) {
        return fail('colony.error.signal_bad_priorities');
      }
      if (list.length > 0) s.priorities = [...list];
      else delete s.priorities;
      // Idle colonists drift toward what the priorities name; nobody who works is moved.
      const idle = new Set(
        s.colonists.filter((c) => c.roomId === null && !c.building).map((c) => c.id),
      );
      if (idle.size > 0) autoAssignColonists(s, idle);
      return ok();
    }
  }
}
