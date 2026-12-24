/**
 * What the ground war adds to a mission's numbers (M4e): the modifiers it rolled, the choice a mid-mission event ended
 * with, and the support called. One place sums them, so the odds, the loot, the XP, the travel and the briefing agree.
 * Modifiers, events and support belong to Act II (the ground war opens with it): in Act I a mission rolls none.
 */
import { getMidEvent } from '../../data/missions/events';
import { getModifier, MODIFIERS_FOR, SECOND_MODIFIER_PERCENT } from '../../data/missions/modifiers';
import type { ModifierId } from '../../data/missions/modifiers';
import { ORBITAL_CHANCE, REINFORCE_CHANCE } from '../../data/ground/balance';
import type { ColonyState, Mission, MissionKind } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { actOfState } from '../signal/state';
import { runKey } from './state';

/** The ground war (modifiers, events, support, drops) is Act II's: Act I's missions are as they were. */
export const groundWarOn = (s: Pick<ColonyState, 'aegis'>): boolean => actOfState(s) >= 2;

/**
 * What seeds everything a launch against this hex rolls in Act II (modifiers, the event, the odds roll, the battle): the
 * hex, the kind and the missions of that kind carried through there. It does not move with the mission id or the minute, so queuing and
 * cancelling a job, or launching and extracting, rerolls nothing, and the briefing shows what a launch will roll.
 */
export const rollKey = (s: Pick<ColonyState, 'ground'>, kind: MissionKind, hex: string): string =>
  `${hex}:${kind}:${s.ground.runs?.[runKey(kind, hex)] ?? 0}`;

/**
 * What a mission rolls at launch: one modifier, and a second one mission in three, seeded by the colony seed and the
 * `rollKey`. A story mission rolls none (its scenes are authored).
 */
export function rollModifiers(seed: number, key: string, kind: MissionKind): ModifierId[] {
  const pool = MODIFIERS_FOR[kind];
  const rng = new Rng(seedFromString(`${seed}:mods:${key}`));
  const first = rng.pick(pool);
  const out: ModifierId[] = [first];
  const wantsSecond = rng.chance(SECOND_MODIFIER_PERCENT);
  const rest = pool.filter((p) => p !== first);
  if (wantsSecond && rest.length > 0) out.push(rng.pick(rest));
  return out;
}

export interface Factors {
  /** Added to the garrison's value as a share (0.25 = +25%). */
  garrison: number;
  /** Points added to the chance. */
  chance: number;
  /** Multiplies the loot. */
  loot: number;
  xp: number;
  salvage: number;
  cryo: number;
  /** Multiplies the ground travel. */
  travel: number;
  noOrbital: boolean;
  stealth: number;
}

type FactorInput = Pick<Mission, 'modifiers' | 'event' | 'support'>;

/** The modifiers whose bonus has nothing to set against it in a battle fought by hand, so it is not paid there. */
const NO_HAND_BONUS: readonly string[] = ['hostages', 'relic'];

/**
 * Sum the modifiers, the event's choice and the support of a mission. `hand` is a result fought by hand: Hostages and
 * Relic pay no bonus, and Timed pays its bonus only when the battle beat the clock.
 */
export function factorsOf(m: Partial<FactorInput>, hand?: { beatClock?: boolean }): Factors {
  const f: Factors = {
    garrison: 0,
    chance: 0,
    loot: 1,
    xp: 1,
    salvage: 0,
    cryo: 0,
    travel: 1,
    noOrbital: false,
    stealth: 0,
  };
  for (const id of m.modifiers ?? []) {
    const d = getModifier(id);
    if (!d) continue;
    const unpaid =
      hand !== undefined &&
      (NO_HAND_BONUS.includes(id) || (id === 'timed' && hand.beatClock !== true));
    f.garrison += d.garrison;
    f.chance += d.chance;
    f.loot *= unpaid ? 1 : d.loot;
    f.xp *= d.xp;
    f.salvage += unpaid ? 0 : d.salvage;
    f.cryo += unpaid ? 0 : d.cryo;
    f.travel *= d.travel;
    f.noOrbital ||= d.noOrbital;
    f.stealth += d.stealth;
  }
  const done = m.event?.done;
  if (done && done.choice !== 'command') {
    const ev = getMidEvent(m.event!.kind);
    const choice = ev?.choices[done.choice];
    if (choice) {
      f.chance += choice.chance;
      f.loot += choice.loot;
      f.salvage += choice.salvage;
      f.cryo += choice.cryo;
    }
  }
  if (m.support?.orbital) f.chance += ORBITAL_CHANCE;
  if (m.support?.reinforce && m.support.reinforce.length > 0) f.chance += REINFORCE_CHANCE;
  return f;
}
