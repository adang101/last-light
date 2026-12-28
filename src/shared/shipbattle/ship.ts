/** Read-only facts of a battle state that several rules share: who is where, what works, Power, evasion. */
import { ENEMIES, type EnemyDef } from '../../data/shipbattle/enemies';
import {
  EMBER_WEAPONS,
  DRIVE_LOST_PERCENT,
  EVASION_BASE,
  EVASION_MAX,
  EVASION_PER_BRIDGE_WORTH,
  EVASION_PER_ENGINE_PIP,
  JUMP_BRIDGE_EMPTY,
  JUMP_HANDS,
  JUMP_PER_ENGINE_PIP,
  JUMP_PER_HAND,
  JUMP_REACTOR_FLOOR,
  FLAK_PIPS_PER_LAYER,
  HALF_WORKING_AT,
  PIPS_BASE,
  PIPS_BY_TIER,
  PIPS_MAX,
  PIPS_PER_EXTRA_CELL,
  PIPS_STAFFED,
  POSTS,
  ROOM_HOLDS_EXTRA,
  ROOM_HOLDS_PER_CELL,
  SHED_ORDER,
  WING_SIZE,
  WING_SLOW_PERCENT,
  BULKHEAD_PX,
  LADDER_IN_PX,
  LIFT_X,
} from '../../data/shipbattle/balance';
import { GUN_BARREL, GUN_BREECH, LIFT_BEFORE_COLUMN } from '../../data/colony/shipGrid';
import { decksOf } from '../colony/grid';
import { POWER_SYSTEMS } from './types';
import type {
  PersonState,
  PowerSystem,
  RoomRole,
  RoomState,
  ShipBattleState,
  WeaponId,
  Worth,
} from './types';

export const enemyDef = (s: Pick<ShipBattleState, 'enemyId'>): EnemyDef => ENEMIES[s.enemyId];

export const roomById = (s: ShipBattleState, id: string): RoomState | undefined =>
  s.rooms.find((r) => r.id === id);

/** Where a column begins along a deck, in hundredths of a cell: the lift's bulkhead stands amidships. */
export const columnPx = (x: number): number =>
  x * 100 + (x >= LIFT_BEFORE_COLUMN ? BULKHEAD_PX : 0);

/** Where a person stands when they are in a room: the middle of its columns, on its lowest deck's floor. */
export const roomSpot = (
  r: Pick<RoomState, 'type' | 'x' | 'cells' | 'layer'>,
): { px: number; py: number } => ({
  px: columnPx(r.x) + r.cells * 50,
  py: (r.layer + decksOf(r.type) - 1) * 100,
});

export const LADDER_PX = columnPx(GUN_BARREL.x) + LADDER_IN_PX;

/** Forward of the breech on a deck it fills (or on the ladder between such a deck and the one round it). */
export const behindBreech = (px: number, py: number): boolean =>
  px >= LADDER_PX &&
  py > (GUN_BREECH.deck - 1) * 100 &&
  py < (GUN_BREECH.deck + GUN_BREECH.decks) * 100;

const BARREL_PY = GUN_BARREL.deck * 100;
/** The deck that leads round the breech from a height: the one just above it, or just below. */
const roundBreech = (py: number): number =>
  py < BARREL_PY ? (GUN_BREECH.deck - 1) * 100 : (GUN_BREECH.deck + GUN_BREECH.decks) * 100;

/** One straight part of a walk: along a deck to `to`, or up or down to it. */
export interface Leg {
  axis: 'px' | 'py';
  to: number;
  /** By the lift or the ladder. */
  climbs: boolean;
}

/**
 * The next part of the way from where somebody is to a spot, or null when they are there: along the deck to the lift
 * and by it to the other deck. The gun is never walked through: a deck beside the breech is reached forward of it from
 * the deck above or below the breech, by the ladder at its forward end.
 */
export function nextLeg(
  p: { px: number; py: number },
  spot: { px: number; py: number },
): Leg | null {
  const out = behindBreech(p.px, p.py);
  const inward = behindBreech(spot.px, spot.py);
  if (out) {
    if (inward && p.py < BARREL_PY === spot.py < BARREL_PY) {
      if (p.py !== spot.py) return { axis: 'py', to: spot.py, climbs: true };
    } else if (p.px !== LADDER_PX) return { axis: 'px', to: LADDER_PX, climbs: false };
    else return { axis: 'py', to: roundBreech(p.py), climbs: true };
  } else {
    const deck = inward ? roundBreech(spot.py) : spot.py;
    if (p.py !== deck) {
      // between decks there is nowhere to go but on
      return p.px !== LIFT_X && p.py % 100 === 0
        ? { axis: 'px', to: LIFT_X, climbs: false }
        : { axis: 'py', to: deck, climbs: true };
    }
    if (inward) {
      return p.px !== LADDER_PX
        ? { axis: 'px', to: LADDER_PX, climbs: false }
        : { axis: 'py', to: spot.py, climbs: true };
    }
  }
  return p.px === spot.px ? null : { axis: 'px', to: spot.px, climbs: false };
}

/** Has the person reached the room they belong to? */
export function arrived(s: ShipBattleState, p: PersonState): boolean {
  const r = roomById(s, p.roomId);
  if (!r) return false;
  const spot = roomSpot(r);
  return p.px === spot.px && p.py === spot.py;
}

/** People standing in a room and able to work. */
export function crewAt(s: ShipBattleState, room: RoomState): PersonState[] {
  const spot = roomSpot(room);
  return s.crew.filter(
    (p) => p.roomId === room.id && !p.down && p.px === spot.px && p.py === spot.py,
  );
}

export const postsOf = (r: Pick<RoomState, 'role' | 'cells'>): number =>
  POSTS[r.role] === 0 ? 0 : POSTS[r.role] + r.cells - 1;

export const holdsOf = (r: Pick<RoomState, 'cells'>): number =>
  r.cells * ROOM_HOLDS_PER_CELL + ROOM_HOLDS_EXTRA;

/** The worth of a room's best crew up to its posts. */
export function postWorth(s: ShipBattleState, room: RoomState, skill: keyof Worth): number {
  const worth = crewAt(s, room)
    .map((p) => p.worth[skill])
    .sort((a, b) => b - a);
  let sum = 0;
  for (let i = 0; i < Math.min(worth.length, postsOf(room)); i++) sum += worth[i] as number;
  return sum;
}

/** 0 for a wreck or a room given over to space or boarders, 0.5 badly damaged, else 1. */
export function condition(r: RoomState): number {
  if (r.wrecked || r.venting || r.boarders > 0) return 0;
  return r.integrity <= HALF_WORKING_AT ? 0.5 : 1;
}

export const roomsOfRole = (s: ShipBattleState, role: RoomRole): RoomState[] =>
  s.rooms.filter((r) => r.role === role);

/** Pips the Reactor can feed now. */
export function availablePips(s: ShipBattleState): number {
  let pips = PIPS_BASE;
  for (const r of roomsOfRole(s, 'reactor')) {
    const c = condition(r);
    if (c === 0) continue;
    const own = (PIPS_BY_TIER[r.tier - 1] as number) + PIPS_PER_EXTRA_CELL * (r.cells - 1);
    pips += Math.ceil(own * c) + (crewAt(s, r).length > 0 ? PIPS_STAFFED : 0);
  }
  return Math.min(PIPS_MAX, pips);
}

/** The pips each system really has: what was asked, less what the Reactor cannot feed. */
export function livePower(s: ShipBattleState): Record<PowerSystem, number> {
  const out = { ...s.power };
  let over = POWER_SYSTEMS.reduce((n, k) => n + out[k], 0) - availablePips(s);
  for (const k of SHED_ORDER) {
    if (over <= 0) break;
    const lost = Math.min(over, out[k]);
    out[k] -= lost;
    over -= lost;
  }
  return out;
}

export const flakMax = (power: Record<PowerSystem, number>): number =>
  Math.floor(power.flak / FLAK_PIPS_PER_LAYER);

export function evasion(s: ShipBattleState, power = livePower(s)): number {
  let worth = 0;
  for (const r of roomsOfRole(s, 'bridge')) worth += postWorth(s, r, 'command') * condition(r);
  return Math.min(
    EVASION_MAX,
    Math.round(
      EVASION_BASE + EVASION_PER_ENGINE_PIP * power.engines + EVASION_PER_BRIDGE_WORTH * worth,
    ),
  );
}

export function weaponPowered(id: WeaponId, power: Record<PowerSystem, number>): boolean {
  const def = EMBER_WEAPONS.find((w) => w.id === id);
  if (!def) return false;
  return def.kind === 'dawnbreaker' ? power.dawnbreaker > 0 : power.guns >= def.mount;
}

/** 1 working, 0.5 badly damaged, 0 wrecked: an enemy system (every room of the kind). */
export function enemyWorks(s: ShipBattleState, kind: string): number {
  const r = s.enemy.rooms.find((x) => x.kind === kind);
  if (!r) return 1;
  if (r.wrecked) return 0;
  return r.integrity <= HALF_WORKING_AT ? 0.5 : 1;
}

export function enemyScreenMax(s: ShipBattleState): number {
  if (enemyWorks(s, 'screen') === 0 || enemyWorks(s, 'core') === 0) return 0;
  const base = enemyDef(s).screen + (s.enemy.surged ? 1 : 0);
  return enemyWorks(s, 'screen') < 1 ? Math.max(1, base - 1) : base;
}

export const enemyEvasion = (s: ShipBattleState): number =>
  Math.round(enemyDef(s).evasion * enemyWorks(s, 'drive'));

/** The jump drive is the Bridge's: is there a Bridge that can still use it? (A ship always has one.) */
export function bridgeState(s: ShipBattleState): 'crewed' | 'empty' | 'wrecked' {
  const bridges = roomsOfRole(s, 'bridge');
  if (bridges.length === 0) return 'empty';
  const working = bridges.filter((r) => condition(r) > 0);
  if (working.length === 0) return 'wrecked';
  return working.some((r) => crewAt(s, r).length > 0) ? 'crewed' : 'empty';
}

export const sensorsLevel = (s: ShipBattleState): 0 | 1 | 2 => {
  const labs = roomsOfRole(s, 'sensors').filter((r) => condition(r) > 0);
  if (labs.length === 0) return 0;
  return labs.some((r) => crewAt(s, r).length > 0) ? 2 : 1;
};

/** Points a tick the jump drive is spooling now: the Bridge's hands, the Engines and the Reactor's state. */
export function jumpRate(s: ShipBattleState, power = livePower(s)): number {
  if (bridgeState(s) === 'wrecked') return 0;
  const hands = roomsOfRole(s, 'bridge').reduce(
    (n, r) => n + (condition(r) > 0 ? crewAt(s, r).length : 0),
    0,
  );
  const reactors = roomsOfRole(s, 'reactor');
  const whole =
    reactors.length === 0
      ? 500
      : reactors.reduce((n, r) => n + (r.wrecked ? 0 : r.integrity), 0) / reactors.length;
  const percent = JUMP_REACTOR_FLOOR + ((100 - JUMP_REACTOR_FLOOR) * whole) / 1000;
  return Math.round(
    ((JUMP_BRIDGE_EMPTY +
      JUMP_PER_HAND * Math.min(JUMP_HANDS, hands) +
      JUMP_PER_ENGINE_PIP * power.engines) *
      percent) /
      100,
  );
}

/** What a tick or an order can take away, read before it and after. */
export interface Supply {
  pips: number;
  rate: number;
  hands: number;
  engines: number;
}

/** People working the jump drive's controls now. */
export const bridgeHands = (s: ShipBattleState): number =>
  roomsOfRole(s, 'bridge').reduce((n, r) => n + (condition(r) > 0 ? crewAt(s, r).length : 0), 0);

export function supply(s: ShipBattleState): Supply {
  const power = livePower(s);
  return {
    pips: POWER_SYSTEMS.reduce((n, k) => n + power[k], 0),
    rate: enemyDef(s).script ? 0 : jumpRate(s, power),
    hands: bridgeHands(s),
    engines: power.engines,
  };
}

/** The events of Power going short and of the drive slowing, since `was` was read. */
export function supplyLosses(s: ShipBattleState, was: Supply): void {
  const now = supply(s);
  if (now.pips < was.pips)
    s.events.push({ type: 'power_lost', pips: was.pips - now.pips, left: now.pips });
  if (now.rate < was.rate) {
    const cause =
      now.hands < was.hands ? 'bridge' : now.engines < was.engines ? 'engines' : 'reactor';
    s.events.push({ type: 'drive_slowed', rate: now.rate, was: was.rate, cause });
  }
}

/**
 * How fast an enemy weapon charges, in percent: what its own room, the Core, the Drive and the Kindlings leave it.
 * The same product the engine charges by.
 */
export function enemyRate(s: ShipBattleState, from: string): number {
  const core = enemyWorks(s, 'core') === 0 ? 50 : enemyWorks(s, 'core') < 1 ? 75 : 100;
  const wing = 100 - Math.round((WING_SLOW_PERCENT * s.wing) / WING_SIZE);
  const drive = enemyWorks(s, 'drive') === 0 ? DRIVE_LOST_PERCENT : 100;
  return Math.round((enemyWorks(s, from) * core * wing * drive) / 10_000);
}
