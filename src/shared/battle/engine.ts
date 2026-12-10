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
  GRIT_THRESHOLD,
  HAZARD_DAMAGE,
  MEDKIT_HEAL,
  MEDKIT_RANGE,
  MOTE_BURST_DAMAGE,
  PANIC_RADIUS,
  REVIVE_HP,
  SHIELD_BROKEN_TURNS,
  SHIELD_RECHARGE,
  STABILIZE_HP,
} from './constants';
import { calculateDamage, canSeeFrom, computeShot } from './combat';
import { decideEnemy, pickFleeTile } from './ai';
import { chebyshev, distSq, getCoverAgainst, parseMap, tileAt } from './grid';
import { findPath, getReachableTiles } from './movement';
import { activeSoldiers, createEnemy, createSoldier, getUnit, livingEnemies } from './units';
import { getShootTargets } from './visibility';
import type {
  Action,
  ActionOption,
  ActionResult,
  BattleEvent,
  BattleState,
  BattleUnit,
  CanPerform,
  ErrorInfo,
  MapDef,
  Pod,
  Pos,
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
  const pods: Pod[] = [];
  let n = 1;
  for (const podDef of map.pods) {
    const pod: Pod = { id: podDef.id, active: false, unitIds: [], leaderId: null };
    for (const pu of podDef.units) {
      const id = `e${n++}`;
      units.push(createEnemy(id, pu.defId, pu.pos, pod.id));
      pod.unitIds.push(id);
      if (pu.leader) pod.leaderId = id;
    }
    pods.push(pod);
  }
  return {
    version: 1,
    seed: setup.seed >>> 0,
    rngState: setup.seed >>> 0,
    mapId: map.id,
    turn: 1,
    phase: 'player',
    outcome: 'ongoing',
    grid: parseMap(map),
    units,
    pods,
    ...(map.reinforcements ? { reinforce: { def: map.reinforcements, waves: 0 } } : {}),
    actionLog: [],
  };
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
  if (parsed.version !== 1)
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
  if (unit.team !== 'player') return fail('battle.error.not_your_unit');
  if (unit.status !== 'active') return fail('battle.error.unit_down');
  if (unit.panicked) return fail('battle.error.panicked');
  if (unit.ap < needAp) return fail('battle.error.no_ap');
  return { ...OK, unit };
}

function medkitTargetCheck(state: BattleState, unit: BattleUnit, target: BattleUnit): CanPerform {
  if (target.team !== 'player' || target.status === 'dead') return fail('battle.error.bad_target');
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
  const need = action.type === 'dash' ? 2 : 1;
  const a = actorCheck(state, action.unitId, need);
  if (!a.ok || !a.unit) return a;
  const unit = a.unit;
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
      if (!target || target.team !== 'enemy' || target.status === 'dead')
        return fail('battle.error.bad_target');
      if (unit.ammo !== null && unit.ammo <= 0) return fail('battle.error.no_ammo');
      if (!canSeeFrom(state, unit.pos, target.pos)) return fail('battle.error.no_los');
      return OK;
    }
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
      performMove(ctx, unit, path, dash);
      break;
    }
    case 'shoot': {
      const target = getUnit(state, action.targetId) as BattleUnit;
      resolveShot(ctx, unit, target, false);
      unit.ap = 0;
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
        const amount = Math.min(MEDKIT_HEAL, target.maxHp - target.hp);
        target.hp += amount;
        emit(ctx, { type: 'healed', unitId: unit.id, targetId: target.id, amount });
      }
      break;
    }
    case 'revive': {
      const target = getUnit(state, action.targetId) as BattleUnit;
      unit.ap -= 1;
      standUp(ctx, unit, target, REVIVE_HP);
      break;
    }
  }
  checkOutcome(ctx);
}

function standUp(ctx: Ctx, healer: BattleUnit, target: BattleUnit, hp: number): void {
  target.status = 'active';
  target.hp = hp;
  target.bleedTurns = null;
  target.ap = 0;
  emit(ctx, { type: 'revived', unitId: healer.id, targetId: target.id, hp });
}

/** Which sleeping pods does a soldier standing on `pos` see? */
function podsSeenFrom(state: BattleState, pos: Pos): string[] {
  return state.pods
    .filter(
      (pod) =>
        !pod.active &&
        pod.unitIds.some((id) => {
          const u = getUnit(state, id) as BattleUnit;
          return u.status !== 'dead' && canSeeFrom(state, pos, u.pos);
        }),
    )
    .map((p) => p.id);
}

function activatePods(ctx: Ctx, podIds: Iterable<string>): void {
  for (const pod of ctx.state.pods) {
    if (pod.active || ![...podIds].includes(pod.id)) continue;
    pod.active = true;
    emit(ctx, {
      type: 'pod_activated',
      podId: pod.id,
      unitIds: pod.unitIds.filter((id) => (getUnit(ctx.state, id) as BattleUnit).status !== 'dead'),
    });
  }
}

/** Walk a unit along a path, triggering overwatch (enemy movers), pod reveals (soldiers) and hazards. */
function performMove(ctx: Ctx, unit: BattleUnit, path: Pos[], dash: boolean): void {
  const { state } = ctx;
  let from: Pos = { ...unit.pos };
  let segment: Pos[] = [];
  const flush = () => {
    if (segment.length === 0) return;
    emit(ctx, { type: 'moved', unitId: unit.id, from, path: segment, dash });
    from = { ...unit.pos };
    segment = [];
  };
  const revealed = new Set<string>();
  for (const step of path) {
    unit.pos = { ...step };
    segment.push({ ...step });
    if (unit.team === 'player') {
      for (const id of podsSeenFrom(state, unit.pos)) revealed.add(id);
      continue;
    }
    for (const s of state.units) {
      if (unit.status === 'dead') break;
      if (s.team !== 'player' || s.status !== 'active' || !s.overwatch || s.panicked) continue;
      if (s.ammo !== null && s.ammo <= 0) continue;
      if (!canSeeFrom(state, s.pos, unit.pos)) continue;
      flush();
      s.overwatch = false;
      emit(ctx, { type: 'overwatch_triggered', unitId: s.id, targetId: unit.id });
      resolveShot(ctx, s, unit, true);
    }
    if (unit.status === 'dead') break;
  }
  flush();
  if (unit.status !== 'dead') {
    if (unit.team === 'player') activatePods(ctx, revealed);
    if (tileAt(state.grid, unit.pos) === 'hazard')
      applyDirectDamage(ctx, unit, HAZARD_DAMAGE, 'hazard');
  }
}

function resolveShot(ctx: Ctx, attacker: BattleUnit, target: BattleUnit, overwatch: boolean): void {
  const { state, rng } = ctx;
  const preview = computeShot(state, attacker, target);
  const roll = rng.int(1, 100);
  const hit = roll <= preview.hit;
  if (attacker.ammo !== null) attacker.ammo -= 1;
  attacker.grit = false;

  let crit = false;
  let damage = 0;
  let shieldDamage = 0;
  let healthDamage = 0;
  let armorStripped = 0;
  let shieldBroke = false;
  if (hit) {
    crit = rng.int(1, 100) <= preview.crit;
    const dmgRoll = rng.int(attacker.weapon.damage[0], attacker.weapon.damage[1]);
    const res = calculateDamage({
      roll: dmgRoll,
      crit,
      type: attacker.weapon.type,
      armor: target.armor,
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
  }
  emit(ctx, {
    type: 'shot',
    attackerId: attacker.id,
    targetId: target.id,
    hitChance: preview.hit,
    critChance: preview.crit,
    roll,
    hit,
    crit,
    damage,
    shieldDamage,
    healthDamage,
    armorStripped,
    overwatch,
    ammoLeft: attacker.ammo,
  });
  if (!hit && preview.hit >= GRIT_THRESHOLD) {
    attacker.grit = true;
    emit(ctx, { type: 'grit_gained', unitId: attacker.id });
  }
  if (attacker.weapon.type === 'explosive') {
    const sources = getCoverAgainst(state.grid, target.pos, attacker.pos).sources;
    for (const p of sources) (state.grid.tiles[p.y] as TileType[])[p.x] = 'open';
    if (sources.length > 0) emit(ctx, { type: 'cover_destroyed', tiles: sources });
  }
  if (shieldBroke) {
    target.shieldBroken = SHIELD_BROKEN_TURNS;
    emit(ctx, { type: 'shield_broken', unitId: target.id });
  }
  if (hit && target.hp <= 0) loseUnit(ctx, target, 'damage');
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
  unit.overwatch = false;
  unit.hunkered = false;
  unit.ap = 0;
  if (unit.team === 'player' && cause !== 'bleed_out') {
    unit.status = 'downed';
    unit.bleedTurns = BLEED_OUT_TURNS;
    emit(ctx, { type: 'unit_downed', unitId: unit.id });
    panicCheck(ctx, unit);
    return;
  }
  unit.status = 'dead';
  unit.bleedTurns = null;
  emit(ctx, { type: 'unit_died', unitId: unit.id, cause });
  if (unit.team === 'player') {
    panicCheck(ctx, unit);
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

function checkOutcome(ctx: Ctx): void {
  const { state } = ctx;
  if (state.outcome !== 'ongoing') return;
  let outcome: 'victory' | 'defeat' | null = null;
  if (livingEnemies(state).length === 0) outcome = 'victory';
  else if (activeSoldiers(state).length === 0) outcome = 'defeat';
  if (!outcome) return;
  state.outcome = outcome;
  state.phase = 'ended';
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
  for (const u of state.units) if (u.team === 'enemy') u.ap = AP_PER_TURN;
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
  dropReinforcements(ctx);
  checkOutcome(ctx);
  if (state.outcome !== 'ongoing') return;

  state.turn += 1;
  startPlayerPhase(ctx);
}

/** Environment phase: on schedule, a wave drops at the far edge and goes straight for the squad. */
function dropReinforcements(ctx: Ctx): void {
  const { state } = ctx;
  const r = state.reinforce;
  if (!r || r.waves >= r.def.maxWaves || state.turn < r.def.firstTurn) return;
  if ((state.turn - r.def.firstTurn) % r.def.every !== 0) return;
  const taken = (p: Pos) =>
    state.units.some((u) => u.status !== 'dead' && u.pos.x === p.x && u.pos.y === p.y);
  const free = r.def.spawns.filter((p) => !taken(p) && tileAt(state.grid, p) !== null);
  const wave = r.waves + 1;
  const pod: Pod = { id: `reinforce_${wave}`, active: true, unitIds: [], leaderId: null };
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
  emit(ctx, { type: 'pod_activated', podId: pod.id, unitIds: [...pod.unitIds] });
}

function startPlayerPhase(ctx: Ctx): void {
  const { state } = ctx;
  state.phase = 'player';
  emit(ctx, { type: 'turn_started', turn: state.turn, phase: 'player' });
  for (const u of state.units) {
    if (u.team !== 'player' || u.status === 'dead') continue;
    u.ap = u.status === 'active' ? AP_PER_TURN : 0;
    u.hunkered = false;
    u.overwatch = false;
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

function runEnemyTurn(ctx: Ctx, unit: BattleUnit): void {
  const { state } = ctx;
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
