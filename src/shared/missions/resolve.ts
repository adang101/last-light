import { tire } from '../soldiers/readiness';
import { spareHale } from '../campaign/people';
import {
  AUTO_LOOT_FACTOR,
  AUTO_XP_FACTOR,
  DOCTRINES,
  MISSION_MINUTES,
  FAILURE_XP_FACTOR,
  KILL_XP,
  LOOT,
  MISSION_XP,
  PARTIAL_LOOT_FACTOR,
  PARTIAL_XP_FACTOR,
  BOSS_SALVAGE,
  RUIN_CAPTURE_DATA,
  SCOUT_PARTIAL_REVEAL_RADIUS,
  SCOUT_REVEAL_RADIUS,
  WOUND_RECOVERY_MINUTES,
} from '../../data/missions/balance';
import { STOCKPILE_CAP } from '../../data/eden/balance';
import { storageCap } from '../colony/core';
import type {
  BattleResult,
  ColonyEvent,
  ColonyState,
  Doctrine,
  Mission,
  MissionKind,
  MissionOutcome,
  RegionId,
  StockId,
} from '../colony/types';
import { edenIndex, hexAt, heldKeys, nearestSettlement, revealAll } from '../eden/rules';
import { hexKey, range } from '../eden/hex';
import { groupOf } from '../eden/roads';
import { isSuccess } from './autoresolve';
import { healMinutes } from '../research/effects';
import { getSite } from '../../data/campaign/chapters';
import { promotedRank } from './squad';
import { returnGear } from '../soldiers/gear';
import { recordFallen } from '../vault/fallen';
import {
  applyPickup,
  applyRecovery,
  freeTakenAt,
  kindlingLoot,
  loadShare,
  pickUpNear,
} from '../kindlings/recover';
import { kindlingById } from '../kindlings/states';
import { factorsOf, groundWarOn } from '../ground/effects';
import { runKey } from '../ground/state';
import { captivesAt } from './battle';
import { fieldIds } from './field';
import { returnSupportUnit } from '../ground/units';
import { MEDEVAC_HEAL_FACTOR } from '../../data/ground/balance';
import { dropReturnAt } from './travel';
import { getArchetype } from '../../data/calls';
import {
  callFatigue,
  callLoot,
  callOf,
  callOutcome,
  nobodyOut,
  finishCall,
} from '../calls/mission';

/** What a resolution brings: the grade, how the soldiers fared, and how the mission was fought. */
export interface Resolution {
  outcome: MissionOutcome;
  roll: number | null;
  chance: number | null;
  /** Auto-resolved (90% loot, 80% XP) or hand-played (full). */
  auto: boolean;
  injured: string[];
  dead: string[];
  /** Hand-played results carry their kills per soldier id (the server computes the XP); auto has no kills. */
  kills?: Record<string, number>;
  /** Hand-played: survivors or captives who reached the evac zone (absent: all of them come home). */
  survivors?: number;
  /** Hand-played Timed mission: the bonus clock was beaten. */
  beatClock?: boolean;
  /** A hand-played result the server could not check. */
  unproven?: true;
}

const outcomeFactor = (o: MissionOutcome, partial: number, failure: number): number =>
  isSuccess(o) ? 1 : o === 'partial' ? partial : failure;

/** Loot of a mission: the table for its kind, by grade (success full, partial half, failure none), mode and doctrine. */
export function lootFor(
  kind: MissionKind,
  outcome: MissionOutcome,
  auto: boolean,
  doctrine: Doctrine,
  feature?: string,
  boss = false,
  extra?: { loot: number; salvage: number; cryo: number },
): Partial<Record<StockId, number>> {
  // The doctrine's loot factor (and the auto haircut) belongs to auto-resolved results; a hand-played battle pays in full.
  const factor =
    outcomeFactor(outcome, PARTIAL_LOOT_FACTOR, 0) *
    (auto ? AUTO_LOOT_FACTOR * DOCTRINES[doctrine].loot : 1);
  const out: Partial<Record<StockId, number>> = {};
  if (factor <= 0) return out;
  const table: Partial<Record<StockId, number>> = { ...LOOT[kind] };
  if (boss) table.salvage = BOSS_SALVAGE; // a boss drops 60 Precursor salvage, whatever the kind
  if (kind === 'capture' && feature === 'ruin' && isSuccess(outcome)) {
    table.data = (table.data ?? 0) + RUIN_CAPTURE_DATA;
  }
  // What the mission's modifiers and its event's choice add (M4e): more or less of the usual, and a success's extras.
  const more = extra?.loot ?? 1;
  for (const [id, base] of Object.entries(table) as [StockId, number][]) {
    const n = Math.floor(base * factor * more);
    if (n > 0) out[id] = n;
  }
  if (extra && isSuccess(outcome)) {
    if (extra.salvage > 0) out.salvage = (out.salvage ?? 0) + extra.salvage;
    if (extra.cryo > 0) out.cryo = (out.cryo ?? 0) + extra.cryo;
  }
  return out;
}

/** XP each surviving soldier earns from a hand-played mission: the kind's XP by outcome, plus `KILL_XP` per kill. */
export function manualXp(kind: MissionKind, outcome: MissionOutcome, kills: number): number {
  return (
    Math.floor(MISSION_XP[kind] * outcomeFactor(outcome, PARTIAL_XP_FACTOR, FAILURE_XP_FACTOR)) +
    KILL_XP * kills
  );
}

/** XP each surviving soldier earns from an auto-resolved mission. */
export function autoXp(kind: MissionKind, outcome: MissionOutcome): number {
  return Math.floor(
    MISSION_XP[kind] *
      outcomeFactor(outcome, PARTIAL_XP_FACTOR, FAILURE_XP_FACTOR) *
      AUTO_XP_FACTOR,
  );
}

/**
 * Apply a validated hand-played result at minute `now`: the dead and wounded are as reported, and the kills (capped by
 * what the garrison held, in squad order) decide the XP, which the server computes. Used at once by `reportBattle`
 * and, for a result held until the floor, by the simulation.
 */
export function applyBattleResult(
  s: ColonyState,
  m: Mission,
  result: BattleResult,
  now: number,
  events: ColonyEvent[],
): void {
  const dead: string[] = [];
  const injured: string[] = [];
  const kills: Record<string, number> = {};
  // The squad cannot kill more than the garrison held: kills past that are dropped, in squad order.
  let room = m.garrisonSize;
  for (const e of result.soldiers) {
    if (e.dead) dead.push(e.id);
    else if (e.wounded) injured.push(e.id);
    const k = Math.min(e.kills, room);
    kills[e.id] = k;
    room -= k;
  }
  delete m.pendingResult;
  resolveMission(
    s,
    m,
    {
      outcome: result.outcome,
      roll: null,
      chance: null,
      auto: false,
      ...(result.unproven ? { unproven: true as const } : {}),
      injured,
      dead,
      kills,
      ...(result.survivors !== undefined ? { survivors: result.survivors } : {}),
      ...(result.beatClock !== undefined ? { beatClock: result.beatClock } : {}),
    },
    now,
    events,
  );
}

/**
 * The world's change when a mission resolves. Scout reveals hexes (success: radius 2, partial: 1) and, with any
 * Scout success or partial, gives the hex full intel. Capture on a success marks the node as held land for the
 * nearest settlement; Assault on a success clears the stronghold; Sabotage destroys the Foundry or pylon. A partial Capture or Assault does not meet its
 * objective, but the hex gains full intel (bible: partial success).
 */
function applyWorld(
  s: ColonyState,
  m: Mission,
  outcome: MissionOutcome,
  now: number,
  events: ColonyEvent[],
): void {
  if (outcome === 'failure') return;
  const index = edenIndex(s.eden);
  const h = hexAt(index, m.hex);
  if (!h) return;
  s.intel[m.hex] = now;
  if (m.kind === 'scout') {
    const radius = isSuccess(outcome) ? SCOUT_REVEAL_RADIUS : SCOUT_PARTIAL_REVEAL_RADIUS;
    for (const c of range(h, radius)) {
      const t = index.get(hexKey(c.q, c.r));
      if (t) t.revealed = true;
    }
    return;
  }
  if (!isSuccess(outcome)) return;
  if (m.kind === 'capture') {
    if (h.feature === undefined || heldKeys(s.eden).has(m.hex)) return;
    const owner = nearestSettlement(s.eden, h.q, h.r);
    if (!owner) return;
    owner.held.push(m.hex);
    revealAll(s.eden, index);
    if (h.feature === 'uplink') silenceVigils(s, h.region, now, events);
  } else if (m.kind === 'assault') {
    delete h.feature;
  } else if (m.kind === 'sabotage') {
    // M4e: the structure is gone. A destroyed Foundry takes its zone with it and adds to Footprint (the Aegis remembers).
    if (h.feature === 'foundry') s.aegis.foundriesDestroyed++;
    if (h.feature === 'foundry' || h.feature === 'pylon') delete h.feature;
  }
}

/** A captured Uplink turns off the Vigil over its region, for good (M4f). */
function silenceVigils(s: ColonyState, region: RegionId, now: number, events: ColonyEvent[]): void {
  for (const v of s.vault.vigils) {
    if (!v.active || v.region !== region) continue;
    v.active = false;
    s.vault.pending = s.vault.pending.filter((x) => x.vigilId !== v.id); // its lances never land
    events.push({ type: 'vigil_silenced', minute: now, vigilId: v.id, region });
  }
}

/**
 * Apply a resolution at minute `now`: the fallen leave the colony, the loot and XP are fixed on the mission, the
 * world changes, and the squad heads home. Wounds, XP and loot land when the squad is back (`finishMission`).
 */
export function resolveMission(
  s: ColonyState,
  m: Mission,
  r: Resolution,
  now: number,
  events: ColonyEvent[],
): void {
  const extracted = m.support?.extracted === true;
  // A held crew's captives (by hand only): anyone left behind means the Rescue was not done, so the site still stands
  // and the fight counts as partial.
  const captives = r.auto ? 0 : captivesAt(s, m);
  const out = captives > 0 ? Math.min(captives, Math.max(0, r.survivors ?? 0)) : 0;
  const leftBehind = captives > 0 && out < captives;
  let outcome: MissionOutcome = leftBehind && isSuccess(r.outcome) ? 'partial' : r.outcome;
  // Sgt. Hale does not die in Act I: she is gravely wounded instead (M3e).
  const spared = r.dead.filter((id) => spareHale(s, id, now, events));
  const dead = new Set(r.dead.filter((id) => !spared.includes(id)));
  // A call judges its own job (M4k): a guest who fell (one who could be spared came home) makes it half.
  const call = callOf(s, m);
  if (call) outcome = callOutcome(m, outcome, { ...r, dead: [...dead] });
  // Gear is lost only with a soldier who dies on a failed mission; any other death returns it to the armory.
  if (r.outcome !== 'failure') {
    for (const c of s.colonists) if (dead.has(c.id) && c.soldier) returnGear(s, c.soldier);
  }
  for (const c of s.colonists) if (dead.has(c.id)) recordFallen(s, c, 'mission', now);
  s.colonists = s.colonists.filter((c) => !dead.has(c.id));
  m.soldierIds = m.soldierIds.filter((id) => !dead.has(id));
  if (m.support?.reinforce) {
    m.support = { ...m.support, reinforce: m.support.reinforce.filter((id) => !dead.has(id)) };
  }
  const feature = hexAt(edenIndex(s.eden), m.hex)?.feature;
  const xp: Record<string, number> = {};
  const factors = factorsOf(m, r.auto ? undefined : { beatClock: r.beatClock === true });
  for (const id of fieldIds(m)) {
    const base = r.auto ? autoXp(m.kind, outcome) : manualXp(m.kind, outcome, r.kills?.[id] ?? 0);
    xp[id] = extracted ? 0 : Math.floor(base * factors.xp);
  }
  // A hex somebody else already holds has nothing left to loot (a Gather, Capture or Assault that came late).
  // (A crash site is never held land in this sense: its goods are the wreck's, and a pod pickup's the pods'.)
  // (A call's goods are its own: who holds the hex by then changes nothing.)
  const held =
    !call &&
    m.kind !== 'scout' &&
    m.kind !== 'recovery' &&
    m.kind !== 'pickup' &&
    heldKeys(s.eden).has(m.hex);
  const kindling = m.kindlingId === undefined ? undefined : kindlingById(s, m.kindlingId);
  m.result = {
    outcome,
    roll: r.roll,
    chance: r.chance,
    auto: r.auto,
    loot:
      extracted || (call && nobodyOut(call, r))
        ? {}
        : call
          ? callLoot(call, outcome, r.auto, m.doctrine, factors)
          : kindling
            ? kindling.status === 'located' && !kindling.box
              ? kindlingLoot(kindling, outcome)
              : {} // the wreck was dealt with since the launch: nothing is left to strip
            : held
              ? {}
              : lootFor(
                  m.kind,
                  outcome,
                  r.auto,
                  m.doctrine,
                  feature,
                  m.story !== undefined && getSite(m.story)?.boss === true,
                  { loot: factors.loot, salvage: factors.salvage, cryo: factors.cryo },
                ),
    held,
    xp,
    kills: { ...(r.kills ?? {}) },
    injured: [
      ...r.injured.filter((id) => !dead.has(id)),
      ...spared.filter((id) => !r.injured.includes(id)),
    ],
    dead: [...dead],
    ...(r.survivors !== undefined && (m.kind === 'recovery' || call)
      ? { survivors: r.survivors }
      : {}),
    ...(captives > 0 ? { captives: { out, of: captives } } : {}),
    ...(extracted ? { extracted: true } : {}),
  };
  // A hand-played result the server could not check pays no Cryo-stock (see `verify.ts`).
  if (r.unproven) {
    const loot = { ...m.result.loot };
    delete loot.cryo;
    m.result.loot = loot;
  }
  delete m.battle;
  // A call takes no land and destroys nothing: only what a squad sees on a scout stays on the map.
  if (!call || (getArchetype(call.archetype).kind === 'scout' && outcome !== 'failure')) {
    applyWorld(s, m, outcome, now, events);
  }
  // What the hex rolls moves on only when a mission is carried through.
  if (!extracted && !call && groundWarOn(s)) {
    const at = runKey(m.kind, m.hex);
    s.ground.runs = { ...(s.ground.runs ?? {}), [at]: (s.ground.runs?.[at] ?? 0) + 1 };
  }
  m.status = 'returning';
  // A Cinder drop has no dropship waiting: the team walks to the nearest settlement and rides the next shuttle up.
  m.returnAt = m.drop === true ? dropReturnAt(s, m.hex, now) : now + m.travelBack;
  // Kept for the quarter floor, and only while the store is open.
  if (m.drop === true && s.store?.on) m.homeMinutes = m.returnAt - now;
  events.push({
    type: 'mission_resolved',
    minute: now,
    missionId: m.id,
    kind: m.kind,
    ...(m.callKind ? { callKind: m.callKind } : {}),
    hex: m.hex,
    outcome,
    auto: r.auto,
    injured: [...m.result.injured],
    dead: [...m.result.dead],
    ...(extracted ? { extracted: true } : {}),
  });
}

/** Add loot to the origin settlement's stockpile, or to the ship's stores when the squad flew from the ship. */
function deliver(s: ColonyState, m: Mission, loot: Partial<Record<StockId, number>>): void {
  const home =
    m.originId === null ? undefined : s.eden.settlements.find((x) => x.id === m.originId);
  for (const [id, amount] of Object.entries(loot) as [StockId, number][]) {
    if (home && id !== 'salvage' && id !== 'cryo') {
      // Into the origin's stockpile, then into any settlement a road shares it with (M4f).
      const group = groupOf(s.eden, home.id);
      let left = amount;
      for (const x of [home, ...group.filter((g) => g !== home)]) {
        const add = Math.max(0, Math.min(STOCKPILE_CAP - x.stockpile[id], left));
        x.stockpile[id] += add;
        left -= add;
      }
    } else {
      const cap = storageCap(s.rooms, id);
      s.resources[id] = Math.max(s.resources[id], Math.min(cap, s.resources[id] + amount));
    }
  }
}

/** The squad is home at `now`: soldiers are aboard again with their XP, kills and wounds; the loot is delivered. */
export function finishMission(
  s: ColonyState,
  m: Mission,
  now: number,
  events: ColonyEvent[],
): void {
  const result = m.result;
  const promoted: string[] = [];
  let xpTotal = 0;
  for (const id of fieldIds(m)) {
    const rec = s.colonists.find((c) => c.id === id)?.soldier;
    if (!rec) continue;
    rec.missionId = null;
    tire(s, rec, now, Math.ceil(MISSION_MINUTES[m.kind] * DOCTRINES[m.doctrine].duration));
    // The walk home tires (M4k).
    const walked = callFatigue(s, m);
    if (walked > 1) rec.fatigueUntil = now + (rec.fatigueUntil! - now) * walked;
    if (!result) continue;
    const gain = result.xp[id] ?? 0;
    xpTotal += gain;
    rec.xp += gain;
    rec.kills += result.kills[id] ?? 0;
    const rank = promotedRank(rec.rank, rec.xp);
    if (rank !== rec.rank) {
      rec.rank = rank;
      promoted.push(id);
    }
    if (result.injured.includes(id)) {
      // A Medevac (M4e) gets the wounded to the medbay in half the time.
      const heal = healMinutes(s, WOUND_RECOVERY_MINUTES);
      rec.woundedUntil = Math.max(
        rec.woundedUntil,
        now + (m.support?.medevac ? Math.ceil(heal * MEDEVAC_HEAL_FACTOR) : heal),
      );
    }
  }
  // The squad's support unit comes home with it, or goes into the Hangar's repair bay after a failure (M4e).
  const extracted = m.support?.extracted === true;
  // (A squad that was pulled out brings its unit back unharmed.)
  returnSupportUnit(s, m, result?.outcome === 'failure' && !extracted, now);
  // Two squads sent to one wreck: the second finds it stripped, so its goods (fixed when it resolved) are not paid twice.
  const wreck =
    m.kind === 'recovery' && m.kindlingId !== undefined ? kindlingById(s, m.kindlingId) : undefined;
  const loot = wreck && (wreck.status !== 'located' || wreck.box) ? {} : (result?.loot ?? {});
  deliver(s, m, loot);
  // The lost wing (M4j): a recovery brings its wreck home, a pickup its pods, an Assault that clears the site holding a
  // taken crew frees it, and any squad that finished a mission next to a found pod cluster brings it home on the way.
  if (result && result.outcome !== 'failure' && m.callId === undefined) {
    if (m.kind === 'recovery') applyRecovery(s, m, result.outcome, now, events, result.survivors);
    else if (m.kind === 'pickup') applyPickup(s, m, result.outcome, now, events);
    else if (m.kind === 'assault' || m.kind === 'sabotage') {
      // By hand only those who reached the evac zone are freed; an auto success frees the crew.
      const held = result.captives;
      if (held) freeTakenAt(s, m.hex, now, events, held.out / held.of);
      else if (isSuccess(result.outcome)) freeTakenAt(s, m.hex, now, events);
    }
  }
  // A failed pod pickup brings nobody home (the grade's own rule); any other finished mission picks up on the way.
  if (result && !extracted && !(m.kind === 'pickup' && result.outcome === 'failure')) {
    pickUpNear(s, m.hex, now, events, m.kind === 'pickup' ? loadShare(result.outcome) : 1);
  }
  s.missions = s.missions.filter((x) => x.id !== m.id);
  if (m.callId !== undefined) finishCall(s, m, now, events);
  events.push({
    type: 'mission_returned',
    minute: now,
    missionId: m.id,
    kind: m.kind,
    ...(m.callKind ? { callKind: m.callKind } : {}),
    hex: m.hex,
    outcome: result?.outcome ?? null,
    auto: result?.auto ?? false,
    ...(extracted ? { extracted: true } : {}),
    held: result?.held ?? false,
    injured: result?.injured.length ?? 0,
    dead: result?.dead.length ?? 0,
    loot,
    xp: xpTotal,
    promoted,
  });
}
