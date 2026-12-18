/**
 * Soldier abilities in battle (M4b): who can use what, what it costs, and what it does. `abilityCheck` is the rule
 * (`canPerform` calls it); `performAbility` is the effect (the engine calls it with its own hooks). Passives and auras
 * live in modifiers.ts. Numbers: constants.ts; ability list and costs: data/abilities.ts.
 */
import { getAbility } from '../../data/abilities';
import type { AbilityDef } from '../../data/abilities';
import {
  CONE_COS,
  CONE_LENGTH,
  COORDINATED_AIM,
  COORDINATED_CRIT,
  DOME_RADIUS,
  DOME_RANGE,
  DOME_TURNS,
  ENEMY_VISION_RANGE,
  FABRICATOR_TURRETS,
  FALL_BACK_DEFENSE,
  FALL_BACK_MOBILITY,
  FIELD_TURRET_HP,
  FIELD_TURRET_RANGE,
  KILL_ZONE_SHOTS,
  RALLY_AIM,
  REPAIR_RANGE,
  SCAN_RANGE,
  SHIELD_BREAK_TURNS,
} from './constants';
import { canSeeFrom } from './combat';
import { chebyshev, isWalkable, tileAt } from './grid';
import { getReachableTiles } from './movement';
import { canTarget, hasAbility } from './modifiers';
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

/** Abilities that fire a shot themselves (the shot spends 1 ammo; the rest of the cost is taken up front). */
const SHOOTS = new Set(['hail_of_bullets', 'ghost_strike']);
/** Turrets built so far; a Fabricator builds two in all, anyone else one with Field Turret. */
const TURRET_IDS = ['field_turret', 'fabricate_turrets'];
const turretsBuilt = (u: BattleUnit): number => TURRET_IDS.reduce((n, id) => n + usesOf(u, id), 0);
const turretLimit = (u: BattleUnit): number =>
  hasAbility(u, 'fabricate_turrets') ? FABRICATOR_TURRETS : 1;

/** Uses left of a limited ability (null: not limited that way). */
export function usesLeft(u: BattleUnit, def: AbilityDef): number | null {
  if (TURRET_IDS.includes(def.id)) return Math.max(0, turretLimit(u) - turretsBuilt(u));
  return def.perBattle === undefined ? null : Math.max(0, def.perBattle - usesOf(u, def.id));
}

/** Is `tile` inside the cone of length CONE_LENGTH from `from` aimed at `aim`? */
export function inCone(from: Pos, aim: Pos, tile: Pos): boolean {
  const d = chebyshev(from, tile);
  if (d === 0 || d > CONE_LENGTH) return false;
  const ax = aim.x - from.x;
  const ay = aim.y - from.y;
  const tx = tile.x - from.x;
  const ty = tile.y - from.y;
  const la = Math.hypot(ax, ay);
  const lt = Math.hypot(tx, ty);
  return la > 0 && (ax * tx + ay * ty) / (la * lt) >= CONE_COS;
}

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
  if (usesLeft(unit, def) === 0) return fail('battle.error.no_uses');
  // Every ability that spends or fires ammo needs it in the magazine (the ammo never goes below 0).
  if (def.ammo !== undefined && unit.ammo !== null && unit.ammo < def.ammo) {
    return fail('battle.error.no_ammo');
  }
  if (def.id === 'run_and_gun' && (unit.ap < 2 || unit.runGun)) return fail('battle.error.no_ap');
  const range = def.range ?? DEFAULT_RANGE;
  const target = action.targetId !== undefined ? getUnit(state, action.targetId) : undefined;
  switch (def.target) {
    case 'enemy':
    case 'cone': {
      if (!target || target.team !== 'enemy' || target.status !== 'active') {
        return fail('battle.error.bad_target');
      }
      if (isConcealed(state, target)) return fail('battle.error.no_los');
      if (!canTarget(state, unit, target)) return fail('battle.error.no_los');
      if (def.id === 'shield_break' && chebyshev(unit.pos, target.pos) > range) {
        return fail('battle.error.out_of_range');
      }
      if (def.id === 'suppressing_cone' && chebyshev(unit.pos, target.pos) > CONE_LENGTH) {
        return fail('battle.error.out_of_range');
      }
      if (def.id === 'shield_break' && target.maxShield === 0)
        return fail('battle.error.bad_target');
      if (unit.weapon.range === 'melee' && chebyshev(unit.pos, target.pos) > 1) {
        return fail('battle.error.out_of_range');
      }
      if (def.id === 'ghost_strike' && seenByEnemy(state, unit.pos)) {
        return fail('battle.error.seen');
      }
      return OK;
    }
    case 'ally': {
      if (!target || target.team !== 'player' || !isOnBoard(target) || isTurret(target)) {
        return fail('battle.error.bad_target');
      }
      if ((def.id === 'stim' || def.id === 'rally') && target.id === unit.id) {
        return fail('battle.error.bad_target');
      }
      if (def.id === 'stim' && unit.stimmed?.includes(target.id)) {
        return fail('battle.error.already_stimmed');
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
        if (!state.ruins?.some((r) => r.pos.x === to.x && r.pos.y === to.y)) {
          return fail('battle.error.no_ruin');
        }
        return chebyshev(unit.pos, to) <= REPAIR_RANGE ? OK : fail('battle.error.out_of_range');
      }
      if (def.id === 'shield_dome') {
        if (chebyshev(unit.pos, to) > DOME_RANGE) return fail('battle.error.out_of_range');
        return canSeeFrom(state, unit.pos, to, DOME_RANGE) ? OK : fail('battle.error.no_los');
      }
      if (def.id === 'shadowstep') {
        return getReachableTiles(state, unit.id, 1).some((t) => t.x === to.x && t.y === to.y)
          ? OK
          : fail('battle.error.unreachable');
      }
      if (!isWalkable(state.grid, to) || unitAt(state, to)) return fail('battle.error.bad_target');
      if (chebyshev(unit.pos, to) > FIELD_TURRET_RANGE) return fail('battle.error.out_of_range');
      if (!canSeeFrom(state, unit.pos, to, FIELD_TURRET_RANGE)) return fail('battle.error.no_los');
      return OK;
    }
    default:
      return OK;
  }
}

/** Does any living enemy see this tile? (Ghost Strike needs a tile no enemy sees.) */
export function seenByEnemy(state: BattleState, pos: Pos): boolean {
  return state.units.some(
    (e) =>
      e.team === 'enemy' &&
      e.status === 'active' &&
      canSeeFrom(state, e.pos, pos, ENEMY_VISION_RANGE),
  );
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
        const c = tileGate(state, unit, def);
        if (!c.ok) {
          available = false;
          reasonKey = c.error.key;
        }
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
      usesLeft: usesLeft(unit, def),
    });
  }
  return out;
}

/** The target-independent gates of a tile ability (cooldown, uses, ammo), so the bar greys it out. */
function tileGate(state: BattleState, unit: BattleUnit, def: AbilityDef): CanPerform {
  if (cooldownOf(unit, def.id) > 0) return fail('battle.error.cooldown');
  if (usesLeft(unit, def) === 0) return fail('battle.error.no_uses');
  if (def.id === 'repair_cover' && !(state.ruins ?? []).length) {
    return fail('battle.error.no_ruin');
  }
  return OK;
}

/** What the engine lends the effects: it owns shooting, moving, standing up and noise. */
export interface AbilityHooks {
  emit: (e: BattleEvent) => void;
  shoot: (
    attacker: BattleUnit,
    target: BattleUnit,
    opts?: { sureHit?: boolean; sureCrit?: boolean },
  ) => void;
  /** A move of 1 AP's reach that draws no overwatch (Shadowstep). */
  move: (unit: BattleUnit, to: Pos) => void;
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

/** The HP a revived soldier rises with: 1, or half their health from a Field Surgeon. */
export const reviveHp = (healer: BattleUnit, target: BattleUnit): number =>
  hasAbility(healer, 'field_surgeon') ? Math.ceil(target.maxHp / 2) : 1;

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
  // Ammo: a shooting ability spends the rest of its cost up front (the shot spends 1); Kill Zone's shots spend theirs later.
  if (def.ammo !== undefined && unit.ammo !== null && def.id !== 'kill_zone') {
    unit.ammo = Math.max(0, unit.ammo - (SHOOTS.has(def.id) ? def.ammo - 1 : def.ammo));
  }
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
        if (!inCone(unit.pos, (target as BattleUnit).pos, e.pos)) continue;
        e.suppressed = true;
        hooks.emit({ type: 'suppressed', unitId: unit.id, targetId: e.id });
      }
      break;
    case 'run_and_gun':
      unit.runGun = true;
      break;
    case 'hail_of_bullets':
      hooks.shoot(unit, target as BattleUnit, { sureHit: true });
      unit.ap = unit.refundAp ?? 0;
      delete unit.refundAp;
      break;
    case 'steady_aim':
      unit.steady = true;
      break;
    case 'deadeye':
      unit.deadeye = true;
      break;
    case 'kill_zone':
      unit.overwatch = true;
      unit.killZone = true;
      unit.kzLeft = KILL_ZONE_SHOTS;
      unit.kzHit = [];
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
      const ruin = (state.ruins ?? []).find((r) => r.pos.x === to.x && r.pos.y === to.y);
      (state.grid.tiles[to.y] as TileType[])[to.x] = ruin?.tile ?? 'half';
      state.ruins = (state.ruins ?? []).filter((r) => r !== ruin);
      if (state.ruins.length === 0) delete state.ruins;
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
      hooks.standUp(unit, target as BattleUnit, reviveHp(unit, target as BattleUnit));
      break;
    case 'stim': {
      const t = target as BattleUnit;
      t.ap += 1;
      unit.stimmed = [...(unit.stimmed ?? []), t.id];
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
    case 'shadowstep':
      hooks.move(unit, action.to as Pos);
      break;
    case 'ghost_strike':
      hooks.shoot(unit, target as BattleUnit, { sureHit: true, sureCrit: true });
      unit.ap = unit.refundAp ?? 0;
      delete unit.refundAp;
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
