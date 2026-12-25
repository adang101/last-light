/**
 * The ground war in battle (M4e): the support units a squad brings (recon drone, turret kit, Mule, Bulldog) and the Cinder
 * drop's landing. Pure functions applied to a fresh battle by the mission builder; the same spec always gives the same battle.
 */
import { getReachableTiles } from './movement';
import { isShielded } from './plough';
import {
  BULLDOG_ARMOR,
  BULLDOG_DAMAGE,
  BULLDOG_HP,
  DRONE_RANGE,
  DROP_AMMO_PENALTY,
  DROP_LANDING_AP,
  MULE_ARMOR,
  MULE_DAMAGE,
  MULE_HP,
  ORBITAL_STRIKE_DAMAGE,
  TURRET_KIT_DAMAGE,
  TURRET_KIT_TURRETS,
} from '../../data/ground/balance';
import { refreshKnowledge } from './engine';
import { markExploredFrom } from './explore';
import { isWalkable, stepNeighbors } from './grid';
import { activeSoldiers, createTurret, unitAt } from './units';
import type { BattleState, BattleUnit, Pos, UnitWeapon } from './types';

type Range2 = UnitWeapon['damage'];

const key = (p: Pos): string => `${p.x},${p.y}`;

/** The walkable tiles a soldier at `from` can walk to, nearest by steps first (`from` itself leads). */
function walkFrom(state: BattleState, from: Pos): Pos[] {
  const seen = new Set<string>([key(from)]);
  const out: Pos[] = [from];
  for (let i = 0; i < out.length; i++) {
    for (const p of stepNeighbors(state.grid, out[i] as Pos, (q) => isWalkable(state.grid, q))) {
      if (seen.has(key(p))) continue;
      seen.add(key(p));
      out.push(p);
    }
  }
  return out;
}

function gunner(
  id: string,
  pos: Pos,
  nameKey: string,
  hp: number,
  armor: number,
  damage: Range2,
): BattleUnit {
  const u = createTurret(id, pos);
  u.nameKey = nameKey as BattleUnit['nameKey'];
  u.hp = hp;
  u.maxHp = hp;
  u.armor = armor;
  u.weapon = { ...u.weapon, damage };
  return u;
}

/**
 * Bring the squad's support unit onto the battle. A recon drone shows every pod within `DRONE_RANGE` tiles of any
 * soldier; a turret kit sets two turrets down beside the squad; a Mule and a Bulldog are guns that hold their tile
 * (a Mule 20 HP and 1 armor, a Bulldog 35 HP and 3 armor) and never move.
 */
export function applySupportUnit(state: BattleState, supportId: string | null | undefined): void {
  if (!supportId) return;
  const soldiers = activeSoldiers(state);
  const anchor = soldiers[0]?.pos;
  if (!anchor) return;
  // Beside the squad by the walk (never the far side of a wall), on empty tiles.
  const place = (n: number): Pos[] =>
    walkFrom(state, anchor)
      .filter((p) => !unitAt(state, p))
      .slice(0, n);
  if (supportId === 'drone') {
    state.recon = DRONE_RANGE;
    refreshKnowledge(state);
  } else if (supportId === 'turret_kit') {
    place(TURRET_KIT_TURRETS).forEach((p, i) =>
      state.units.push(gunner(`k${i + 1}`, p, 'battle.unit.turret', 6, 0, TURRET_KIT_DAMAGE)),
    );
  } else if (supportId === 'mule') {
    for (const p of place(1))
      state.units.push(gunner('v1', p, 'battle.unit.mule', MULE_HP, MULE_ARMOR, MULE_DAMAGE));
  } else if (supportId === 'bulldog') {
    for (const p of place(1))
      state.units.push(
        gunner('v1', p, 'battle.unit.bulldog', BULLDOG_HP, BULLDOG_ARMOR, BULLDOG_DAMAGE),
      );
  }
}

/**
 * The Cinder drop's landing: the squad comes down in pods on open tiles around the middle of the map (the drop zone),
 * with one more AP on the landing turn and one round fewer in each weapon, and there is no evac zone (they are
 * collected by the next shuttle from the nearest settlement). Soldiers keep the order of the squad.
 */
export function applyDrop(state: BattleState): void {
  const soldiers = state.units.filter((u) => u.team === 'player' && u.classId !== null);
  const centre = { x: Math.floor(state.grid.width / 2), y: Math.floor(state.grid.height / 2) };
  // The pods come down beyond the guards' sight: tiles no living enemy stands within 5 tiles of, if the map has them.
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const clear = (p: Pos): boolean =>
    enemies.every((e) => (e.pos.x - p.x) ** 2 + (e.pos.y - p.y) ** 2 > 25);
  // Only ground joined to where the shuttle would have set them down, so a pod never lands somewhere sealed off.
  const start = soldiers[0]?.pos;
  if (!start) return;
  const open = walkFrom(state, start).filter((p) => {
    const u = unitAt(state, p);
    return !u || soldiers.includes(u);
  });
  const d = (p: Pos): number => (p.x - centre.x) ** 2 + (p.y - centre.y) ** 2;
  open.sort((a, b) => d(a) - d(b) || a.y - b.y || a.x - b.x);
  // Open ground first (every neighbour free to step to), so the team is not packed into a corner behind walls.
  const roomy = (p: Pos): boolean => stepNeighbors(state.grid, p).length === 8;
  const first = open.find((p) => clear(p) && roomy(p)) ?? open.find(clear) ?? open[0];
  if (!first) return;
  // A tight group: the first tile, then the tiles nearest it by the walk, out of the guards' sight where they can be.
  const free = new Set(open.map(key));
  const around = walkFrom(state, first).filter((p) => free.has(key(p)));
  const zone = around.filter(clear);
  const near = zone.length >= soldiers.length ? zone : around;
  soldiers.forEach((u, i) => {
    const at = near[i];
    if (at) u.pos = { ...at };
    u.cinder = true;
    u.ap += DROP_LANDING_AP;
    if (u.ammo !== null && u.maxAmmo !== null) u.ammo = Math.max(1, u.ammo - DROP_AMMO_PENALTY);
  });
  // No evac zone, and the landing zone's cleared ground is wherever they came down.
  if (state.pois) {
    state.pois = state.pois.filter((p) => p.tag !== 'extraction');
    if (state.pois.length === 0) delete state.pois;
  }
  for (const u of soldiers) markExploredFrom(state, u.pos, 0);
  refreshKnowledge(state);
}

/** How near an enemy a soldier who is moved to make room may be set down (tiles, Chebyshev). */
const ROOM_ENEMY_DIST = 6;

/**
 * Every soldier starts with a move. A large squad (and its support guns) can pack a tile in on all sides, as living units
 * block movement: such a soldier is set down on the nearest open tile by the walk from where they stood (the landing
 * zone's first) that leaves nobody boxed in, and no nearer an enemy than the squad already stands.
 */
export function makeRoom(state: BattleState, landingZone: readonly Pos[] = []): void {
  const soldiers = state.units.filter((u) => u.team === 'player' && u.classId !== null);
  const enemies = state.units.filter((u) => u.team === 'enemy');
  const enemyDist = (p: Pos): number =>
    Math.min(
      ...enemies.map((e) => Math.max(Math.abs(e.pos.x - p.x), Math.abs(e.pos.y - p.y))),
      Infinity,
    );
  const nearest = Math.min(ROOM_ENEMY_DIST, ...soldiers.map((u) => enemyDist(u.pos)));
  const boxed = () => soldiers.filter((u) => getReachableTiles(state, u.id, 1).length === 0);
  const zone = new Set(landingZone.map(key));
  const moved: BattleUnit[] = [];
  let stuck = boxed();
  while (stuck.length > 0) {
    const u = stuck[0]!;
    const from = u.pos;
    const open = walkFrom(state, from).filter((p) => !unitAt(state, p) && enemyDist(p) >= nearest);
    open.sort((a, b) => Number(zone.has(key(b))) - Number(zone.has(key(a))));
    const to = open.find((p) => {
      u.pos = { ...p };
      return boxed().length < stuck.length && getReachableTiles(state, u.id, 1).length > 0;
    });
    if (!to) {
      u.pos = from;
      break;
    }
    moved.push(u);
    stuck = boxed();
  }
  if (moved.length === 0) return;
  for (const u of moved) markExploredFrom(state, u.pos, 0);
  refreshKnowledge(state);
}

/**
 * The orbital strike fired before Take Command lands as the squad makes contact: every unit of the strongest pod loses
 * `ORBITAL_STRIKE_DAMAGE` (its shield first) and is left standing, on 1 HP at the least.
 */
export function applyOrbitalStrike(state: BattleState): void {
  const unitsOf = (ids: readonly string[]) => state.units.filter((u) => ids.includes(u.id));
  const weight = (ids: readonly string[]) =>
    unitsOf(ids).reduce((n, u) => n + u.maxHp + u.maxShield, 0);
  let target = state.pods[0];
  for (const pod of state.pods) {
    if (target && weight(pod.unitIds) > weight(target.unitIds)) target = pod;
  }
  for (const u of unitsOf(target?.unitIds ?? [])) {
    if (isShielded(state, u)) continue; // the Plough's core is under its legs (M4g)
    const soaked = Math.min(u.shield, ORBITAL_STRIKE_DAMAGE);
    u.shield -= soaked;
    u.hp = Math.max(1, u.hp - (ORBITAL_STRIKE_DAMAGE - soaked));
  }
}
