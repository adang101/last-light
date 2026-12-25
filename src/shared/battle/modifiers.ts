/**
 * The numbers abilities, auras, statuses and the M4b enemy rules add to a shot or a move. Everything here reads state
 * and never writes it, so the shot preview, the AI and the engine all agree.
 */
import { isShielded } from './plough';
import {
  AURA_BONUS,
  BULWARK_BACK_MULT,
  CASTELLAN_AURA_AIM,
  CASTELLAN_AURA_RANGE,
  DEADEYE_AIM,
  FLANKER_CRIT,
  FRONT_COS,
  HOLD_LINE_ARMOR,
  LANCER_FRONT_ARMOR,
  RANGE_BANDS,
  SCOUT_VISION_RANGE,
  SPOTTER_AIM,
  SPOTTER_RANGE,
  SPOTTERS_EYE_AIM,
  STEADY_AIM_BONUS,
  STEADY_AIM_CRIT,
  SUPPRESS_AIM,
  VISION_RANGE,
} from './constants';
import { canSeeFrom } from './combat';
import { chebyshev } from './grid';
import type { BattleState, BattleUnit, Modifier, Pos } from './types';

export const hasAbility = (u: BattleUnit, id: string): boolean =>
  u.abilities !== undefined && u.abilities.includes(id);

/** How far a soldier sees: Scouts 11, everyone else VISION_RANGE. */
export const sightOf = (u: Pick<BattleUnit, 'classId'>): number =>
  u.classId === 'scout' ? SCOUT_VISION_RANGE : VISION_RANGE;

/** Mobility with the turn's temporary bonus. */
export const mobilityOf = (u: BattleUnit): number => {
  const m = u.mobility + (u.temp?.mobility ?? 0);
  return Math.max(0, u.legsDown ? Math.floor(m / 2) : m);
};

const allies = (state: BattleState, u: BattleUnit): BattleUnit[] =>
  state.units.filter((o) => o.team === u.team && o.status === 'active');

/** The sum of the auras reaching `u` (its own included): who stands within the aura's range. */
export function auraBonus(
  state: BattleState,
  u: BattleUnit,
): { aim: number; crit: number; defense: number; mobility: number } {
  const sum = { aim: 0, crit: 0, defense: 0, mobility: 0 };
  for (const a of allies(state, u)) {
    for (const id of a.abilities ?? []) {
      const def = AURA_BONUS[id];
      if (!def || chebyshev(a.pos, u.pos) > def.range) continue;
      if (def.only && u.defId !== def.only) continue;
      sum.aim += def.aim ?? 0;
      sum.crit += def.crit ?? 0;
      sum.defense += def.defense ?? 0;
      sum.mobility += def.mobility ?? 0;
    }
  }
  return sum;
}

/** Can `shooter` at `from` shoot `target`: it sees it, or (Spotter's Eye) an ally does and it is within weapon range. */
export function canTarget(
  state: BattleState,
  shooter: BattleUnit,
  target: BattleUnit,
  from: Pos = shooter.pos,
): boolean {
  // The Plough's core is out of reach while its legs stand (M4g).
  if (isShielded(state, target)) return false;
  if (canSeeFrom(state, from, target.pos, sightOf(shooter))) return true;
  return (
    hasAbility(shooter, 'spotters_eye') &&
    shooter.weapon.range !== 'melee' &&
    chebyshev(from, target.pos) <= RANGE_BANDS[shooter.weapon.range].max &&
    seenByAlly(state, shooter, target)
  );
}

const dot = (a: Pos, b: Pos): number => a.x * b.x + a.y * b.y;

/**
 * Armored front: is `from` on the side `u` faces? A unit faces the nearest living soldier (it is what it is shooting at).
 * Lancers and Bulwarks use it: the front is the armored side, the flank and the back are not.
 */
export function isFront(state: BattleState, u: BattleUnit, from: Pos): boolean {
  let nearest: BattleUnit | null = null;
  for (const o of state.units) {
    if (o.team === u.team || o.status !== 'active') continue;
    if (!nearest || chebyshev(o.pos, u.pos) < chebyshev(nearest.pos, u.pos)) nearest = o;
  }
  if (!nearest) return true;
  const f = { x: nearest.pos.x - u.pos.x, y: nearest.pos.y - u.pos.y };
  const a = { x: from.x - u.pos.x, y: from.y - u.pos.y };
  const lf = Math.hypot(f.x, f.y);
  const la = Math.hypot(a.x, a.y);
  if (lf === 0 || la === 0) return true;
  return dot(f, a) / (lf * la) >= FRONT_COS;
}

/** True when `from` is behind a Bulwark (the side it does not face): its back takes double damage. */
export const isBulwarkBack = (state: BattleState, target: BattleUnit, from: Pos): boolean =>
  target.defId === 'colossus' && !isFront(state, target, from);

export const backMultiplier = (state: BattleState, target: BattleUnit, from: Pos): number =>
  isBulwarkBack(state, target, from) ? BULWARK_BACK_MULT : 1;

/** The armor a shot meets: Lancers add frontal plating against kinetic fire; a hunkered Hold the Line soldier adds 1. */
export function effectiveArmor(
  state: BattleState,
  attacker: BattleUnit,
  target: BattleUnit,
  from: Pos = attacker.pos,
): number {
  let armor = target.armor;
  if (target.defId === 'sentry' && attacker.weapon.type === 'kinetic') {
    if (isFront(state, target, from)) armor += LANCER_FRONT_ARMOR;
  }
  if (target.hunkered && hasAbility(target, 'hold_the_line')) armor += HOLD_LINE_ARMOR;
  return Math.max(0, armor);
}

/** Defense bonus a target has on top of its stat: Anchor and the turn's temporary bonus. */
export function defenseBonus(state: BattleState, u: BattleUnit): number {
  let d = u.temp?.defense ?? 0;
  if (u.team === 'player') d += auraBonus(state, u).defense;
  return d;
}

/** Is this unit inside a Shield Dome (every shot into it is blocked)? */
export function inDome(state: BattleState, u: BattleUnit): boolean {
  return (state.domes ?? []).some((d) => chebyshev(d.pos, u.pos) <= d.radius);
}

/** Can a Marksman with Spotter's Eye shoot `target` from `from` because an ally sees it? */
export function seenByAlly(state: BattleState, shooter: BattleUnit, target: BattleUnit): boolean {
  return state.units.some(
    (o) =>
      o.team === shooter.team &&
      o.id !== shooter.id &&
      o.status === 'active' &&
      o.defId !== 'turret' &&
      canSeeFrom(state, o.pos, target.pos, sightOf(o)),
  );
}

/** Aim and crit modifiers an attacker's abilities, auras and statuses add against a target (as breakdown rows). */
export function attackModifiers(
  state: BattleState,
  attacker: BattleUnit,
  target: BattleUnit,
  from: Pos,
  flanked: boolean,
): { aim: Modifier[]; crit: Modifier[] } {
  const aim: Modifier[] = [];
  const crit: Modifier[] = [];
  const addAim = (key: string, value: number) => {
    if (value !== 0) aim.push({ key, value });
  };
  const addCrit = (key: string, value: number) => {
    if (value !== 0) crit.push({ key, value });
  };
  if (attacker.team === 'player') {
    const aura = auraBonus(state, attacker);
    addAim('battle.mod.aura', aura.aim);
    addCrit('battle.mod.aura', aura.crit);
    addAim('battle.mod.ability', attacker.temp?.aim ?? 0);
    addCrit('battle.mod.ability', attacker.temp?.crit ?? 0);
    if (attacker.steady) {
      addAim('battle.mod.steady_aim', STEADY_AIM_BONUS);
      addCrit('battle.mod.steady_aim', STEADY_AIM_CRIT);
    }
    if (attacker.deadeye) addAim('battle.mod.deadeye', DEADEYE_AIM);
    if (hasAbility(attacker, 'flanker') && flanked) addCrit('battle.mod.flanker', FLANKER_CRIT);
    if (
      hasAbility(attacker, 'spotters_eye') &&
      !canSeeFrom(state, from, target.pos, sightOf(attacker))
    ) {
      addAim('battle.mod.spotters_eye', SPOTTERS_EYE_AIM);
    }
    // Spotter: allies of a Marksman who sees the target aim better at it.
    let spot = 0;
    for (const m of allies(state, attacker)) {
      if (m.id === attacker.id || !hasAbility(m, 'spotter')) continue;
      if (chebyshev(m.pos, from) > SPOTTER_RANGE) continue;
      if (canSeeFrom(state, m.pos, target.pos, sightOf(m))) spot += SPOTTER_AIM;
    }
    addAim('battle.mod.spotter', spot);
  } else {
    if (attacker.suppressed) addAim('battle.mod.suppressed', SUPPRESS_AIM);
    // The Castellan's aura: its allies fight sharper while it lives.
    if (attacker.defId !== 'hierarch') {
      const near = state.units.some(
        (o) =>
          o.team === 'enemy' &&
          o.defId === 'hierarch' &&
          o.status === 'active' &&
          chebyshev(o.pos, attacker.pos) <= CASTELLAN_AURA_RANGE,
      );
      if (near) addAim('battle.mod.castellan', CASTELLAN_AURA_AIM);
    }
  }
  return { aim, crit };
}
