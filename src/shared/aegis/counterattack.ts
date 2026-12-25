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
  DEFENSE_MIN_BASE,
  DEFENSE_MIN_MAX,
  DEFENSE_MIN_PER_UNIT,
  DEFENSE_OPEN_MAX_MINUTES,
  DEFENSE_WAIT_MINUTES,
  DEFENSE_XP,
  SENSOR_MAST_WARNING_MINUTES,
  WARNING_MINUTES,
  ATTACK_FORCE,
  ATTACK_FORCE_SCALE,
} from '../../data/aegis/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { garrisonValue } from '../../data/missions/garrison';
import { autoPoints } from '../campaign/trust';
import { healMinutes } from '../research/effects';
import { meetUnits } from '../codex/met';
import type { Pod } from '../../data/missions/garrison';
import {
  AUTO_RESOLVE_DEATHS,
  AUTO_XP_FACTOR,
  CHANCE_MAX,
  WOUND_RECOVERY_MINUTES,
} from '../../data/missions/balance';
import { failHold } from '../campaign/hold';
import { spareHale } from '../campaign/people';
import { ambushResolved } from '../campaign/convoy';
import { autoAssignColonists } from '../colony/autoassign';
import type {
  Attack,
  BattleResult,
  Colonist,
  ColonyEvent,
  ColonyState,
  Doctrine,
} from '../colony/types';
import { hexKey, parseHexKey } from '../eden/hex';
import { edenIndex, heldKeys, ownerOf, settlementKey } from '../eden/rules';
import { missionOdds, rollMission } from '../missions/autoresolve';
import { promotedRank } from '../missions/squad';
import { returnGear } from '../soldiers/gear';
import { Rng, seedFromString } from '../rng';
import { boardsInstead, launchBoarding } from '../vault/boarding';
import { recordFallen } from '../vault/fallen';
import { extraAttacksFor, footprintOf, nextTier, pressureFor, tierCap } from './footprint';
import { isOnline } from './online';
import { SWEEP_MINUTES } from '../../data/signal/balance';
import { cadenceOf, scheduleAfter } from './schedule';
import { defendersAt, hexGarrison, localPressure, weakestHexes } from './garrison';
import { regionOfHex, riledTier } from '../signal/spikes';
import { sweeping } from '../signal/sweeps';
import { dropReturnAt } from '../missions/travel';
import { scaledPods } from '../calls/garrison';
import { callFootprint } from '../calls/state';

const DAY = 1440;

const hexPair = (key: string): [number, number] => {
  const at = parseHexKey(key);
  return at ? [at.q, at.r] : [0, 0];
};

export { isOnline };
/** The force a tier brings: its pods of M1 enemy ids. */
export function attackPods(tier: number, share = 1): Pod[] {
  const force = ATTACK_FORCE[Math.min(ATTACK_FORCE.length, Math.max(1, tier)) - 1] ?? [];
  // A call let go can make a force stronger, or weaker, than the tier's (M4k).
  return scaledPods(force, share);
}

export const attackUnits = (pods: readonly Pod[]): number =>
  pods.reduce((n, pod) => n + pod.length, 0);

/** The least a hand-played defense of `units` enemy units can take: 5 minutes and 2 more per unit, at most 20. */
export const defenseMinMinutes = (units: number): number =>
  Math.min(DEFENSE_MIN_MAX, DEFENSE_MIN_BASE + DEFENSE_MIN_PER_UNIT * Math.max(0, units));

/** Every soldier committed to an attack that has landed or is about to (so two attacks never share a defender). */
const committed = (s: ColonyState, except?: Attack): Set<string> =>
  new Set(s.aegis.attacks.flatMap((x) => (x === except ? [] : x.soldierIds)));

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
  a: Pick<Attack, 'tier' | 'hex' | 'force'>,
): number {
  const base = Math.round(garrisonValue(attackPods(a.tier)) * ATTACK_FORCE_SCALE * (a.force ?? 1));
  return a.hex === null ? base : Math.round(base * localPressure(s, a.hex));
}

// ---- the attack ------------------------------------------------------------------------------------------------

/**
 * Open the warning of `a` on `hex`: the lead time, the defenders and the garrison as they stand now (what Auto and the
 * odds on the strip use). Stationing is closed until the strike is over, so nobody can be moved in for the fight, and
 * each soldier defends one strike at a time. Shared by the seeded counterattacks and the story's attacks (a fixed hex).
 */
export function beginWarning(
  s: ColonyState,
  a: Attack,
  hex: string,
  now: number,
  events: ColonyEvent[],
): void {
  // A supply column that got through (M4k) makes the next ordinary strike a little stronger.
  if (s.calls && s.calls.strikeBoost > 0 && a.story === undefined) {
    a.force = (a.force ?? 1) * (1 + s.calls.strikeBoost);
    a.garrisonSize = attackUnits(attackPods(a.tier, a.force));
    s.calls.strikeBoost = 0;
  }
  a.hex = hex;
  a.status = 'warning';
  a.landAt = now + warningMinutes(s);
  const owner = ownerOf(s.eden, ...hexPair(hex));
  const defenders = owner ? defendersAt(s, owner.id, now, committed(s, a)) : [];
  a.soldierIds = defenders.map((c) => c.id);
  a.garrison = hexGarrison(s, hex, now, undefined, defenders).total;
  events.push({
    type: 'counterattack_warning',
    minute: now,
    attackId: a.id,
    hex,
    tier: a.tier,
    landAt: a.landAt,
  });
}

function startWarning(s: ColonyState, a: Attack, now: number, events: ColonyEvent[]): boolean {
  const skip = new Set(s.aegis.attacks.flatMap((x) => (x.hex !== null && x !== a ? [x.hex] : [])));
  const weakest = weakestHexes(s, skip);
  // A patrol a call let go (M4k) goes for the hex it was forming up against, while that still stands.
  const target = weakest.find((w) => w.hex === a.target) ?? weakest[0];
  if (!target) return false;
  // A noisy spike in the target's region raised its tier for a day (M4d, Act II): a heavier force, the same cadence.
  const riled = riledTier(s, a.tier, regionOfHex(s, target.hex), now, tierCap(s));
  if (riled !== a.tier) {
    a.tier = riled;
    a.garrisonSize = attackUnits(attackPods(riled, a.force));
  }
  beginWarning(s, a, target.hex, now, events);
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
    garrison: 0,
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
  if (holdRunning(s)) return; // the night's own waves are the only attacks while Hold the Landfall runs
  const attack = newAttack(s, tierCapped(s), now);
  if (isOnline(a, now)) {
    // From Act II's chapter 7 a share of counterattacks board the Ember instead of striking a hex (M4c).
    if (boardsInstead(s, attack.id)) {
      launchBoarding(s, attack.id, attack.tier, now, events);
      return;
    }
    if (startWarning(s, attack, now, events)) a.attacks.push(attack);
  } else if (!a.attacks.some((x) => x.status === 'waiting' && x.target === undefined)) {
    a.attacks.push(attack);
  }
}

const holdRunning = (s: Pick<ColonyState, 'campaign'>): boolean =>
  s.campaign.hold?.status === 'running';

const tierCapped = (s: ColonyState): number => Math.min(tierCap(s), s.aegis.tier);

/** Hold the hex: it stays held. Contest it: the countdown starts. */
function contest(s: ColonyState, hex: string, force: number): void {
  const h = edenIndex(s.eden).get(hex);
  if (h) h.contested = { left: CONTESTED_MINUTES, force };
}

/** Hold the Landfall's last wave is held only once the sacrifice is made (M3e): the night is not won for free. */
const finalHeld = (s: Pick<ColonyState, 'campaign'>, a: Pick<Attack, 'story'>): boolean =>
  a.story !== 'hold_final' || (s.campaign.hold?.sacrifice ?? null) !== null;

/**
 * The attack is over: its defenders are free again and it leaves the list. The Cinders who dropped in have no pod back up:
 * they walk to the nearest settlement and ride the next shuttle home.
 */
function finish(s: ColonyState, a: Attack): void {
  if (a.hex !== null) {
    for (const id of a.dropIds ?? []) {
      const rec = s.colonists.find((c) => c.id === id)?.soldier;
      if (rec) rec.homeAt = dropReturnAt(s, a.hex, s.minute);
    }
  }
  const escort = a.story === 'convoy' ? (s.campaign.act2?.convoy?.soldierIds ?? []) : [];
  for (const id of a.soldierIds) {
    const rec = s.colonists.find((c) => c.id === id)?.soldier;
    // A convoy's escort goes back to the column (M4g).
    if (rec && (rec.missionId === a.id || (escort.includes(id) && rec.missionId === null))) {
      rec.missionId = escort.includes(id) ? 'convoy' : null;
    }
  }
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
      rec.woundedUntil = Math.max(rec.woundedUntil, now + healMinutes(s, WOUND_RECOVERY_MINUTES));
  }
}

/** The soldiers of an attack who can still fight: on the roster, still at the post, and not away on a mission. */
function fighters(s: ColonyState, a: Attack): Colonist[] {
  const out: Colonist[] = [];
  for (const id of a.soldierIds) {
    const c = s.colonists.find((x) => x.id === id);
    const rec = c?.soldier;
    if (!c || !rec?.active) continue;
    const escorting = a.story === 'convoy' && rec.missionId === 'convoy';
    if (rec.missionId !== null && rec.missionId !== a.id && !escorting) continue;
    out.push(c);
  }
  return out;
}

/** The garrison strength Auto fights with: as it stood when the warning began (an older save: as it stands). */
const garrisonFor = (s: ColonyState, a: Attack, now: number): number =>
  a.garrison !== undefined && a.garrison > 0
    ? a.garrison
    : hexGarrison(s, a.hex as string, now).total;

/**
 * The garrison fights the force on its own: strength against strength through the mission formula (the Alert's
 * penalty applies, the defender's ground counts as Partial intel), seeded by the attack. Never kills. Only the
 * defenders named at the warning are rolled for wounds and paid XP, and the XP shrinks with how one-sided the
 * fight was (none at the odds cap), so idling in a garrison is not a way to level up.
 */
function autoResolve(
  s: ColonyState,
  a: Attack,
  now: number,
  events: ColonyEvent[],
  doctrine: Doctrine,
): void {
  const hex = a.hex as string;
  const strength = garrisonFor(s, a, now);
  const force = attackStrength(s, a);
  const odds = missionOdds({
    strength,
    garrison: force,
    intel: DEFENSE_INTEL,
    doctrine,
    alertTier: a.tier,
    bonus: autoPoints(s), // Okafor-Reyes's trust (High)
  });
  const squad = fighters(s, a).map((c) => ({
    id: c.id,
    armorMark: (c.soldier as NonNullable<typeof c.soldier>).armorMark,
    classId: (c.soldier as NonNullable<typeof c.soldier>).classId,
  }));
  const roll = rollMission(
    odds,
    squad,
    squad.some((f) => f.classId === 'medic'),
    new Rng(a.battleSeed),
    AUTO_RESOLVE_DEATHS,
  );
  const held = roll.outcome !== 'failure' && finalHeld(s, a);
  const ratio = strength > 0 ? Math.min(1, force / strength) : 1;
  const xp = odds.chance >= CHANCE_MAX ? 0 : Math.floor(DEFENSE_XP * AUTO_XP_FACTOR * ratio);
  applyToSoldiers(
    s,
    squad.map((f) => f.id),
    roll.injured,
    () => xp,
    now,
  );
  if (!held && a.story !== 'convoy') contest(s, hex, force);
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
  if (a.story === 'convoy') ambushResolved(s, held, now, events);
}

/**
 * The player left the hex to the Aegis: the garrison pulls back, nobody is hurt, the hex is Contested. A garrison
 * that is already as strong as the force is not pulled back (it holds the hex as Auto), so Leave is never better
 * than Auto for a strong hex.
 */
export function leaveHex(s: ColonyState, a: Attack, now: number, events: ColonyEvent[]): void {
  const hex = a.hex as string;
  const force = attackStrength(s, a);
  if (garrisonFor(s, a, now) >= force) {
    autoResolve(s, a, now, events, 'standard');
    return;
  }
  if (a.story !== 'convoy') contest(s, hex, force);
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
  if (a.story === 'convoy') ambushResolved(s, false, now, events);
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
    if (!a.soldierIds.includes(e.id)) continue; // only the defenders who fought can be hurt, killed or paid
    if (e.dead) dead.push(e.id);
    else if (e.wounded) injured.push(e.id);
    const k = Math.min(e.kills, room);
    kills[e.id] = k;
    room -= k;
  }
  const hex = a.hex as string;
  // Nobody dies on the road (M4g): whoever fell in an ambush is carried on, wounded.
  if (a.story === 'convoy') injured.push(...dead.splice(0));
  // Sgt. Hale does not die in Act I: she is gravely wounded instead (M3e).
  for (const id of [...dead]) {
    if (spareHale(s, id, now, events)) {
      dead.splice(dead.indexOf(id), 1);
      injured.push(id);
    }
  }
  const survivors = fighters(s, a)
    .map((c) => c.id)
    .filter((id) => !dead.includes(id));
  const fallen = new Set(dead);
  // A defense that fails costs the fallen their gear; otherwise it goes back to the armory.
  if (result.outcome !== 'failure') {
    for (const c of s.colonists) if (fallen.has(c.id) && c.soldier) returnGear(s, c.soldier);
  }
  for (const c of s.colonists) if (fallen.has(c.id)) recordFallen(s, c, 'defense', now);
  s.colonists = s.colonists.filter((c) => !fallen.has(c.id));
  applyToSoldiers(s, survivors, injured, (id) => DEFENSE_XP + 10 * (kills[id] ?? 0), now);
  const held = result.outcome !== 'failure' && finalHeld(s, a);
  if (!held && a.story !== 'convoy') contest(s, hex, attackStrength(s, a));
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
  if (a.story === 'convoy') ambushResolved(s, held, now, events);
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
    delete h.road;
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
    if (settlementKey(owner) === key && s.campaign.hold?.status === 'running') {
      // The night is lost, not the base: the contest is cleared and Hold the Landfall begins again.
      delete h.contested;
      failHold(s, now, events);
      continue;
    }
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
    delete h.road;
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

/**
 * Footprint is recomputed only when something that moves it could have happened since the last minute of this run:
 * an event was emitted (land taken or lost, a node captured, a soldier killed, a settlement razed) or the held land
 * or the destroyed Foundries changed size. A run's events array is its own, so a split run starts fresh.
 */
const footprintMemo = new WeakMap<
  ColonyEvent[],
  {
    events: number;
    held: number;
    soldiers: number;
    foundries: number;
    calls: number;
    value: number;
  }
>();

function cachedFootprint(s: ColonyState, events: ColonyEvent[]): number {
  let held = 0;
  for (const st of s.eden.settlements) held += st.held.length + 1;
  let soldiers = 0;
  for (const c of s.colonists) if (c.soldier) soldiers++;
  const memo = footprintMemo.get(events);
  if (
    memo &&
    memo.events === events.length &&
    memo.held === held &&
    memo.soldiers === soldiers &&
    memo.foundries === s.aegis.foundriesDestroyed &&
    memo.calls === callFootprint(s)
  ) {
    return memo.value;
  }
  const value = footprintOf(s);
  footprintMemo.set(events, {
    events: events.length,
    held,
    soldiers,
    foundries: s.aegis.foundriesDestroyed,
    calls: callFootprint(s),
    value,
  });
  return value;
}

/** The minute to schedule the next attack after: the one just fired was due at `due` (late only by a sweep), else now. */
const dueBase = (due: number, now: number): number => (now - due <= SWEEP_MINUTES ? due : now);

/** Run the Aegis's step for the minute `now`. Returns true when the number of colonists aboard changed. */
export function stepAegis(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const a = s.aegis;
  const footprint = cachedFootprint(s, events);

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

  // While a Pale recon sweep passes the Aegis goes still (M4d): whatever came due waits, and nothing is lost. The schedule
  // is not moved: the attack fires on the first minute after the sweep, and the next one is scheduled from the minute it was
  // due (not the minute it fired), so the cadence does not drift and none is lost.
  const still = sweeping(s, now);
  if (!still && now >= a.nextAt) {
    fire(s, now, events);
    a.nextAt = scheduleAfter(s.seed, 'main', cadenceOf(a.tier), dueBase(a.nextAt, now));
  }
  if (!still && a.extraRate > 0 && now >= a.nextExtraAt) {
    fire(s, now, events);
    a.nextExtraAt = scheduleAfter(
      s.seed,
      'extra',
      Math.floor(DAY / a.extraRate),
      dueBase(a.nextExtraAt, now),
    );
  }

  const online = isOnline(a, now);
  let moved = false;
  for (const atk of [...a.attacks]) {
    if (still && (atk.status === 'waiting' || atk.status === 'warning')) continue; // the sweep passes (M4d)
    if (atk.status === 'waiting') {
      // The one attack that waited begins its warning at the first minute the player is back.
      if (holdRunning(s)) continue; // it waits for the night to be over
      if (online && atk.target === undefined && boardsInstead(s, atk.id)) {
        launchBoarding(s, atk.id, atk.tier, now, events);
        finish(s, atk);
        continue;
      }
      if (online && !startWarning(s, atk, now, events)) finish(s, atk);
    } else if (atk.status === 'warning') {
      if (now < atk.landAt) continue;
      const owner = atk.hex === null ? undefined : ownerOf(s.eden, ...hexPair(atk.hex));
      const column = atk.story === 'convoy'; // an ambush on the road holds no land (M4g)
      if (!owner && !column) {
        finish(s, atk); // the hex is no longer held: nothing to attack
        continue;
      }
      meetUnits(s, attackPods(atk.tier, atk.force).flat());
      // The garrison, and the Cinder team dropped to answer the warning (M4e), who fight beside it.
      const defenders = fighters(s, atk).filter(
        (c) =>
          column ||
          (c.soldier as NonNullable<Colonist['soldier']>).stationedAt === owner?.id ||
          atk.dropIds?.includes(c.id) === true,
      );
      if (atk.choice === 'defend' && defenders.length > 0) {
        atk.status = 'awaiting_battle';
        atk.contactAt = now;
        atk.soldierIds = defenders.map((c) => c.id);
        atk.garrisonSize = attackUnits(attackPods(atk.tier, atk.force));
        // The defenders are committed: no other tab can send them anywhere until the fight is over.
        for (const c of defenders)
          (c.soldier as NonNullable<Colonist['soldier']>).missionId = atk.id;
        events.push({ type: 'mission_contact', minute: now, missionId: atk.id });
      } else {
        autoResolve(s, atk, now, events, 'standard'); // unanswered: the garrison holds on its own
      }
    } else if (atk.status === 'awaiting_battle') {
      if (atk.contactAt !== null && now >= atk.contactAt + DEFENSE_WAIT_MINUTES) {
        autoResolve(s, atk, now, events, 'standard'); // nobody opened the battle: as if never answered, no deaths
      }
    } else if (atk.status === 'in_battle') {
      if (atk.openedAt === null) continue;
      if (atk.pendingResult && now >= atk.openedAt + defenseMinMinutes(atk.garrisonSize)) {
        const result = atk.pendingResult;
        delete atk.pendingResult;
        if (applyDefenseResult(s, atk, result, now, events)) moved = true;
      } else if (now >= atk.openedAt + DEFENSE_OPEN_MAX_MINUTES) {
        autoResolve(s, atk, now, events, 'cautious'); // opened and abandoned: Cautious, no deaths
      }
    }
  }

  // Contested countdowns run only while the player is here, so nothing is lost overnight.
  if (online && stepContested(s, now, events)) moved = true;
  return moved;
}
