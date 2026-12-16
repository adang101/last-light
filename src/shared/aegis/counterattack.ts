/**
 * The Aegis answers (step 9 of the colony simulation): the Alert follows Footprint, counterattacks fall on a seeded
 * cadence and hit the weakest held hex, the player answers (Defend by hand, Auto, Leave), and a hex the Aegis takes
 * is Contested until a countdown (online minutes only) runs out. Pure and deterministic: every roll is seeded from
 * the campaign seed and the attack's id, and every transition depends only on the state and the minute, so one
 * long jump equals any split.
 *
 * Offline protection (bible: Cohesion, "Online and offline"): nothing starts while the player is away beyond one
 * waiting attack, which begins its warning when they return; auto-resolve never kills; and a Contested hex's
 * countdown only runs online, so nobody loses a settlement or a person overnight.
 */
import {
  CONTESTED_HOLD_FACTOR,
  CONTESTED_MINUTES,
  DEFENSE_INTEL,
  DEFENSE_WAIT_MINUTES,
  DEFENSE_XP,
  SENSOR_MAST_WARNING_MINUTES,
  WARNING_MINUTES,
  ATTACK_FORCE,
} from '../../data/aegis/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { garrisonValue } from '../../data/missions/garrison';
import type { Pod } from '../../data/missions/garrison';
import {
  AUTO_RESOLVE_DEATHS,
  AUTO_XP_FACTOR,
  BATTLE_MAX_MINUTES,
  MIN_BATTLE_MINUTES,
  WOUND_RECOVERY_MINUTES,
} from '../../data/missions/balance';
import { spareHale } from '../campaign/people';
import { autoAssignColonists } from '../colony/autoassign';
import type { Attack, BattleResult, ColonyEvent, ColonyState, Doctrine } from '../colony/types';
import { hexKey, parseHexKey } from '../eden/hex';
import { edenIndex, heldKeys, ownerOf, settlementKey } from '../eden/rules';
import { missionOdds, rollMission } from '../missions/autoresolve';
import { promotedRank } from '../missions/squad';
import { Rng, seedFromString } from '../rng';
import { extraAttacksFor, footprintOf, nextTier, pressureFor, tierCap } from './footprint';
import { isOnline } from './online';
import { cadenceOf, scheduleAfter } from './schedule';
import { hexGarrison, localPressure, stationedAt, weakestHexes } from './garrison';

const DAY = 1440;

const hexPair = (key: string): [number, number] => {
  const at = parseHexKey(key);
  return at ? [at.q, at.r] : [0, 0];
};

export { isOnline };
/** The force a tier brings: its pods of M1 enemy ids. */
export function attackPods(tier: number): Pod[] {
  const force = ATTACK_FORCE[Math.min(ATTACK_FORCE.length, Math.max(1, tier)) - 1] ?? [];
  return force.map((p) => [...p]);
}

export const attackUnits = (pods: readonly Pod[]): number =>
  pods.reduce((n, pod) => n + pod.length, 0);

/** The warning lead time: 30 minutes, plus 20 while a Sensor Mast stands on held land. */
export function warningMinutes(s: Pick<ColonyState, 'eden'>): number {
  const held = heldKeys(s.eden);
  const mast = s.eden.hexes.some(
    (h) =>
      h.improvement !== undefined &&
      (getImprovementDef(h.improvement).warning ?? 0) > 0 &&
      held.has(hexKey(h.q, h.r)),
  );
  return WARNING_MINUTES + (mast ? SENSOR_MAST_WARNING_MINUTES : 0);
}

/** The strength of the force an attack brings at its target: its units' value times the hex's local pressure. */
export function attackStrength(
  s: Pick<ColonyState, 'eden'>,
  a: Pick<Attack, 'tier' | 'hex'>,
): number {
  const base = garrisonValue(attackPods(a.tier));
  return a.hex === null ? base : Math.round(base * localPressure(s, a.hex));
}

// ---- the attack ------------------------------------------------------------------------------------------------

function startWarning(s: ColonyState, a: Attack, now: number, events: ColonyEvent[]): boolean {
  const skip = new Set(s.aegis.attacks.flatMap((x) => (x.hex !== null && x !== a ? [x.hex] : [])));
  const target = weakestHexes(s, skip)[0];
  if (!target) return false;
  a.hex = target.hex;
  a.status = 'warning';
  a.landAt = now + warningMinutes(s);
  events.push({
    type: 'counterattack_warning',
    minute: now,
    attackId: a.id,
    hex: target.hex,
    tier: a.tier,
    landAt: a.landAt,
  });
  return true;
}

function newAttack(s: ColonyState, tier: number, now: number): Attack {
  const id = `a${s.nextId++}`;
  return {
    id,
    status: 'waiting',
    tier,
    hex: null,
    dueAt: now,
    landAt: now,
    choice: 'none',
    soldierIds: [],
    garrisonSize: attackUnits(attackPods(tier)),
    battleSeed: seedFromString(`${s.seed}:${id}`),
    contactAt: null,
    openedAt: null,
  };
}

/** A counterattack comes due: it warns at once while the player is online, else one waits for their return. */
function fire(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const a = s.aegis;
  if (heldKeys(s.eden).size === 0) return;
  const attack = newAttack(s, tierCapped(s), now);
  if (isOnline(a, now)) {
    if (startWarning(s, attack, now, events)) a.attacks.push(attack);
  } else if (!a.attacks.some((x) => x.status === 'waiting')) {
    a.attacks.push(attack);
  }
}

const tierCapped = (s: ColonyState): number => Math.min(tierCap(s), s.aegis.tier);

/** Hold the hex: it stays held. Contest it: the countdown starts. */
function contest(s: ColonyState, hex: string, force: number): void {
  const h = edenIndex(s.eden).get(hex);
  if (h) h.contested = { left: CONTESTED_MINUTES, force };
}

/** Hold the Landfall's last wave is held only once the sacrifice is made (M3e): the night is not won for free. */
const finalHeld = (s: Pick<ColonyState, 'campaign'>, a: Pick<Attack, 'story'>): boolean =>
  a.story !== 'hold_final' || (s.campaign.hold?.sacrifice ?? null) !== null;

function finish(s: ColonyState, a: Attack): void {
  s.aegis.attacks = s.aegis.attacks.filter((x) => x.id !== a.id);
}

/** XP and wounds for the soldiers of a defense, then the rank they have earned. */
function applyToSoldiers(
  s: ColonyState,
  ids: readonly string[],
  injured: readonly string[],
  xp: (id: string) => number,
  now: number,
): void {
  for (const id of ids) {
    const rec = s.colonists.find((c) => c.id === id)?.soldier;
    if (!rec) continue;
    rec.xp += xp(id);
    rec.rank = promotedRank(rec.rank, rec.xp);
    if (injured.includes(id))
      rec.woundedUntil = Math.max(rec.woundedUntil, now + WOUND_RECOVERY_MINUTES);
  }
}

/**
 * The garrison fights the force on its own: strength against strength through the mission formula (the Alert's
 * penalty applies, the defender's ground counts as Partial intel), seeded by the attack. Never kills.
 */
function autoResolve(
  s: ColonyState,
  a: Attack,
  now: number,
  events: ColonyEvent[],
  doctrine: Doctrine,
): void {
  const hex = a.hex as string;
  const strength = hexGarrison(s, hex, now).total;
  const force = attackStrength(s, a);
  const odds = missionOdds({
    strength,
    garrison: force,
    intel: DEFENSE_INTEL,
    doctrine,
    alertTier: a.tier,
  });
  const owner = ownerOf(s.eden, ...hexPair(hex));
  const squad = owner
    ? stationedAt(s, owner.id).map((c) => ({
        id: c.id,
        armorMark: (c.soldier as NonNullable<typeof c.soldier>).armorMark,
        classId: (c.soldier as NonNullable<typeof c.soldier>).classId,
      }))
    : [];
  const roll = rollMission(
    odds,
    squad,
    squad.some((f) => f.classId === 'medic'),
    new Rng(a.battleSeed),
    AUTO_RESOLVE_DEATHS,
  );
  const held = roll.outcome !== 'failure' && finalHeld(s, a);
  applyToSoldiers(
    s,
    squad.map((f) => f.id),
    roll.injured,
    () => Math.floor(DEFENSE_XP * AUTO_XP_FACTOR),
    now,
  );
  if (!held) contest(s, hex, force);
  events.push({
    type: 'counterattack_resolved',
    minute: now,
    attackId: a.id,
    hex,
    tier: a.tier,
    result: held ? 'held' : 'contested',
    how: 'auto',
    injured: roll.injured,
    dead: roll.dead,
  });
  finish(s, a);
}

/** The player left the hex to the Aegis: the garrison pulls back, nobody is hurt, the hex is Contested. */
export function leaveHex(s: ColonyState, a: Attack, now: number, events: ColonyEvent[]): void {
  const hex = a.hex as string;
  contest(s, hex, attackStrength(s, a));
  events.push({
    type: 'counterattack_resolved',
    minute: now,
    attackId: a.id,
    hex,
    tier: a.tier,
    result: 'contested',
    how: 'left',
    injured: [],
    dead: [],
  });
  finish(s, a);
}

/** Resolve the garrison's own fight now (the Auto button, and what happens to an unanswered attack). */
export function autoDefend(s: ColonyState, a: Attack, now: number, events: ColonyEvent[]): void {
  autoResolve(s, a, now, events, 'standard');
}

/**
 * Apply a validated hand-played defense: the dead and wounded are as reported, the kills (capped by the force's
 * size, in squad order) pay XP, and a failure leaves the hex Contested.
 */
export function applyDefenseResult(
  s: ColonyState,
  a: Attack,
  result: BattleResult,
  now: number,
  events: ColonyEvent[],
): boolean {
  const dead: string[] = [];
  const injured: string[] = [];
  const kills: Record<string, number> = {};
  let room = a.garrisonSize;
  for (const e of result.soldiers) {
    if (e.dead) dead.push(e.id);
    else if (e.wounded) injured.push(e.id);
    const k = Math.min(e.kills, room);
    kills[e.id] = k;
    room -= k;
  }
  const hex = a.hex as string;
  // Sgt. Hale does not die in Act I: she is gravely wounded instead (M3e).
  for (const id of [...dead]) {
    if (spareHale(s, id, now, events)) {
      dead.splice(dead.indexOf(id), 1);
      injured.push(id);
    }
  }
  const survivors = a.soldierIds.filter((id) => !dead.includes(id));
  const fallen = new Set(dead);
  s.colonists = s.colonists.filter((c) => !fallen.has(c.id));
  applyToSoldiers(s, survivors, injured, (id) => DEFENSE_XP + 10 * (kills[id] ?? 0), now);
  const held = result.outcome !== 'failure' && finalHeld(s, a);
  if (!held) contest(s, hex, attackStrength(s, a));
  events.push({
    type: 'counterattack_resolved',
    minute: now,
    attackId: a.id,
    hex,
    tier: a.tier,
    result: held ? 'held' : 'contested',
    how: 'hand',
    injured,
    dead,
  });
  finish(s, a);
  return dead.length > 0;
}

// ---- Contested hexes ---------------------------------------------------------------------------------------------

/** A settlement's centre fell: its colonists go home to the ship and its land is razed. Returns the colonists moved. */
function loseSettlement(s: ColonyState, id: string, now: number, events: ColonyEvent[]): number {
  const st = s.eden.settlements.find((x) => x.id === id);
  if (!st) return 0;
  const index = edenIndex(s.eden);
  const ordinal = s.eden.settlements.indexOf(st) + 1;
  const home = s.colonists.filter((c) => c.settlementId === id);
  for (const c of home) {
    c.settlementId = null;
    c.roomId = null;
    c.locked = false;
  }
  for (const c of s.colonists) {
    if (c.soldier?.stationedAt === id) c.soldier.stationedAt = null;
  }
  const shuttle = s.eden.shuttle;
  shuttle.down = shuttle.down.filter((cid) => shuttle.bound[cid] !== id);
  for (const cid of Object.keys(shuttle.bound)) {
    if (shuttle.bound[cid] === id) delete shuttle.bound[cid];
  }
  const homeIds = new Set(home.map((c) => c.id));
  shuttle.up = shuttle.up.filter((cid) => !homeIds.has(cid));
  for (const m of s.missions) if (m.originId === id) m.originId = null;
  for (const key of st.held) {
    const h = index.get(key);
    if (!h) continue;
    delete h.improvement;
    delete h.contested;
  }
  s.eden.settlements = s.eden.settlements.filter((x) => x.id !== id);
  if (home.length > 0) autoAssignColonists(s, homeIds);
  events.push({
    type: 'settlement_lost',
    minute: now,
    settlementId: id,
    ordinal,
    hex: settlementKey(st),
    colonists: home.length,
  });
  return home.length;
}

/** One online minute of every Contested hex: when the countdown ends it is held again or lost. Returns true if people moved. */
function stepContested(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  let moved = false;
  for (const h of s.eden.hexes) {
    const c = h.contested;
    if (!c) continue;
    c.left--;
    if (c.left > 0) continue;
    const key = hexKey(h.q, h.r);
    const owner = ownerOf(s.eden, h.q, h.r);
    if (!owner) {
      delete h.contested;
      continue;
    }
    const strength = hexGarrison(s, key, now).total;
    if (strength >= c.force * CONTESTED_HOLD_FACTOR) {
      delete h.contested;
      events.push({
        type: 'hex_contest_ended',
        minute: now,
        hex: key,
        settlementId: owner.id,
        held: true,
      });
      continue;
    }
    const improvement = h.improvement;
    if (settlementKey(owner) === key) {
      delete h.contested;
      events.push({
        type: 'hex_contest_ended',
        minute: now,
        hex: key,
        settlementId: owner.id,
        held: false,
      });
      if (loseSettlement(s, owner.id, now, events) > 0) moved = true;
      continue;
    }
    delete h.improvement;
    delete h.contested;
    owner.held = owner.held.filter((k) => k !== key);
    if (owner.job?.hex === key) delete owner.job;
    events.push({
      type: 'hex_contest_ended',
      minute: now,
      hex: key,
      settlementId: owner.id,
      held: false,
      ...(improvement !== undefined ? { improvement } : {}),
    });
  }
  return moved;
}

// ---- the step ----------------------------------------------------------------------------------------------------

/** Run the Aegis's step for the minute `now`. Returns true when the number of colonists aboard changed. */
export function stepAegis(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const a = s.aegis;
  const footprint = footprintOf(s);

  // The Alert follows Footprint: up at once, down one tier per two days. A new tier brings a new cadence.
  const tier = nextTier(s, footprint, now);
  if (tier !== a.tier) {
    events.push({ type: 'alert_changed', minute: now, from: a.tier, to: tier, footprint });
    a.tier = tier;
    a.tierChangedAt = now;
    a.nextAt = scheduleAfter(s.seed, 'main', cadenceOf(tier), now);
  }
  // Pressure above the act's cap adds extra attacks a day, on a stream of its own.
  const extra = extraAttacksFor(pressureFor(footprint, tierCap(s)));
  if (extra !== a.extraRate) {
    a.extraRate = extra;
    a.nextExtraAt = extra > 0 ? scheduleAfter(s.seed, 'extra', Math.floor(DAY / extra), now) : 0;
  }

  if (now >= a.nextAt) {
    fire(s, now, events);
    a.nextAt = scheduleAfter(s.seed, 'main', cadenceOf(a.tier), now);
  }
  if (a.extraRate > 0 && now >= a.nextExtraAt) {
    fire(s, now, events);
    a.nextExtraAt = scheduleAfter(s.seed, 'extra', Math.floor(DAY / a.extraRate), now);
  }

  const online = isOnline(a, now);
  let moved = false;
  for (const atk of [...a.attacks]) {
    if (atk.status === 'waiting') {
      // The one attack that waited begins its warning at the first minute the player is back.
      if (online && !startWarning(s, atk, now, events)) finish(s, atk);
    } else if (atk.status === 'warning') {
      if (now < atk.landAt) continue;
      const owner = atk.hex === null ? undefined : ownerOf(s.eden, ...hexPair(atk.hex));
      if (!owner) {
        finish(s, atk); // the hex is no longer held: nothing to attack
        continue;
      }
      const stationed = stationedAt(s, owner.id);
      if (atk.choice === 'defend' && stationed.length > 0) {
        atk.status = 'awaiting_battle';
        atk.contactAt = now;
        atk.soldierIds = stationed.map((c) => c.id);
        atk.garrisonSize = attackUnits(attackPods(atk.tier));
        events.push({ type: 'mission_contact', minute: now, missionId: atk.id });
      } else {
        autoResolve(s, atk, now, events, 'standard'); // unanswered: the garrison holds on its own
      }
    } else if (atk.status === 'awaiting_battle') {
      if (atk.contactAt !== null && now >= atk.contactAt + DEFENSE_WAIT_MINUTES) {
        autoResolve(s, atk, now, events, 'cautious'); // nobody opened the battle: Cautious, no deaths
      }
    } else if (atk.status === 'in_battle') {
      if (atk.openedAt === null) continue;
      if (atk.pendingResult && now >= atk.openedAt + MIN_BATTLE_MINUTES) {
        const result = atk.pendingResult;
        delete atk.pendingResult;
        if (applyDefenseResult(s, atk, result, now, events)) moved = true;
      } else if (now >= atk.openedAt + BATTLE_MAX_MINUTES) {
        autoResolve(s, atk, now, events, 'cautious');
      }
    }
  }

  // Contested countdowns run only while the player is here, so nothing is lost overnight.
  if (online && stepContested(s, now, events)) moved = true;
  return moved;
}
