import { garrisonPods, garrisonValue } from '../../data/missions/garrison';
import type { Pod } from '../../data/missions/garrison';
import { hexDistance, parseHexKey } from '../eden/hex';
import { hexAt, edenIndex } from '../eden/rules';
import type { ColonyState, Doctrine, IntelLevel, Mission, MissionKind } from '../colony/types';
import { alertTier } from './alert';
import { missionOdds } from './autoresolve';
import type { Odds } from './autoresolve';
import { intelOf } from './intel';
import { squadStrength } from './squad';

/** The garrison of a target hex for a mission kind (Gather scales with the distance from the nearest base). */
export function garrisonOf(s: Pick<ColonyState, 'eden'>, kind: MissionKind, hexKey: string): Pod[] {
  const h = hexAt(edenIndex(s.eden), hexKey);
  const target = parseHexKey(hexKey);
  let distance = 1;
  if (target) {
    const bases = s.eden.settlements.length > 0 ? s.eden.settlements : [];
    const from = bases.length > 0 ? bases : [parseHexKey(s.eden.landing) ?? { q: 0, r: 0 }];
    distance = Math.min(...from.map((b) => hexDistance(b, target)));
  }
  return garrisonPods(kind, h?.feature, distance);
}

export interface MissionOdds extends Odds {
  strength: number;
  garrison: number;
}

/**
 * The odds of a squad against a target: S from the soldiers' records, G from the garrison, the intel level given,
 * the doctrine and the Alert tier. Used for the launch briefing and for the roll itself.
 */
export function oddsFor(
  s: ColonyState,
  m: Pick<Mission, 'kind' | 'hex' | 'soldierIds' | 'supportId' | 'doctrine'>,
  intel: IntelLevel,
  minute: number,
): MissionOdds {
  const records = m.soldierIds.flatMap((id) => {
    const r = s.colonists.find((c) => c.id === id)?.soldier;
    return r ? [r] : [];
  });
  const strength = squadStrength(records, m.supportId, minute);
  const garrison = garrisonValue(garrisonOf(s, m.kind, m.hex));
  const odds = missionOdds({
    strength,
    garrison,
    intel,
    doctrine: m.doctrine as Doctrine,
    alertTier: alertTier(s),
  });
  return { ...odds, strength, garrison };
}

/** The odds a launch would have now, with the intel the hex has at `minute` (the briefing's odds bar). */
export function briefingOdds(
  s: ColonyState,
  m: Pick<Mission, 'kind' | 'hex' | 'soldierIds' | 'supportId' | 'doctrine'>,
  minute: number,
): MissionOdds {
  return oddsFor(s, m, intelOf(s, m.hex, minute), minute);
}
