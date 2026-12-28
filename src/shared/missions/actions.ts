/**
 * Soldier and mission actions (M3c). Like Eden's, they run inside colony `applyAction` (which simulates first,
 * validates on a copy and applies), so this file only validates and changes the state it is given.
 */
import { fliesKindling } from '../hangar/rules';
import { hasLeader, needsLeader, notReady, rosterCap, squadSlots } from '../soldiers/readiness';
import { returnGear } from '../soldiers/gear';
import { launchSite } from '../campaign/sites';
import { isSpared } from '../campaign/people';
import { isUnlocked } from '../campaign/state';
import { CLASSES } from '../../data/classes';
import { getArchetype } from '../../data/calls';
import {
  ASSAULT_FEATURES,
  CAPTURE_FEATURES,
  SABOTAGE_FEATURES,
  DOCTRINES,
  SIGNAL_DOCTRINES,
  MAX_ACTIVE_MISSIONS,
  MAX_SQUAD,
  MIN_SQUAD,
  MISSION_MINUTES,
  START_ARMOR_MARK,
  START_WEAPON_MARK,
  MIN_BATTLE_MINUTES,
  DESCENT_MINUTES,
} from '../../data/missions/balance';
import type {
  BattleResult,
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
  Doctrine,
  Mission,
  MissionKind,
} from '../colony/types';
import { edenIndex, hexAt, heldKeys, isCentre } from '../eden/rules';
import { seedFromString } from '../rng';
import { isAboard, onTheRoad } from '../colony/colonists';
import { departureFor, dropOrigin } from './travel';
import { lanternTravelFactor } from '../hangar/rules';
import { applyBattleResult } from './resolve';
import { parseHexKey } from '../eden/hex';
import { signalDoctrineFits } from '../signal/spikes';
import { signalOn } from '../signal/state';
import { kindlingById, mapSurvivors } from '../kindlings/states';
import { strikeAt } from '../aegis/garrison';
import { podsAt, recoveryTarget } from '../kindlings/recover';
import { factorsOf, groundWarOn, rollKey, rollModifiers } from '../ground/effects';
import { captivesAt } from './battle';
import { fieldIds } from './field';
import { rollEvent } from '../ground/midMission';
import { dropRefusal, isCinder } from '../ground/rules';
import { supportTravelFactor, supportUnitError, takeSupportUnit } from '../ground/units';
import { DROP_MINUTES } from '../../data/ground/balance';
import { callById, callLaunchError, callOf, takeCall, walkHomeMinutes } from '../calls/mission';
import { battleSetupOf } from './setup';

export type MissionAction = Extract<
  ColonyAction,
  { type: 'enlist' | 'standDown' | 'launchMission' | 'openBattle' | 'reportBattle' }
>;

export const MISSION_ACTION_TYPES: readonly MissionAction['type'][] = [
  'enlist',
  'standDown',
  'launchMission',
  'openBattle',
  'reportBattle',
];

export type MissionOutcomeResult = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };

const fail = (error: ColonyErrorKey): MissionOutcomeResult => ({ error });
const ok = (events: ColonyEvent[] = []): MissionOutcomeResult => ({ ok: true, events });

export const MISSION_KINDS: readonly MissionKind[] = [
  'scout',
  'gather',
  'capture',
  'assault',
  'sabotage',
  'recovery',
  'pickup',
];
const CLASS_IDS: readonly string[] = CLASSES.map((c) => c.id);

/** Most kills and HP a hand-played result may claim for one soldier (a sanity cap on untrusted input; XP is the server's). */
export const MAX_REPORT_KILLS = 99;
export const MAX_REPORT_HP = 999;

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;

function enlist(
  s: ColonyState,
  a: Extract<MissionAction, { type: 'enlist' }>,
): MissionOutcomeResult {
  const c = s.colonists.find((x) => x.id === a.colonistId);
  if (!c) return fail('colony.error.unknown_colonist');
  if (fliesKindling(s, c.id)) return fail('colony.error.pilot_taken');
  if (!CLASS_IDS.includes(a.classId)) return fail('colony.error.soldier_bad_class');
  if (c.settlementId !== null) return fail('colony.error.eden_away');
  if (s.eden.shuttle.down.includes(c.id)) return fail('colony.error.eden_queued');
  if (onTheRoad(c)) return fail('colony.error.on_the_road');
  if (c.soldier?.active) return fail('colony.error.soldier_enlisted');
  if (c.building) return fail('colony.error.builder_busy');
  if (s.colonists.filter((x) => x.soldier?.active).length >= rosterCap(s)) {
    return fail('colony.error.soldier_roster_full');
  }
  c.roomId = null; // off the crew lists
  c.locked = false;
  if (c.soldier) {
    // A returning veteran keeps their class, rank, XP and kills (the class chosen now is ignored).
    c.soldier.active = true;
  } else {
    c.soldier = {
      classId: a.classId,
      rank: 'recruit',
      xp: 0,
      kills: 0,
      weaponMark: START_WEAPON_MARK,
      armorMark: START_ARMOR_MARK,
      active: true,
      missionId: null,
      woundedUntil: 0,
    };
  }
  return ok();
}

function standDown(
  s: ColonyState,
  a: Extract<MissionAction, { type: 'standDown' }>,
): MissionOutcomeResult {
  const c = s.colonists.find((x) => x.id === a.colonistId);
  if (!c) return fail('colony.error.unknown_colonist');
  if (!c.soldier?.active) return fail('colony.error.soldier_not_enlisted');
  if (c.soldier.missionId !== null || c.soldier.homeAt !== undefined) {
    return fail('colony.error.mission_busy');
  }
  // A garrison is fixed from the warning of a strike until it is over.
  if (c.soldier.stationedAt && strikeAt(s, c.soldier.stationedAt)) {
    return fail('colony.error.station_strike');
  }
  if (isSpared(s, c)) return fail('colony.error.story_hale_stays');
  returnGear(s, c.soldier);
  delete c.soldier.training;
  delete c.soldier.cinderUntil; // a Cinder course is cancelled with the enlistment
  c.soldier.active = false; // rank and XP are kept for a later return
  c.soldier.stationedAt = null; // and the garrison it stood in is left
  delete c.soldier.arrivesAt;
  return ok();
}

/** Check the target against the mission kind's rules (bible: Scout, Gather, Capture, Assault). */
function targetError(
  s: ColonyState,
  kind: MissionKind,
  hexKeyValue: string,
): ColonyErrorKey | null {
  const h = hexAt(edenIndex(s.eden), hexKeyValue);
  if (!h) return 'colony.error.mission_bad_hex';
  if (kind === 'scout') return null; // any hex on the map, fogged or not: scouting is how fog clears
  // A Kindling recovery needs a Located wreck on the hex; a pod pickup a found cluster waiting there (M4j).
  if (kind === 'recovery')
    return recoveryTarget(s, hexKeyValue) ? null : 'colony.error.kindling_not_located';
  if (kind === 'pickup')
    return podsAt(s, hexKeyValue).length > 0 ? null : 'colony.error.kindling_no_pods';
  if (!h.revealed) return 'colony.error.mission_not_revealed';
  const held = heldKeys(s.eden).has(hexKeyValue);
  switch (kind) {
    case 'gather':
      // Outside held land, off Aegis sites, and on ground that has something to gather.
      if (held || isCentre(s.eden, hexKeyValue) || h.feature !== undefined || h.terrain === 'ash') {
        return 'colony.error.mission_bad_target';
      }
      return null;
    case 'capture':
      if (h.feature === undefined || !CAPTURE_FEATURES.includes(h.feature) || held) {
        return 'colony.error.mission_bad_target';
      }
      return null;
    case 'assault':
      if (h.feature === undefined || !ASSAULT_FEATURES.includes(h.feature)) {
        return 'colony.error.mission_bad_target';
      }
      return null;
    case 'sabotage':
      // Sabotage is part of the ground war, which opens with Act II.
      if (!groundWarOn(s)) return 'colony.error.sabotage_locked';
      if (h.feature === undefined || !SABOTAGE_FEATURES.includes(h.feature)) {
        return 'colony.error.mission_bad_target';
      }
      return null;
    default:
      return 'colony.error.mission_bad_target';
  }
}

function squadOf(s: ColonyState, ids: unknown): Colonist[] | ColonyErrorKey {
  if (!Array.isArray(ids) || ids.length < MIN_SQUAD || ids.length > MAX_SQUAD) {
    return 'colony.error.mission_bad_squad';
  }
  const out: Colonist[] = [];
  for (const id of ids) {
    const c = typeof id === 'string' ? s.colonists.find((x) => x.id === id) : undefined;
    if (!c) return 'colony.error.unknown_colonist';
    if (out.includes(c)) return 'colony.error.mission_bad_squad';
    if (!c.soldier?.active) return 'colony.error.soldier_not_enlisted';
    if (!isAboard(s, c)) return 'colony.error.mission_busy';
    out.push(c);
  }
  return out;
}

const HALE_WAITS = {
  'colony.error.soldier_fatigued': 'colony.error.story_hale_fatigued',
  'colony.error.soldier_resting': 'colony.error.story_hale_resting',
  'colony.error.cinder_course': 'colony.error.story_hale_course',
} as const;

function launch(
  s: ColonyState,
  a: Extract<MissionAction, { type: 'launchMission' }>,
): MissionOutcomeResult {
  if (!MISSION_KINDS.includes(a.kind)) return fail('colony.error.mission_bad_target');
  if (a.mode !== 'auto' && a.mode !== 'manual') return fail('colony.error.mission_bad_target');
  const doctrine: Doctrine = a.doctrine ?? 'standard';
  if (!Object.prototype.hasOwnProperty.call(DOCTRINES, doctrine)) {
    return fail('colony.error.mission_bad_target');
  }
  // A call (M4k) brings its own target, garrison, twist and terms; everything else is an ordinary launch.
  const call = a.callId === undefined ? undefined : callById(s, a.callId);
  if (a.callId !== undefined) {
    const why = callLaunchError(s, call, {
      kind: a.kind,
      hex: a.hex,
      doctrine,
      drop: a.drop === true,
      soldierIds: Array.isArray(a.soldierIds) ? a.soldierIds : [],
    });
    if (why) return fail(why);
  }
  // Silent and Overwhelming force come with the Signal in Act II (M4d).
  if (SIGNAL_DOCTRINES.includes(doctrine) && !signalOn(s))
    return fail('colony.error.signal_locked');
  // ... and only mean something where the mission makes noise and the squad resolves it on its own.
  const quiet = call !== undefined && getArchetype(call.archetype).silent === true;
  if (SIGNAL_DOCTRINES.includes(doctrine) && !quiet && !signalDoctrineFits(a.kind, a.mode))
    return fail('colony.error.doctrine_no_use');
  const target = typeof a.hex === 'string' ? parseHexKey(a.hex) : null;
  if (!target) return fail('colony.error.mission_bad_hex');
  if (!isUnlocked(s, 'missions')) return fail('colony.error.story_locked');
  const site = call ? undefined : launchSite(s, a.kind, a.hex);
  const bad = site || call ? null : targetError(s, a.kind, a.hex);
  if (bad) return fail(bad);
  // A squad out on a call never stands in the way of the player's own mission to that hex, nor the other way round.
  if (s.missions.some((m) => m.hex === a.hex && (m.callId === undefined) === !call)) {
    return fail('colony.error.mission_hex_busy');
  }
  if (s.missions.length >= Math.max(MAX_ACTIVE_MISSIONS, squadSlots(s))) {
    return fail('colony.error.mission_squad_limit');
  }
  // A support unit (M4e) comes from the Hangar's stock: a drone, a turret kit, a Mule or a Bulldog.
  if (a.supportId !== undefined && a.supportId !== null) {
    const why = supportUnitError(s, a.supportId);
    if (why) return fail(why);
  }
  // The first drop (M4g) goes in by pod or not at all.
  if (site?.drop === true && a.drop !== true) return fail('colony.error.story_needs_drop');
  const squad = squadOf(s, a.soldierIds);
  if (typeof squad === 'string') return fail(squad);
  // Sgt. Hale leads it. Hurt, away or gone, the team goes without her; merely tired, resting or on a course, the drop
  // waits for her, and says why.
  if (site?.id === 'cinderfall') {
    const hale = s.colonists.find((c) => c.named === 'hale');
    if (
      hale?.soldier?.active &&
      isAboard(s, hale) &&
      (hale.injuredUntil ?? 0) <= s.minute &&
      hale.soldier.woundedUntil <= s.minute
    ) {
      const why = notReady(hale.soldier, s.minute);
      if (why) return fail(HALE_WAITS[why]);
      if (!squad.includes(hale)) return fail('colony.error.story_hale_leads');
    }
  }
  for (const c of squad) {
    const why = notReady(c.soldier as NonNullable<Colonist['soldier']>, s.minute);
    if (why) return fail(why);
  }
  // A story mission waives the rule when nobody on the roster could lead (M4g: the story never locks).
  const nobodyCanLead =
    site !== undefined &&
    !hasLeader(s.colonists.flatMap((c) => (c.soldier?.active ? [c.soldier] : [])));
  if (
    needsLeader(s) &&
    !nobodyCanLead &&
    !hasLeader(squad.map((c) => c.soldier as NonNullable<Colonist['soldier']>))
  ) {
    return fail('colony.error.mission_no_leader');
  }
  if (a.kind === 'capture') {
    if (!squad.some((c) => c.soldier?.classId === 'engineer')) {
      return fail('colony.error.mission_no_engineer');
    }
    if (s.eden.settlements.length === 0) return fail('colony.error.mission_no_base');
  }

  // A Cinder drop (M4e): every soldier is a Cinder, the Drop Bay has a drop left today and no Vigil watches the hex.
  const drop = a.drop === true;
  if (drop) {
    if (!groundWarOn(s) || !squad.every(isCinder)) return fail('colony.error.cinder_not_cinder');
    const why = dropRefusal(s, a.hex, s.minute);
    if (why) return fail(why);
  }
  const dep = departureFor(s, target, s.minute);
  const id = `m${s.nextId++}`;
  // What the hex rolled (modifiers; a story mission's scenes are authored, so it rolls none) and the pace it sets.
  // In Act II the roll is the hex's (`rollKey`), so it cannot be rerolled; Act I's stays the mission's own.
  // A call's rolls were made when it opened: its own number seeds them.
  const key = call ? `call:${call.n}` : groundWarOn(s) ? rollKey(s, a.kind, a.hex) : id;
  const modifiers = call
    ? call.modifier
      ? [call.modifier]
      : []
    : groundWarOn(s) && !site
      ? rollModifiers(s.seed, key, a.kind)
      : [];
  const pace =
    factorsOf({ modifiers }).travel *
    supportTravelFactor(a.supportId) *
    lanternTravelFactor(s, s.minute);
  const ground = drop ? 0 : Math.ceil(dep.ground * pace);
  const descent = drop ? DROP_MINUTES : dep.descent;
  const departAt = drop ? s.minute : dep.departAt;
  const arriveAt = departAt + descent + ground;
  const duration = Math.ceil(MISSION_MINUTES[a.kind] * DOCTRINES[doctrine].duration);
  const home = drop ? dropOrigin(s, a.hex) : null;
  const mission: Mission = {
    id,
    kind: a.kind,
    hex: a.hex,
    mode: a.mode,
    doctrine,
    ...(signalOn(s) ? { signalLaunch: true } : {}),
    soldierIds: squad.map((c) => c.id),
    supportId: a.supportId ?? null,
    originId: home ? home.id : dep.originId,
    origin: home ? { q: home.at.q, r: home.at.r } : { q: dep.origin.q, r: dep.origin.r },
    launchedAt: s.minute,
    departAt,
    arriveAt,
    completeAt: a.mode === 'auto' ? arriveAt + duration : null,
    // No dropship (M4k): the squad walks home.
    travelBack: drop
      ? DESCENT_MINUTES
      : call?.twist === 'no_dropship'
        ? walkHomeMinutes(ground)
        : ground + descent,
    returnAt: null,
    status: 'outbound',
    intel: 'none',
    // The roll does not depend on the launch minute, so waiting cannot reroll it.
    battleSeed: seedFromString(`${s.seed}:${key}`),
    contactAt: null,
    garrisonSize: 0,
    openedAt: null,
    ...(site ? { story: site.id } : {}),
    ...(a.kind === 'recovery' && !call
      ? { kindlingId: recoveryTarget(s, a.hex)?.id as string }
      : {}),
    ...(call ? { callId: call.id, callKind: call.archetype } : {}),
    ...(quiet ? { silentCall: true as const } : {}),
    ...(modifiers.length > 0 ? { modifiers } : {}),
    ...(drop ? { drop: true } : {}),
  };
  const event = rollEvent(s, mission, duration, key);
  if (event) mission.event = event;
  if (a.supportId !== undefined && a.supportId !== null) takeSupportUnit(s, a.supportId);
  if (drop) s.ground.drops.push(s.minute);
  for (const c of squad) {
    (c.soldier as NonNullable<Colonist['soldier']>).missionId = id;
    c.roomId = null;
  }
  s.missions.push(mission);
  if (call) takeCall(s, call, mission);
  return ok([
    {
      type: 'mission_launched',
      minute: s.minute,
      missionId: id,
      kind: a.kind,
      hex: a.hex,
      ...(call ? { callKind: call.archetype } : {}),
    },
  ]);
}

/** Validate a hand-played result against its mission; returns the error key or null. */
export function battleResultError(m: Mission, r: unknown): ColonyErrorKey | null {
  const bad = 'colony.error.mission_bad_result';
  if (!isObject(r)) return bad;
  if (r.battleSeed !== m.battleSeed) return bad;
  if (r.outcome !== 'success' && r.outcome !== 'partial' && r.outcome !== 'failure') return bad;
  const field = fieldIds(m);
  if (!Array.isArray(r.soldiers) || r.soldiers.length !== field.length) return bad;
  if (r.beatClock !== undefined && typeof r.beatClock !== 'boolean') return bad;
  const seen = new Set<string>();
  for (const e of r.soldiers as unknown[]) {
    if (!isObject(e)) return bad;
    if (typeof e.id !== 'string' || !field.includes(e.id) || seen.has(e.id)) return bad;
    seen.add(e.id);
    if (!isInt(e.maxHp, 1, MAX_REPORT_HP) || !isInt(e.hp, 0, e.maxHp)) return bad;
    if (typeof e.wounded !== 'boolean' || typeof e.dead !== 'boolean') return bad;
    if (e.dead && e.hp !== 0) return bad;
    if (!isInt(e.kills, 0, MAX_REPORT_KILLS)) return bad;
  }
  return null;
}

/**
 * A hand-played recovery must say how many of the wreck's map survivors reached the evac zone (never more than were
 * there): a result with no count is refused, never read as "everyone is home".
 */
function survivorsError(s: ColonyState, m: Mission, r: unknown): ColonyErrorKey | null {
  const k = m.kindlingId === undefined ? undefined : kindlingById(s, m.kindlingId);
  const captives = captivesAt(s, m);
  if (m.kind !== 'recovery' && captives === 0 && !m.callId) return null;
  const call = callOf(s, m);
  const onMap = call
    ? (getArchetype(call.archetype).survivors ?? 0)
    : m.kind === 'recovery'
      ? mapSurvivors(k)
      : captives;
  const { survivors: n, outcome } = r as { survivors?: unknown; outcome?: unknown };
  if (onMap === 0 && n === undefined) return null;
  // A lost assault need not count the captives it never reached.
  if (m.kind !== 'recovery' && outcome === 'failure' && n === undefined) return null;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= onMap
    ? null
    : 'colony.error.mission_bad_result';
}

function openBattle(
  s: ColonyState,
  a: Extract<MissionAction, { type: 'openBattle' }>,
): MissionOutcomeResult {
  const m =
    typeof a.missionId === 'string' ? s.missions.find((x) => x.id === a.missionId) : undefined;
  if (!m) return fail('colony.error.mission_unknown');
  if (m.status !== 'awaiting_battle') return fail('colony.error.mission_not_awaiting');
  const setup = battleSetupOf(s, m.id);
  if (setup) m.battle = setup;
  m.status = 'in_battle';
  m.openedAt = s.minute;
  return ok();
}

function reportBattle(
  s: ColonyState,
  a: Extract<MissionAction, { type: 'reportBattle' }>,
): MissionOutcomeResult {
  const m =
    typeof a.missionId === 'string' ? s.missions.find((x) => x.id === a.missionId) : undefined;
  if (!m) return fail('colony.error.mission_unknown'); // also a replay: the mission is gone once it is reported
  if (m.status !== 'in_battle' || m.openedAt === null) {
    return fail('colony.error.mission_not_in_battle');
  }
  if (m.pendingResult) return ok(); // already filed and held until the floor: a retry changes nothing
  const bad = battleResultError(m, a.result) ?? survivorsError(s, m, a.result);
  if (bad) return fail(bad);
  const result = cleanResult(a.result as BattleResult);
  // The stored `openedAt` is the floor of every later action minute (sync clamps up to the stored minute), so a
  // report cannot be backdated to before the battle was opened. A result filed before the floor is not lost: it is
  // held on the mission and the simulation applies it at `openedAt + MIN_BATTLE_MINUTES`.
  if (s.minute < m.openedAt + MIN_BATTLE_MINUTES) {
    m.pendingResult = result;
    return ok();
  }
  const events: ColonyEvent[] = [];
  applyBattleResult(s, m, result, s.minute, events);
  return ok(events);
}

/** A validated result copied field by field, so nothing extra in the untrusted input is stored. */
function cleanResult(r: BattleResult): BattleResult {
  return {
    battleSeed: r.battleSeed,
    outcome: r.outcome,
    soldiers: r.soldiers.map((e) => ({
      id: e.id,
      hp: e.hp,
      maxHp: e.maxHp,
      wounded: e.wounded,
      dead: e.dead,
      kills: e.kills,
    })),
    ...(r.survivors !== undefined ? { survivors: r.survivors } : {}),
    ...(r.beatClock !== undefined ? { beatClock: r.beatClock } : {}),
    ...(r.unproven ? { unproven: true as const } : {}),
  };
}

export function isMissionAction(a: ColonyAction): a is MissionAction {
  return (MISSION_ACTION_TYPES as readonly string[]).includes(a.type);
}

export function performMission(s: ColonyState, a: MissionAction): MissionOutcomeResult {
  switch (a.type) {
    case 'enlist':
      return enlist(s, a);
    case 'standDown':
      return standDown(s, a);
    case 'launchMission':
      return launch(s, a);
    case 'openBattle':
      return openBattle(s, a);
    case 'reportBattle':
      return reportBattle(s, a);
  }
}
