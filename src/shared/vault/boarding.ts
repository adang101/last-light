/**
 * Skiff boardings (M4c; bible: "Incident kinds", "Triggers"). From Act II's chapter 7 a share of the Aegis's
 * counterattacks board the *Ember* instead of striking a hex. They follow the counterattack rule: they only start while
 * the player is online (an offline one waits for their return, like a waiting counterattack). Point Defense may stop the
 * craft first; otherwise it clamps to a hull-ring room and its three constructs fight the crew there. Unfought, the
 * boarders cut into the next room toward the Bridge. Every roll is seeded from the campaign seed and the attack's id.
 */
import { BOARDING_FROM_CHAPTER, BOARDING_SHARE_PERCENT } from '../../data/vault/balance';
import { alertTierOf, actOf } from '../aegis/footprint';
import type { ColonyEvent, ColonyState, Incident, Room } from '../colony/types';
import { Rng, seedFromString } from '../rng';
import { numeric } from './crew';
import { pointDefenseStop } from './defense';
import { watchChances } from '../hangar/rules';
import { startIncident } from './incidents';
import { incidentsIn, isHullRing, isWrecked } from './rooms';

/** Do boardings happen yet: Act II or later and the story at chapter 7 or later. */
export function boardingsOpen(s: Pick<ColonyState, 'aegis' | 'campaign'>): boolean {
  // Act II's first Skiff is the story's (M4g): until it has been beaten, no counterattack boards.
  const first = s.campaign.act2?.boarding;
  if (first === 'pending' || first === 'active') return false;
  return actOf(s) >= 2 && s.campaign.chapter >= BOARDING_FROM_CHAPTER;
}

/** The percent of counterattacks that board at the current Alert tier (0 before chapter 7). */
export function boardingShare(s: ColonyState): number {
  if (!boardingsOpen(s)) return 0;
  const tier = Math.min(BOARDING_SHARE_PERCENT.length, Math.max(1, alertTierOf(s)));
  return BOARDING_SHARE_PERCENT[tier - 1] as number;
}

/** Does the counterattack `attackId` board the ship instead of striking a hex? Seeded, so every replay agrees. */
export function boardsInstead(s: ColonyState, attackId: string): boolean {
  const share = boardingShare(s);
  if (share <= 0) return false;
  return new Rng(seedFromString(`${s.seed}:boards:${attackId}`)).chance(share);
}

/** The hull-ring room a craft clamps to: seeded among the finished rooms on the surface row, the Bridge last. */
export function clampTarget(s: ColonyState, rng: Rng): Room | undefined {
  const ok = (r: Room): boolean => !r.construction && !isWrecked(r);
  const ring = s.rooms.filter((r) => ok(r) && isHullRing(r) && r.type !== 'command_bunker');
  if (ring.length > 0) return rng.pick(ring.sort((a, b) => numeric(a.id) - numeric(b.id)));
  const any = s.rooms.filter((r) => ok(r) && r.type !== 'command_bunker');
  if (any.length > 0) return rng.pick(any.sort((a, b) => numeric(a.id) - numeric(b.id)));
  return s.rooms.find((r) => ok(r));
}

/**
 * The Skiff of counterattack `attackId` comes in. Point Defense rolls first (its stop chance, scaled by staffing);
 * a craft that gets through clamps to a hull-ring room and a boarding party starts there. Returns the incident, or null
 * when the craft was stopped (or the ship has no room to board).
 */
export function launchBoarding(
  s: ColonyState,
  attackId: string,
  tier: number,
  now: number,
  events: ColonyEvent[],
): Incident | null {
  // The craft on watch roll first (K8), each by itself, on dice of their own: Point Defense's are as they were.
  const watch = new Rng(seedFromString(`${s.seed}:watch:${attackId}`));
  const caught = watchChances(s, now).filter((p) => watch.next() * 100 < p).length > 0;
  if (caught) {
    events.push({ type: 'watch_stopped', minute: now, attackId });
    events.push({
      type: 'boarding_launched',
      minute: now,
      attackId,
      tier,
      roomId: null,
      stopped: true,
    });
    return null;
  }
  const rng = new Rng(seedFromString(`${s.seed}:boarding:${attackId}`));
  const stopped = rng.next() * 100 < pointDefenseStop(s, now);
  const target = clampTarget(s, rng);
  if (stopped || !target) {
    events.push({
      type: 'boarding_launched',
      minute: now,
      attackId,
      tier,
      roomId: null,
      stopped: true,
    });
    return null;
  }
  events.push({
    type: 'boarding_launched',
    minute: now,
    attackId,
    tier,
    roomId: target.id,
    stopped: false,
  });
  const incident = startIncident(s, 'boarding', target, 'boarding', now, events);
  incident.fought = now;
  return incident;
}

/** Boarders in the room, if any. */
export const boardersIn = (s: Pick<ColonyState, 'vault'>, roomId: string): Incident[] =>
  incidentsIn(s, roomId).filter((i) => i.kind === 'boarding' || i.kind === 'lamprey');
