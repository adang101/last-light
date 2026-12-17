import {
  ALERT_PENALTY_PER_TIER,
  ARMOR_DEATH_POINTS,
  CASUALTIES,
  CHANCE_BASE,
  CHANCE_MAX,
  CHANCE_MIN,
  CHANCE_PER_MARGIN,
  CLEAN_MARGIN,
  DOCTRINES,
  INTEL_BONUS,
  MEDIC_DEATH_FACTOR,
  PARTIAL_OVER,
  SUCCESS_MARGIN,
} from '../../data/missions/balance';
import type { Rng } from '../rng';
import type { Doctrine, IntelLevel, MissionOutcome } from '../colony/types';

/** Everything the success chance depends on (bible: "The formula"). */
export interface OddsInput {
  /** S: squad strength. */
  strength: number;
  /** G: garrison value. */
  garrison: number;
  intel: IntelLevel;
  doctrine: Doctrine;
  /** Aegis Alert tier, 1 to 5. */
  alertTier: number;
  /** A lower ceiling than the usual one (story missions). */
  maxChance?: number;
  /** Points added to the chance (Okafor-Reyes's trust: +2 on Auto, M4a). */
  bonus?: number;
}

export interface Odds {
  /** M = S / G. */
  margin: number;
  /** The ceiling P was held to (95, or lower for a story mission). */
  max: number;
  /** P, the success chance in whole percent, kept between 5 and 95. */
  chance: number;
  /** The modifiers that made it up, in points (the briefing lists these). */
  parts: { base: number; intel: number; doctrine: number; alert: number; officer?: number };
}

/** Margin used when there is nothing to fight (a garrison of 0 is a walkover, not a division by zero). */
const WALKOVER_MARGIN = 10;

/**
 * P = 50% + 100 x (M - 1) + intel + doctrine - 5% per Alert tier above 1, rounded to a whole percent and kept
 * between 5% and 95%.
 */
export function missionOdds(i: OddsInput): Odds {
  const margin = i.garrison > 0 ? i.strength / i.garrison : WALKOVER_MARGIN;
  const base = CHANCE_BASE + CHANCE_PER_MARGIN * (margin - 1);
  const intel = INTEL_BONUS[i.intel];
  const doctrine = DOCTRINES[i.doctrine].chance;
  const alert = 0 - ALERT_PENALTY_PER_TIER * Math.max(0, i.alertTier - 1);
  const officer = i.bonus ?? 0;
  const raw = Math.round(base + intel + doctrine + alert + officer);
  const max = Math.min(CHANCE_MAX, i.maxChance ?? CHANCE_MAX);
  return {
    margin,
    max,
    chance: Math.min(max, Math.max(CHANCE_MIN, raw)),
    parts: { base: Math.round(base), intel, doctrine, alert, ...(officer ? { officer } : {}) },
  };
}

/**
 * The outcome of a roll from 1 to 100 against the chance. The roll succeeds when it is at most P; how far under
 * it fell grades the success (40+ clean, 20 to 39 success, 0 to 19 hard). Over P: 1 to 15 is a partial success,
 * 16 or more a failure.
 */
export function classifyRoll(roll: number, chance: number): MissionOutcome {
  if (roll <= chance) {
    const under = chance - roll;
    if (under >= CLEAN_MARGIN) return 'clean';
    if (under >= SUCCESS_MARGIN) return 'success';
    return 'hard';
  }
  return roll - chance <= PARTIAL_OVER ? 'partial' : 'failure';
}

export const isSuccess = (o: MissionOutcome): boolean =>
  o === 'clean' || o === 'success' || o === 'hard';

export interface Casualty {
  /** Percent chance of being injured (applied after the death roll). */
  injury: number;
  /** Percent chance of dying. */
  death: number;
}

/** A soldier's risk: the table's, with the death chance halved by a Medic and lowered 1 point per armor mark. */
export function casualtyRisk(
  outcome: MissionOutcome,
  squadHasMedic: boolean,
  armorMark: number,
): Casualty {
  const base = CASUALTIES[outcome];
  if (base.death <= 0) return { injury: base.injury, death: 0 };
  const halved = base.death * (squadHasMedic ? MEDIC_DEATH_FACTOR : 1);
  return { injury: base.injury, death: Math.max(0, halved - armorMark * ARMOR_DEATH_POINTS) };
}

export interface Fighter {
  id: string;
  armorMark: number;
}

export interface Roll {
  roll: number;
  outcome: MissionOutcome;
  injured: string[];
  dead: string[];
}

/**
 * One auto-resolve: the roll, then one draw per soldier in squad order (so the stream is the same whatever the
 * deaths flag says). Death is checked first, then injury. With `deaths` false a soldier who would have died is
 * injured instead (offline and unmodelled-online rule, see `AUTO_RESOLVE_DEATHS`).
 */
export function rollMission(
  odds: Odds,
  squad: readonly Fighter[],
  squadHasMedic: boolean,
  rng: Rng,
  deaths: boolean,
): Roll {
  const roll = rng.int(1, 100);
  const outcome = classifyRoll(roll, odds.chance);
  const injured: string[] = [];
  const dead: string[] = [];
  for (const f of squad) {
    const risk = casualtyRisk(outcome, squadHasMedic, f.armorMark);
    const u = rng.next() * 100;
    if (u < risk.death) (deaths ? dead : injured).push(f.id);
    else if (u < risk.death + risk.injury) injured.push(f.id);
  }
  return { roll, outcome, injured, dead };
}
