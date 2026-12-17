/**
 * Soldier abilities in battle (M4b): who can use what, what it costs, and what it does. `abilityCheck` is the rule
 * (`canPerform` calls it); `performAbility` is the effect (the engine calls it with its own hooks). Passives and auras
 * live in modifiers.ts. Numbers: constants.ts; ability list and costs: data/abilities.ts.
 */
import { getAbility } from '../../data/abilities';
import type { AbilityDef } from '../../data/abilities';
import {
  COORDINATED_AIM,
  COORDINATED_CRIT,
  DEADEYE_AIM,
  DEADEYE_CRIT,
  DOME_RADIUS,
  DOME_TURNS,
  FALL_BACK_DEFENSE,
  FALL_BACK_MOBILITY,
  FIELD_TURRET_HP,
  FIELD_TURRET_RANGE,
  GHOST_AIM,
  GHOST_CRIT,
  HAIL_AIM,
  HAIL_SHOTS,
  RALLY_AIM,
  REPAIR_RANGE,
  REVIVE_HP,
  SCAN_RANGE,
  SHADOWSTEP_RANGE,
  SHIELD_BREAK_TURNS,
  STEADY_AIM_BONUS,
  STIM_AIM,
  SURGEON_REVIVE_HP,
} from './constants';
import { canSeeFrom } from './combat';
import { chebyshev, isWalkable, tileAt } from './grid';
import { hasAbility, sightOf } from './modifiers';
import { createTurret, getUnit, isOnBoard, isTurret, unitAt } from './units';
import { isConcealed } from './visibility';
import type {
  Action,
  BattleEvent,
  BattleState,
  BattleUnit,
  CanPerform,
  ErrorInfo,
  Pos,
  TileType,
} from './types';

type AbilityAction = Extract<Action, { type: 'ability' }>;

const fail = (key: string, vars?: ErrorInfo['vars']): CanPerform => ({
  ok: false,
  error: vars ? { key, vars } : { key },
});
const OK: CanPerform = { ok: true };

/** Default reach of a targeted ability that names no range. */
const DEFAULT_RANGE = 8;

export const cooldownOf = (u: BattleUnit, id: string): number => u.cd?.[id] ?? 0;
export const usesOf = (u: BattleUnit, id: string): number => u.uses?.[id] ?? 0;

/** Can this soldier use this ability on this target right now? (AP is checked by the caller.) */
export function abilityCheck(
  state: BattleState,
  unit: BattleUnit,
  action: AbilityAction,
): CanPerform {
  const def = getAbility(action.abilityId);
  if (!def || def.kind !== 'active' || !hasAbility(unit, def.id)) {
    return fail('battle.error.no_ability');
  }
  if (cooldownOf(unit, def.id) > 0) return fail('battle.error.cooldown');
  if (def.perBattle !== undefined && usesOf(unit, def.id) >= def.perBattle) {
    return fail('battle.error.no_uses');
  }
  if (def.ammo !== undefined && unit.ammo !== null && unit.ammo < def.ammo) {
    return fail('battle.error.no_ammo');
  }
  const range = def.range ?? DEFAULT_RANGE;
  const target = action.targetId !== undefined ? getUnit(state, action.targetId) : undefined;
  switch (def.target) {
    case 'enemy':
    case 'cone': {
      if (!target || target.team !== 'enemy' || target.status !== 'active') {
        return fail('battle.error.bad_target');
      }
      if (isConcealed(state, target)) return fail('battle.error.no_los');
      if (!canSeeFrom(state, unit.pos, target.pos, sightOf(unit)))
        return fail('battle.error.no_los');
      if (def.id === 'shield_break' && chebyshev(unit.pos, target.pos) > range) {
        return fail('battle.error.out_of_range');
      }
      if (def.id === 'shield_break' && target.maxShield === 0)
        return fail('battle.error.bad_target');
      if (unit.weapon.range === 'melee' && chebyshev(unit.pos, target.pos) > 1) {
        return fail('battle.error.out_of_range');
      }
      return OK;
    }
    case 'ally': {
      if (!target || target.team !== 'player' || !isOnBoard(target) || isTurret(target)) {
        return fail('battle.error.bad_target');
      }
      if (def.id === 'remote_revive') {
        if (target.status !== 'downed') return fail('battle.error.bad_target');
      } else if (target.status !== 'active') {
        return fail('battle.error.bad_target');
      }
      if (def.id !== 'rally' && chebyshev(unit.pos, target.pos) > range) {
        return fail('battle.error.out_of_range');
      }
      if (def.id === 'remote_revive' && !canSeeFrom(state, unit.pos, target.pos, range)) {
        return fail('battle.error.no_los');
      }
      return OK;
    }
    case 'tile': {
      const to = action.to;
      if (!to) return fail('battle.error.bad_target');
      const tile = tileAt(state.grid, to);
      if (tile === null) return fail('battle.error.bad_target');
      if (def.id === 'repair_cover') {
        if (tile !== 'open' || unitAt(state, to)) return fail('battle.error.bad_target');
        return chebyshev(unit.pos, to) <= REPAIR_RANGE ? OK : fail('battle.error.out_of_range');
      }
      if (def.id === 'shield_dome') {
        return chebyshev(unit.pos, to) <= range + 4 ? OK : fail('battle.error.out_of_range');
      }
      if (!isWalkable(state.grid, to) || unitAt(state, to)) return fail('battle.error.bad_target');
      const reach = def.id === 'shadowstep' ? SHADOWSTEP_RANGE : FIELD_TURRET_RANGE;
      if (chebyshev(unit.pos, to) > reach) return fail('battle.error.out_of_range');
      if (!canSeeFrom(state, unit.pos, to, reach)) return fail('battle.error.no_los');
      return OK;
    }
    default:
      return OK;
  }
}

/** One row of the command bar for an ability: usable now, why not, and the ids it can be aimed at. */
export interface AbilityOption {
  abilityId: string;
  ap: number;
  available: boolean;
  reasonKey: string | null;
  /** Unit ids it can be aimed at (enemy / ally abilities). Tile abilities list none: the screen picks a tile. */
  targets: string[];
  cooldown: number;
  usesLeft: number | null;
}

/** Every active ability the soldier has, with whether it can be used now (the HUD's ability bar). */
export function getAbilityOptions(
  state: BattleState,
  unitId: string,
  canAct: (unit: BattleUnit, ap: number) => CanPerform,
): AbilityOption[] {
  const unit = getUnit(state, unitId);
  if (!unit) return [];
  const out: AbilityOption[] = [];
  for (const id of unit.abilities ?? []) {
    const def = getAbility(id);
    if (!def || def.kind !== 'active') continue;
    const base = canAct(unit, def.ap);
    let available = base.ok;
    let reasonKey: string | null = base.ok ? null : base.error.key;
    let targets: string[] = [];
    if (base.ok) {
      const need = def.target === 'enemy' || def.target === 'cone' || def.target === 'ally';
      if (need) {
        targets = state.units
          .filter(
            (u) =>
              abilityCheck(state, unit, { type: 'ability', unitId, abilityId: id, targetId: u.id })
                .ok,
          )
          .map((u) => u.id);
        if (targets.length === 0) {
          available = false;
          reasonKey = 'battle.error.no_targets';
        }
      } else if (def.target === 'tile') {
        // Any open tile near the soldier will do; the screen asks for one.
        reasonKey = null;
      } else {
        const c = abilityCheck(state, unit, { type: 'ability', unitId, abilityId: id });
        if (!c.ok) {
          available = false;
          reasonKey = c.error.key;
        }
      }
    }
    out.push({
      abilityId: id,
      ap: def.ap,
      available,
      reasonKey,
      targets,
      cooldown: cooldownOf(unit, id),
      usesLeft: def.perBattle === undefined ? null : Math.max(0, def.perBattle - usesOf(unit, id)),
    });
  }
  return out;
}

/** What the engine lends the effects: it owns shooting, standing up and noise. */
export interface AbilityHooks {
  emit: (e: BattleEvent) => void;
  shoot: (attacker: BattleUnit, target: BattleUnit) => void;
  standUp: (healer: BattleUnit, target: BattleUnit, hp: number) => void;
  newId: (prefix: string) => string;
}

const addTemp = (u: BattleUnit, k: 'aim' | 'crit' | 'defense' | 'mobility', v: number): void => {
  u.temp = { ...u.temp, [k]: (u.temp?.[k] ?? 0) + v };
};

const squad = (state: BattleState, u: BattleUnit): BattleUnit[] =>
  state.units.filter((o) => o.team === u.team && o.status === 'active' && !isTurret(o));

function spawnTurret(state: BattleState, unit: BattleUnit, to: Pos, hooks: AbilityHooks): void {
  const id = hooks.newId('t');
  const t = createTurret(id, to);
  t.hp = FIELD_TURRET_HP;
  t.maxHp = FIELD_TURRET_HP;
  state.units.push(t);
  hooks.emit({ type: 'turret_built', unitId: unit.id, turretId: id, pos: { ...to } });
}

/** Apply an ability that already passed `abilityCheck` and the AP check. Spends AP, ammo, cooldown and the use. */
export function performAbility(
  state: BattleState,
  unit: BattleUnit,
  action: AbilityAction,
  hooks: AbilityHooks,
): void {
  const def = getAbility(action.abilityId) as AbilityDef;
  const target = action.targetId !== undefined ? getUnit(state, action.targetId) : undefined;
  unit.ap -= def.ap;
  if (def.cooldown > 0) unit.cd = { ...unit.cd, [def.id]: def.cooldown };
  unit.uses = { ...unit.uses, [def.id]: usesOf(unit, def.id) + 1 };
  const shoots = def.id === 'hail_of_bullets' || def.id === 'ghost_strike';
  if (def.ammo !== undefined && unit.ammo !== null && !shoots) unit.ammo -= def.ammo;
  hooks.emit({
    type: 'ability_used',
    unitId: unit.id,
    abilityId: def.id,
    ...(action.targetId !== undefined ? { targetId: action.targetId } : {}),
    ...(action.to ? { to: { ...action.to } } : {}),
  });
  switch (def.id) {
    case 'suppress':
      (target as BattleUnit).suppressed = true;
      hooks.emit({ type: 'suppressed', unitId: unit.id, targetId: (target as BattleUnit).id });
      break;
    case 'suppressing_cone':
      for (const e of state.units) {
        if (e.team !== 'enemy' || e.status !== 'active') continue;
        if (chebyshev(e.pos, (target as BattleUnit).pos) > 2) continue;
        e.suppressed = true;
        hooks.emit({ type: 'suppressed', unitId: unit.id, targetId: e.id });
      }
      break;
    case 'run_and_gun':
      unit.ap = Math.min(3, unit.ap + 1);
      break;
    case 'hail_of_bullets': {
      addTemp(unit, 'aim', HAIL_AIM);
      for (let i = 0; i < HAIL_SHOTS; i++) {
        const t = target as BattleUnit;
        if (t.status === 'dead' || (unit.ammo !== null && unit.ammo <= 0)) break;
        hooks.shoot(unit, t);
      }
      addTemp(unit, 'aim', -HAIL_AIM);
      unit.ap = 0;
      break;
    }
    case 'steady_aim':
      addTemp(unit, 'aim', STEADY_AIM_BONUS);
      break;
    case 'deadeye':
      addTemp(unit, 'aim', DEADEYE_AIM);
      addTemp(unit, 'crit', DEADEYE_CRIT);
      break;
    case 'spotters_eye':
      for (const e of state.units) if (e.team === 'enemy') e.marked = false;
      (target as BattleUnit).marked = true;
      break;
    case 'kill_zone':
      unit.overwatch = true;
      unit.killZone = true;
      unit.ap = 0;
      hooks.emit({ type: 'overwatch_set', unitId: unit.id });
      break;
    case 'covering_advance':
      for (const o of squad(state, unit)) {
        if (chebyshev(o.pos, unit.pos) > (def.range ?? 4)) continue;
        addTemp(o, 'mobility', 1);
        addTemp(o, 'defense', 10);
      }
      break;
    case 'shield_dome': {
      const to = action.to as Pos;
      state.domes = [
        ...(state.domes ?? []),
        { pos: { ...to }, radius: DOME_RADIUS, turns: DOME_TURNS },
      ];
      hooks.emit({ type: 'dome_raised', unitId: unit.id, pos: { ...to }, radius: DOME_RADIUS });
      break;
    }
    case 'field_turret':
    case 'fabricate_turrets':
      spawnTurret(state, unit, action.to as Pos, hooks);
      break;
    case 'repair_cover': {
      const to = action.to as Pos;
      (state.grid.tiles[to.y] as TileType[])[to.x] = 'half';
      hooks.emit({ type: 'cover_built', unitId: unit.id, pos: { ...to } });
      break;
    }
    case 'shield_break': {
      const t = target as BattleUnit;
      t.shield = 0;
      t.shieldBroken = SHIELD_BREAK_TURNS;
      hooks.emit({ type: 'shield_broken', unitId: t.id });
      break;
    }
    case 'remote_revive':
      hooks.standUp(
        unit,
        target as BattleUnit,
        REVIVE_HP + (hasAbility(unit, 'field_surgeon') ? SURGEON_REVIVE_HP : 0),
      );
      break;
    case 'stim': {
      const t = target as BattleUnit;
      t.ap += 1;
      addTemp(t, 'aim', STIM_AIM);
      break;
    }
    case 'scan':
      for (const e of state.units) {
        if (
          e.team === 'enemy' &&
          e.status === 'active' &&
          chebyshev(e.pos, unit.pos) <= SCAN_RANGE
        ) {
          e.revealed = true;
        }
      }
      break;
    case 'shadowstep': {
      const from = { ...unit.pos };
      const to = action.to as Pos;
      unit.pos = { ...to };
      hooks.emit({ type: 'moved', unitId: unit.id, from, path: [{ ...to }], dash: false });
      break;
    }
    case 'ghost_strike':
      addTemp(unit, 'aim', GHOST_AIM);
      addTemp(unit, 'crit', GHOST_CRIT);
      hooks.shoot(unit, target as BattleUnit);
      addTemp(unit, 'aim', -GHOST_AIM);
      addTemp(unit, 'crit', -GHOST_CRIT);
      unit.ap = 0;
      break;
    case 'rally': {
      const t = target as BattleUnit;
      t.panicked = false;
      t.ap += 1;
      addTemp(t, 'aim', RALLY_AIM);
      break;
    }
    case 'coordinated_fire':
      for (const o of squad(state, unit)) {
        addTemp(o, 'aim', COORDINATED_AIM);
        addTemp(o, 'crit', COORDINATED_CRIT);
      }
      break;
    case 'fall_back':
      for (const o of squad(state, unit)) {
        addTemp(o, 'defense', FALL_BACK_DEFENSE);
        addTemp(o, 'mobility', FALL_BACK_MOBILITY);
      }
      break;
    default:
      break;
  }
}
