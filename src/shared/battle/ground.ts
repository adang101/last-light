/**
 * The ground war in battle (M4e): the support units a squad brings (recon drone, turret kit, Mule, Bulldog) and the Cinder
 * drop's landing. Pure functions applied to a fresh battle by the mission builder; the same spec always gives the same battle.
 */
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
  TURRET_KIT_DAMAGE,
  TURRET_KIT_TURRETS,
} from '../../data/ground/balance';
import { refreshKnowledge } from './engine';
import { markExploredFrom } from './explore';
import { isWalkable } from './grid';
import { activeSoldiers, createTurret, unitAt } from './units';
import type { BattleState, BattleUnit, Pos, UnitWeapon } from './types';

type Range2 = UnitWeapon['damage'];

const key = (p: Pos): string => `${p.x},${p.y}`;

/** Open tiles in order of distance from `from` (ties by row then column): walkable, empty, not a landing marker. */
function openTilesNear(state: BattleState, from: Pos, taken: ReadonlySet<string>): Pos[] {
  const out: Pos[] = [];
  const { width, height } = state.grid;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = { x, y };
      if (!isWalkable(state.grid, p) || unitAt(state, p) || taken.has(key(p))) continue;
      out.push(p);
    }
  }
  const d = (p: Pos): number => (p.x - from.x) ** 2 + (p.y - from.y) ** 2;
  return out.sort((a, b) => d(a) - d(b) || a.y - b.y || a.x - b.x);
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
  const taken = new Set<string>();
  const place = (n: number): Pos[] => {
    // Beside the squad, not on a spawn tile.
    const spots = openTilesNear(state, anchor, taken)
      .filter((p) => !soldiers.some((s) => s.pos.x === p.x && s.pos.y === p.y))
      .slice(0, n);
    for (const p of spots) taken.add(key(p));
    return spots;
  };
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
  const taken = new Set<string>();
  const tiles = openTilesNear(state, centre, taken);
  const zone = tiles.filter(clear);
  const pool = zone.length >= soldiers.length ? zone : tiles;
  // A tight group: the first tile, then the open tiles nearest it.
  const first = pool[0];
  if (!first) return;
  const near = [...pool].sort(
    (a, b) =>
      (a.x - first.x) ** 2 + (a.y - first.y) ** 2 - ((b.x - first.x) ** 2 + (b.y - first.y) ** 2) ||
      a.y - b.y ||
      a.x - b.x,
  );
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
