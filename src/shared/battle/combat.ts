/** Hit chance and damage math. Pure functions; randomness is injected by the engine. */
import {
  COVER_FULL,
  DEADEYE_DAMAGE_MULT,
  COVER_HALF,
  CRIT_MULTIPLIER,
  ENERGY_HEALTH_MULT,
  ENERGY_SHIELD_MULT,
  EXPLOSIVE_ARMOR_STRIP,
  FLANK_CRIT_BONUS,
  GRAZE_BAND,
  GRAZE_DAMAGE_MULT,
  GRIT_BONUS,
  HIGH_GROUND_BONUS,
  HIT_MAX,
  HIT_MIN,
  HUNKER_COVER_MULTIPLIER,
  KINETIC_SHIELD_MULT,
  MIN_DAMAGE,
  OVERWATCH_AIM_PENALTY,
  RANGE_BANDS,
  RANGE_CLOSE_PENALTY,
  RANGE_FAR_PENALTY,
  VISION_RANGE,
} from './constants';
import { distance, getCoverAgainst, hasLineOfSight, tileAt, withinVision } from './grid';
import type { DamageType } from '../types';
import { getUnit } from './units';
import { attackModifiers, canTarget, defenseBonus, inDome } from './modifiers';
import type { BattleState, BattleUnit, Modifier, Pos, ShotPreview } from './types';

/** Round half up. */
export function roundHalfUp(x: number): number {
  return Math.floor(x + 0.5);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Range modifier for a weapon at a distance (tiles). */
export function rangeModifier(range: BattleUnit['weapon']['range'], dist: number): number {
  const band = RANGE_BANDS[range];
  if (dist < band.min) return -Math.ceil(band.min - dist) * RANGE_CLOSE_PENALTY;
  if (dist > band.max) return -Math.ceil(dist - band.max) * RANGE_FAR_PENALTY;
  return 0;
}

/** Can `viewer` at `from` see `target`? Vision range + line of sight. */
export function canSeeFrom(
  state: BattleState,
  from: Pos,
  target: Pos,
  range = VISION_RANGE,
): boolean {
  return withinVision(from, target, range) && hasLineOfSight(state.grid, from, target);
}

/**
 * Preview a shot: the numbers shown to the player before firing and used to resolve it.
 * `attackerPos` lets the AI evaluate hypothetical positions. `overwatch` is a reaction shot: -15 aim
 * and no crit.
 */
export function computeShot(
  state: BattleState,
  attacker: BattleUnit,
  target: BattleUnit,
  attackerPos: Pos = attacker.pos,
  overwatch = false,
): ShotPreview {
  const explosive = attacker.weapon.type === 'explosive';
  const dist = distance(attackerPos, target.pos);
  const cover = explosive
    ? { level: 'none' as const, sources: [], anyCover: false }
    : getCoverAgainst(state.grid, target.pos, attackerPos);
  const hunkered = target.hunkered && cover.level !== 'none';
  const highGround =
    tileAt(state.grid, attackerPos) === 'high' && tileAt(state.grid, target.pos) !== 'high';
  // Flanked: the target is standing by cover that does not protect it from this attacker.
  const flanked = !explosive && cover.anyCover && cover.level === 'none';

  const breakdown: Modifier[] = [{ key: 'battle.mod.aim', value: attacker.aim }];
  const rangeMod = rangeModifier(attacker.weapon.range, dist);
  if (rangeMod !== 0) breakdown.push({ key: 'battle.mod.range', value: rangeMod });
  const defense = target.defense + defenseBonus(state, target);
  if (defense !== 0) breakdown.push({ key: 'battle.mod.defense', value: -defense });
  if (cover.level !== 'none') {
    const base = cover.level === 'full' ? COVER_FULL : COVER_HALF;
    const value = hunkered ? base * HUNKER_COVER_MULTIPLIER : base;
    const key = `battle.mod.cover_${cover.level}${hunkered ? '_hunkered' : ''}`;
    breakdown.push({ key, value: -value });
  }
  if (highGround) breakdown.push({ key: 'battle.mod.high_ground', value: HIGH_GROUND_BONUS });
  if (attacker.grit) breakdown.push({ key: 'battle.mod.grit', value: GRIT_BONUS });
  if (overwatch) breakdown.push({ key: 'battle.mod.overwatch', value: OVERWATCH_AIM_PENALTY });
  const mods = attackModifiers(state, attacker, target, attackerPos, flanked);
  breakdown.push(...mods.aim);
  let rawHit = breakdown.reduce((s, m) => s + m.value, 0);
  const domed = target.team === 'player' && inDome(state, target);
  if (domed) {
    breakdown.push({ key: 'battle.mod.dome', value: -rawHit });
    rawHit = 0;
  }

  const critBreakdown: Modifier[] = [{ key: 'battle.mod.crit_base', value: attacker.crit }];
  if (flanked) critBreakdown.push({ key: 'battle.mod.flanked', value: FLANK_CRIT_BONUS });
  critBreakdown.push(...mods.crit);
  let rawCrit = critBreakdown.reduce((s, m) => s + m.value, 0);
  if (overwatch) {
    critBreakdown.push({ key: 'battle.mod.overwatch_no_crit', value: -rawCrit });
    rawCrit = 0;
  }
  const hit = domed ? 0 : clamp(rawHit, HIT_MIN, HIT_MAX);

  return {
    hit,
    graze: domed ? 0 : Math.min(GRAZE_BAND, 100 - hit),
    crit: domed ? 0 : clamp(rawCrit, 0, 100),
    rawHit,
    breakdown,
    critBreakdown,
    cover: cover.level,
    hunkered,
    flanked,
    highGround,
    distance: dist,
    visible:
      canTarget(state, attacker, target, attackerPos) &&
      (attacker.weapon.range !== 'melee' || dist <= 1),
    damageMin: roundHalfUp(
      attacker.weapon.damage[0] * (attacker.deadeye ? DEADEYE_DAMAGE_MULT : 1),
    ),
    damageMax: roundHalfUp(
      attacker.weapon.damage[1] * (attacker.deadeye ? DEADEYE_DAMAGE_MULT : 1),
    ),
  };
}

export interface DamageInput {
  /** The weapon's rolled damage. */
  roll: number;
  crit: boolean;
  /** A near miss: half the rolled damage, rounded down, minimum MIN_DAMAGE. Never combined with `crit`. */
  graze?: boolean;
  type: DamageType;
  armor: number;
  shield: number;
}

export interface DamageResult {
  /** Damage after crit and armor, before type multipliers. */
  afterArmor: number;
  shieldDamage: number;
  healthDamage: number;
  armorStripped: number;
  shieldBroken: boolean;
}

/**
 * Damage pipeline: roll -> crit x1.5 (or graze x0.5, rounded down, min 1) -> explosive strips 1 armor -> armor subtracts (min 1) ->
 * shield absorbs (kinetic 0.5x, energy 2x, explosive 1x) -> overflow converted back to raw points and
 * applied to health (energy 0.75x). Every multiplier rounds half up; a hit that reaches health does
 * at least 1.
 */
export function calculateDamage(input: DamageInput): DamageResult {
  const base = input.crit
    ? roundHalfUp(input.roll * CRIT_MULTIPLIER)
    : input.graze
      ? Math.max(MIN_DAMAGE, Math.floor(input.roll * GRAZE_DAMAGE_MULT))
      : input.roll;
  const armorStripped =
    input.type === 'explosive' ? Math.min(EXPLOSIVE_ARMOR_STRIP, input.armor) : 0;
  const armor = input.armor - armorStripped;
  const afterArmor = Math.max(MIN_DAMAGE, base - armor);

  const shieldMult =
    input.type === 'kinetic'
      ? KINETIC_SHIELD_MULT
      : input.type === 'energy'
        ? ENERGY_SHIELD_MULT
        : 1;
  const healthMult = input.type === 'energy' ? ENERGY_HEALTH_MULT : 1;

  let raw = afterArmor;
  let shieldDamage = 0;
  let shieldBroken = false;
  if (input.shield > 0) {
    const rawToBreak = Math.ceil(input.shield / shieldMult);
    if (raw < rawToBreak) {
      shieldDamage = Math.min(input.shield, Math.max(1, roundHalfUp(raw * shieldMult)));
      raw = 0;
      if (shieldDamage >= input.shield) shieldBroken = true;
    } else {
      shieldDamage = input.shield;
      shieldBroken = true;
      raw -= rawToBreak;
    }
  }
  const healthDamage = raw > 0 ? Math.max(MIN_DAMAGE, roundHalfUp(raw * healthMult)) : 0;
  return { afterArmor, shieldDamage, healthDamage, armorStripped, shieldBroken };
}

export function averageDamage(u: BattleUnit): number {
  return (u.weapon.damage[0] + u.weapon.damage[1]) / 2;
}

/** Preview a shot by unit ids; null if either unit does not exist. */
export function previewShot(
  state: BattleState,
  attackerId: string,
  targetId: string,
): ShotPreview | null {
  const attacker = getUnit(state, attackerId);
  const target = getUnit(state, targetId);
  if (!attacker || !target) return null;
  return computeShot(state, attacker, target);
}
