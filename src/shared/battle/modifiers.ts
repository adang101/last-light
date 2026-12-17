/**
 * The numbers abilities, auras, statuses and the M4b enemy rules add to a shot or a move. Everything here reads state
 * and never writes it, so the shot preview, the AI and the engine all agree.
 */
import {
  AURA_BONUS,
  CASTELLAN_AURA_AIM,
  CASTELLAN_AURA_RANGE,
  DOME_DEFENSE,
  ENRAGED_AIM,
  FLANKER_AIM,
  FRONT_COS,
  HAMMER_PIERCE,
  HOLD_LINE_DEFENSE,
  LANCER_FRONT_ARMOR,
  MARK_AIM_BONUS,
  REAPER_CRIT,
  SCOUT_VISION_RANGE,
  SHREDDER_PIERCE,
  SUPPRESS_AIM,
  VISION_RANGE,
} from './constants';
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
      sum.aim += def.aim ?? 0;
      sum.crit += def.crit ?? 0;
      sum.defense += def.defense ?? 0;
      sum.mobility += def.mobility ?? 0;
    }
  }
  return sum;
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

/** The armor a shot meets: Lancers add frontal plating against kinetic fire, Bulwarks have none at the back; piercing takes some off. */
export function effectiveArmor(
  state: BattleState,
  attacker: BattleUnit,
  target: BattleUnit,
  from: Pos = attacker.pos,
): number {
  let armor = target.armor;
  if (target.defId === 'sentry' && attacker.weapon.type === 'kinetic') {
    if (isFront(state, target, from)) armor += LANCER_FRONT_ARMOR;
  } else if (target.defId === 'colossus' && !isFront(state, target, from)) {
    armor = 0;
  }
  const pierce =
    (hasAbility(attacker, 'shredder') ? SHREDDER_PIERCE : 0) +
    (hasAbility(attacker, 'hammer_drill') ? HAMMER_PIERCE : 0);
  return Math.max(0, armor - pierce);
}

/** Defense bonus a target has on top of its stat: domes, Anchor, Hold the Line and the turn's temporary bonus. */
export function defenseBonus(state: BattleState, u: BattleUnit): number {
  let d = u.temp?.defense ?? 0;
  if (u.team === 'player') {
    d += auraBonus(state, u).defense;
    if (u.hunkered && hasAbility(u, 'hold_the_line')) d += HOLD_LINE_DEFENSE;
    for (const dome of state.domes ?? []) {
      if (chebyshev(dome.pos, u.pos) <= dome.radius) {
        d += DOME_DEFENSE;
        break;
      }
    }
  }
  return d;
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
    if (hasAbility(attacker, 'flanker') && flanked) addAim('battle.mod.flanker', FLANKER_AIM);
    if (hasAbility(attacker, 'reaper_rush') && chebyshev(from, target.pos) <= 4) {
      addCrit('battle.mod.reaper', REAPER_CRIT);
    }
    if (target.marked) addAim('battle.mod.marked', MARK_AIM_BONUS);
  } else {
    if (attacker.suppressed) addAim('battle.mod.suppressed', SUPPRESS_AIM);
    if (attacker.enraged) addAim('battle.mod.enraged', ENRAGED_AIM);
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
