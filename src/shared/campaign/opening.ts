/**
 * The prologue's steps (M4j; bible: "Prologue: The Last Burn", "Onboarding"): the Steadfast trials (the rooms, the
 * fleet exercise, live fire), the Fall, and the Eden ambush. The story begins at the ambush's end: until then the
 * colony's minute does not move (the vault's minute-by-minute rules run on the prologue's own sub-clock, `opening.t`),
 * the prologue cannot be lost, and it resumes at the step and exchange where it was left (it is all in the state).
 */
import { START_ROOMS } from '../../data/colony/balance';
import { getRoomDef, slotsOf } from '../../data/colony/rooms';
import { STORY_START_RATIONS, VIGIL_GRACE_MINUTES, VIGIL_ID } from '../../data/campaign/balance';
import { autoAssignColonists } from '../colony/autoassign';
import { storageCap } from '../colony/core';
import { mergeFinished } from '../colony/merge';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  OpeningState,
} from '../colony/types';
import {
  answerMinute,
  clearEngagementIncidents,
  newEngagement,
  openingNow,
  playExchange,
} from '../engagement/engagement';
import { performMission } from '../missions/actions';
import { pickIdle, sendTo } from '../vault/crew';
import { startIncident } from '../vault/incidents';
import { isWrecked } from '../vault/rooms';
import { activateVigil } from '../vault/selectors';
import { LIVE_FIRE_CLASSES, liveFireOutcome, liveFireSeed, liveFireSquad } from './liveFire';
import { pickSites } from './sites';
import { endPrologue } from './step';

export type OpeningOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): OpeningOutcome => ({ error });

/** The actions only the prologue answers (plus `reportBattle` for the range, see `isRangeReport`). */
export const OPENING_ACTION_TYPES = ['beginPrologue', 'engage', 'playLiveFire'] as const;
export const isOpeningAction = (a: ColonyAction): boolean =>
  (OPENING_ACTION_TYPES as readonly string[]).includes(a.type);

/** While the prologue runs only the ship's own chores are open: building, crewing, answering and the prologue itself. */
const OPENING_OPEN: ReadonlySet<string> = new Set([
  'build',
  'assign',
  'autoAssign',
  'lock',
  'collect',
  'collectAll',
  'sendCrew',
  'repairRoom',
  'reportBattle',
]);
export const openOnDuringOpening = (a: ColonyAction): boolean => OPENING_OPEN.has(a.type);

/**
 * The rooms trial leaves one build open: the new Reactor (stage 1), and the yard pays for it (the trials cost the ship
 * nothing). Any other build waits until the trial is past, so no spending can strand the trial.
 */
export function roomsTrialBuild(s: ColonyState, a: ColonyAction): 'free' | 'blocked' | 'open' {
  const op = s.campaign.opening;
  if (a.type !== 'build' || !op || op.step !== 'rooms') return 'open';
  return op.stage === 1 && a.roomType === 'reactor' ? 'free' : 'blocked';
}

/** Is this the Reactor the ship was fitted with (the first start room, untouched)? The trial's yard cuts only that one. */
function isStartingReactor(s: ColonyState, r: ColonyState['rooms'][number]): boolean {
  const start = START_ROOMS.find((x) => x[0] === 'reactor');
  return (
    start !== undefined &&
    r.layer === start[1] &&
    r.x === start[2] &&
    r.cells === start[3] &&
    r.tier === 1 &&
    s.rooms.indexOf(r) >= 0
  );
}

/** Prologue incidents the settle loop will wait out at most this many minutes of the prologue's sub-clock. */
const SETTLE_MINUTES = 240;
/** The Bridge sends this many crew to the rooms trial's drill fire when the player has sent nobody. */
const DRILL_RESPONDERS = 2;

// ---- the steps -----------------------------------------------------------------------------------------------------

/** Complete every build, upgrade and repair at once: the trials' timers finish in seconds (nothing runs on the clock). */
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

/** The Marines of the live-fire range join the roster (the three best fighters, classes by seat). */
function enlistSquad(s: ColonyState, ids: readonly string[]): void {
  ids.forEach((id, i) => {
    const classId = LIVE_FIRE_CLASSES[i] ?? 'rifleman';
    performMission(s, { type: 'enlist', colonistId: id, classId });
  });
}

/** Leave the trials' range for the Fall: the Marines are enlisted, nobody is hurt. */
function endLiveFire(s: ColonyState, op: OpeningState, how: string): void {
  s.campaign.choices.live_fire = how;
  enlistSquad(s, op.squad ?? []);
  op.step = 'fall';
  op.engagement = newEngagement('fall');
}

/** A finished engagement hands over to the next step. */
function nextAfterEngagement(
  s: ColonyState,
  op: OpeningState,
  real: number,
  events: ColonyEvent[],
) {
  const e = op.engagement;
  if (!e) return;
  if (e.id === 'exercise') {
    s.campaign.choices.exercise_grade = String(e.grade ?? 2);
    op.step = 'live_fire';
    op.squad = liveFireSquad(s);
    delete op.engagement;
  } else if (e.id === 'fall') {
    op.step = 'ambush';
    op.engagement = newEngagement('ambush');
  } else {
    finishOpening(s, real, events); // an ambush with no rooms to strike
  }
}

/** The drill fire the trials start in Quarters. Returns false when there is nothing to burn. */
function startDrill(s: ColonyState, op: OpeningState, events: ColonyEvent[]): boolean {
  const room = s.rooms.find((r) => r.type === 'quarters' && !r.construction && !isWrecked(r));
  if (!room) return false;
  const fire = startIncident(s, 'fire', room, 'drill', openingNow(s, op), events);
  fire.contained = true;
  return true;
}

/** Move the rooms trial along: each stage is a goal read from the state. */
function progressRooms(s: ColonyState, op: OpeningState, events: ColonyEvent[]): void {
  for (let guard = 0; guard < 8; guard++) {
    if (op.stage === 0) {
      const hydro = s.rooms.find((r) => r.type === 'hydroponics' && !r.construction);
      const places = hydro ? slotsOf(getRoomDef('hydroponics'), hydro.cells) : 0;
      const crew = hydro
        ? s.colonists.filter((c) => c.roomId === hydro.id && !c.building).length
        : 0;
      if (!hydro || crew < places) return;
      // The yard cuts shore power: the Reactor the ship was fitted with goes dark, and a new one must be built.
      // Only the starting one (a colony that was already played may have upgraded or extra reactors).
      for (const r of s.rooms.filter((x) => x.type === 'reactor' && isStartingReactor(s, x))) {
        for (const c of s.colonists) if (c.roomId === r.id) c.roomId = null;
        s.rooms.splice(s.rooms.indexOf(r), 1);
      }
      op.stage = 1;
    } else if (op.stage === 1) {
      if (!s.rooms.some((r) => r.type === 'reactor' && !r.construction)) return;
      op.stage = 2;
      if (!startDrill(s, op, events)) op.stage = 3;
    } else if (op.stage === 2) {
      if (s.vault.incidents.some((i) => i.source === 'drill')) return;
      op.stage = 3;
    } else {
      op.step = 'exercise';
      op.engagement = newEngagement('exercise');
      return;
    }
  }
}

/**
 * After the three lances: once the crew have chosen a room (or the Bridge has), let the prologue's own minutes run until the
 * struck rooms are settled (the others burn to Wrecked, the held one is put out), then start the story.
 */
function settleAmbush(s: ColonyState, op: OpeningState, real: number, events: ColonyEvent[]): void {
  for (let i = 0; i < SETTLE_MINUTES; i++) {
    if (!s.vault.incidents.some((x) => x.source === 'prologue')) break;
    answerMinute(s, op, events);
  }
  finishOpening(s, real, events);
}

/** Run whatever the state has reached since the last action: build completions, trial goals and the ambush's end. */
export function progressOpening(s: ColonyState, real: number, events: ColonyEvent[]): void {
  const op = s.campaign.opening;
  if (!op) return;
  finishConstructions(s);
  if (op.step === 'rooms') progressRooms(s, op, events);
  const p = s.vault.prologue;
  if (op.step === 'ambush' && op.engagement?.last && p && p.saved !== null) {
    settleAmbush(s, op, real, events);
  }
}

// ---- the end: the clock starts ---------------------------------------------------------------------------------------

/** The story begins (M4j: where `beginStory` used to be). */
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

/** The ambush is over: the colony's clock starts at `real`, with what the prologue left. */
function finishOpening(s: ColonyState, real: number, events: ColonyEvent[]): void {
  const op = s.campaign.opening;
  if (!op) return;
  const end = openingNow(s, op);
  clearEngagementIncidents(s, end);
  const delta = real - end;
  // Whatever the prologue stamped on its own sub-clock moves onto the colony's: the injured keep their time left.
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
  // Incidents that outlived the settle loop keep their age on the colony's clock.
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
  s.aegis.lastSeen = real; // the player is here (the sub-clock stamped it ahead of the real minute)
  delete s.campaign.opening;
  startStory(s, real, events);
  autoAssignColonists(s); // the crew take their posts as the clock starts
}

// ---- the actions ---------------------------------------------------------------------------------------------------

function beginPrologue(s: ColonyState): OpeningOutcome {
  const c = s.campaign;
  if (c.mode !== 'unstarted' || c.opening) return fail('colony.error.story_started');
  const op: OpeningState = { step: 'rooms', stage: 0, t: 0 };
  c.opening = op;
  // The Cradle's trial begins with Hydroponics empty: the first lesson is dragging a crew in.
  const hydro = s.rooms.find((r) => r.type === 'hydroponics');
  if (hydro) for (const col of s.colonists) if (col.roomId === hydro.id) col.roomId = null;
  const events: ColonyEvent[] = [];
  progressOpening(s, s.minute, events);
  return { ok: true, events };
}

/** One exchange of an engagement (the Dawnbreaker's target is the contact's index), or one minute of the rooms trial's drill. */
function engage(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'engage' }>,
  real: number,
): OpeningOutcome {
  const op = s.campaign.opening;
  if (!op) return fail('colony.error.prologue_not_started');
  const events: ColonyEvent[] = [];
  if (op.step === 'rooms') {
    if (op.stage !== 2) return fail('colony.error.prologue_wrong_step');
    if (a.card !== undefined) return fail('colony.error.prologue_bad_card');
    // The drill's fire is answered by the crew in the room: the Bridge sends two if the player has sent nobody.
    const fire = s.vault.incidents.find((i) => i.source === 'drill');
    const room = fire ? s.rooms.find((r) => r.id === fire.roomId) : undefined;
    if (room && !s.vault.responders.some((r) => r.roomId === room.id)) {
      const pick = pickIdle(s, DRILL_RESPONDERS, 'engineering', openingNow(s, op));
      sendTo(
        s,
        room,
        pick.map((c) => c.id),
        true,
        openingNow(s, op),
        events,
      );
    }
    answerMinute(s, op, events);
    progressOpening(s, real, events);
    return { ok: true, events };
  }
  if (op.step === 'live_fire' || !op.engagement) return fail('colony.error.prologue_wrong_step');
  if (a.card !== undefined && !['dawnbreaker', 'brace', 'kindlings'].includes(a.card)) {
    return fail('colony.error.prologue_bad_card');
  }
  const r = playExchange(s, op, a.card, a.target, events);
  if ('error' in r) return fail(r.error);
  if (r.ended) nextAfterEngagement(s, op, real, events);
  if (s.campaign.opening) progressOpening(s, real, events);
  return { ok: true, events };
}

function playLiveFire(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'playLiveFire' }>,
  real: number,
): OpeningOutcome {
  const op = s.campaign.opening;
  if (!op) return fail('colony.error.prologue_not_started');
  if (op.step !== 'live_fire') return fail('colony.error.prologue_wrong_step');
  if (a.mode !== 'auto' && a.mode !== 'skip') return fail('colony.error.prologue_bad_card');
  endLiveFire(s, op, a.mode === 'auto' ? 'auto' : 'skipped');
  const events: ColonyEvent[] = [];
  progressOpening(s, real, events);
  return { ok: true, events };
}

/** A hand-played range result: the range is cleared or the Marines tagged out, and either way nobody is hurt. */
function reportRange(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'reportBattle' }>,
  real: number,
): OpeningOutcome {
  const op = s.campaign.opening;
  if (!op || op.step !== 'live_fire') return fail('colony.error.prologue_wrong_step');
  const r = a.result;
  const squad = op.squad ?? [];
  if (
    a.missionId !== 'live_fire' ||
    !r ||
    r.battleSeed !== liveFireSeed(s) ||
    !Array.isArray(r.soldiers) ||
    r.soldiers.some((x) => !squad.includes(x.id))
  ) {
    return fail('colony.error.prologue_bad_result');
  }
  const out = liveFireOutcome(r);
  endLiveFire(s, op, out.cleared ? 'cleared' : 'tagged');
  const events: ColonyEvent[] = [];
  progressOpening(s, real, events);
  return { ok: true, events };
}

/** Is this a hand-played range report (a `reportBattle` naming the range)? */
export const isRangeReport = (
  a: ColonyAction,
): a is Extract<ColonyAction, { type: 'reportBattle' }> =>
  a.type === 'reportBattle' && a.missionId === 'live_fire';

export function performOpening(s: ColonyState, a: ColonyAction, real: number): OpeningOutcome {
  switch (a.type) {
    case 'beginPrologue':
      return beginPrologue(s);
    case 'engage':
      return engage(s, a, real);
    case 'playLiveFire':
      return playLiveFire(s, a, real);
    case 'reportBattle':
      return reportRange(s, a, real);
    default:
      return fail('colony.error.unknown_action');
  }
}
