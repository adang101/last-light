/**
 * The fight, one tick of 100 ms at a time. `stepShipBattle` changes the state it is given and nothing else; there is no
 * clock and every roll comes from the state's own generator, so the same setup, seed and orders give the same state
 * however the ticks are grouped.
 */
import {
  BOARD_ADVANCE_TICKS,
  BOARD_ANSWER,
  BOARD_HARM,
  BOARD_INTEGRITY,
  BOARD_START,
  BREACH_ANSWER,
  BREACH_HARM,
  BREACH_START,
  BARRACKS_TIER_PERCENT,
  BREAK_OFF_TICKS,
  CARRY_WALK_PER_TICK,
  CHARGE_PER_TICK,
  DRIVE_LOST_PERCENT,
  DOWN_HEAL,
  EMBER_WEAPONS,
  FIRE_ANSWER,
  FIRE_GROW,
  FIRE_HARM,
  FIRE_INTEGRITY,
  FIRE_SPREAD_TICKS,
  FIRE_START,
  FLAK_REBUILD_TICKS,
  FULL,
  GUN_CREW_PERCENT,
  HANDS,
  LIFT_PER_TICK,
  LIFT_X,
  MAX_TICKS,
  MEDBAY_HEAL,
  MEDBAY_HEAL_PER_WORTH,
  PD_SHOT_PERCENT,
  PD_SHOTS_PER_WORTH,
  REPAIR_RATE,
  SALVAGE_IDLE_WORTH,
  SALVAGE_POINTS_PER_HULL,
  SALVAGE_RATE,
  SOLDIER_BOARD_MULT,
  START_POWER,
  SYSTEM_MAX,
  UP_AGAIN_AT,
  VENT_BOARDERS,
  VENT_FIRE,
  VENT_HARM,
  WALK_PER_TICK,
  WING_SIZE,
  WING_SLOW_PERCENT,
  WRECK_MENDED_AT,
} from '../../data/shipbattle/balance';
import { Rng } from '../rng';
import { linked, nextTowardBridge } from '../vault/route';
import {
  arrived,
  availablePips,
  bridgeState,
  condition,
  enemyDef,
  enemyEvasion,
  enemyScreenMax,
  enemyWorks,
  evasion,
  flakMax,
  holdsOf,
  jumpRate,
  livePower,
  postWorth,
  roomById,
  roomSpot,
  roomsOfRole,
  supply,
  supplyLosses,
  weaponPowered,
} from './ship';
import type {
  Hazard,
  PersonState,
  RoomState,
  ShipBattleSetup,
  ShipBattleState,
  Shot,
  BattleResultId,
} from './types';

/** Run a piece of the rules with the state's generator, and keep where it got to. */
function roll<T>(s: ShipBattleState, f: (rng: Rng) => T): T {
  const rng = new Rng(s.rng);
  const out = f(rng);
  s.rng = rng.getState();
  return out;
}

const chance = (s: ShipBattleState, percent: number): boolean => roll(s, (r) => r.chance(percent));

/** The enemy picks the Ember room its next shot is for: the systems that matter first. */
function pickTarget(s: ShipBattleState): string {
  const hurt = s.enemy.retargeted;
  const weights = s.rooms.map((r) => {
    let w = 2;
    if (r.role === 'bridge') w = hurt ? 8 : 4;
    else if (r.role === 'reactor') w = hurt ? 12 : 5;
    else if (r.role === 'barracks' || r.role === 'point_defense') w = 4;
    else if (r.role !== 'shelter') w = 3;
    return r.integrity <= 0 ? 1 : w * 4;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return '';
  let n = roll(s, (r) => r.int(1, total));
  for (let i = 0; i < weights.length; i++) {
    n -= weights[i] as number;
    if (n <= 0) return (s.rooms[i] as RoomState).id;
  }
  return (s.rooms[0] as RoomState).id;
}

/** A story fight opens its own way: a short watch on the Bridge, a strained Reactor, the great gun part charged. */
function open(s: ShipBattleState): void {
  const opening = enemyDef(s).opening;
  if (!opening) return;
  const quarters =
    s.rooms.find((r) => r.type === 'quarters') ?? s.rooms.find((r) => r.role === 'shelter');
  if (opening.bridgeHands !== undefined && quarters) {
    let kept = 0;
    for (const p of s.crew) {
      if (roomById(s, p.roomId)?.role !== 'bridge' || kept++ < opening.bridgeHands) continue;
      p.roomId = quarters.id;
      Object.assign(p, roomSpot(quarters));
    }
  }
  for (const w of s.enemy.weapons) {
    const d = enemyDef(s).weapons.find((x) => x.id === w.id);
    if (d && opening.enemyCharged !== undefined)
      w.charge = Math.round((d.charge * CHARGE_PER_TICK * opening.enemyCharged) / 100);
  }
  if (opening.reactor !== undefined) {
    for (const r of roomsOfRole(s, 'reactor')) r.integrity = Math.min(r.integrity, opening.reactor);
  }
  const gun = EMBER_WEAPONS.find((w) => w.kind === 'dawnbreaker');
  const state = s.weapons.find((w) => w.id === gun?.id);
  if (gun && state && opening.dawnCharged !== undefined)
    state.charge = Math.round((gun.charge * opening.dawnCharged) / 100);
}

export function createShipBattle(setup: ShipBattleSetup, seed: number): ShipBattleState {
  const spots = new Map(setup.rooms.map((r) => [r.id, roomSpot(r)]));
  const s: ShipBattleState = {
    enemyId: setup.enemy,
    tick: 0,
    rng: seed >>> 0,
    result: null,
    rooms: setup.rooms.map((r) => ({
      ...r,
      startIntegrity: r.integrity,
      wrecked: r.integrity <= 0,
      fire: 0,
      breach: 0,
      boarders: 0,
      fireAlone: 0,
      boardersAlone: 0,
      venting: false,
    })),
    crew: setup.crew.map((p) => ({
      ...p,
      worth: { ...p.worth },
      health: FULL,
      ...(spots.get(p.roomId) as { px: number; py: number }),
      down: false,
      hurt: false,
    })),
    hull: setup.hull,
    hullMax: setup.hullMax,
    mendPoints: 0,
    power: { flak: 0, guns: 0, engines: 0, dawnbreaker: 0 },
    flakLayers: 0,
    flakCharge: 0,
    weapons: EMBER_WEAPONS.map((w) => ({
      id: w.id,
      charge: 0,
      target: null,
      held: false,
      ammo: w.ammo,
    })),
    jump: 0,
    breakOffAt: null,
    wingAboard: setup.wing,
    wing: 0,
    wingAt: null,
    wingWear: 0,
    dawnShots: 0,
    ...(setup.collapse ? { collapse: { ...setup.collapse } } : {}),
    ...(setup.catchAtHull !== undefined ? { catchAtHull: setup.catchAtHull } : {}),
    lancesAt: null,
    lanceRooms: [],
    enemy: {
      hull: 0,
      rooms: [],
      weapons: [],
      screen: 0,
      screenCharge: 0,
      repairRoom: -1,
      repairArrives: 0,
      boardersAt: null,
      retargeted: false,
      surged: false,
    },
    shots: [],
    nextShot: 1,
    events: [],
  };
  const def = enemyDef(s);
  s.enemy.hull = def.hull;
  s.enemy.rooms = def.rooms.map((kind) => ({ kind, integrity: FULL, wrecked: false }));
  s.enemy.screen = enemyScreenMax(s);
  s.enemy.weapons = def.weapons.map((w) => ({ id: w.id, charge: 0, target: pickTarget(s) }));
  s.enemy.boardersAt = def.behaviours.boarders?.first ?? null;
  open(s);
  // The ship comes to quarters with its pips already set.
  let free = availablePips(s);
  for (const [system, upTo] of def.opening?.power ?? START_POWER) {
    const add = Math.max(0, Math.min(free, Math.min(upTo, SYSTEM_MAX[system]) - s.power[system]));
    s.power[system] += add;
    free -= add;
  }
  s.flakLayers = flakMax(s.power);
  return s;
}

/** A copy that shares nothing with the original. */
export const cloneShipBattle = (s: ShipBattleState): ShipBattleState => structuredClone(s);

function walk(s: ShipBattleState): void {
  for (const p of s.crew) {
    const room = roomById(s, p.roomId);
    if (!room) continue;
    const spot = roomSpot(room);
    const speed = p.down ? CARRY_WALK_PER_TICK : WALK_PER_TICK;
    const toward = (from: number, to: number, step: number): number =>
      from < to ? Math.min(to, from + step) : Math.max(to, from - step);
    if (p.py !== spot.py) {
      // Along the deck to the lift, then up or down. Between decks there is nowhere to go but on.
      if (p.px !== LIFT_X && p.py % 100 === 0) p.px = toward(p.px, LIFT_X, speed);
      else p.py = toward(p.py, spot.py, p.down ? CARRY_WALK_PER_TICK : LIFT_PER_TICK);
    } else if (p.px !== spot.px) p.px = toward(p.px, spot.px, speed);
  }
}

function charge(s: ShipBattleState): void {
  const power = livePower(s);
  const max = flakMax(power);
  if (s.flakLayers >= max) {
    s.flakLayers = max;
    s.flakCharge = 0;
  } else if (++s.flakCharge >= FLAK_REBUILD_TICKS) {
    s.flakLayers++;
    s.flakCharge = 0;
  }

  let guns = 0;
  for (const r of roomsOfRole(s, 'barracks')) {
    const c = condition(r);
    if (c === 0) continue;
    const worth = postWorth(s, r, 'combat');
    guns += c * (GUN_CREW_PERCENT * worth + (worth > 0 ? BARRACKS_TIER_PERCENT * (r.tier - 1) : 0));
  }
  const gunRate = Math.round((CHARGE_PER_TICK * (100 + Math.min(80, guns))) / 100);
  for (const w of s.weapons) {
    const def = EMBER_WEAPONS.find((d) => d.id === w.id);
    if (!def || !weaponPowered(w.id, power) || w.ammo === 0) continue;
    const rate =
      def.kind === 'dawnbreaker'
        ? CHARGE_PER_TICK * power.dawnbreaker
        : def.kind === 'deck'
          ? gunRate
          : CHARGE_PER_TICK;
    w.charge = Math.min(def.charge, w.charge + rate);
  }

  const screenMax = enemyScreenMax(s);
  if (s.enemy.screen >= screenMax) {
    s.enemy.screen = screenMax;
    s.enemy.screenCharge = 0;
  } else if (++s.enemy.screenCharge >= enemyDef(s).screenRebuild) {
    s.enemy.screen++;
    s.enemy.screenCharge = 0;
  }
}

function fire(
  s: ShipBattleState,
  side: Shot['side'],
  kind: Shot['kind'],
  weapon: string,
  target: string,
  flight: number,
): void {
  const id = s.nextShot++;
  s.shots.push({ id, side, kind, weapon, target, fired: s.tick, lands: s.tick + flight });
  s.events.push({ type: 'shot_fired', shot: id, side, kind, target });
}

function playerFire(s: ShipBattleState): void {
  const power = livePower(s);
  for (const w of s.weapons) {
    const def = EMBER_WEAPONS.find((d) => d.id === w.id);
    if (!def || w.target === null || w.held || w.charge < def.charge || w.ammo === 0) continue;
    if (!weaponPowered(w.id, power)) continue;
    w.charge = 0;
    if (w.ammo !== null) w.ammo--;
    if (def.kind === 'dawnbreaker') s.dawnShots++;
    fire(s, 'ember', def.kind, w.id, String(w.target), def.flight);
  }
}

function enemyFire(s: ShipBattleState): void {
  const def = enemyDef(s);
  const core = enemyWorks(s, 'core') === 0 ? 50 : enemyWorks(s, 'core') < 1 ? 75 : 100;
  const wing = 100 - Math.round((WING_SLOW_PERCENT * s.wing) / WING_SIZE);
  const drive = enemyWorks(s, 'drive') === 0 ? DRIVE_LOST_PERCENT : 100;
  for (const w of s.enemy.weapons) {
    const d = def.weapons.find((x) => x.id === w.id);
    if (!d) continue;
    const works = enemyWorks(s, d.from);
    w.charge += Math.round((CHARGE_PER_TICK * works * core * wing * drive) / 1_000_000);
    if (w.charge < d.charge * CHARGE_PER_TICK) continue;
    w.charge = 0;
    fire(s, 'enemy', d.kind, w.id, w.target, d.flight);
    w.target = pickTarget(s);
  }
  const pods = def.behaviours.boarders;
  if (pods && s.enemy.boardersAt !== null && s.tick >= s.enemy.boardersAt) {
    s.enemy.boardersAt = s.tick + pods.every;
    if (enemyWorks(s, 'bays') > 0) fire(s, 'enemy', 'pod', 'pod', pickTarget(s), pods.flight);
  }
}

function startHazard(s: ShipBattleState, r: RoomState, hazard: Hazard, strength: number): void {
  if (r[hazard] <= 0) s.events.push({ type: 'hazard_started', hazard, roomId: r.id });
  r[hazard] = Math.min(FULL, r[hazard] + strength);
}

function endHazard(s: ShipBattleState, r: RoomState, hazard: Hazard): void {
  r[hazard] = 0;
  s.events.push({ type: 'hazard_ended', hazard, roomId: r.id });
}

/** Boarders cut into the next room toward the Bridge; false when there is nowhere to go. */
function moveBoarders(s: ShipBattleState, r: RoomState): boolean {
  const next = nextTowardBridge<RoomState>(s, r);
  if (!next) return false;
  const strength = r.boarders;
  r.boardersAlone = 0;
  endHazard(s, r, 'boarders');
  next.boardersAlone = 0;
  startHazard(s, next, 'boarders', strength);
  return true;
}

function damageRoom(s: ShipBattleState, r: RoomState, amount: number): void {
  if (r.integrity <= 0 || amount <= 0) return;
  r.integrity = Math.max(0, r.integrity - amount);
  if (r.integrity > 0) return;
  r.wrecked = true;
  s.events.push({ type: 'room_wrecked', roomId: r.id });
  if (r.fire > 0) endHazard(s, r, 'fire'); // a wreck has nothing left to burn
  if (r.boarders > 0) moveBoarders(s, r);
}

function harm(s: ShipBattleState, p: PersonState, amount: number): void {
  if (p.down || amount <= 0) return;
  p.health = Math.max(0, p.health - amount);
  if (p.health > 0) return;
  p.down = true;
  p.hurt = true;
  s.events.push({ type: 'crew_down', personId: p.id });
  // Carried to a Medbay, else to Quarters, else they lie where they fell.
  const beds = [
    ...roomsOfRole(s, 'medbay').filter((r) => r.integrity > 0),
    ...s.rooms.filter((r) => r.type === 'quarters' && r.integrity > 0),
  ];
  const bed = beds[0];
  if (bed) p.roomId = bed.id;
}

/** Everyone standing in a room, on their feet or lying there. */
function inRoom(s: ShipBattleState, r: RoomState): PersonState[] {
  const spot = roomSpot(r);
  return s.crew.filter((p) => p.roomId === r.id && p.px === spot.px && p.py === spot.py);
}

function damageEnemyRoom(s: ShipBattleState, index: number, amount: number): void {
  const room = s.enemy.rooms[index];
  if (!room || room.integrity <= 0) return;
  const taken = Math.round((amount * enemyDef(s).roomDamage) / 100);
  room.integrity = Math.max(0, room.integrity - taken);
  if (room.integrity > 0 || room.wrecked) return;
  room.wrecked = true;
  s.events.push({ type: 'enemy_room_wrecked', room: index });
}

function shootDown(s: ShipBattleState): boolean {
  for (const r of roomsOfRole(s, 'point_defense')) {
    const c = condition(r);
    if (c === 0) continue;
    const shots = 1 + Math.floor(postWorth(s, r, 'combat') * PD_SHOTS_PER_WORTH * c);
    for (let i = 0; i < shots; i++) {
      if (chance(s, (PD_SHOT_PERCENT[r.tier - 1] as number) * c)) return true;
    }
  }
  return false;
}

function hitEmber(s: ShipBattleState, shot: Shot): void {
  const room = roomById(s, shot.target);
  if (!room) return;
  const { id, side, weapon, target } = shot;
  const stop = (by: 'flak' | 'point_defense' | 'evasion'): void => {
    s.events.push({ type: 'shot_stopped', shot: id, by, side, weapon, target });
  };
  if (shot.kind === 'deck' && s.flakLayers > 0) {
    s.flakLayers--;
    return stop('flak');
  }
  if ((shot.kind === 'missile' || shot.kind === 'pod') && shootDown(s))
    return stop('point_defense');
  if (shot.kind !== 'pod' && chance(s, evasion(s))) return stop('evasion');
  s.events.push({ type: 'shot_hit', shot: id, side: 'enemy', target, weapon });
  if (shot.kind === 'pod') {
    room.boardersAlone = 0;
    startHazard(s, room, 'boarders', BOARD_START);
    return;
  }
  const def = enemyDef(s);
  const w = def.weapons.find((x) => x.id === shot.weapon);
  if (!w) return;
  s.hull = Math.max(def.hullFloor, s.hull - w.hull);
  for (const p of inRoom(s, room)) harm(s, p, w.harm);
  const burns = chance(s, w.firePercent);
  const holed = chance(s, w.breachPercent);
  damageRoom(s, room, w.room);
  if (burns && room.integrity > 0) {
    room.fireAlone = 0;
    startHazard(s, room, 'fire', FIRE_START);
  }
  if (holed) startHazard(s, room, 'breach', BREACH_START);
}

function hitEnemy(s: ShipBattleState, shot: Shot): void {
  const def = enemyDef(s);
  const w = EMBER_WEAPONS.find((x) => x.id === shot.weapon);
  const index = Number(shot.target);
  if (!w) return;
  const { id, side, weapon, target } = shot;
  const stop = (by: 'screen' | 'point_defense' | 'evasion'): void => {
    s.events.push({ type: 'shot_stopped', shot: id, by, side, weapon, target });
  };
  if (w.kind === 'deck' && s.enemy.screen > 0) {
    s.enemy.screen--;
    return stop('screen');
  }
  if (w.kind === 'missile' && chance(s, def.pointDefense)) return stop('point_defense');
  if (w.kind !== 'dawnbreaker' && chance(s, enemyEvasion(s))) return stop('evasion');
  s.events.push({ type: 'shot_hit', shot: id, side: 'ember', target, weapon });
  // The story's Vigil is not sunk, whatever the player does.
  s.enemy.hull = Math.max(def.script ? 1 : 0, s.enemy.hull - w.hull);
  damageEnemyRoom(s, index, w.room);
  if (w.line > 0) {
    const next = index + 1 < s.enemy.rooms.length ? index + 1 : index - 1;
    damageEnemyRoom(s, next, w.line);
  }
}

function land(s: ShipBattleState): void {
  if (!s.shots.some((x) => x.lands <= s.tick)) return;
  const landing = s.shots.filter((x) => x.lands <= s.tick);
  s.shots = s.shots.filter((x) => x.lands > s.tick);
  for (const shot of landing) {
    if (shot.side === 'enemy') hitEmber(s, shot);
    else hitEnemy(s, shot);
  }
}

/** One tick of fire, breaches, boarders, venting and mending in a room. */
function tend(s: ShipBattleState, r: RoomState): void {
  const present = inRoom(s, r);
  const fit = present.filter((p) => !p.down);
  // A room is only so wide: the best few count.
  const sum = (f: (p: PersonState) => number): number =>
    fit
      .map(f)
      .sort((a, b) => b - a)
      .slice(0, HANDS)
      .reduce((n, v) => n + v, 0);
  const engineers = sum((p) => p.worth.engineering);
  if (r.venting) {
    for (const p of present) harm(s, p, VENT_HARM);
    if (r.fire > 0 && (r.fire -= VENT_FIRE) <= 0) endHazard(s, r, 'fire');
    if (r.boarders > 0 && (r.boarders -= VENT_BOARDERS) <= 0) endHazard(s, r, 'boarders');
    return;
  }
  if (r.boarders > 0) {
    // Everyone in the room fights them before anything else.
    const fight = Math.round(
      sum((p) => p.worth.combat * (p.soldier ? SOLDIER_BOARD_MULT : 1)) * BOARD_ANSWER,
    );
    for (const p of present) harm(s, p, BOARD_HARM);
    damageRoom(s, r, BOARD_INTEGRITY);
    if (r.boarders <= 0) return; // they cut through as the room gave way
    if (fight > 0) {
      r.boardersAlone = 0;
      if ((r.boarders -= fight) <= 0) endHazard(s, r, 'boarders');
    } else if (++r.boardersAlone >= BOARD_ADVANCE_TICKS) {
      r.boardersAlone = 0;
      moveBoarders(s, r);
    }
  }
  const busy = r.boarders > 0;
  if (r.fire > 0) {
    for (const p of present) harm(s, p, FIRE_HARM);
    damageRoom(s, r, FIRE_INTEGRITY);
  }
  if (r.fire > 0) {
    const answer = busy ? 0 : Math.round(engineers * FIRE_ANSWER);
    if (answer > 0) {
      r.fireAlone = 0;
      if ((r.fire -= answer) <= 0) endHazard(s, r, 'fire');
    } else {
      r.fire = Math.min(FULL, r.fire + FIRE_GROW);
      if (++r.fireAlone >= FIRE_SPREAD_TICKS) {
        r.fireAlone = 0;
        const next = linked<RoomState>(s, r).filter(
          (n) => n.fire <= 0 && !n.venting && n.integrity > 0,
        );
        if (next.length > 0) {
          startHazard(
            s,
            roll(s, (rng) => rng.pick(next)),
            'fire',
            FIRE_START,
          );
        }
      }
    }
  }
  if (r.breach > 0) {
    for (const p of present) harm(s, p, BREACH_HARM);
    if (!busy && r.fire <= 0 && engineers > 0) {
      if ((r.breach -= Math.round(engineers * BREACH_ANSWER)) <= 0) endHazard(s, r, 'breach');
    }
  }
  if (r.fire <= 0 && r.breach <= 0 && r.boarders <= 0 && r.integrity < FULL && engineers > 0) {
    r.integrity = Math.min(FULL, r.integrity + Math.max(1, Math.round(engineers * REPAIR_RATE)));
    if (r.wrecked && r.integrity >= WRECK_MENDED_AT) {
      r.wrecked = false;
      s.events.push({ type: 'room_mended', roomId: r.id });
    }
  }
}

function heal(s: ShipBattleState): void {
  const beds = new Map<string, number>();
  for (const r of roomsOfRole(s, 'medbay')) {
    const c = condition(r);
    if (c === 0) continue;
    const rate =
      (MEDBAY_HEAL[r.tier - 1] as number) + MEDBAY_HEAL_PER_WORTH * postWorth(s, r, 'medicine');
    beds.set(r.id, Math.round(rate * c));
  }
  for (const p of s.crew) {
    const bed = arrived(s, p) ? beds.get(p.roomId) : undefined;
    const rate = bed ?? (p.down ? DOWN_HEAL : 0);
    if (rate <= 0 || p.health >= FULL) continue;
    p.health = Math.min(FULL, p.health + rate);
    if (p.down && p.health >= UP_AGAIN_AT) {
      p.down = false;
      s.events.push({ type: 'crew_up', personId: p.id });
    }
  }
}

function mendHull(s: ShipBattleState): void {
  if (s.hull >= s.hullMax) return;
  for (const r of roomsOfRole(s, 'salvage')) {
    const c = condition(r);
    if (c === 0) continue;
    const hands = SALVAGE_IDLE_WORTH + postWorth(s, r, 'engineering');
    s.mendPoints += Math.round((SALVAGE_RATE[r.tier - 1] as number) * hands * c);
  }
  while (s.mendPoints >= SALVAGE_POINTS_PER_HULL && s.hull < s.hullMax) {
    s.mendPoints -= SALVAGE_POINTS_PER_HULL;
    s.hull++;
  }
}

function enemyRepair(s: ShipBattleState): void {
  const def = enemyDef(s);
  const rooms = s.enemy.rooms;
  const current = rooms[s.enemy.repairRoom];
  if (!current || current.integrity >= FULL) {
    let worst = -1;
    for (let i = 0; i < rooms.length; i++) {
      const v = (rooms[i] as { integrity: number }).integrity;
      if (v < FULL && (worst < 0 || v < (rooms[worst] as { integrity: number }).integrity))
        worst = i;
    }
    s.enemy.repairRoom = worst;
    s.enemy.repairArrives = s.tick + def.repairTravel;
    return;
  }
  if (s.tick < s.enemy.repairArrives) return;
  current.integrity = Math.min(FULL, current.integrity + def.repair);
  if (current.wrecked && current.integrity >= WRECK_MENDED_AT) {
    current.wrecked = false;
    s.events.push({ type: 'enemy_room_mended', room: s.enemy.repairRoom });
  }
}

function behave(s: ShipBattleState): void {
  const def = enemyDef(s);
  const percent = (s.enemy.hull * 100) / def.hull;
  const b = def.behaviours;
  if (b.retargetBelow !== undefined && !s.enemy.retargeted && percent < b.retargetBelow) {
    s.enemy.retargeted = true;
    for (const w of s.enemy.weapons) w.target = pickTarget(s);
    s.events.push({ type: 'retarget' });
  }
  if (b.screenSurgeBelow !== undefined && !s.enemy.surged && percent < b.screenSurgeBelow) {
    s.enemy.surged = true;
    s.events.push({ type: 'screen_surge' });
  }
}

export function launchShipWing(s: ShipBattleState): void {
  s.wing = s.wingAboard;
  s.wingAt = s.tick;
  s.events.push({ type: 'wing_launched', craft: s.wing });
}

function wingAndScript(s: ShipBattleState): void {
  const def = enemyDef(s);
  const script = def.script;
  if (script && s.wingAt === null && s.wingAboard > 0 && s.tick >= script.launchAt)
    launchShipWing(s);
  const floor = script?.breakAtCraft ?? 0;
  if (s.wingAt !== null && s.wing > floor) {
    let lost = false;
    if (script) {
      s.wingWear += script.wear + Math.round(script.wearBays * enemyWorks(s, 'bays'));
      lost = s.wingWear >= script.craftWear;
      if (lost) s.wingWear -= script.craftWear;
    } else if (def.wingLossEvery > 0 && s.tick > s.wingAt) {
      lost = (s.tick - s.wingAt) % def.wingLossEvery === 0;
    }
    if (lost) {
      s.wing--;
      s.events.push({ type: 'craft_lost', craft: s.wing });
    }
  }
  if (!script) return;
  const c = s.collapse;
  if (c && s.wingAt !== null && s.wing > floor && s.tick % c.every === 0) {
    const low = s.enemy.hull * 100 <= def.hull * c.hullPercent;
    if (s.dawnShots > 0 || low || s.tick >= c.byTick) {
      s.wing--;
      s.events.push({ type: 'craft_lost', craft: s.wing });
    }
  }
  // The fixed end. A ship with no wing to lose comes to it in the same time.
  const late = s.tick >= script.breakBy;
  const unwinged =
    WING_SIZE -
    Math.floor(
      (Math.max(0, s.tick - script.launchAt) * (script.wear + script.wearBays)) / script.craftWear,
    );
  const left = late ? floor : s.wingAt !== null ? s.wing : Math.max(floor, unwinged);
  if (s.dawnShots === 0 && left <= script.fireAtCraft) {
    const core = s.enemy.rooms.findIndex((r) => r.kind === 'core');
    s.dawnShots++;
    const gun = EMBER_WEAPONS.find((w) => w.kind === 'dawnbreaker');
    if (gun) fire(s, 'ember', 'dawnbreaker', gun.id, String(core), gun.flight);
  }
  const flying = s.shots.some((x) => x.kind === 'dawnbreaker');
  if (s.lancesAt === null && left <= floor && s.dawnShots > 0 && !flying) {
    s.lancesAt = s.tick + script.warning;
    s.lanceRooms = ['hydroponics', 'reactor', 'quarters'].flatMap((type) => {
      const r = s.rooms.find((x) => x.type === type && x.integrity > 0);
      return r ? [r.id] : [];
    });
    s.events.push({ type: 'lance_warning', roomIds: [...s.lanceRooms] });
  }
}

function end(s: ShipBattleState, result: BattleResultId): void {
  s.result = result;
  s.shots = [];
  s.events.push({ type: 'ended', result });
}

function finish(s: ShipBattleState): void {
  const def = enemyDef(s);
  if (s.hull <= 0) return end(s, 'lost');
  if (s.catchAtHull !== undefined && s.hull <= s.catchAtHull) return end(s, 'escaped');
  if (s.enemy.hull <= 0) return end(s, 'won');
  if (s.lancesAt !== null && s.tick >= s.lancesAt) return end(s, 'ambush');
  if (!def.script) {
    const bridge = bridgeState(s);
    s.jump = Math.min(def.jump, s.jump + jumpRate(s));
    if (s.jump >= def.jump) return end(s, 'escaped');
    if (s.breakOffAt !== null && s.tick >= s.breakOffAt) {
      if (bridge !== 'wrecked') return end(s, 'broke_off');
    }
  }
  // Time is up: the story's ends come anyway, and any other ship pulls away.
  if (s.tick >= MAX_TICKS)
    return end(s, def.script ? 'ambush' : def.survive ? 'escaped' : 'broke_off');
}

export const startBreakOff = (s: ShipBattleState): void => {
  s.breakOffAt = s.tick + BREAK_OFF_TICKS;
  s.events.push({ type: 'breaking_off' });
};

/** One tick. Nothing happens once the battle has ended. */
export function stepShipBattle(s: ShipBattleState): void {
  if (s.result !== null) return;
  s.events = [];
  s.tick++;
  const was = supply(s);
  walk(s);
  charge(s);
  playerFire(s);
  enemyFire(s);
  land(s);
  for (const r of s.rooms) tend(s, r);
  heal(s);
  mendHull(s);
  enemyRepair(s);
  behave(s);
  wingAndScript(s);
  supplyLosses(s, was);
  finish(s);
}

/** Up to `ticks` ticks; returns everything that happened in them, for sounds and effects. */
export function advanceShipBattle(s: ShipBattleState, ticks: number): ShipBattleState['events'] {
  const out: ShipBattleState['events'] = [];
  const n = Number.isFinite(ticks) ? Math.min(MAX_TICKS, Math.floor(ticks)) : 0;
  for (let i = 0; i < n && s.result === null; i++) {
    stepShipBattle(s);
    out.push(...s.events);
  }
  return out;
}

/** Is there room for one more person heading there? */
export const hasSpaceFor = (s: ShipBattleState, r: RoomState): boolean =>
  s.crew.filter((p) => p.roomId === r.id).length < holdsOf(r);
