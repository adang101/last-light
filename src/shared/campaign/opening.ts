/**
 * The opening, The Last Burn (bible: M4k part 3; words in docs/prologue-script.md): the slip at Steadfast, the escape,
 * over Eden, the hangar deck, three lances, first orbit. The story begins at its end: until then the colony's minute
 * does not move (the vault's minute-by-minute rules run on the opening's own sub-clock, `opening.t`), it cannot be lost,
 * costs nothing to leave, and resumes at the step it was left at (it is all in the state). A battle is taken only as
 * its seed and log, played again here.
 */
import {
  EDEN_COLLAPSE,
  EDEN_START_HULL,
  ESCAPE_CATCH_HULL,
  ROSTER_CLASSES,
  OPENING_LANCE_ID,
  OPENING_LANCE_MINUTE,
  OPENING_MAX_INJURED,
  OPENING_ROOM_FLOOR,
} from '../../data/campaign/opening';
import { STORY_START_RATIONS, VIGIL_GRACE_MINUTES, VIGIL_ID } from '../../data/campaign/balance';
import { START_ROOMS } from '../../data/colony/balance';
import { AFT_COLUMNS } from '../../data/colony/shipGrid';
import { occupied, roomRect } from '../colony/grid';
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import { INJURY_BASE_MINUTES, MAX_RESPONDERS } from '../../data/vault/balance';
import { MAX_LOG_ACTIONS, MAX_LOG_BYTES } from '../../data/missions/balance';
import { MAX_ORDERS } from '../../data/shipbattle/balance';
import { applyAction as battleAction, createBattle } from '../battle';
import type { Action, BattleState } from '../battle';
import { autoAssignColonists } from '../colony/autoassign';
import { storageCap } from '../colony/core';
import { mergeFinished } from '../colony/merge';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  OpeningState,
  OpeningStep,
} from '../colony/types';
import { generateKindlings } from '../kindlings/generate';
import { performMission } from '../missions/actions';
import { seedFromString } from '../rng';
import {
  applyShipBattleOutcome,
  replayShipBattle,
  shipBattleOutcome,
  shipBattleSetup,
} from '../shipbattle';
import type { ShipBattleSetup, ShipBattleState } from '../shipbattle';
import { sendTo } from '../vault/crew';
import { canRespond, startIncident } from '../vault/incidents';
import { isWrecked } from '../vault/rooms';
import { activateVigil } from '../vault/selectors';
import { chooseProloguePlace, holdRoom, strikePrologue } from '../vault/prologue';
import { stepVault } from '../vault/step';
import { hangarSeed, hangarSetup, hangarSquad } from './hangar';
import { HALE, newHale } from './people';
import { pickSites } from './sites';
import { endPrologue } from './step';

export type OpeningOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): OpeningOutcome => ({ error });

export const OPENING_STEPS: readonly OpeningStep[] = [
  'slip',
  'escape',
  'eden',
  'hangar',
  'lances',
  'orbit',
];

/** The actions only the opening answers. */
export const OPENING_ACTION_TYPES = [
  'beginPrologue',
  'openingTick',
  'letBridgeChoose',
  'continueOpening',
  'reportOpeningBattle',
  'leaveHangar',
  'skipOpening',
] as const;
export const isOpeningAction = (a: ColonyAction): boolean =>
  (OPENING_ACTION_TYPES as readonly string[]).includes(a.type);

/** While the opening runs only the ship's own chores are open: building, crewing and answering. */
const OPENING_OPEN: ReadonlySet<string> = new Set([
  'build',
  'assign',
  'autoAssign',
  'lock',
  'collect',
  'collectAll',
  'sendCrew',
  'repairRoom',
]);
export const openOnDuringOpening = (a: ColonyAction): boolean => OPENING_OPEN.has(a.type);

/**
 * The slip leaves one build open: the Reactor the yard never lit (stage 1), and it costs nothing. Any other build waits
 * until the opening is over, so no spending can strand it.
 */
export function slipBuild(s: ColonyState, a: ColonyAction): 'free' | 'blocked' | 'open' {
  const op = s.campaign.opening;
  if (a.type !== 'build' || !op) return 'open';
  return op.step === 'slip' && op.stage === 1 && a.roomType === 'reactor' ? 'free' : 'blocked';
}

/** The minute the opening's rules run at: the colony's frozen minute plus the opening's own sub-clock. */
export const openingNow = (s: ColonyState, op: OpeningState): number => s.minute + op.t;

/** One minute of the vault's answer rules on the sub-clock. The colony's minute is lent and put back. */
function answerMinute(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  const base = s.minute;
  op.t++;
  s.minute = base + op.t;
  s.aegis.lastSeen = Math.max(s.aegis.lastSeen, s.minute); // the player is here
  stepVault(s, s.minute, events);
  s.minute = base;
}

// ---- the battles ---------------------------------------------------------------------------------------------------

export type ShipStep = 'escape' | 'eden';
const ENEMY = { escape: 'pale_cutter', eden: 'aegis_vigil' } as const;

export const openingSeed = (s: Pick<ColonyState, 'seed'>, battle: ShipStep): number =>
  seedFromString(`${s.seed}:opening:${battle}`);

/** The ship battle this colony fights at this step: what the screen plays and the server replays. */
export function openingBattleSetup(s: ColonyState, battle: ShipStep): ShipBattleSetup {
  const setup = shipBattleSetup(s, ENEMY[battle]);
  return battle === 'eden'
    ? { ...setup, hull: EDEN_START_HULL, collapse: EDEN_COLLAPSE }
    : { ...setup, catchAtHull: ESCAPE_CATCH_HULL };
}

/** A ship battle's consequences, clamped: nobody starts chapter 1 in a hopeless state. */
function shipAftermath(s: ColonyState, state: ShipBattleState): void {
  const out = shipBattleOutcome(state);
  if (!out) return;
  const hurtAlready = s.colonists.filter((c) => (c.injuredUntil ?? 0) > s.minute).length;
  const next = applyShipBattleOutcome(s, {
    ...out,
    rooms: out.rooms.map((r) => ({
      id: r.id,
      integrity: Math.max(OPENING_ROOM_FLOOR, r.integrity),
    })),
    injured: out.injured.slice(0, Math.max(0, OPENING_MAX_INJURED - hurtAlready)),
  });
  // only what a battle can change: the campaign (and `opening`, held by the caller) stays
  s.rooms = next.rooms;
  s.colonists = next.colonists;
  s.resources = next.resources;
}

/** The wing is lost (made from the campaign seed), and Hale with it, in K-03. */
function loseWing(s: ColonyState, now: number): void {
  if (s.kindlings.wing.length === 0) s.kindlings = generateKindlings(s.seed, s.eden, now);
  s.colonists = s.colonists.filter((c) => c.named !== HALE);
  s.vault.responders = s.vault.responders.filter((r) => s.colonists.some((c) => c.id === r.id));
}

function afterShip(s: ColonyState, op: OpeningState, state: ShipBattleState): void {
  shipAftermath(s, state);
  if (op.step === 'escape') op.step = 'eden';
  else {
    loseWing(s, openingNow(s, op));
    op.step = 'hangar';
  }
}

/** The three Marines join the roster, and the lances strike. Those who went down are injured. */
function leaveHangarDeck(
  s: ColonyState,
  op: OpeningState,
  down: readonly string[],
  how: string,
  events: ColonyEvent[],
): void {
  const squad = hangarSquad(s);
  s.campaign.choices.hangar = how;
  squad.forEach((id, i) => {
    const classId = ROSTER_CLASSES[i] ?? 'rifleman';
    performMission(s, { type: 'enlist', colonistId: id, classId });
  });
  op.step = 'lances';
  // the lances strike where they always have among the sub-clock's minutes and the incidents' numbers
  op.t = Math.max(op.t, OPENING_LANCE_MINUTE);
  const now = openingNow(s, op);
  for (const c of s.colonists) {
    if (down.includes(c.id)) c.injuredUntil = now + INJURY_BASE_MINUTES;
  }
  const ids = (['hydroponics', 'reactor', 'quarters'] as const).flatMap((type) => {
    const r = s.rooms.find((x) => x.type === type && !x.construction && !isWrecked(x));
    return r ? [r.id] : [];
  });
  // the damage parties have patched what the battles did to these three: a lance costs what it always has
  for (const r of s.rooms) if (ids.includes(r.id)) delete r.integrity;
  s.vault.nextId = Math.max(s.vault.nextId, OPENING_LANCE_ID);
  strikePrologue(s, ids, now, events);
}

/** Play a hangar log again; null when it is not a finished battle the rules allow. */
export function replayHangar(s: ColonyState, seed: unknown, log: unknown): BattleState | null {
  if (seed !== hangarSeed(s) || !Array.isArray(log) || log.length > MAX_LOG_ACTIONS) return null;
  try {
    if (JSON.stringify(log).length > MAX_LOG_BYTES) return null;
    let state = createBattle(hangarSetup(s));
    for (const action of log) {
      const r = battleAction(state, action as Action);
      if (!r.ok) return null;
      state = r.state;
    }
    return state.outcome === 'ongoing' ? null : state;
  } catch {
    return null;
  }
}

function reportBattle(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'reportOpeningBattle' }>,
  events: ColonyEvent[],
): OpeningOutcome {
  const op = s.campaign.opening;
  // Sent again after it was taken (or after the opening ended): nothing happens twice.
  if (!op) {
    return s.campaign.mode === 'story'
      ? { ok: true, events }
      : fail('colony.error.prologue_not_started');
  }
  const at = OPENING_STEPS.indexOf(op.step);
  const of = OPENING_STEPS.indexOf(a.battle);
  if (of < 0 || (a.battle as string) === 'slip') return fail('colony.error.prologue_wrong_step');
  if (at > of) return { ok: true, events };
  if (at < of) return fail('colony.error.prologue_wrong_step');
  if (a.battle === 'hangar') {
    const state = replayHangar(s, a.seed, a.log);
    if (!state) return fail('colony.error.prologue_bad_result');
    const down = state.units
      .filter((u) => u.team === 'player' && u.status !== 'active')
      .map((u) => u.id);
    leaveHangarDeck(s, op, down, state.outcome === 'victory' ? 'held' : 'relieved', events);
    return { ok: true, events };
  }
  if (a.seed !== openingSeed(s, a.battle) || !Array.isArray(a.log) || a.log.length > MAX_ORDERS) {
    return fail('colony.error.prologue_bad_result');
  }
  const replay = replayShipBattle(openingBattleSetup(s, a.battle), a.seed, a.log);
  if (!replay.ok) return fail('colony.error.prologue_bad_result');
  afterShip(s, op, replay.state);
  return { ok: true, events };
}

// ---- the slip ------------------------------------------------------------------------------------------------------

/** Complete every build at once: the slip's Reactor is ready when it is placed (nothing runs on the clock). */
function finishConstructions(s: ColonyState): void {
  const freed: string[] = [];
  for (const room of [...s.rooms]) {
    const con = room.construction;
    if (!con) continue;
    const builder = s.colonists.find((c) => c.id === con.builderId);
    if (builder) {
      builder.roomId = null;
      builder.building = false;
      freed.push(builder.id);
    }
    delete room.construction;
    if (con.kind === 'upgrade') room.tier = (room.tier + 1) as typeof room.tier;
    else if (con.kind === 'repair') {
      delete room.integrity;
      delete room.down;
    } else mergeFinished(s, room.id);
  }
  if (freed.length > 0) {
    autoAssignColonists(
      s,
      new Set(s.colonists.filter((c) => c.roomId === null && !c.building).map((c) => c.id)),
    );
  }
}

/** Is this the Reactor the ship was fitted with (the first start room, untouched)? */
function isStartingReactor(r: ColonyState['rooms'][number]): boolean {
  const start = START_ROOMS.find((x) => x[0] === 'reactor');
  return (
    start !== undefined &&
    r.layer === start[1] &&
    r.x === start[2] &&
    r.cells === start[3] &&
    r.tier === 1
  );
}

/** Hale serves aboard as the Marines' sergeant until she flies in K-03. */
function ensureHale(s: ColonyState): void {
  if (!s.colonists.some((c) => c.named === HALE)) s.colonists.push(newHale(s));
}

/** The weld line bursts in Quarters, and Hale is first through the hatch. */
function startFire(s: ColonyState, op: OpeningState, events: ColonyEvent[]): boolean {
  const room = s.rooms.find((r) => r.type === 'quarters' && !r.construction && !isWrecked(r));
  if (!room) return false;
  const now = openingNow(s, op);
  startIncident(s, 'fire', room, 'drill', now, events).contained = true;
  const hale = s.colonists.find((c) => c.named === HALE);
  if (hale && hale.roomId !== room.id && canRespond(s, hale.id, now)) {
    sendTo(s, room, [hale.id], true, now, events);
  }
  return true;
}

/** The crew the player has brought to the fire (Hale can hold it, but cannot put it out alone). */
export function fireHands(s: ColonyState): number {
  const fire = s.vault.incidents.find((i) => i.source === 'drill');
  if (!fire) return 0;
  const hale = s.colonists.find((c) => c.named === HALE);
  return (
    s.vault.responders.filter((r) => r.roomId === fire.roomId && r.id !== hale?.id).length +
    s.colonists.filter((c) => c.roomId === fire.roomId && !c.building && c !== hale).length
  );
}

/**
 * The ship has no reactor yet: her power comes from the dock. The room the colony was founded with goes before the
 * player sees her, and the Reactor the yard never lit is built when the dock's power drops.
 */
function dropDockReactor(s: ColonyState): void {
  const op = s.campaign.opening as OpeningState;
  for (const r of s.rooms.filter((x) => x.type === 'reactor' && isStartingReactor(x))) {
    for (const c of s.colonists) {
      if (c.roomId !== r.id) continue;
      c.roomId = null;
      op.dockCrew = [...(op.dockCrew ?? []), c.id];
    }
    s.rooms.splice(s.rooms.indexOf(r), 1);
  }
}

/** Move the slip along: each stage is a goal read from the state. */
function progressSlip(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  if (op.stage === 0) {
    dropDockReactor(s);
    const hydro = s.rooms.find((r) => r.type === 'hydroponics' && !r.construction);
    const places = hydro ? slotsOf(getRoomDef('hydroponics'), hydro.cells) : 0;
    const crew = hydro ? s.colonists.filter((c) => c.roomId === hydro.id && !c.building).length : 0;
    if (!hydro || crew < places) return;
    op.stage = 1;
  }
  if (op.stage === 1) {
    if (!s.rooms.some((r) => r.type === 'reactor' && !r.construction)) return;
    op.stage = startFire(s, op, events) ? 2 : 3;
  }
  if (op.stage === 2 && !s.vault.incidents.some((i) => i.source === 'drill')) op.stage = 3;
}

// ---- the lances and the end ----------------------------------------------------------------------------------------

/** Longest the settle loop waits out the struck rooms, in minutes of the sub-clock. */
const SETTLE_MINUTES = 240;

/** Once a room has been chosen, let the sub-clock run until the struck rooms are settled. */
function settleLances(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  for (let i = 0; i < SETTLE_MINUTES; i++) {
    if (!s.vault.incidents.some((x) => x.source === 'prologue')) break;
    answerMinute(s, op, events);
  }
  s.vault.responders = [];
  op.step = 'orbit';
}

/** Run whatever the state has reached since the last action. */
export function progressOpening(s: ColonyState, events: ColonyEvent[]): void {
  const op = s.campaign.opening;
  if (!op) return;
  finishConstructions(s);
  if (op.step === 'slip') progressSlip(s, op, events);
  const p = s.vault.prologue;
  if (op.step === 'lances' && (!p || p.roomIds.length === 0 || p.saved !== null)) {
    settleLances(s, op, events);
  }
}

function bridgeChooses(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  const p = s.vault.prologue;
  const id = p?.roomIds.find((x) => s.rooms.some((r) => r.id === x && !isWrecked(r)));
  if (p && p.saved === null && id !== undefined) {
    chooseProloguePlace(s, id, openingNow(s, op), events);
  }
}

/** The story begins. */
function startStory(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  events.push({ type: 'story', minute: now, what: 'begun' });
  c.mode = 'story';
  c.act = 1;
  c.startedAt = now;
  c.phase = 'prologue';
  c.chapter = 0;
  c.sites = pickSites(s.seed, s.eden);
  s.aegis.act = 1;
  s.resources.rations = Math.min(
    storageCap(s.rooms, 'rations'),
    s.resources.rations + STORY_START_RATIONS,
  );
  activateVigil(s, VIGIL_ID, now + VIGIL_GRACE_MINUTES);
  endPrologue(s, now, events);
}

/** First orbit: the colony's clock starts at `real`, with what the opening left. */
function finishOpening(s: ColonyState, real: number, events: ColonyEvent[]): void {
  const op = s.campaign.opening;
  if (!op) return;
  const end = openingNow(s, op);
  const delta = real - end;
  // Whatever was stamped on the sub-clock moves onto the colony's: the injured keep their time left.
  for (const c of s.colonists) {
    if (c.injuredUntil === undefined) continue;
    if (c.injuredUntil > end) c.injuredUntil += delta;
    else delete c.injuredUntil;
  }
  for (const r of s.rooms) delete r.overclockedAt;
  for (const k of s.kindlings.wing) {
    if (k.heardAt !== null) k.heardAt = real;
    if (k.locatedAt !== null) k.locatedAt = real;
  }
  for (const i of s.vault.incidents) {
    i.startedAt += delta;
    if (i.fought !== undefined) i.fought += delta;
  }
  for (const p of s.vault.pending) {
    p.warnAt += delta;
    p.strikeAt += delta;
  }
  if (s.vault.coveringUntil > end) s.vault.coveringUntil += delta;
  if (s.vault.prologue) s.vault.prologue.startedAt = real;
  s.minute = real;
  s.lastCryoDay = Math.floor(real / 1440);
  s.aegis.lastSeen = real;
  delete s.campaign.opening;
  startStory(s, real, events);
  autoAssignColonists(s); // the crew take their posts as the clock starts
}

// ---- skip ----------------------------------------------------------------------------------------------------------

/** The slip's work done for the player, as a player does it: Hydroponics crewed, the Reactor built, no fire. */
function skipSlip(s: ColonyState, op: OpeningState): void {
  for (const i of [...s.vault.incidents]) {
    if (i.source === 'drill') s.vault.incidents.splice(s.vault.incidents.indexOf(i), 1);
  }
  s.vault.responders = [];
  if (op.stage === 0) {
    const hydro = s.rooms.find((r) => r.type === 'hydroponics');
    if (hydro) {
      let free = slotsOf(getRoomDef('hydroponics'), hydro.cells);
      free -= s.colonists.filter((c) => c.roomId === hydro.id).length;
      for (const c of s.colonists) {
        if (free <= 0) break;
        if (c.roomId !== null || !canRespond(s, c.id, openingNow(s, op))) continue;
        if (op.dockCrew?.includes(c.id)) continue;
        c.roomId = hydro.id;
        free--;
      }
    }
  }
  if (!s.rooms.some((r) => r.type === 'reactor')) {
    const [, layer, , cells] = START_ROOMS.find(
      (r) => r[0] === 'reactor',
    ) as (typeof START_ROOMS)[number];
    const x = [...Array(AFT_COLUMNS - cells + 1).keys()].find(
      (at) => !occupied(s.rooms, roomRect({ type: 'reactor', layer, x: at, cells })),
    );
    if (x !== undefined) {
      const id = `r${s.nextId++}`;
      s.rooms.push({ id, type: 'reactor', tier: 1, layer, x, cells, tray: 0, powered: true });
      autoAssignColonists(
        s,
        new Set(s.colonists.filter((c) => c.roomId === null && !c.building).map((c) => c.id)),
      );
    }
  }
  op.step = 'escape';
  op.stage = 3;
}

/** The plain choice of the lances: Hydroponics, with the first crew who can go (as the scripted player plays it). */
function plainChoice(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  const p = s.vault.prologue;
  const room = s.rooms.find((r) => r.id === p?.roomIds[0]);
  if (!p || p.saved !== null || !room || !holdRoom(s, room.id)) return;
  const now = openingNow(s, op);
  const ids = s.colonists.filter((c) => canRespond(s, c.id, now)).slice(0, MAX_RESPONDERS);
  sendTo(
    s,
    room,
    ids.map((c) => c.id),
    true,
    now,
    events,
  );
}

/**
 * The plain path, step by step, until `to`: the story goes on and leaves no lasting injury or damage, so chapter 1
 * begins as it always has. Only a battle played by hand (a log) can carry anything over.
 */
function skip(s: ColonyState, to: OpeningStep, events: ColonyEvent[]): void {
  const op = s.campaign.opening as OpeningState;
  const target = OPENING_STEPS.indexOf(to);
  while (OPENING_STEPS.indexOf(op.step) < target) {
    if (op.step === 'slip') skipSlip(s, op);
    else if (op.step === 'escape') op.step = 'eden';
    else if (op.step === 'eden') {
      loseWing(s, openingNow(s, op));
      op.step = 'hangar';
    } else if (op.step === 'hangar') leaveHangarDeck(s, op, [], 'skipped', events);
    else {
      plainChoice(s, op, events);
      settleLances(s, op, events);
    }
  }
}

// ---- the actions ---------------------------------------------------------------------------------------------------

function beginPrologue(s: ColonyState): OpeningOutcome {
  const c = s.campaign;
  if (c.mode !== 'unstarted' || c.opening) return fail('colony.error.story_started');
  c.opening = { step: 'slip', stage: 0, t: 0 };
  // The first lesson is dragging a crew into an empty Hydroponics.
  const hydro = s.rooms.find((r) => r.type === 'hydroponics');
  if (hydro) for (const col of s.colonists) if (col.roomId === hydro.id) col.roomId = null;
  ensureHale(s);
  const events: ColonyEvent[] = [];
  progressOpening(s, events);
  return { ok: true, events };
}

export function performOpening(s: ColonyState, a: ColonyAction, real: number): OpeningOutcome {
  const events: ColonyEvent[] = [];
  if (a.type === 'beginPrologue') return beginPrologue(s);
  if (a.type === 'reportOpeningBattle') {
    const r = reportBattle(s, a, events);
    if ('ok' in r) progressOpening(s, events);
    return r;
  }
  const op = s.campaign.opening;
  if (!op) return fail('colony.error.prologue_not_started');
  switch (a.type) {
    case 'openingTick': {
      if (op.step === 'slip' && op.stage === 2) {
        if (fireHands(s) > 0) answerMinute(s, op, events);
      } else if (op.step === 'lances') answerMinute(s, op, events);
      else return fail('colony.error.prologue_wrong_step');
      break;
    }
    case 'letBridgeChoose':
      if (op.step !== 'lances') return fail('colony.error.prologue_wrong_step');
      bridgeChooses(s, op, events);
      break;
    case 'continueOpening':
      if (op.step === 'orbit') {
        finishOpening(s, real, events);
        return { ok: true, events };
      }
      if (op.step !== 'slip' || op.stage !== 3) return fail('colony.error.prologue_wrong_step');
      op.step = 'escape';
      break;
    case 'leaveHangar':
      if (op.step !== 'hangar') return fail('colony.error.prologue_wrong_step');
      leaveHangarDeck(s, op, [], 'auto', events);
      break;
    case 'skipOpening': {
      const to = a.to ?? 'orbit';
      if (
        !OPENING_STEPS.includes(to) ||
        OPENING_STEPS.indexOf(to) < OPENING_STEPS.indexOf(op.step)
      ) {
        return fail('colony.error.prologue_wrong_step');
      }
      skip(s, to, events);
      break;
    }
    default:
      return fail('colony.error.unknown_action');
  }
  progressOpening(s, events);
  return { ok: true, events };
}
