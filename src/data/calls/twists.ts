/**
 * The nine twists (bible: "Calls (M4k)"): one thing that makes a call different. Each changes the battle fought by hand
 * (see `src/shared/battle/twists.ts` and the call's garrison) and, where the formula has something to weigh, the
 * auto-resolve odds. Text: `call.twist.<id>.name` and `.desc`.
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
  twist('double_prize', { pay: 2, conflicts: ['contested'] }),
  twist('scattered', { chance: -5 }),
  twist('borrowed_ground'),
  twist('guest'),
  twist('false_call'),
  twist('already_looted', { pay: 0.6, conflicts: ['relic', 'contested'] }),
  twist('hard_light', { garrison: 0.15 }),
  twist('no_dropship'),
];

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
  ['warden', 'skitter'],
  ['warden', 'sentry'],
  ['stalker', 'warden'],
];
/** False call: the odds Wren may give that the beacon is bait, and the pod lying in wait. */
export const TRAP_ODDS: readonly number[] = [20, 30, 40];
export const TRAP_PODS: readonly (readonly string[])[] = [
  ['mote', 'mote', 'skitter'],
  ['skitter', 'warden', 'mote'],
  ['warden', 'sentry', 'skitter'],
];
/** A won trap pays this much more. */
export const TRAP_PAY = 1.5;
/** Hard light: the shield every guard carries until the pylon is broken, and what an Engineer takes off on auto. */
export const HARD_LIGHT_SHIELD = 2;
export const HARD_LIGHT_ENGINEER = 0.07;
