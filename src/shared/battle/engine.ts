/**
 * Battle rules engine. `applyAction(state, action)` is the only way state changes: it validates,
 * clones the state, applies the action (and, for `endTurn`, the enemy and environment phases), and
 * returns the new state plus an ordered list of events for the UI to animate.
 * All randomness comes from the Rng whose state lives in `state.rngState`.
 */
import { Rng } from '../rng';
import {
  AP_PER_TURN,
  BLEED_OUT_TURNS,
  BREAKER_LEGS_AT,
  BREAKER_SPLASH,
  CALLERS,
  ENEMY_VISION_RANGE,
  BULWARK_ENRAGED_AP,
  FIELD_CARE_RANGE,
  FIELD_CARE_TURNS,
  SHREDDER_STRIP,
  SURGEON_HEAL,
  TRIAGE_HEAL,
  HACK_TURNS,
  DEADEYE_DAMAGE_MULT,
  GRIT_THRESHOLD,
  HAZARD_DAMAGE,
  MEDKIT_HEAL,
  MEDKIT_RANGE,
  MOTE_BURST_DAMAGE,
  PANIC_RADIUS,
  POD_NOISE_RADIUS,
  KEL_VAS_MOTES,
  SHIELD_BROKEN_TURNS,
  SHIELD_RECHARGE,
  STABILIZE_HP,
} from './constants';
import { calculateDamage, canSeeFrom, computeShot, roundHalfUp } from './combat';
import { abilityCheck, getAbilityOptions, performAbility, reviveHp } from './abilities';
import type { AbilityHooks, AbilityOption } from './abilities';
import { getAbility } from '../../data/abilities';
import { auraBonus, backMultiplier, canTarget, effectiveArmor, hasAbility } from './modifiers';
import { decideEnemy, distanceField, pickFleeTile, pickScamperTile } from './ai';
import {
  PLOUGH_CORE,
  PLOUGH_LEG,
  caughtIn,
  isPlough,
  isShielded,
  pickMark,
  plough,
  stride,
} from './plough';
import { createExplored, markExploredFrom, refreshExplored } from './explore';
import { chebyshev, distSq, getCoverAgainst, isWalkable, parseMap, samePos, tileAt } from './grid';
import { findPath, getReachableTiles } from './movement';
import { extractSurvivors, stepSurvivors, survivorsFrom } from './survivors';
import {
  evacZone,
  inArea,
  interactPoi,
  isAtPoi,
  missionVictory,
  needsHack,
  objectiveOf,
} from './objective';
import {
  activeRoster,
  activeSoldiers,
  createEnemy,
  createSoldier,
  createTurret,
  getUnit,
  isOnBoard,
  isTurret,
  livingEnemies,
} from './units';
import { getShootTargets, isConcealed } from './visibility';
import type {
  Action,
  ActionOption,
  ActionResult,
  BattleEvent,
  BattleState,
  BattleMission,
  BattlePoi,
  BattleUnit,
  CanPerform,
  EndedOutcome,
  ErrorInfo,
  MapDef,
  Pod,
  PodWakeCause,
  Pos,
  ShotResult,
  SquadMember,
  TileType,
} from './types';

export const DEFAULT_SQUAD: readonly SquadMember[] = [
  { id: 's1', callsign: 'Rook', classId: 'rifleman' },
  { id: 's2', callsign: 'Hawk', classId: 'marksman' },
  { id: 's3', callsign: 'Bulwark', classId: 'heavy' },
  { id: 's4', callsign: 'Doc', classId: 'medic' },
];

export interface BattleSetup {
  seed: number;
  map: MapDef;
  squad?: readonly SquadMember[];
}

/** Create a fresh battle: map parsed, soldiers on the spawn tiles, pods asleep, turn 1 of the player phase. */
export function createBattle(setup: BattleSetup): BattleState {
  const { map } = setup;
  const squad = setup.squad ?? DEFAULT_SQUAD;
  if (squad.length > map.soldierSpawns.length) throw new Error('squad larger than spawn zone');
  const units: BattleUnit[] = squad.map((m, i) => createSoldier(m, map.soldierSpawns[i] as Pos));
  (map.turrets ?? []).forEach((p, i) => units.push(createTurret(`t${i + 1}`, p)));
  const pods: Pod[] = [];
  let n = 1;
  for (const podDef of map.pods) {
    // A counterattack's pods start awake; so does the Plough, which can be seen coming across the basin (M4g).
    const awake = podDef.assault === true || podDef.units.some((u) => isPlough({ defId: u.defId }));
    const pod: Pod = {
      id: podDef.id,
      active: awake,
      unitIds: [],
      leaderId: null,
      revealed: awake,
    };
    for (const pu of podDef.units) {
      const id = `e${n++}`;
      units.push(createEnemy(id, pu.defId, pu.pos, pod.id));
      pod.unitIds.push(id);
      if (pu.leader) pod.leaderId = id;
    }
    if (podDef.patrol && podDef.patrol.length > 0) {
      pod.leaderId ??= pod.unitIds[0] ?? null;
      pod.patrol = { waypoints: podDef.patrol.map((p) => ({ ...p })), next: 0 };
    }
    if (podDef.guard) {
      const poi = map.pois?.find((p) => p.id === podDef.guard?.poiId);
      if (poi) pod.guard = { poiId: poi.id, pos: { ...poi.pos }, radius: podDef.guard.radius };
    }
    pods.push(pod);
  }
  const grid = parseMap(map);
  const pois: BattlePoi[] = (map.pois ?? []).map((p) => ({
    id: p.id,
    tag: p.tag,
    pos: { ...p.pos },
    area: p.area.map((a) => ({ ...a })),
    labelKey: p.labelKey,
  }));
  // Every map has an extraction zone on the landing zone (maps that do not define one get it here).
  const lz = map.landingZone ?? map.soldierSpawns;
  if (!pois.some((p) => p.tag === 'extraction') && lz.length > 0) pois.push(landingZonePoi(lz));
  const explored = createExplored(grid.width, grid.height);
  const state: BattleState = {
    version: 3,
    seed: setup.seed >>> 0,
    rngState: setup.seed >>> 0,
    mapId: map.id,
    turn: 1,
    phase: 'player',
    outcome: 'ongoing',
    grid,
    units,
    pods,
    explored,
    ...(map.reinforcements ? { reinforce: { def: map.reinforcements, waves: 0 } } : {}),
    ...(pois.length > 0 ? { pois } : {}),
    ...(pois.some((p) => p.tag === 'survivor') ? { survivors: survivorsFrom(pois) } : {}),
    ...(map.mission ? { mission: structuredClone(map.mission) as BattleMission } : {}),
    actionLog: [],
  };
  // The landing zone starts cleared, and the squad sees what is around it.
  for (const p of map.landingZone ?? []) markExploredFrom(state, p, 0);
  refreshKnowledge(state);
  return state;
}

/** The extraction zone drawn from landing-zone tiles: its anchor is the tile nearest the middle. */
function landingZonePoi(lz: readonly Pos[]): BattlePoi {
  const cx = lz.reduce((a, p) => a + p.x, 0) / lz.length;
  const cy = lz.reduce((a, p) => a + p.y, 0) / lz.length;
  const pos = [...lz].sort(
    (a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy),
  )[0] as Pos;
  return {
    id: 'extraction1',
    tag: 'extraction',
    pos: { ...pos },
    area: lz.map((p) => ({ ...p })),
    labelKey: 'poi.extraction',
  };
}

/** Fold what the squad can see right now into the explored set and the pods' revealed flags. */
export function refreshKnowledge(state: BattleState): void {
  refreshExplored(state);
  const soldiers = activeSoldiers(state);
  for (const pod of state.pods) {
    if (pod.revealed) continue;
    pod.revealed = pod.unitIds.some((id) => {
      const u = getUnit(state, id) as BattleUnit;
      return (
        u.status !== 'dead' &&
        soldiers.some(
          (s) =>
            canSeeFrom(state, s.pos, u.pos) ||
            (state.recon !== undefined && distSq(s.pos, u.pos) <= state.recon * state.recon),
        )
      );
    });
  }
}

/** Rebuild a battle by replaying an action log (the server's anti-cheat check). */
export function replayBattle(setup: BattleSetup, actions: readonly Action[]): BattleState {
  let state = createBattle(setup);
  for (const a of actions) {
    const r = applyAction(state, a);
    if (!r.ok) throw new Error(`replay: illegal action ${a.type}`);
    state = r.state;
  }
  return state;
}

export function serializeBattle(state: BattleState): string {
  return JSON.stringify(state);
}

export function deserializeBattle(json: string): BattleState {
  const parsed = JSON.parse(json) as BattleState;
  // Older saves (v1: 10x10 map; v2: no graze/evac state) cannot be upgraded: callers discard them.
  if (parsed.version !== 3)
    throw new Error(`unsupported battle save version ${String(parsed.version)}`);
  return parsed;
}

// ---------------------------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------------------------

const fail = (key: string, vars?: ErrorInfo['vars']): CanPerform => ({
  ok: false,
  error: vars ? { key, vars } : { key },
});
const OK: CanPerform = { ok: true };

function actorCheck(
  state: BattleState,
  unitId: string,
  needAp = 1,
): CanPerform & { unit?: BattleUnit } {
  if (state.outcome !== 'ongoing') return fail('battle.error.battle_over');
  if (state.phase !== 'player') return fail('battle.error.not_player_phase');
  const unit = getUnit(state, unitId);
  if (!unit) return fail('battle.error.no_unit');
  if (unit.team !== 'player' || isTurret(unit)) return fail('battle.error.not_your_unit');
  if (unit.status !== 'active') return fail('battle.error.unit_down');
  if (unit.panicked) return fail('battle.error.panicked');
  if (unit.ap < needAp) return fail('battle.error.no_ap');
  return { ...OK, unit };
}

function medkitTargetCheck(state: BattleState, unit: BattleUnit, target: BattleUnit): CanPerform {
  if (target.team !== 'player' || !isOnBoard(target)) return fail('battle.error.bad_target');
  if (distSq(unit.pos, target.pos) > MEDKIT_RANGE * MEDKIT_RANGE)
    return fail('battle.error.out_of_range');
  if (target.status === 'active' && target.hp >= target.maxHp) return fail('battle.error.full_hp');
  if (!canSeeFrom(state, unit.pos, target.pos, MEDKIT_RANGE)) return fail('battle.error.no_los');
  return OK;
}

/** Check an action without applying it. */
export function canPerform(state: BattleState, action: Action): CanPerform {
  if (action.type === 'endTurn') {
    if (state.outcome !== 'ongoing') return fail('battle.error.battle_over');
    return state.phase === 'player' ? OK : fail('battle.error.not_player_phase');
  }
  const need =
    action.type === 'dash'
      ? 2
      : action.type === 'ability'
        ? (getAbility(action.abilityId)?.ap ?? 1)
        : 1;
  const a = actorCheck(state, action.unitId, need);
  if (!a.ok || !a.unit) return a;
  const unit = a.unit;
  if (unit.dashShot && action.type !== 'shoot') {
    return fail('battle.error.dash_shot_only');
  }
  switch (action.type) {
    case 'move':
    case 'dash': {
      const dash = action.type === 'dash';
      const tile = getReachableTiles(state, unit.id, dash ? 2 : 1).find(
        (t) => t.x === action.to.x && t.y === action.to.y,
      );
      return tile ? OK : fail('battle.error.unreachable');
    }
    case 'shoot': {
      const target = getUnit(state, action.targetId);
      if (!target || target.team !== 'enemy' || !isOnBoard(target))
        return fail('battle.error.bad_target');
      if (unit.ammo !== null && unit.ammo <= 0) return fail('battle.error.no_ammo');
      if (isShielded(state, target)) return fail('battle.error.core_shielded');
      if (!canTarget(state, unit, target) || isConcealed(state, target)) {
        return fail('battle.error.no_los');
      }
      if (unit.weapon.range === 'melee' && chebyshev(unit.pos, target.pos) > 1) {
        return fail('battle.error.out_of_range');
      }
      return OK;
    }
    case 'ability':
      return abilityCheck(state, unit, action);
    case 'overwatch':
      return unit.ammo !== null && unit.ammo <= 0 ? fail('battle.error.no_ammo') : OK;
    case 'hunker':
      return OK;
    case 'reload':
      return unit.ammo === null || unit.ammo >= (unit.maxAmmo ?? 0)
        ? fail('battle.error.full_ammo')
        : OK;
    case 'useItem': {
      if (unit.medkits <= 0) return fail('battle.error.no_item');
      const target = getUnit(state, action.targetId);
      return target ? medkitTargetCheck(state, unit, target) : fail('battle.error.bad_target');
    }
    case 'revive': {
      const target = getUnit(state, action.targetId);
      if (!target || target.team !== 'player' || target.status !== 'downed')
        return fail('battle.error.bad_target');
      return chebyshev(unit.pos, target.pos) <= 1 ? OK : fail('battle.error.out_of_range');
    }
    case 'interact': {
      const light = hardLightPoi(state);
      if (light && action.poiId === light.id) {
        return isAtPoi(light, unit.pos) ? OK : fail('battle.error.not_at_poi');
      }
      const poi = interactPoi(state);
      if (!poi || poi.id !== action.poiId) return fail('battle.error.bad_target');
      if (state.objectiveDone) return fail('battle.error.objective_done');
      if (needsHack(state) && !(unit.classId === 'engineer' && hasAbility(unit, 'hack'))) {
        return fail('battle.error.needs_engineer');
      }
      return isAtPoi(poi, unit.pos) ? OK : fail('battle.error.not_at_poi');
    }
    case 'evac': {
      const zone = evacZone(state);
      return zone && inArea(zone, unit.pos) ? OK : fail('battle.error.not_in_zone');
    }
  }
}

/** Everything the UI needs to build a command bar for one soldier. */
export function getAvailableActions(state: BattleState, unitId: string): ActionOption[] {
  const unit = getUnit(state, unitId);
  const opts: ActionOption[] = [];
  const add = (
    type: ActionOption['type'],
    apCost: number,
    check: CanPerform,
    targets: string[] = [],
  ) =>
    opts.push({
      type,
      apCost,
      available: check.ok,
      reasonKey: check.ok ? null : check.error.key,
      targets,
    });
  if (!unit) return opts;
  const shootTargets = getShootTargets(state, unitId).map((u) => u.id);
  const reachable = (ap: number) => getReachableTiles(state, unitId, ap);
  const base = actorCheck(state, unitId);
  const dashBase = actorCheck(state, unitId, 2);
  add('move', 1, !base.ok ? base : reachable(1).length > 0 ? OK : fail('battle.error.unreachable'));
  add(
    'dash',
    2,
    !dashBase.ok ? dashBase : reachable(2).length > 0 ? OK : fail('battle.error.unreachable'),
  );
  const shootCheck = (): CanPerform => {
    if (!base.ok) return base;
    if (unit.ammo !== null && unit.ammo <= 0) return fail('battle.error.no_ammo');
    return shootTargets.length > 0 ? OK : fail('battle.error.no_targets');
  };
  add('shoot', 1, shootCheck(), shootTargets);
  add('overwatch', 1, canPerform(state, { type: 'overwatch', unitId }));
  add('hunker', 1, canPerform(state, { type: 'hunker', unitId }));
  add('reload', 1, canPerform(state, { type: 'reload', unitId }));
  const healTargets = state.units
    .filter(
      (u) => canPerform(state, { type: 'useItem', unitId, item: 'medkit', targetId: u.id }).ok,
    )
    .map((u) => u.id);
  add(
    'useItem',
    1,
    !base.ok
      ? base
      : unit.medkits <= 0
        ? fail('battle.error.no_item')
        : healTargets.length
          ? OK
          : fail('battle.error.no_targets'),
    healTargets,
  );
  const reviveTargets = state.units
    .filter((u) => canPerform(state, { type: 'revive', unitId, targetId: u.id }).ok)
    .map((u) => u.id);
  add(
    'revive',
    1,
    !base.ok ? base : reviveTargets.length ? OK : fail('battle.error.no_targets'),
    reviveTargets,
  );
  // One Interact button: the hard light's pylon when the soldier stands by it, else the objective.
  const light = hardLightPoi(state);
  const objectivePoi = light && isAtPoi(light, unit.pos) ? light : (interactPoi(state) ?? light);
  if (objectivePoi) {
    const check = canPerform(state, { type: 'interact', unitId, poiId: objectivePoi.id });
    add('interact', 1, check, check.ok ? [objectivePoi.id] : []);
  }
  const zone = evacZone(state);
  if (zone) {
    const check = canPerform(state, { type: 'evac', unitId });
    add('evac', 1, check, check.ok ? [zone.id] : []);
  }
  return opts;
}

// ---------------------------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------------------------

interface Ctx {
  state: BattleState;
  rng: Rng;
  events: BattleEvent[];
}

function emit(ctx: Ctx, e: BattleEvent): void {
  ctx.events.push(e);
}

export function applyAction(state: BattleState, action: Action): ActionResult {
  const check = canPerform(state, action);
  if (!check.ok) return { ok: false, state, events: [], error: check.error };
  const next = structuredClone(state);
  const rng = new Rng(0);
  rng.setState(next.rngState);
  const ctx: Ctx = { state: next, rng, events: [] };
  next.actionLog.push({ turn: next.turn, action: structuredClone(action) });
  perform(ctx, action);
  refreshKnowledge(next);
  next.rngState = rng.getState();
  return { ok: true, state: next, events: ctx.events, error: null };
}

function perform(ctx: Ctx, action: Action): void {
  const { state } = ctx;
  if (action.type === 'endTurn') {
    runEndTurn(ctx);
    return;
  }
  const unit = getUnit(state, action.unitId) as BattleUnit;
  switch (action.type) {
    case 'move':
    case 'dash': {
      const dash = action.type === 'dash';
      const path = findPath(state, unit.id, action.to, dash ? 2 : 1) as Pos[];
      unit.ap -= dash ? 2 : 1;
      delete unit.steady;
      performMove(ctx, unit, path, dash);
      // Run and Gun: the Dash leaves one shot.
      if (dash && unit.runGun && unit.status === 'active') {
        delete unit.runGun;
        unit.ap = 1;
        unit.dashShot = true;
      }
      break;
    }
    case 'shoot': {
      const target = getUnit(state, action.targetId) as BattleUnit;
      resolveShot(ctx, unit, target, false);
      unit.ap = unit.refundAp ?? 0;
      delete unit.refundAp;
      delete unit.dashShot;
      break;
    }
    case 'overwatch':
      unit.overwatch = true;
      unit.ap = 0;
      emit(ctx, { type: 'overwatch_set', unitId: unit.id });
      break;
    case 'hunker':
      unit.hunkered = true;
      unit.ap = 0;
      emit(ctx, { type: 'hunkered', unitId: unit.id });
      break;
    case 'reload':
      unit.ammo = unit.maxAmmo;
      unit.ap -= 1;
      emit(ctx, { type: 'reloaded', unitId: unit.id });
      break;
    case 'useItem': {
      const target = getUnit(state, action.targetId) as BattleUnit;
      unit.ap -= 1;
      unit.medkits -= 1;
      if (target.status === 'downed') {
        standUp(ctx, unit, target, STABILIZE_HP);
      } else {
        const heal = hasAbility(unit, 'field_surgeon')
          ? SURGEON_HEAL
          : MEDKIT_HEAL + (hasAbility(unit, 'field_triage') ? TRIAGE_HEAL : 0);
        const amount = Math.min(heal, target.maxHp - target.hp);
        target.hp += amount;
        emit(ctx, { type: 'healed', unitId: unit.id, targetId: target.id, amount });
      }
      break;
    }
    case 'revive': {
      const target = getUnit(state, action.targetId) as BattleUnit;
      unit.ap -= 1;
      standUp(ctx, unit, target, reviveHp(unit, target));
      break;
    }
    case 'evac': {
      const zone = evacZone(state) as BattlePoi;
      unit.status = 'evacuated';
      unit.ap = 0;
      unit.overwatch = false;
      unit.hunkered = false;
      emit(ctx, { type: 'evacuated', unitId: unit.id, poiId: zone.id });
      // The last soldier out takes the survivors standing in or beside the zone with the squad.
      if (activeRoster(state).length === 0) ctx.events.push(...extractSurvivors(state));
      break;
    }
    case 'ability':
      performAbility(state, unit, action, abilityHooks(ctx));
      break;
    case 'interact': {
      interact(ctx, unit, action.poiId);
      break;
    }
  }
  checkOutcome(ctx);
}

function abilityHooks(ctx: Ctx): AbilityHooks {
  return {
    emit: (e) => emit(ctx, e),
    shoot: (attacker, target, opts) => resolveShot(ctx, attacker, target, false, opts),
    move: (unit, to) => {
      const path = findPath(ctx.state, unit.id, to, 1) as Pos[];
      delete unit.steady;
      performMove(ctx, unit, path, false, false, true);
    },
    standUp: (healer, target, hp) => standUp(ctx, healer, target, hp),
    newId: (prefix) => {
      let n = 1;
      while (getUnit(ctx.state, `${prefix}${n}`)) n++;
      return `${prefix}${n}`;
    },
  };
}

/**
 * Interact: a plain objective takes 1 AP. A node or console (Capture node) is hacked by an Engineer, who works on it for
 * `hackTurns` turns in a row (2; 1 with Node Hacking) and ends the turn doing so; a hit, a move or a fall interrupts it.
 */
function interact(ctx: Ctx, unit: BattleUnit, poiId: string): void {
  const { state } = ctx;
  emit(ctx, { type: 'interacted', unitId: unit.id, poiId });
  if (state.hardLight && poiId === state.hardLight.poiId) {
    unit.ap -= 1;
    breakHardLight(state);
    return;
  }
  if (!needsHack(state)) {
    unit.ap -= 1;
    state.objectiveDone = true;
    emit(ctx, { type: 'objective_complete', poiId });
    wakeAtObjective(ctx);
    return;
  }
  const h = state.hack;
  const goes = h && h.unitId === unit.id && h.poiId === poiId && h.turn === state.turn - 1;
  const left = (goes ? h.left : (state.mission?.hackTurns ?? HACK_TURNS)) - 1;
  if (left <= 0) {
    delete state.hack;
    unit.ap -= 1;
    state.objectiveDone = true;
    emit(ctx, { type: 'objective_complete', poiId });
    wakeAtObjective(ctx);
    return;
  }
  state.hack = { poiId, unitId: unit.id, left, turn: state.turn };
  unit.ap = 0;
}

/** The pylon that still feeds a hard light, if any (M4k). */
function hardLightPoi(state: BattleState): BattlePoi | undefined {
  const h = state.hardLight;
  return h && !h.broken ? state.pois?.find((p) => p.id === h.poiId) : undefined;
}

/** The pylon is down: the shields it fed go out. */
function breakHardLight(state: BattleState): void {
  const h = state.hardLight!;
  h.broken = true;
  for (const u of state.units) {
    if (u.team !== 'enemy') continue;
    const fed = Math.min(h.shield, u.maxShield);
    u.maxShield -= fed;
    u.shield = Math.min(u.shield, u.maxShield);
  }
}

/** A mission whose objective is a beacon (the black box) wakes every dormant pod when it is done. */
function wakeAtObjective(ctx: Ctx): void {
  const o = objectiveOf(ctx.state);
  if (o.kind !== 'interact' || !o.wakesPods) return;
  activatePods(
    ctx,
    ctx.state.pods.filter((p) => !p.active).map((p) => p.id),
    'noise',
  );
}

/** A hit, a move or a fall breaks the hack in progress. */
function interruptHack(state: BattleState, unitId: string): void {
  if (state.hack?.unitId === unitId) delete state.hack;
}

/** The soldier's active abilities with whether each can be used now (the HUD's ability bar). */
export function availableAbilities(state: BattleState, unitId: string): AbilityOption[] {
  return getAbilityOptions(state, unitId, (unit, ap) => actorCheck(state, unit.id, ap));
}

function standUp(ctx: Ctx, healer: BattleUnit, target: BattleUnit, hp: number): void {
  target.status = 'active';
  target.hp = hp;
  target.bleedTurns = null;
  target.ap = 0;
  emit(ctx, { type: 'revived', unitId: healer.id, targetId: target.id, hp });
}

/** Which sleeping or patrolling pods see (or are seen by) a soldier standing on `pos`? */
function podsSightedFrom(state: BattleState, pos: Pos): string[] {
  return state.pods
    .filter(
      (pod) =>
        !pod.active &&
        pod.unitIds.some((id) => {
          const u = getUnit(state, id) as BattleUnit;
          return (
            u.status !== 'dead' &&
            (canSeeFrom(state, pos, u.pos) || canSeeFrom(state, u.pos, pos, ENEMY_VISION_RANGE))
          );
        }),
    )
    .map((p) => p.id);
}

/** Pods that did not wake yet with a unit within the noise radius of `pos`. */
function podsHearing(state: BattleState, pos: Pos): string[] {
  const r2 = POD_NOISE_RADIUS * POD_NOISE_RADIUS;
  return state.pods
    .filter(
      (pod) =>
        !pod.active &&
        pod.unitIds.some((id) => {
          const u = getUnit(state, id) as BattleUnit;
          return u.status !== 'dead' && distSq(u.pos, pos) <= r2;
        }),
    )
    .map((p) => p.id);
}

/**
 * Wake pods (once): they are revealed, the UI gets a pod_activated event, and every member takes a
 * free scamper to the best nearby cover instead of shooting. Woken during the enemy phase, members
 * have spent their action doing so.
 */
function activatePods(ctx: Ctx, podIds: readonly string[], cause: PodWakeCause): void {
  const { state } = ctx;
  for (const pod of state.pods) {
    if (pod.active || !podIds.includes(pod.id)) continue;
    pod.active = true;
    pod.revealed = true;
    emit(ctx, {
      type: 'pod_activated',
      podId: pod.id,
      unitIds: pod.unitIds.filter((id) => (getUnit(state, id) as BattleUnit).status !== 'dead'),
      cause,
    });
    for (const id of pod.unitIds) {
      const u = getUnit(state, id) as BattleUnit;
      if (u.status === 'dead' || isPlough(u)) continue; // the Plough does not scatter for cover
      const soldiers = activeSoldiers(state);
      const to = pickScamperTile(state, u, soldiers);
      if (to) {
        const path = findPath(state, u.id, to, 1);
        if (path) performMove(ctx, u, path, false, true);
      }
      if (state.phase === 'enemy') u.ap = 0;
    }
  }
}

/** A soldier fired: every pod within earshot wakes. */
function makeNoise(ctx: Ctx, from: Pos): void {
  const heard = podsHearing(ctx.state, from);
  if (heard.length > 0) activatePods(ctx, heard, 'noise');
}

/** Walk a unit along a path, triggering overwatch (enemy movers), pod reveals (soldiers) and hazards. */
function performMove(
  ctx: Ctx,
  unit: BattleUnit,
  path: Pos[],
  dash: boolean,
  scamper = false,
  quiet = false,
): void {
  const { state } = ctx;
  if (unit.team === 'player') interruptHack(state, unit.id);
  let from: Pos = { ...unit.pos };
  let segment: Pos[] = [];
  const flush = () => {
    if (segment.length === 0) return;
    emit(ctx, {
      type: 'moved',
      unitId: unit.id,
      from,
      path: segment,
      dash,
      ...(scamper ? { scamper: true } : {}),
    });
    from = { ...unit.pos };
    segment = [];
  };
  const ownPod = unit.team === 'enemy' ? state.pods.find((p) => p.id === unit.podId) : undefined;
  const wasSleeping = !!ownPod && !ownPod.active;
  let revealed: string[] = [];
  for (const step of path) {
    unit.pos = { ...step };
    segment.push({ ...step });
    if (unit.team === 'player') {
      markExploredFrom(state, unit.pos);
      // The squad halts the moment it spots (or is spotted by) a sleeping pod.
      revealed = podsSightedFrom(state, unit.pos);
      if (revealed.length > 0) break;
      continue;
    }
    if (quiet) continue;
    for (const s of state.units) {
      if (unit.status === 'dead') break;
      if (s.team !== 'player' || s.status !== 'active' || !s.overwatch || s.panicked) continue;
      if (s.ammo !== null && s.ammo <= 0) continue;
      if (!canSeeFrom(state, s.pos, unit.pos) || isConcealed(state, unit)) continue;
      if (s.killZone && s.kzHit?.includes(unit.id)) continue;
      flush();
      emit(ctx, { type: 'overwatch_triggered', unitId: s.id, targetId: unit.id });
      if (s.killZone) {
        // Kill Zone: up to 3 movers, one shot each.
        s.kzHit = [...(s.kzHit ?? []), unit.id];
        s.kzLeft = (s.kzLeft ?? 1) - 1;
        if (s.kzLeft <= 0) s.overwatch = false;
      } else s.overwatch = false;
      resolveShot(ctx, s, unit, true);
    }
    // A sleeping pod shot at mid-patrol woke up and scampered: its walk is over.
    if (unit.status === 'dead' || (wasSleeping && ownPod?.active)) break;
  }
  flush();
  if (unit.status !== 'dead') {
    if (unit.team === 'player' && revealed.length > 0) activatePods(ctx, revealed, 'sight');
    if (tileAt(state.grid, unit.pos) === 'hazard')
      applyDirectDamage(ctx, unit, HAZARD_DAMAGE, 'hazard');
  }
}

function resolveShot(
  ctx: Ctx,
  attacker: BattleUnit,
  target: BattleUnit,
  overwatch: boolean,
  opts: { sureHit?: boolean; sureCrit?: boolean } = {},
): void {
  const { state, rng } = ctx;
  const preview = computeShot(
    state,
    attacker,
    target,
    attacker.pos,
    overwatch && !attacker.killZone,
  );
  const roll = rng.int(1, 100);
  // One d100 roll: at or under the hit chance hits, a miss by GRAZE_BAND or less grazes.
  let result: ShotResult = opts.sureHit
    ? 'hit'
    : roll <= preview.hit
      ? 'hit'
      : roll <= preview.hit + preview.graze
        ? 'graze'
        : 'miss';
  if (attacker.ammo !== null) attacker.ammo = Math.max(0, attacker.ammo - 1);
  const deadeye = attacker.deadeye === true;
  delete attacker.deadeye;
  delete attacker.steady;
  attacker.grit = false;

  let damage = 0;
  let shieldDamage = 0;
  let healthDamage = 0;
  let armorStripped = 0;
  let shieldBroke = false;
  if (result === 'hit' && (rng.int(1, 100) <= preview.crit || opts.sureCrit)) result = 'crit';
  if (result !== 'miss') {
    let dmgRoll = rng.int(attacker.weapon.damage[0], attacker.weapon.damage[1]);
    if (deadeye) dmgRoll = roundHalfUp(dmgRoll * DEADEYE_DAMAGE_MULT);
    dmgRoll *= backMultiplier(state, target, attacker.pos);
    // Kel-Vas's overshield takes kinetic fire at half strength like any shield (energy 2x, explosives 1x).
    const res = calculateDamage({
      roll: dmgRoll,
      crit: result === 'crit',
      graze: result === 'graze',
      type: attacker.weapon.type,
      armor: effectiveArmor(state, attacker, target),
      shield: target.shield,
    });
    shieldDamage = res.shieldDamage;
    healthDamage = res.healthDamage;
    armorStripped = res.armorStripped;
    damage = shieldDamage + healthDamage;
    shieldBroke = res.shieldBroken && target.shield > 0;
    target.shield -= shieldDamage;
    target.hp -= healthDamage;
    target.armor -= armorStripped;
    target.hitThisRound = true;
    // Shredder: each hit strips 1 armor for the rest of the battle.
    if (hasAbility(attacker, 'shredder') && target.armor > 0) {
      target.armor = Math.max(0, target.armor - SHREDDER_STRIP);
    }
    interruptHack(state, target.id);
  }
  const landed = result === 'hit' || result === 'crit';
  emit(ctx, {
    type: 'shot',
    attackerId: attacker.id,
    targetId: target.id,
    hitChance: preview.hit,
    critChance: preview.crit,
    grazeChance: preview.graze,
    roll,
    result,
    hit: landed,
    crit: result === 'crit',
    graze: result === 'graze',
    damage,
    shieldDamage,
    healthDamage,
    armorStripped,
    overwatch,
    ammoLeft: attacker.ammo,
  });
  // A graze counts as a miss for Grit.
  if (!landed && preview.hit >= GRIT_THRESHOLD) {
    attacker.grit = true;
    emit(ctx, { type: 'grit_gained', unitId: attacker.id });
  }
  if (attacker.weapon.type === 'explosive') {
    const sources = getCoverAgainst(state.grid, target.pos, attacker.pos).sources;
    for (const p of sources) {
      const was = (state.grid.tiles[p.y] as TileType[])[p.x] as TileType;
      (state.ruins ??= []).push({ pos: { ...p }, tile: was });
      (state.grid.tiles[p.y] as TileType[])[p.x] = 'open';
    }
    if (sources.length > 0) emit(ctx, { type: 'cover_destroyed', tiles: sources });
  }
  if (attacker.defId === 'walker' && result !== 'miss') splash(ctx, attacker, target);
  if (shieldBroke) {
    target.shieldBroken = SHIELD_BROKEN_TURNS;
    emit(ctx, { type: 'shield_broken', unitId: target.id });
  }
  if (
    target.defId === 'walker' &&
    !target.legsDown &&
    target.hp <= target.maxHp * BREAKER_LEGS_AT &&
    target.hp > 0
  ) {
    target.legsDown = true;
    emit(ctx, { type: 'legs_destroyed', unitId: target.id });
  }
  if (result !== 'miss' && target.hp <= 0) {
    loseUnit(ctx, target, 'damage');
    // Breacher (with the SG-4) and Reaper: a kill on your own turn gives 1 AP back, once a turn.
    if (
      state.phase === 'player' &&
      attacker.team === 'player' &&
      target.team === 'enemy' &&
      !attacker.refunded &&
      (hasAbility(attacker, 'reaper_rush') ||
        (hasAbility(attacker, 'breacher_drill') && attacker.weapon.id === 'sg4'))
    ) {
      attacker.refunded = true;
      attacker.refundAp = 1;
    }
  } else if (target.boss && target.status !== 'dead') bossPhase(ctx, target);
  if (attacker.team === 'player') makeNoise(ctx, attacker.pos);
}

/** The Breaker's mortar: soldiers next to the target take splash damage that ignores armor. */
function splash(ctx: Ctx, attacker: BattleUnit, target: BattleUnit): void {
  const hit = ctx.state.units.filter(
    (u) =>
      u.team === 'player' &&
      u.status === 'active' &&
      u.id !== target.id &&
      !isTurret(u) &&
      chebyshev(u.pos, target.pos) <= 1,
  );
  if (hit.length === 0) return;
  emit(ctx, { type: 'splash', unitId: attacker.id, targetIds: hit.map((u) => u.id) });
  for (const u of hit) applyDirectDamage(ctx, u, BREAKER_SPLASH, 'burst');
}

/**
 * The Plough's turn (M4g): it takes a soldier, rips the cover out of the 3 by 3 area round them, drops its mortar on
 * it (armor counts), then walks on toward the squad.
 */
function ploughTurn(ctx: Ctx, core: BattleUnit): void {
  const { state, rng } = ctx;
  const mark = pickMark(state, core);
  if (mark) {
    const at = { ...mark.pos };
    const erased = plough(state, at);
    if (erased.length > 0) emit(ctx, { type: 'cover_destroyed', tiles: erased });
    const hit = caughtIn(state, at);
    emit(ctx, { type: 'splash', unitId: core.id, targetIds: hit.map((u) => u.id) });
    for (const u of hit) {
      const res = calculateDamage({
        roll: rng.int(core.weapon.damage[0], core.weapon.damage[1]),
        crit: false,
        graze: false,
        // Armor takes its share and is left whole: a mortar that stripped it every turn would leave no way to stand.
        type: 'kinetic',
        armor: u.armor,
        shield: u.shield,
      });
      u.shield -= res.shieldDamage;
      applyDirectDamage(ctx, u, res.healthDamage, 'burst');
    }
  }
  const walked = stride(state, core);
  if (walked.erased.length > 0) emit(ctx, { type: 'cover_destroyed', tiles: walked.erased });
  for (const m of walked.moves) {
    emit(ctx, { type: 'moved', unitId: m.unit.id, from: m.from, path: [m.to], dash: false });
  }
}

/** Skiff and Castellan: call Motes from the nearest free tiles, on schedule, a few times. */
function callMotes(ctx: Ctx, unit: BattleUnit): void {
  const cfg = CALLERS[unit.defId];
  const { state } = ctx;
  if (!cfg || (unit.calls ?? 0) >= cfg.waves || state.turn % cfg.every !== 0) return;
  const taken = (p: Pos) => state.units.some((u) => isOnBoard(u) && samePos(u.pos, p));
  const near: Pos[] = [];
  for (let radius = 1; radius <= 4 && near.length < cfg.count; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const p = { x: unit.pos.x + dx, y: unit.pos.y + dy };
        if (near.length < cfg.count && isWalkable(state.grid, p) && !taken(p)) near.push(p);
      }
    }
  }
  if (near.length === 0) return;
  unit.calls = (unit.calls ?? 0) + 1;
  const pod: Pod = {
    id: `call_${unit.id}_${unit.calls}`,
    active: true,
    unitIds: [],
    leaderId: null,
    revealed: true,
  };
  let n = state.units.filter((u) => u.team === 'enemy').length + 1;
  for (const pos of near) {
    while (getUnit(state, `e${n}`)) n++;
    const id = `e${n}`;
    state.units.push(createEnemy(id, 'mote', pos, pod.id));
    pod.unitIds.push(id);
  }
  state.pods.push(pod);
  emit(ctx, { type: 'enemy_called', unitId: unit.id, unitIds: [...pod.unitIds] });
}

/** At half health Kel-Vas cloaks and calls `KEL_VAS_MOTES` Motes from the nearest free tiles. Once. */
function bossPhase(ctx: Ctx, boss: BattleUnit): void {
  const { state } = ctx;
  if ((boss.phase ?? 1) >= 2 || boss.hp > boss.maxHp / 2) return;
  boss.phase = 2;
  boss.cloaked = true;
  const taken = (p: Pos) =>
    state.units.some((u) => isOnBoard(u) && u.pos.x === p.x && u.pos.y === p.y);
  const count = state.bossMotes ?? KEL_VAS_MOTES;
  const near: Pos[] = [];
  for (let radius = 1; radius <= 6 && near.length < count; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const p = { x: boss.pos.x + dx, y: boss.pos.y + dy };
        if (near.length < count && isWalkable(state.grid, p) && !taken(p)) near.push(p);
      }
    }
  }
  const pod: Pod = {
    id: 'kel_vas_motes',
    active: true,
    unitIds: [],
    leaderId: null,
    revealed: true,
  };
  let n = state.units.filter((u) => u.team === 'enemy').length + 1;
  for (const pos of near) {
    while (getUnit(state, `e${n}`)) n++;
    const id = `e${n}`;
    state.units.push(createEnemy(id, 'mote', pos, pod.id));
    pod.unitIds.push(id);
  }
  if (pod.unitIds.length > 0) state.pods.push(pod);
  emit(ctx, { type: 'boss_phase', unitId: boss.id, phase: 2, unitIds: [...pod.unitIds] });
}

/** Damage that ignores shields and armor (hazards, mote bursts). */
function applyDirectDamage(
  ctx: Ctx,
  unit: BattleUnit,
  amount: number,
  cause: 'hazard' | 'burst',
): void {
  if (unit.status !== 'active') return;
  unit.hp -= amount;
  unit.hitThisRound = true;
  interruptHack(ctx.state, unit.id);
  if (cause === 'hazard') emit(ctx, { type: 'hazard_damage', unitId: unit.id, amount });
  if (unit.hp <= 0) loseUnit(ctx, unit, cause);
}

/** A unit reached 0 HP: soldiers go down (bleeding out), enemies die. */
function loseUnit(
  ctx: Ctx,
  unit: BattleUnit,
  cause: 'damage' | 'hazard' | 'burst' | 'bleed_out',
): void {
  unit.hp = 0;
  interruptHack(ctx.state, unit.id);
  unit.overwatch = false;
  unit.hunkered = false;
  unit.ap = 0;
  if (unit.team === 'player' && cause !== 'bleed_out' && !isTurret(unit)) {
    unit.status = 'downed';
    const care = ctx.state.units.some(
      (m) =>
        m.team === 'player' &&
        m.status === 'active' &&
        m.id !== unit.id &&
        hasAbility(m, 'field_care') &&
        chebyshev(m.pos, unit.pos) <= FIELD_CARE_RANGE,
    );
    unit.bleedTurns = BLEED_OUT_TURNS + (care ? FIELD_CARE_TURNS : 0);
    emit(ctx, { type: 'unit_downed', unitId: unit.id });
    panicCheck(ctx, unit);
    return;
  }
  unit.status = 'dead';
  unit.bleedTurns = null;
  emit(ctx, { type: 'unit_died', unitId: unit.id, cause });
  if (unit.team === 'player') {
    if (!isTurret(unit)) panicCheck(ctx, unit);
    return;
  }
  const pod = ctx.state.pods.find((p) => p.id === unit.podId);
  if (unit.defId === 'mote') {
    const adjacent = ctx.state.units.filter(
      (u) => u.status === 'active' && u.id !== unit.id && chebyshev(u.pos, unit.pos) <= 1,
    );
    if (adjacent.length > 0) {
      emit(ctx, { type: 'burst', unitId: unit.id, targetIds: adjacent.map((u) => u.id) });
      for (const u of adjacent) applyDirectDamage(ctx, u, MOTE_BURST_DAMAGE, 'burst');
    }
  }
  // The Plough's core down takes the whole machine with it (M4g).
  if (unit.defId === PLOUGH_CORE) {
    for (const u of ctx.state.units) {
      if (u.defId === PLOUGH_LEG && u.status !== 'dead') loseUnit(ctx, u, cause);
    }
  }
  if (unit.defId === 'colossus') {
    for (const u of ctx.state.units) {
      if (u.team === 'enemy' && u.defId === 'colossus' && u.status === 'active' && !u.enraged) {
        u.enraged = true;
        emit(ctx, { type: 'enraged', unitId: u.id });
      }
    }
  }
  if (pod && pod.leaderId === unit.id) {
    for (const id of pod.unitIds) {
      const u = getUnit(ctx.state, id) as BattleUnit;
      if (u.defId === 'skitter' && u.status !== 'dead' && !u.fleeing) {
        u.fleeing = true;
        emit(ctx, { type: 'enemy_fleeing', unitId: u.id });
      }
    }
  }
}

/** Soldiers within PANIC_RADIUS of a fallen ally roll Will; failure means panic. */
function panicCheck(ctx: Ctx, fallen: BattleUnit): void {
  for (const s of ctx.state.units) {
    if (s.team !== 'player' || s.status !== 'active' || s.id === fallen.id || s.panicked) continue;
    if (distSq(s.pos, fallen.pos) > PANIC_RADIUS * PANIC_RADIUS) continue;
    const success = ctx.rng.int(1, 100) <= s.will;
    emit(ctx, { type: 'will_check', unitId: s.id, success });
    if (!success) {
      s.panicked = true;
      s.overwatch = false;
      s.ap = 0;
      emit(ctx, { type: 'panicked', unitId: s.id });
    }
  }
}

/**
 * The battle ends on the objective (eliminate: every enemy dead) or when no active soldier is left on
 * the map. Then: victory if the objective is done and someone got out, "aborted" (a defeat in which the
 * evacuated soldiers survive) if someone got out without it, defeat if nobody did.
 */
function checkOutcome(ctx: Ctx): void {
  const { state } = ctx;
  if (state.outcome !== 'ongoing') return;
  let outcome: EndedOutcome | null = null;
  if (missionVictory(state)) outcome = 'victory';
  else if (activeRoster(state).length === 0) {
    const out = state.units.some((u) => u.team === 'player' && u.status === 'evacuated');
    outcome = !out ? 'defeat' : state.objectiveDone ? 'victory' : 'aborted';
  }
  // A drop's victory: the survivors following the squad leave with it (there is no evac zone to walk them into).
  if (outcome === 'victory' && !evacZone(state)) {
    for (const s of state.survivors ?? []) {
      if (s.status !== 'following') continue;
      s.status = 'out';
      emit(ctx, { type: 'survivor_out', survivorId: s.id });
    }
  }
  if (outcome) endBattle(ctx, outcome);
}

function endBattle(ctx: Ctx, outcome: EndedOutcome): void {
  ctx.state.outcome = outcome;
  ctx.state.phase = 'ended';
  emit(ctx, { type: 'battle_ended', outcome });
}

// ---------------------------------------------------------------------------------------------
// Phases
// ---------------------------------------------------------------------------------------------

function runEndTurn(ctx: Ctx): void {
  const { state } = ctx;

  // Bleed-out ticks.
  for (const u of state.units) {
    if (u.team !== 'player' || u.status !== 'downed' || u.bleedTurns === null) continue;
    u.bleedTurns -= 1;
    emit(ctx, { type: 'bleed_tick', unitId: u.id, remaining: u.bleedTurns });
    if (u.bleedTurns <= 0) loseUnit(ctx, u, 'bleed_out');
  }
  checkOutcome(ctx);
  if (state.outcome !== 'ongoing') return;

  // Enemy phase.
  state.phase = 'enemy';
  emit(ctx, { type: 'turn_started', turn: state.turn, phase: 'enemy' });
  for (const u of state.units) {
    if (u.team === 'enemy') u.ap = AP_PER_TURN + (u.enraged ? BULWARK_ENRAGED_AP : 0);
  }
  runPatrols(ctx);
  checkOutcome(ctx);
  if (state.outcome !== 'ongoing') return;
  for (const enemy of state.units.filter((u) => u.team === 'enemy')) {
    if (enemy.status === 'dead') continue;
    const pod = state.pods.find((p) => p.id === enemy.podId);
    if (!pod || !pod.active) continue;
    runEnemyTurn(ctx, enemy);
    checkOutcome(ctx);
    if (state.outcome !== 'ongoing') return;
  }

  // Environment phase.
  state.phase = 'environment';
  emit(ctx, { type: 'turn_started', turn: state.turn, phase: 'environment' });
  for (const u of state.units) {
    if (u.status === 'active' && tileAt(state.grid, u.pos) === 'hazard') {
      applyDirectDamage(ctx, u, HAZARD_DAMAGE, 'hazard');
    }
  }
  for (const u of state.units) {
    if (u.status === 'dead' || u.maxShield === 0) continue;
    if (u.shieldBroken > 0) u.shieldBroken -= 1;
    else if (!u.hitThisRound && u.shield < u.maxShield) {
      const amount = Math.min(SHIELD_RECHARGE, u.maxShield - u.shield);
      u.shield += amount;
      emit(ctx, { type: 'shield_recharged', unitId: u.id, amount });
    }
  }
  for (const u of state.units) u.hitThisRound = false;
  if (state.domes) {
    for (const d of state.domes) d.turns -= 1;
    state.domes = state.domes.filter((d) => d.turns > 0);
    if (state.domes.length === 0) delete state.domes;
  }
  ctx.events.push(...stepSurvivors(state));
  dropReinforcements(ctx);
  dropWave(ctx);
  checkOutcome(ctx);
  if (state.outcome !== 'ongoing') return;

  // A timed mission is lost when the clock runs out.
  const limit = state.mission?.turnLimit;
  if (limit !== undefined && state.turn >= limit) {
    endBattle(ctx, 'defeat');
    return;
  }

  state.turn += 1;
  startPlayerPhase(ctx);
}

/** A call's second wave (M4k): once, on its turn, at the far edge. */
function dropWave(ctx: Ctx): void {
  const { state } = ctx;
  const w = state.wave;
  if (!w || w.done || state.turn < w.turn) return;
  const taken = (p: Pos) =>
    state.units.some((u) => isOnBoard(u) && u.pos.x === p.x && u.pos.y === p.y);
  const free = w.spawns.filter((p) => !taken(p));
  const pod: Pod = { id: 'wave', active: true, unitIds: [], leaderId: null, revealed: true };
  let n = state.units.filter((u) => u.team === 'enemy').length + 1;
  w.units.slice(0, free.length).forEach((defId, i) => {
    while (getUnit(state, `e${n}`)) n++;
    const id = `e${n}`;
    state.units.push(createEnemy(id, defId, free[i] as Pos, pod.id));
    pod.unitIds.push(id);
  });
  if (pod.unitIds.length === 0) return;
  w.done = true;
  state.pods.push(pod);
  emit(ctx, {
    type: 'pod_activated',
    podId: pod.id,
    unitIds: [...pod.unitIds],
    cause: 'reinforce',
  });
}

/** Environment phase: on schedule, a wave drops at the far edge and goes straight for the squad. */
function dropReinforcements(ctx: Ctx): void {
  const { state } = ctx;
  const r = state.reinforce;
  if (!r || r.waves >= r.def.maxWaves || state.turn < r.def.firstTurn) return;
  if ((state.turn - r.def.firstTurn) % r.def.every !== 0) return;
  const taken = (p: Pos) =>
    state.units.some((u) => isOnBoard(u) && u.pos.x === p.x && u.pos.y === p.y);
  const free = r.def.spawns.filter((p) => !taken(p) && tileAt(state.grid, p) !== null);
  const wave = r.waves + 1;
  const pod: Pod = {
    id: `reinforce_${wave}`,
    active: true,
    unitIds: [],
    leaderId: null,
    revealed: true,
  };
  let n = state.units.filter((u) => u.team === 'enemy').length + 1;
  for (const pos of free.slice(0, r.def.count)) {
    while (getUnit(state, `e${n}`)) n++;
    const id = `e${n}`;
    state.units.push(createEnemy(id, r.def.defId, pos, pod.id));
    pod.unitIds.push(id);
  }
  if (pod.unitIds.length === 0) return;
  r.waves = wave;
  state.pods.push(pod);
  emit(ctx, {
    type: 'pod_activated',
    podId: pod.id,
    unitIds: [...pod.unitIds],
    cause: 'reinforce',
  });
}

function startPlayerPhase(ctx: Ctx): void {
  const { state } = ctx;
  state.phase = 'player';
  emit(ctx, { type: 'turn_started', turn: state.turn, phase: 'player' });
  for (const u of state.units) {
    if (u.team !== 'player' || !isOnBoard(u)) continue;
    u.ap = u.status === 'active' && !isTurret(u) ? AP_PER_TURN : 0;
    u.hunkered = false;
    u.overwatch = isTurret(u) && u.status === 'active'; // a turret is always on Overwatch
  }
  for (const u of state.units) {
    delete u.temp;
    delete u.killZone;
    delete u.kzLeft;
    delete u.kzHit;
    delete u.steady;
    delete u.deadeye;
    delete u.runGun;
    delete u.dashShot;
    delete u.refunded;
    delete u.refundAp;
    if (u.cd) {
      for (const k of Object.keys(u.cd)) {
        const left = (u.cd[k] as number) - 1;
        if (left > 0) u.cd[k] = left;
        else delete u.cd[k];
      }
    }
    if (u.team === 'enemy') {
      delete u.suppressed;
      delete u.revealed;
    }
  }
  for (const u of state.units) {
    if (u.team !== 'player' || u.status !== 'active') continue;
    const m = auraBonus(state, u).mobility;
    if (m !== 0) u.temp = { ...u.temp, mobility: m };
  }
  // Panicked soldiers act on their own: run from the enemy and hunker down. Then the panic ends.
  for (const u of state.units) {
    if (u.team !== 'player' || u.status !== 'active' || !u.panicked) continue;
    emit(ctx, { type: 'panic_acted', unitId: u.id });
    const flee = pickFleeTile(state, u, livingEnemies(state), 2);
    if (flee) {
      const path = findPath(state, u.id, flee.to, 2) as Pos[];
      performMove(ctx, u, path, flee.dash);
    }
    if (u.status === 'active') u.hunkered = true;
    u.panicked = false;
    u.ap = 0;
  }
  checkOutcome(ctx);
}

/**
 * Unaware patrol pods walk their loop: the leader heads for the next waypoint, the rest close in on
 * the leader. A pod that ends up seeing a soldier wakes (and scampers, which spends its action).
 * No randomness: the same state always patrols the same way.
 */
function runPatrols(ctx: Ctx): void {
  const { state } = ctx;
  for (const pod of state.pods) {
    if (pod.active || !pod.patrol) continue;
    const members = pod.unitIds
      .map((id) => getUnit(state, id) as BattleUnit)
      .filter((u) => u.status !== 'dead');
    if (members.length === 0) continue;
    const leader = members.find((u) => u.id === pod.leaderId) ?? (members[0] as BattleUnit);
    const { waypoints } = pod.patrol;
    if (samePos(leader.pos, waypoints[pod.patrol.next] as Pos))
      pod.patrol.next = (pod.patrol.next + 1) % waypoints.length;
    walkToward(ctx, leader, waypoints[pod.patrol.next] as Pos);
    if (pod.active) continue;
    if (samePos(leader.pos, waypoints[pod.patrol.next] as Pos))
      pod.patrol.next = (pod.patrol.next + 1) % waypoints.length;
    for (const m of members) {
      if (m.id === leader.id || m.status === 'dead') continue;
      walkToward(ctx, m, leader.pos);
      if (pod.active) break;
    }
    if (pod.active) continue;
    const seen = state.units.some(
      (s) =>
        s.team === 'player' &&
        s.status === 'active' &&
        members.some(
          (m) => m.status !== 'dead' && canSeeFrom(state, m.pos, s.pos, ENEMY_VISION_RANGE),
        ),
    );
    if (seen) activatePods(ctx, [pod.id], 'seen');
  }
}

/** One walking move (1 AP) that gets `unit` closest to `goal` by path distance; stays put if nothing helps. */
function walkToward(ctx: Ctx, unit: BattleUnit, goal: Pos): void {
  const { state } = ctx;
  const field = distanceField(state, goal);
  const at = (p: Pos) => (field[p.y] as number[])[p.x] as number;
  let best: Pos | null = null;
  let bestD = at(unit.pos);
  for (const t of getReachableTiles(state, unit.id, 1)) {
    const d = at(t);
    if (d < bestD) {
      bestD = d;
      best = { x: t.x, y: t.y };
    }
  }
  if (!best) return;
  const path = findPath(state, unit.id, best, 1);
  if (path) performMove(ctx, unit, path, false);
}

function runEnemyTurn(ctx: Ctx, unit: BattleUnit): void {
  const { state } = ctx;
  if (isPlough(unit)) {
    if (unit.defId === PLOUGH_CORE) ploughTurn(ctx, unit);
    unit.ap = 0;
    return;
  }
  callMotes(ctx, unit);
  // Each loop spends AP or holds, so it always terminates.
  while (unit.status !== 'dead' && unit.ap > 0 && state.outcome === 'ongoing') {
    const d = decideEnemy(state, unit);
    if (d.kind === 'hold') break;
    if (d.kind === 'move') {
      const cost = d.dash ? 2 : 1;
      const path = findPath(state, unit.id, d.to, cost);
      if (!path) break;
      unit.ap -= cost;
      performMove(ctx, unit, path, d.dash);
      continue;
    }
    const target = getUnit(state, d.targetId) as BattleUnit;
    resolveShot(ctx, unit, target, false);
    unit.ap = 0;
  }
  unit.ap = 0;
}
