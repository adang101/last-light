/**
 * What a hand-played defense is built from, and the odds the warning strip shows (the same formula as a mission's
 * briefing). A defense is fought on the hex's own ground with the settlement's stationed soldiers.
 */
import { DEFENSE_INTEL } from '../../data/aegis/balance';
import { BATTLE_MAP_SIZE } from '../../data/missions/balance';
import {
  AEGIS_SITE_BIOME,
  AEGIS_SITE_FEATURES,
  BIOME_BY_TERRAIN,
} from '../../data/missions/garrison';
import type { Pod } from '../../data/missions/garrison';
import type { ClassId, RankId } from '../types';
import type { Attack, ColonyState } from '../colony/types';
import { parseHexKey } from '../eden/hex';
import { crewOf, edenIndex, ownerOf } from '../eden/rules';
import { autoPoints } from '../campaign/trust';
import { missionOdds } from '../missions/autoresolve';
import { battleBonuses } from '../research/bonuses';
import type { BattleBonuses } from '../research/bonuses';
import type { Odds } from '../missions/autoresolve';
import { attackPods, attackStrength } from './counterattack';
import { hexGarrison } from './garrison';

/** The battle of an attack waiting at contact: the M1 battle's inputs, as for `missionBattleSpec`. */
export interface DefenseBattleSpec {
  /** The attack's id: `openBattle` and `reportBattle` take it as their `missionId`. */
  missionId: string;
  kind: 'defense';
  battleSeed: number;
  biome: string;
  missionType: string;
  mapSize: { width: number; height: number };
  /** The attacking force as pods of M1 enemy ids. */
  pods: Pod[];
  squad: {
    id: string;
    classId: ClassId;
    rank: RankId;
    weaponMark: number;
    armorMark: number;
    wounded: boolean;
  }[];
  /** What research and officer trust add to the battle (M4a). */
  bonuses: BattleBonuses;
  /** Defenses standing on the hex: crewed Turret Nests fire in the battle and a Wall gives cover. */
  turrets: number;
  walls: number;
}

/** The defense battle of an attack at contact; null for any other attack (or none). */
export function defenseBattleSpec(state: ColonyState, attackId: string): DefenseBattleSpec | null {
  const a = state.aegis.attacks.find((x) => x.id === attackId);
  if (!a || a.status !== 'awaiting_battle' || a.hex === null) return null;
  const index = edenIndex(state.eden);
  const h = index.get(a.hex);
  const at = parseHexKey(a.hex);
  const owner = at ? ownerOf(state.eden, at.q, at.r) : undefined;
  const crewed = owner ? crewOf(state, owner) : new Set<string>();
  const biome =
    h && h.feature !== undefined && AEGIS_SITE_FEATURES.includes(h.feature)
      ? AEGIS_SITE_BIOME
      : BIOME_BY_TERRAIN[h?.terrain ?? 'canyon'];
  return {
    missionId: a.id,
    kind: 'defense',
    battleSeed: a.battleSeed,
    biome,
    missionType: 'eliminate',
    mapSize: { width: BATTLE_MAP_SIZE, height: BATTLE_MAP_SIZE },
    pods: attackPods(a.tier),
    squad: a.soldierIds.flatMap((id) => {
      const rec = state.colonists.find((c) => c.id === id)?.soldier;
      return rec
        ? [
            {
              id,
              classId: rec.classId,
              rank: rec.rank,
              weaponMark: rec.weaponMark,
              armorMark: rec.armorMark,
              wounded: rec.woundedUntil > state.minute,
            },
          ]
        : [];
    }),
    bonuses: battleBonuses(state, a.soldierIds),
    turrets: h?.improvement === 'turret_nest' && crewed.has(a.hex) ? 1 : 0,
    walls: h?.improvement === 'wall' ? 1 : 0,
  };
}

export interface DefenseOdds extends Odds {
  /** The hex's garrison strength and the force's (with local pressure), as the formula sees them. */
  strength: number;
  force: number;
}

/** What Auto would give right now: the garrison's odds against the force, for the warning strip. */
export function defenseOdds(
  state: ColonyState,
  a: Pick<Attack, 'tier' | 'hex'> & Partial<Pick<Attack, 'garrison'>>,
): DefenseOdds | null {
  if (a.hex === null) return null;
  // Auto fights with the garrison as it stood when the warning began (an attack without one: as it stands).
  const strength =
    a.garrison !== undefined && a.garrison > 0
      ? a.garrison
      : hexGarrison(state, a.hex, state.minute).total;
  const force = attackStrength(state, a);
  const odds = missionOdds({
    strength,
    garrison: force,
    intel: DEFENSE_INTEL,
    doctrine: 'standard',
    alertTier: a.tier,
    bonus: autoPoints(state),
  });
  return { ...odds, strength, force };
}
