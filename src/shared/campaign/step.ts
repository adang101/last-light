/**
 * The campaign step (step 11 of the colony simulation, M3e part 2). Pure and deterministic: everything it does is a
 * function of the state and the minute, so one long jump equals any split. Goals and story wins are read from the
 * state (never from a log), so an action that changes the world between two steps is seen the same way.
 *
 * Offline-safe: events wait for the player (and take their safe choice after a day), Hold the Landfall counts only
 * online minutes, the wake waits for beds, and nothing here removes a colonist.
 */
import {
  EVENT_AUTO_MINUTES,
  EVENT_GAP_MINUTES,
  FIRST_LIGHT_POP,
  HOLD_WAVES,
  DAMAGE_CONTROL_MINUTES,
  DAMAGE_CONTROL_ORDER,
  WAKE_BATCH,
  WAKE_BATCH_MINUTES,
  WEAKNESS,
} from '../../data/campaign/balance';
import {
  ACT_TWO_EVENTS,
  ACT_TWO_FINALE,
  ACT_TWO_LAST_CHAPTER,
  COURIER_EVENT,
} from '../../data/campaign/actTwo';
import { getChapter } from '../../data/campaign/chapters';
import { EVENTS, getEvent } from '../../data/campaign/events';
import type { EventNeed } from '../../data/campaign/events';
import { attackPods, attackUnits, beginWarning } from '../aegis/counterattack';
import { isOnline } from '../aegis/online';
import { isAboard } from '../colony/colonists';
import { storageCap } from '../colony/core';
import type { Attack, CampaignPhase, ColonyEvent, ColonyState } from '../colony/types';
import {
  edenIndex,
  heldKeys,
  isCentre,
  ownerOf,
  settlementKey,
  settlementPops,
} from '../eden/rules';
import { isCinder } from '../ground/rules';
import { isSuccess } from '../missions/autoresolve';
import { Rng, seedFromString } from '../rng';
import { performVault } from '../vault/actions';
import { isWrecked } from '../vault/rooms';
import { applyEffects } from './effects';
import { goalProgress } from './goals';
import { freeBeds, rescuePod, wakeBatch } from './people';
import { failHold } from './hold';
import { recoverStoryKindling } from '../kindlings/recover';
import { addFlag, hasFlag } from './state';
import {
  completeActTwo,
  courierFound,
  firstDrop,
  moveSurveyOffHeld,
  stepBoarding,
  stepWreck,
} from './actTwo';
import { chapterId, revealSites, startChapter, story } from './chapterStart';
import { newConvoy, stepConvoy } from './convoy';
import { hexKey, parseHexKey } from '../eden/hex';

// ---- chapters --------------------------------------------------------------------------------------------------

export { startChapter };

export function endPrologue(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  const p = s.vault.prologue;
  if (p) {
    const saved = s.rooms.find((r) => r.id === p.saved);
    if (saved) c.choices.saved = saved.type;
    for (const id of p.roomIds) {
      const room = s.rooms.find((r) => r.id === id);
      if (!room || room.id === p.saved) continue;
      addFlag(c, `lost_${room.type}`);
      const w = WEAKNESS[room.type];
      if (w?.resource) {
        const [resource, amount] = w.resource;
        s.resources[resource] = Math.max(
          0,
          Math.min(storageCap(s.rooms, resource), s.resources[resource] + amount),
        );
      }
      if (w?.morale) for (const col of s.colonists) col.morale = Math.max(0, col.morale + w.morale);
    }
  }
  addFlag(c, 'prologue_done');
  story(events, now, 'prologue_done', c.choices.saved);
  startChapter(s, 1, now, events);
}

function stepPrologue(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const p = s.vault.prologue;
  if (p && (p.saved === null || s.vault.incidents.some((i) => i.source === 'prologue'))) return;
  endPrologue(s, now, events);
}

/**
 * Damage control (offline only): once the player has been away `DAMAGE_CONTROL_MINUTES` since the chapter began, the
 * ship's crew repair one prologue wreck at a time, so a new player who walks away comes back to a ship that works.
 */
function damageControl(s: ColonyState, now: number): void {
  const c = s.campaign;
  if (isOnline(s.aegis, now) || now - c.chapterStartedAt < DAMAGE_CONTROL_MINUTES) return;
  if (s.rooms.some((r) => r.construction?.kind === 'repair')) return;
  for (const type of DAMAGE_CONTROL_ORDER) {
    const room = s.rooms.find((r) => r.type === type && isWrecked(r) && !r.construction);
    if (!room || !hasFlag(c, `lost_${type}`)) continue;
    if ('ok' in performVault(s, { type: 'repairRoom', roomId: room.id }, now)) return;
  }
}

// ---- story attacks -----------------------------------------------------------------------------------------------

/** A story attack on the Landfall Base: warns like any counterattack and is answered the same way. */
export function launchStoryAttack(
  s: ColonyState,
  tier: number,
  tag: string,
  now: number,
  events: ColonyEvent[],
): Attack | null {
  const base = s.eden.settlements[0];
  if (!base) return null;
  const hex = settlementKey(base);
  const id = `a${s.nextId++}`;
  const attack: Attack = {
    id,
    status: 'warning',
    tier,
    hex,
    dueAt: now,
    landAt: now,
    choice: 'none',
    soldierIds: [],
    garrison: 0,
    garrisonSize: attackUnits(attackPods(tier)),
    battleSeed: seedFromString(`${s.seed}:${id}`),
    contactAt: null,
    openedAt: null,
    story: tag,
  };
  beginWarning(s, attack, hex, now, events); // the same warning as any counterattack: defenders, garrison, lead time
  s.aegis.attacks.push(attack);
  s.campaign.attacks[id] = `${tag}|${hex}`;
  return attack;
}

function winHold(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  if (c.hold) {
    c.hold.status = 'won';
    c.hold.bonus = 0;
  }
  c.phase = 'boss';
  c.done = [];
  addFlag(c, 'hold_won');
  revealSites(s, 5);
  const key = c.sites.canyon_mouth;
  const h = key === undefined ? undefined : edenIndex(s.eden).get(key);
  if (h) h.revealed = true;
  story(events, now, 'hold_won');
  story(events, now, 'boss_open');
}

/** Story attacks that have been answered: held (the story moves), still Contested (wait), or the base is gone. */
function stepStoryAttacks(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  const index = edenIndex(s.eden);
  for (const [id, v] of Object.entries(c.attacks)) {
    if (s.aegis.attacks.some((a) => a.id === id)) continue; // still in flight
    const [tag, hex] = v.split('|') as [string, string];
    const at = parseHexKey(hex);
    const standing =
      at !== null && ownerOf(s.eden, at.q, at.r) !== undefined && isCentre(s.eden, hex);
    if (!standing) {
      delete c.attacks[id];
      if (tag === 'first_light') c.flags = c.flags.filter((f) => f !== 'first_light_launched');
      else failHold(s, now, events);
      continue;
    }
    if (index.get(hex)?.contested !== undefined) continue; // the countdown decides
    // The last wave is held only with the sacrifice made: until then it stands (and the player can still make it).
    if (tag === 'hold_final' && !c.hold?.sacrifice) continue;
    delete c.attacks[id];
    if (tag === 'first_light') {
      if (!c.won.includes('first_light')) {
        c.won.push('first_light');
        story(events, now, 'story_won', 'first_light');
      }
    } else if (tag === 'hold_final' && c.hold?.status === 'running') {
      winHold(s, now, events);
    }
  }
}

function manageFirstAttack(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  if (
    c.act !== 1 ||
    c.chapter !== 1 ||
    hasFlag(c, 'first_light_launched') ||
    c.won.includes('first_light')
  )
    return;
  // The drones come once there are people on the ground to hold the base (the tip: send colonists down and post a garrison).
  const base = s.eden.settlements[0];
  if (!base || !isOnline(s.aegis, now)) return;
  if ((settlementPops(s.colonists).get(base.id) ?? 0) < FIRST_LIGHT_POP) return;
  if (launchStoryAttack(s, 1, 'first_light', now, events)) addFlag(c, 'first_light_launched');
}

// ---- Hold the Landfall -------------------------------------------------------------------------------------------

function stepHold(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const h = s.campaign.hold;
  if (!h || h.status !== 'running') return;
  if (!isCentre(s.eden, h.hex)) {
    failHold(s, now, events);
    return;
  }
  if (!isOnline(s.aegis, now)) return; // the night waits for the player
  h.elapsed++;
  while (
    h.waves < HOLD_WAVES.length &&
    h.elapsed >= (HOLD_WAVES[h.waves] as (typeof HOLD_WAVES)[number]).at
  ) {
    const wave = HOLD_WAVES[h.waves] as (typeof HOLD_WAVES)[number];
    h.waves++;
    launchStoryAttack(s, wave.tier, wave.story, now, events);
    story(events, now, 'hold_wave', wave.story, h.waves);
  }
}

// ---- story missions ----------------------------------------------------------------------------------------------

/** A story mission that resolved as a success is won (its squad is still on its way home). Returns true when people came aboard. */
function stepStoryMissions(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const c = s.campaign;
  let moved = false;
  for (const m of s.missions) {
    if (!m.story || !m.result || c.won.includes(m.story) || !isSuccess(m.result.outcome)) continue;
    c.won.push(m.story);
    story(events, now, 'story_won', m.story);
    if (m.story === 'pod') {
      rescuePod(s, now, events);
      recoverStoryKindling(s, now, events); // chapter 2's pod is K-03's crew (M4j)
      moved = true;
    } else if (m.story === 'canyon_mouth' && c.phase === 'boss') {
      c.phase = 'complete';
      c.completedAt = now;
      addFlag(c, 'kel_vas_down');
      addFlag(c, 'act_1_complete');
      story(events, now, 'act_complete');
    } else if (m.story === 'cinderfall') {
      firstDrop(s, m, now, events);
      moved = true;
    } else if (m.story === 'plough' && c.phase === 'plough') {
      completeActTwo(s, now, events);
    }
  }
  return moved;
}

// ---- the wake ----------------------------------------------------------------------------------------------------

function stepWake(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const w = s.campaign.wake;
  if (!w || w.remaining <= 0 || now < w.nextAt) return false;
  const count = Math.min(WAKE_BATCH, w.remaining);
  if (freeBeds(s) < count) {
    w.nextAt = now + 60; // no room to thaw them yet: look again in an hour
    return false;
  }
  wakeBatch(s, w.choice, count, w.arrived / WAKE_BATCH, now, events);
  w.remaining -= count;
  w.arrived += count;
  w.nextAt = now + WAKE_BATCH_MINUTES;
  return true;
}

// ---- events ------------------------------------------------------------------------------------------------------

/** Answer a waiting event with `choice` (the player's, or the safe one a day on). */
export function resolveEvent(
  s: ColonyState,
  choice: number,
  now: number,
  events: ColonyEvent[],
): void {
  const ev = s.campaign.events;
  const pending = ev.pending;
  const def = pending ? getEvent(pending.id) : undefined;
  if (!pending || !def) return;
  applyEffects(s, def.choices[choice] ?? def.choices[def.safe]!, def.id, now, events);
  ev.seen.push(def.id);
  ev.pending = null;
  story(events, now, 'event_answered', def.id, choice);
}

/** K-07's courier case, once its box is out. Returns true when it was put to the player. */
function startCourier(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const c = s.campaign;
  const ev = c.events;
  if (c.act < 2 || ev.pending || ev.seen.includes(COURIER_EVENT.id) || !courierFound(s)) {
    return false;
  }
  ev.pending = { id: COURIER_EVENT.id, since: now };
  story(events, now, 'event_started', COURIER_EVENT.id);
  return true;
}

/** After the act: no new events, but one left open still lapses, and K-07 can still be reached. */
function stepLateEvents(s: ColonyState, now: number, events: ColonyEvent[]): void {
  if (s.campaign.events.pending) stepEvents(s, now, events);
  else startCourier(s, now, events);
}

/** Does the colony have what the event is about? */
function eventNeedMet(s: ColonyState, need: EventNeed): boolean {
  switch (need) {
    case 'dampener': {
      const held = heldKeys(s.eden);
      return s.eden.hexes.some((h) => h.feature === 'dampener' && held.has(hexKey(h.q, h.r)));
    }
    case 'cinder':
      return s.colonists.some((x) => x.soldier?.active === true && isCinder(x));
    case 'hale':
      return s.colonists.some(
        (x) => x.named === 'hale' && x.soldier?.active === true && isAboard(s, x),
      );
    case 'basin_farm':
      return s.eden.hexes.some((h) => h.region === 'silverrun_basin' && h.improvement === 'farm');
    case 'settlers':
      return s.colonists.some((x) => x.settlementId !== null);
  }
}

function stepEvents(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  const ev = c.events;
  if (ev.pending) {
    const def = getEvent(ev.pending.id);
    if (now - ev.pending.since >= EVENT_AUTO_MINUTES && def?.waits !== true) {
      resolveEvent(s, def?.safe ?? 0, now, events);
    }
    return;
  }
  if (now < ev.nextAt) return;
  const pool = c.act >= 2 ? ACT_TWO_EVENTS : EVENTS;
  // The courier case comes first, as soon as K-07 has been reached: it is the story's.
  if (startCourier(s, now, events)) return;
  const eligible = pool.filter(
    (e) =>
      !ev.seen.includes(e.id) &&
      e.minChapter <= Math.max(1, c.chapter) &&
      (e.requires === undefined || hasFlag(c, e.requires)) &&
      (e.needsRoom === undefined ||
        s.rooms.some((r) => r.type === e.needsRoom && !r.construction && !isWrecked(r))) &&
      (e.needs ?? []).every((need) => eventNeedMet(s, need)),
  );
  const gap = new Rng(seedFromString(`${s.seed}:eventgap:${ev.seen.length}:${now}`));
  ev.nextAt = now + gap.int(EVENT_GAP_MINUTES[0], EVENT_GAP_MINUTES[1]);
  if (eligible.length === 0) return;
  const pick = new Rng(seedFromString(`${s.seed}:event:${ev.seen.length}:${now}`)).pick(eligible);
  ev.pending = { id: pick.id, since: now };
  story(events, now, 'event_started', pick.id);
}

// ---- the step ----------------------------------------------------------------------------------------------------

function stepChapter(s: ColonyState, now: number, events: ColonyEvent[]): void {
  const c = s.campaign;
  const def = getChapter(c.chapter, c.act);
  if (!def) return;
  manageFirstAttack(s, now, events);
  for (const goal of def.goals) {
    if (c.done.includes(goal.id) || !goalProgress(s, goal).done) continue;
    c.done.push(goal.id);
    story(events, now, 'objective_done', goal.id);
  }
  if (!def.goals.every((g) => c.done.includes(g.id))) return;
  story(events, now, 'chapter_done', chapterId(c.act, c.chapter));
  if (c.act >= 2) {
    if (c.chapter < ACT_TWO_LAST_CHAPTER) {
      if (c.chapter + 1 === ACT_TWO_LAST_CHAPTER) moveSurveyOffHeld(s);
      startChapter(s, c.chapter + 1, now, events);
      return;
    }
    // The first Archive fragment comes back with Takeda's team.
    addFlag(c, 'archive_1');
    c.chapter = ACT_TWO_FINALE;
    c.phase = 'convoy';
    c.done = [];
    c.chapterStartedAt = now;
    if (c.act2) c.act2.convoy = newConvoy();
    story(events, now, 'chapter_started', chapterId(c.act, ACT_TWO_FINALE));
    story(events, now, 'convoy_ready');
    return;
  }
  if (c.chapter < 4) {
    startChapter(s, c.chapter + 1, now, events);
    return;
  }
  c.chapter = 5;
  c.phase = 'hold';
  c.done = [];
  c.chapterStartedAt = now;
  c.hold = {
    status: 'ready',
    hex: '',
    elapsed: 0,
    waves: 0,
    sacrifice: null,
    bonus: 0,
    attempts: 0,
  };
  story(events, now, 'chapter_started', '5');
  story(events, now, 'hold_ready');
}

/** Run the campaign's step for the minute `now`. Returns true when colonists came aboard. */
export function stepCampaign(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const c = s.campaign;
  if (c.mode !== 'story') return false;
  let moved = false;
  if (c.phase === 'prologue') {
    stepPrologue(s, now, events);
    return false;
  }
  if (c.phase === 'complete') {
    if (c.act >= 2) stepLateEvents(s, now, events);
    return stepWake(s, now, events);
  }
  if (Object.keys(c.attacks).length > 0) stepStoryAttacks(s, now, events);
  if (s.missions.length > 0 && stepStoryMissions(s, now, events)) moved = true;
  if (c.act === 1 && c.chapter === 1 && s.vault.incidents.length === 0) damageControl(s, now);
  if (c.act >= 2 && c.phase === 'chapter') {
    // Once a chapter: a save brought into Act II has its sites still in the fog.
    const shown = `act2_sites_${c.chapter}`;
    if (!hasFlag(c, shown)) {
      revealSites(s, c.chapter);
      addFlag(c, shown);
    }
    stepWreck(s, now, events);
    stepBoarding(s, now, events);
  }
  if (c.phase === 'chapter') stepChapter(s, now, events);
  else if (c.phase === 'hold') stepHold(s, now, events);
  else if (c.phase === 'convoy' && stepConvoy(s, now, events)) moved = true;
  if (stepWake(s, now, events)) moved = true;
  if ((c.phase as CampaignPhase) !== 'complete') stepEvents(s, now, events);
  return moved;
}
