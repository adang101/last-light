/** Build battle units from game data (class + weapon + armor, enemy defs) and query helpers. */
import { ARMOR, CLASSES, ENEMIES, WEAPONS } from '../../data';
import { BOSS_UNITS, PLOUGH_UNITS } from '../../data/enemies';
import { abilitiesOf } from '../../data/abilities';
import {
  ARMOR_MARK_ARMOR,
  ARMOR_MARK_HP,
  ATTACHMENT_EFFECT,
  UTILITY_EFFECT,
  WEAPON_MARK_AIM,
  WEAPON_MARK_DAMAGE,
} from '../../data/gear/items';
import {
  AP_PER_TURN,
  CLASS_STATS,
  ENEMY_STATS,
  MOBILITY_BASE,
  SMG_MOBILITY_BONUS,
  SOLDIER_BASE_DEFENSE,
  SOLDIER_BASE_HP,
} from './constants';
import type { BattleState, BattleUnit, Pos, SquadMember, UnitWeapon } from './types';

function weaponOf(id: string): UnitWeapon {
  const w = WEAPONS.find((x) => x.id === id);
  if (!w) throw new Error(`unknown weapon ${id}`);
  return {
    id: w.id,
    nameKey: w.nameKey,
    damage: [w.damage[0], w.damage[1]],
    range: w.range,
    type: w.type,
  };
}

export function createSoldier(member: SquadMember, pos: Pos): BattleUnit {
  const stats = CLASS_STATS[member.classId];
  const cls = CLASSES.find((c) => c.id === member.classId);
  if (!stats || !cls) throw new Error(`class ${member.classId} is not available in M1`);
  const armor = ARMOR.find((a) => a.id === cls.armorId);
  if (!armor) throw new Error(`unknown armor ${cls.armorId}`);
  const weaponId = member.weaponId ?? stats.defaultWeaponId;
  const def = WEAPONS.find((w) => w.id === weaponId);
  if (!def) throw new Error(`unknown weapon ${weaponId}`);
  const wMark = Math.min(3, Math.max(1, Math.floor(member.weaponMark ?? 1))) - 1;
  const aMark = Math.min(3, Math.max(1, Math.floor(member.armorMark ?? 1))) - 1;
  const hp = SOLDIER_BASE_HP + armor.hp + (ARMOR_MARK_HP[aMark] as number);
  // Attachments and the utility item fold into the stats (a Scope is +10 aim, a Plating +1 armor, ...).
  let aim = stats.aim + (WEAPON_MARK_AIM[wMark] as number);
  let crit = stats.crit;
  let ammo = def.ammo;
  let damageMod: number = WEAPON_MARK_DAMAGE[wMark] as number;
  let armorMod: number = ARMOR_MARK_ARMOR[aMark] as number;
  for (const a of member.attachments ?? []) {
    const e = ATTACHMENT_EFFECT[a];
    aim += e?.aim ?? 0;
    crit += e?.crit ?? 0;
    damageMod += e?.damage ?? 0;
    if (ammo !== null) ammo += e?.ammo ?? 0;
  }
  const util = member.utility ? UTILITY_EFFECT[member.utility] : undefined;
  armorMod += util?.armor ?? 0;
  if (ammo !== null) ammo += util?.ammo ?? 0;
  const abilities =
    member.rank !== undefined ? abilitiesOf(member.classId, member.rank, member.picks ?? {}) : [];
  const medkits = stats.medkits + (abilities.includes('steady_hands') ? 1 : 0);
  // Demolisher: one extra rocket.
  if (ammo !== null && abilities.includes('hammer_drill')) ammo += 1;
  const mobility =
    MOBILITY_BASE +
    armor.mobility +
    stats.mobilityMod +
    (weaponId === 'smg12' ? SMG_MOBILITY_BONUS : 0);
  return {
    id: member.id,
    team: 'player',
    defId: member.classId,
    classId: member.classId,
    nameKey: cls.nameKey,
    callsign: member.callsign,
    pos: { ...pos },
    status: 'active',
    hp,
    maxHp: hp,
    shield: 0,
    maxShield: 0,
    armor: armor.armor + armorMod,
    aim,
    defense: SOLDIER_BASE_DEFENSE,
    mobility,
    will: stats.will + (util?.commsWill ?? 0),
    crit,
    weapon: withDamage(weaponOf(weaponId), damageMod),
    ammo,
    maxAmmo: ammo,
    ap: AP_PER_TURN,
    hunkered: false,
    overwatch: false,
    panicked: false,
    grit: false,
    bleedTurns: null,
    shieldBroken: 0,
    hitThisRound: false,
    medkits,
    podId: null,
    fleeing: false,
    ...(member.rank !== undefined ? { rank: member.rank } : {}),
    ...(abilities.length > 0 ? { abilities } : {}),
  };
}

function withDamage(w: UnitWeapon, mod: number): UnitWeapon {
  if (mod === 0) return w;
  return { ...w, damage: [Math.max(1, w.damage[0] + mod), Math.max(1, w.damage[1] + mod)] };
}

/** The static defense a Turret Nest puts on the squad's side: HP, aim and weapon of a rifle-class gun, no moves. */
export const TURRET_DEF_ID = 'turret';
export const TURRET_HP = 6;

/**
 * A Turret Nest in a defense battle: a player-team unit that never moves or takes orders, always on Overwatch
 * (re-armed every player phase), and is not a soldier (no class, not in the result, not needed to avoid defeat).
 */
export function createTurret(id: string, pos: Pos): BattleUnit {
  const stats = CLASS_STATS.rifleman;
  if (!stats) throw new Error('turret needs the rifleman stats');
  const weapon = weaponOf(stats.defaultWeaponId);
  return {
    id,
    team: 'player',
    defId: TURRET_DEF_ID,
    classId: null,
    nameKey: 'battle.unit.turret',
    callsign: null,
    pos: { ...pos },
    status: 'active',
    hp: TURRET_HP,
    maxHp: TURRET_HP,
    shield: 0,
    maxShield: 0,
    armor: 0,
    aim: stats.aim,
    defense: SOLDIER_BASE_DEFENSE,
    mobility: 0,
    will: 100,
    crit: stats.crit,
    weapon,
    ammo: null,
    maxAmmo: null,
    ap: 0,
    hunkered: false,
    overwatch: true,
    panicked: false,
    grit: false,
    bleedTurns: null,
    shieldBroken: 0,
    hitThisRound: false,
    medkits: 0,
    podId: null,
    fleeing: false,
  };
}

export const isTurret = (u: Pick<BattleUnit, 'defId' | 'team'>): boolean =>
  u.team === 'player' && u.defId === TURRET_DEF_ID;

export function createEnemy(id: string, defId: string, pos: Pos, podId: string): BattleUnit {
  const def =
    ENEMIES.find((e) => e.id === defId) ??
    BOSS_UNITS.find((e) => e.id === defId) ??
    PLOUGH_UNITS.find((e) => e.id === defId);
  const stats = ENEMY_STATS[defId];
  if (!def || !stats || def.hp === null || !def.attack.damage) {
    throw new Error(`enemy ${defId} is not available in M1`);
  }
  return {
    id,
    team: 'enemy',
    defId,
    classId: null,
    nameKey: def.nameKey,
    callsign: null,
    pos: { ...pos },
    status: 'active',
    hp: def.hp,
    maxHp: def.hp,
    shield: def.shield ?? 0,
    maxShield: def.shield ?? 0,
    armor: def.armor ?? 0,
    aim: stats.aim,
    defense: stats.defense,
    mobility: stats.mobility,
    will: 100,
    crit: stats.crit,
    weapon: {
      id: `${defId}_attack`,
      nameKey: def.attack.nameKey,
      damage: [def.attack.damage[0], def.attack.damage[1]],
      range: stats.range,
      type: stats.damageType,
    },
    ammo: null,
    maxAmmo: null,
    ap: AP_PER_TURN,
    hunkered: false,
    overwatch: false,
    panicked: false,
    grit: false,
    bleedTurns: null,
    shieldBroken: 0,
    hitThisRound: false,
    medkits: 0,
    podId,
    ...(defId === 'kel_vas' ? { boss: true } : {}),
    ...(defId === 'stalker' ? { cloaked: true } : {}),
    fleeing: false,
  };
}

// ---------- queries ----------

export function getUnit(state: BattleState, id: string): BattleUnit | undefined {
  return state.units.find((u) => u.id === id);
}

export function isAlive(u: BattleUnit): boolean {
  return u.status !== 'dead';
}

/** On the map: active or downed (dead and evacuated units are gone from the board). */
export function isOnBoard(u: BattleUnit): boolean {
  return u.status === 'active' || u.status === 'downed';
}

/** The squad's units that stand and see (not downed, not dead): soldiers and static turrets. */
export function activeSoldiers(state: BattleState): BattleUnit[] {
  return state.units.filter((u) => u.team === 'player' && u.status === 'active');
}

/** Soldiers that can act: the squad without its turrets (the battle is lost when none is left). */
export function activeRoster(state: BattleState): BattleUnit[] {
  return activeSoldiers(state).filter((u) => !isTurret(u));
}

export function livingEnemies(state: BattleState): BattleUnit[] {
  return state.units.filter((u) => u.team === 'enemy' && u.status !== 'dead');
}

/** Living unit standing on a tile (downed soldiers still occupy their tile). */
export function unitAt(state: BattleState, p: Pos): BattleUnit | undefined {
  return state.units.find((u) => isOnBoard(u) && u.pos.x === p.x && u.pos.y === p.y);
}
