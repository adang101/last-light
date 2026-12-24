/**
 * What the board shows for abilities (pure): which art a unit wears, its status markers, the tile decals the state
 * calls for, and the effect each event plays. `AbilityFx` and `UnitSprite` draw it; nothing here touches Phaser.
 */
import { getAbility } from '../../data/abilities';
import { getUnit, isOnBoard } from '../../shared/battle';
import type { BattleEvent, BattleState, BattleUnit, Pos } from '../../shared/battle';
import { canSeeFrom } from '../../shared/battle/combat';
import { artKindOfUnit } from '../art/unitArt';
import type { ArtKind } from '../art/unitArt';
import { ABILITY_AURA } from './fxArt';
import { pixelKindOfUnit, type PixelUnitKind } from '../pixel/atlas';
import type { AuraId, DecalId, StatusId } from './fxArt';

/** The art kind a unit wears now: a Stalker's cloak until a Scan reveals it, a Bulwark's rage, a Breaker's broken legs. */
export function unitArtKind(
  u: Pick<BattleUnit, 'defId' | 'team' | 'cloaked' | 'enraged' | 'legsDown' | 'revealed'>,
): ArtKind {
  return artKindOfUnit({
    defId: u.defId,
    team: u.team,
    cloaked: u.cloaked === true && u.revealed !== true,
    enraged: u.enraged === true,
    legsDown: u.legsDown === true,
  });
}

/** The pixel kind a unit wears now (same state looks as `unitArtKind`; Kel-Vas and the Pale have their own). */
export function unitPixelKind(
  u: Pick<BattleUnit, 'defId' | 'team' | 'cloaked' | 'enraged' | 'legsDown' | 'revealed'> &
    Partial<Pick<BattleUnit, 'id' | 'nameKey' | 'cinder' | 'hp' | 'maxHp'>>,
  /** The Plough's core stands open (`coreExposed`). */
  exposed = false,
): PixelUnitKind {
  return pixelKindOfUnit({
    defId: u.defId,
    team: u.team,
    ...(u.id !== undefined ? { id: u.id } : {}),
    ...(u.nameKey !== undefined ? { nameKey: u.nameKey } : {}),
    ...(u.cinder === true ? { cinder: true } : {}),
    ...(u.hp !== undefined && u.maxHp !== undefined ? { hp: u.hp, maxHp: u.maxHp } : {}),
    exposed,
    cloaked: u.cloaked === true && u.revealed !== true,
    enraged: u.enraged === true,
    legsDown: u.legsDown === true,
  });
}

/** Kinds that have their own cloaked look: the unit's tint is then not applied (the boss still shimmers). */
export const hasOwnCloakArt = (kind: ArtKind): boolean => kind === 'stalker_cloak';

/** Buffs the current turn's abilities put on units (from the action log: a flag could not say which buff it was). */
export function turnBuffs(state: BattleState): Map<string, StatusId[]> {
  const out = new Map<string, StatusId[]>();
  const add = (id: string, s: StatusId): void => {
    const list = out.get(id) ?? [];
    if (!list.includes(s)) list.push(s);
    out.set(id, list);
  };
  const squad = state.units.filter(
    (u) => u.team === 'player' && isOnBoard(u) && u.status === 'active',
  );
  for (const l of state.actionLog) {
    if (l.turn !== state.turn || l.action.type !== 'ability') continue;
    const a = l.action;
    switch (a.abilityId) {
      case 'stim':
        if (a.targetId) add(a.targetId, 'stim');
        break;
      case 'rally':
        if (a.targetId) add(a.targetId, 'rallied');
        break;
      case 'coordinated_fire':
      case 'fall_back':
        for (const u of squad) add(u.id, 'rallied');
        break;
      case 'covering_advance': {
        const caster = getUnit(state, a.unitId);
        const range = getAbility('covering_advance')?.range ?? 4;
        for (const u of squad) {
          if (
            caster &&
            Math.max(Math.abs(u.pos.x - caster.pos.x), Math.abs(u.pos.y - caster.pos.y)) <= range
          ) {
            add(u.id, 'covering');
          }
        }
        break;
      }
      default:
        break;
    }
  }
  return out;
}

/** The status markers over a unit, most important first. */
export function statusIds(
  u: BattleUnit,
  buffs: ReadonlyMap<string, StatusId[]> = new Map(),
): StatusId[] {
  const out: StatusId[] = [];
  if (u.suppressed) out.push('suppressed');
  if (u.marked) out.push('marked');
  if (u.cloaked && u.revealed && u.defId !== 'kel_vas') out.push('revealed');
  else if (u.cloaked && u.defId === 'stalker') out.push('cloaked');
  if (u.enraged) out.push('enraged');
  if (u.legsDown) out.push('legs_down');
  if (u.shieldBroken > 0) out.push('shield_broken');
  if (u.killZone && u.overwatch) out.push('kill_zone');
  for (const b of buffs.get(u.id) ?? []) if (!out.includes(b)) out.push(b);
  return out;
}

export interface Decal {
  id: DecalId;
  pos: Pos;
}

const OVERWATCH_REACH = 5;

/** Tiles in a unit's sight within `reach` (the overwatch cone). */
function sightTiles(state: BattleState, from: Pos, reach: number): Pos[] {
  const out: Pos[] = [];
  for (
    let y = Math.max(0, from.y - reach);
    y <= Math.min(state.grid.height - 1, from.y + reach);
    y++
  ) {
    for (
      let x = Math.max(0, from.x - reach);
      x <= Math.min(state.grid.width - 1, from.x + reach);
      x++
    ) {
      if (x === from.x && y === from.y) continue;
      const tile = state.grid.tiles[y]?.[x];
      if (tile === undefined || tile === 'full' || tile === 'destructible') continue;
      if (canSeeFrom(state, from, { x, y }, reach)) out.push({ x, y });
    }
  }
  return out;
}

/** The decals the board state calls for now: overwatch and Kill Zone cones of the squad, and Shield Domes. */
export function boardDecals(state: BattleState): Decal[] {
  const out: Decal[] = [];
  for (const u of state.units) {
    if (u.team !== 'player' || u.status !== 'active' || !u.overwatch) continue;
    const id: DecalId = u.killZone ? 'kill_zone' : 'overwatch';
    for (const pos of sightTiles(state, u.pos, OVERWATCH_REACH)) out.push({ id, pos });
  }
  for (const d of state.domes ?? []) {
    if (d.turns <= 0) continue;
    for (let y = d.pos.y - d.radius; y <= d.pos.y + d.radius; y++) {
      for (let x = d.pos.x - d.radius; x <= d.pos.x + d.radius; x++) {
        if (state.grid.tiles[y]?.[x] !== undefined) out.push({ id: 'dome', pos: { x, y } });
      }
    }
  }
  return out;
}

/** The decal a targeting preview shows on the tiles an ability could be aimed at (null: none). */
export function previewDecal(abilityId: string): DecalId | null {
  switch (abilityId) {
    case 'field_turret':
    case 'fabricate_turrets':
      return 'field_turret';
    case 'repair_cover':
      return 'rebuilt';
    case 'shield_dome':
      return 'dome';
    case 'shadowstep':
      return 'drop_zone';
    default:
      return null;
  }
}

/** Tiles of the area an ability affects around the picked point or target (the preview of the blast or cone). */
export function areaTiles(
  state: BattleState,
  abilityId: string,
  at: Pos,
): { id: DecalId; tiles: Pos[] } | null {
  const around = (r: number): Pos[] => {
    const out: Pos[] = [];
    for (let y = at.y - r; y <= at.y + r; y++)
      for (let x = at.x - r; x <= at.x + r; x++)
        if (state.grid.tiles[y]?.[x] !== undefined) out.push({ x, y });
    return out;
  };
  if (abilityId === 'suppressing_cone') return { id: 'suppress_cone', tiles: around(2) };
  if (abilityId === 'shield_dome') return { id: 'dome', tiles: around(2) };
  return null;
}

/** The aura ring a soldier's ability draws, and its radius in tiles. */
export function auraFor(abilityId: string): { id: AuraId; radius: number } | null {
  const id = ABILITY_AURA[abilityId];
  const def = getAbility(abilityId);
  if (!id || !def) return null;
  return { id, radius: def.range ?? 2 };
}

/** The effects one event plays (cues the board draws on top of the event player's own floating text). */
export type FxCue =
  | { kind: 'cast'; unitId: string; classId: string | null }
  | { kind: 'scan'; unitId: string }
  | { kind: 'dome'; pos: Pos; radius: number }
  | { kind: 'build'; pos: Pos; unitId: string | null }
  | { kind: 'rebuilt'; pos: Pos }
  | { kind: 'callin'; unitIds: string[] }
  | { kind: 'legs'; unitId: string }
  | { kind: 'enrage'; unitId: string }
  | { kind: 'shatter'; unitId: string }
  | { kind: 'splash'; unitId: string; targetIds: string[] };

export function cuesFor(e: BattleEvent, state: BattleState): FxCue[] {
  switch (e.type) {
    case 'ability_used': {
      const cues: FxCue[] = [];
      const caster = getUnit(state, e.unitId);
      cues.push({ kind: 'cast', unitId: e.unitId, classId: caster?.defId ?? null });
      if (e.abilityId === 'scan') cues.push({ kind: 'scan', unitId: e.unitId });
      return cues;
    }
    case 'dome_raised':
      return [{ kind: 'dome', pos: e.pos, radius: e.radius }];
    case 'turret_built':
      return [{ kind: 'build', pos: e.pos, unitId: e.turretId }];
    case 'cover_built':
      return [
        { kind: 'build', pos: e.pos, unitId: null },
        { kind: 'rebuilt', pos: e.pos },
      ];
    case 'enemy_called':
      return [{ kind: 'callin', unitIds: e.unitIds }];
    case 'legs_destroyed':
      return [{ kind: 'legs', unitId: e.unitId }];
    case 'enraged':
      return [{ kind: 'enrage', unitId: e.unitId }];
    case 'shield_broken':
      return [{ kind: 'shatter', unitId: e.unitId }];
    case 'splash':
      return [{ kind: 'splash', unitId: e.unitId, targetIds: e.targetIds }];
    default:
      return [];
  }
}
