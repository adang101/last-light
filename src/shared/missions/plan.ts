import { FORWARD_RECON_AUTO_POINTS } from '../../data/soldiers/balance';
import { hasAbility as soldierHas } from '../soldiers/ranks';
import { STORY_BOSS_CHANCE_MAX, STORY_CHANCE_MAX } from '../../data/missions/balance';
import { siteAtHex, storyGarrison } from '../campaign/sites';
import { BATTLE_MAX_MINUTES } from '../../data/missions/balance';
import { garrisonPods, garrisonValue, scavengerPods } from '../../data/missions/garrison';
import type { Pod } from '../../data/missions/garrison';
import { hexDistance, parseHexKey } from '../eden/hex';
import { hexAt, edenIndex, inAegisZone } from '../eden/rules';
import type { ColonyState, Doctrine, IntelLevel, Mission, MissionKind } from '../colony/types';
import { autoPoints } from '../campaign/trust';
import { factorsOf } from '../ground/effects';
import { CALL_CHANCE_MAX, HARD_LIGHT_ENGINEER } from '../../data/calls';
import { callGarrisonShare } from '../calls/state';
import { callPods, callStrength, callWave, scaledPods } from '../calls/garrison';
import { callOddsChance, callOf } from '../calls/mission';
import { alertTier } from './alert';
import { missionOdds } from './autoresolve';
import type { Odds } from './autoresolve';
import { intelOf } from './intel';
import { fighting, squadStrength } from './squad';
import { timeoutResolveAt } from './timeout';
import { handField } from './handField';
import { HAND_FIELD_ELITE } from '../../data/missions/balance';

/** The garrison of a target hex for a mission kind (Gather scales with the distance from the nearest base). */
export function garrisonOf(
  s: Pick<ColonyState, 'eden' | 'campaign' | 'aegis' | 'colonists' | 'minute' | 'calls'>,
  kind: MissionKind,
  hexKey: string,
): Pod[] {
  // A story site's own mission fights the garrison the story put there (M3e).
  const story = storyGarrison(s.campaign, kind, hexKey);
  if (story) return story;
  const h = hexAt(edenIndex(s.eden), hexKey);
  const target = parseHexKey(hexKey);
  // A crash site or a pod landing is watched by scavengers, never a heavy (M4j).
  if (kind === 'recovery' || kind === 'pickup') {
    return scavengerPods(kind, alertTier(s), target !== null && inAegisZone(s.eden.hexes, target));
  }
  let distance = 1;
  if (target) {
    const bases = s.eden.settlements.length > 0 ? s.eden.settlements : [];
    const from = bases.length > 0 ? bases : [parseHexKey(s.eden.landing) ?? { q: 0, r: 0 }];
    distance = Math.min(...from.map((b) => hexDistance(b, target)));
  }
  const pods = garrisonPods(kind, h?.feature, distance, alertTier(s));
  // A call let go may have the region's garrisons up for a while (M4k).
  const share = h ? callGarrisonShare(s, h.region) : 0;
  return share > 0 ? scaledPods(pods, 1 + share) : pods;
}

/** The Aegis unit an Elite presence adds to a battle fought by hand (the formula counts it as a share instead). */
export const ELITE_UNIT = 'hierarch';

/** The units a mission's battle can put on the board: its pods, and a call's second wave. */
export function battleUnits(
  s: Parameters<typeof garrisonOf>[0],
  m: Pick<Mission, 'kind' | 'hex' | 'modifiers' | 'callId'>,
): number {
  const call = callOf(s, m);
  const wave = call ? (callWave(call)?.length ?? 0) : 0;
  return battlePods(s, m).reduce((n, pod) => n + pod.length, wave);
}

/**
 * The pods a mission's battle fields: the garrison (by hand, the `share` of it on the field: see `handField`), with a
 * Castellan in the strongest pod under an Elite presence, whatever the share.
 */
export function battlePods(
  s: Parameters<typeof garrisonOf>[0],
  m: Pick<Mission, 'kind' | 'hex' | 'modifiers' | 'callId'>,
  share = 1,
): Pod[] {
  const call = callOf(s, m);
  if (call) return callPods(call, true);
  const garrison = garrisonOf(s, m.kind, m.hex);
  const elite = m.modifiers?.includes('elite') === true;
  // By hand (a share below the whole), the Castellan to come takes its place in the field's strength.
  const total = garrisonValue(garrison);
  const taken = elite && total > 0 ? HAND_FIELD_ELITE.counted * garrisonValue([[ELITE_UNIT]]) : 0;
  const pods =
    share < 1
      ? handField(garrison, Math.max(share * HAND_FIELD_ELITE.floor, share - taken / total))
      : garrison;
  if (!elite || pods.length === 0) return pods;
  const value = (p: Pod) => garrisonValue([p]);
  const host = pods.reduce((best, p, i) => (value(p) > value(pods[best]!) ? i : best), 0);
  return pods.map((p, i) => (i === host ? [...p, ELITE_UNIT] : [...p]));
}

export interface MissionOdds extends Odds {
  strength: number;
  garrison: number;
}

/**
 * The odds of a squad against a target: S from the soldiers' records, G from the garrison, the intel level given,
 * the doctrine and the Alert tier. Used for the launch briefing and for the roll itself.
 */
const forwardRecon = (r: Parameters<typeof soldierHas>[0]): boolean =>
  soldierHas(r, 'forward_recon');

export function oddsFor(
  s: ColonyState,
  m: Pick<Mission, 'kind' | 'hex' | 'soldierIds' | 'supportId' | 'doctrine'> &
    Partial<Pick<Mission, 'modifiers' | 'event' | 'support' | 'callId'>>,
  intel: IntelLevel,
  minute: number,
  /** The roll itself: what a false call hides is counted. Never true for what the player is shown. */
  reveal = false,
): MissionOdds {
  const records = m.soldierIds.flatMap((id) => {
    const c = s.colonists.find((x) => x.id === id);
    return c?.soldier ? [fighting(c)] : [];
  });
  const strength = squadStrength(records, m.supportId, minute);
  // The ground war (M4e): modifiers (Night +10%, Storm +10%, Elite +25%, Hostages +15% of G), an event's choice and support.
  const f = factorsOf(m);
  const call = callOf(s, m);
  // An Engineer makes shorter work of a hard light pylon.
  const eased =
    call?.twist === 'hard_light' && records.some((r) => r.classId === 'engineer')
      ? HARD_LIGHT_ENGINEER
      : 0;
  const garrison =
    (call
      ? callStrength(call, s.campaign.act, reveal)
      : garrisonValue(garrisonOf(s, m.kind, m.hex))) *
    (1 + f.garrison - eased);
  // A story site's own mission is capped: 75% (the finale's boss, 50%).
  const site =
    !call && storyGarrison(s.campaign, m.kind, m.hex) ? siteAtHex(s.campaign, m.hex) : undefined;
  const odds = missionOdds({
    ...(site ? { maxChance: site.boss ? STORY_BOSS_CHANCE_MAX : STORY_CHANCE_MAX } : {}),
    ...(call ? { maxChance: CALL_CHANCE_MAX } : {}),
    strength,
    garrison,
    intel,
    doctrine: m.doctrine as Doctrine,
    alertTier: alertTier(s),
    // Okafor-Reyes's trust (High): +2 points on Auto; a Pathfinder's Forward Recon adds its own
    bonus:
      autoPoints(s) +
      (records.some(forwardRecon) ? FORWARD_RECON_AUTO_POINTS : 0) +
      f.chance +
      (call ? callOddsChance(call) : 0),
  });
  return { ...odds, strength, garrison };
}

/**
 * The odds a launch would have, judged as the roll will judge them: with the intel the hex will have when the squad
 * arrives (`intelAt`, default `minute`) and the wounds the soldiers will have then (`rollAt`, default `minute`).
 */
export function briefingOdds(
  s: ColonyState,
  m: Pick<Mission, 'kind' | 'hex' | 'soldierIds' | 'supportId' | 'doctrine'> &
    Partial<Pick<Mission, 'modifiers' | 'event' | 'support' | 'callId'>>,
  minute: number,
  at: { intelAt?: number; rollAt?: number } = {},
): MissionOdds {
  return oddsFor(s, m, intelOf(s, m.hex, at.intelAt ?? minute), at.rollAt ?? minute);
}

export interface FieldOdds {
  odds: MissionOdds;
  /**
   * True when the figure is what an unattended squad would roll (a hand-played mission that nobody fights goes in on
   * Cautious); false when it is the mission's own doctrine (an auto mission).
   */
  ifLeftAlone: boolean;
}

/**
 * The odds of a mission in the field as its roll will see them: the intel it arrived with (what it will arrive with,
 * until then), the wounds at the minute it is rolled, and for a hand-played mission the Cautious doctrine a timeout
 * forces. Null once the mission has resolved.
 */
export function fieldOdds(s: ColonyState, m: Mission, minute: number): FieldOdds | null {
  if (m.result) return null;
  const intel = m.status === 'outbound' ? intelOf(s, m.hex, m.arriveAt) : m.intel;
  const manual = m.mode === 'manual' && m.status !== 'working';
  let rollAt = minute;
  if (m.status === 'working' && m.completeAt !== null) rollAt = m.completeAt;
  else if (m.status === 'in_battle' && m.openedAt !== null)
    rollAt = m.openedAt + BATTLE_MAX_MINUTES;
  else if (m.status === 'awaiting_battle') rollAt = timeoutResolveAt(m) ?? minute;
  else if (m.status === 'outbound' && m.completeAt !== null) rollAt = m.completeAt;
  else if (m.status === 'outbound')
    rollAt = timeoutResolveAt({ kind: m.kind, contactAt: m.arriveAt }) ?? minute;
  const doctrine = manual ? 'cautious' : m.doctrine;
  return {
    odds: oddsFor(s, { ...m, doctrine }, intel, Math.max(minute, rollAt)),
    ifLeftAlone: manual,
  };
}
