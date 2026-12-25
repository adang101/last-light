/**
 * The nine twists (bible: "Calls (M4k)"): one thing that makes a call different. Each changes the battle fought by hand
 * (see `src/shared/battle/twists.ts` and the call's garrison) and, where the formula has something to weigh, the
 * auto-resolve odds (`garrison` is the twist's share of the call's guards' weight). Text: `call.twist.<id>.name` and `.desc`.
 */
import type { ModifierId } from '../missions/modifiers';

export type TwistId =
  | 'second_wave'
  | 'double_prize'
  | 'scattered'
  | 'borrowed_ground'
  | 'guest'
  | 'false_call'
  | 'already_looted'
  | 'hard_light'
  | 'no_dropship';

export interface TwistDef {
  id: TwistId;
  nameKey: string;
  descKey: string;
  /** Added to the success chance on auto-resolve, in points. */
  chance: number;
  /** Added to the garrison's value as a share, on auto-resolve. */
  garrison: number;
  /** Multiplies the goods a success pays. */
  pay: number;
  /** Mission modifiers this twist would contradict: a call with it never rolls them. */
  conflicts: readonly ModifierId[];
}

const twist = (id: TwistId, d: Partial<TwistDef> = {}): TwistDef => ({
  id,
  nameKey: `call.twist.${id}.name`,
  descKey: `call.twist.${id}.desc`,
  chance: 0,
  garrison: 0,
  pay: 1,
  conflicts: [],
  ...d,
});

export const TWISTS: readonly TwistDef[] = [
  twist('second_wave'),
  twist('double_prize', { garrison: 0.05, pay: 2, conflicts: ['contested'] }),
  twist('scattered', { garrison: -0.05, chance: -5 }),
  twist('borrowed_ground'),
  twist('guest', { garrison: -0.05 }),
  // Bait is a fight already: no second claim on the ground on top of it.
  twist('false_call', { garrison: 0.05, conflicts: ['contested'] }),
  twist('already_looted', { garrison: -0.05, pay: 0.6, conflicts: ['relic', 'contested'] }),
  twist('hard_light', { garrison: 0.05 }),
  twist('no_dropship', { garrison: -0.05 }),
];

/** Pairings that fight unlike their archetype and twist taken together: added to the guards' weight as a share. */
export const CALL_PAIRING_WEIGHT: Readonly<Record<string, number>> = {
  'supply_column:borrowed_ground': 0.1,
  'downed_drone:borrowed_ground': 0.1,
  'precursor_cache:already_looted': 0.1,
  'listening_post:no_dropship': 0.05,
  'garrison_relief:second_wave': 0.1,
  'storm_salvage:false_call': 0.15,
  'cut_off_crew:borrowed_ground': 0.1,
  'cut_off_crew:second_wave': 0.08,
  'precursor_cache:second_wave': -0.1,
};
/** A sprung trap (false call) on auto-resolve: added to the guards' weight as a share. */
export const TRAP_WEIGHT = 0.2;

export const getTwist = (id: TwistId): TwistDef => TWISTS.find((t) => t.id === id) as TwistDef;

/** Second wave: the turn it may arrive on (one is drawn), and what comes. */
export const WAVE_TURNS: readonly number[] = [4, 5, 6];
export const WAVE_UNITS: readonly (readonly string[])[] = [
  ['mote', 'mote', 'skitter'],
  ['skitter', 'skitter', 'mote'],
  ['skitter', 'warden', 'mote'],
];
/** Double the prize: the elite pod that comes with it, by Alert tier. */
export const ELITE_PODS: readonly (readonly string[])[] = [
  ['skitter', 'skitter'],
  ['skitter', 'skitter'],
  ['stalker', 'warden'],
];
/** False call: the odds Wren may give that the beacon is bait, and the pod lying in wait. */
export const TRAP_ODDS: readonly number[] = [20, 30, 40];
export const TRAP_PODS: readonly (readonly string[])[] = [
  ['mote', 'mote', 'skitter'],
  ['skitter', 'skitter', 'mote'],
  ['warden', 'sentry', 'skitter'],
];
/** A won trap pays this much more. */
export const TRAP_PAY = 1.5;
/** Hard light: the shield every guard carries until the pylon is broken, and what an Engineer takes off on auto. */
export const HARD_LIGHT_SHIELD = 2;
export const HARD_LIGHT_ENGINEER = 0.07;
