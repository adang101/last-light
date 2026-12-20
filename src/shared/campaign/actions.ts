/**
 * Campaign actions (M3e part 2): begin the story, answer an event, choose the wake, call the night and commit its
 * sacrifice. Like the vault's they run inside colony `applyAction`, which simulates first, validates on a copy and applies.
 */
import {
  HOLD_SACRIFICE_BONUS,
  HOLD_SACRIFICE_FROM_WAVE,
  HOLD_SACRIFICES,
  PROLOGUE_ROOMS,
  STORY_START_RATIONS,
  REARGUARD_MINUTES,
  VIGIL_GRACE_MINUTES,
  VIGIL_ID,
  WAKE_CRYO_COST,
  WAKE_TOTAL,
} from '../../data/campaign/balance';
import { getEvent } from '../../data/campaign/events';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  HoldSacrifice,
  HoldState,
} from '../colony/types';
import { storageCap } from '../colony/core';
import { edenIndex, isCentre, settlementKey } from '../eden/rules';
import { startIncident } from '../vault/incidents';
import { strikePrologue } from '../vault/prologue';
import { isWrecked } from '../vault/rooms';
import { activateVigil } from '../vault/selectors';
import { canAfford } from './effects';
import { canHoldRearguard, killableImprovement } from './hold';
import { resolveEvent, startChapter } from './step';
import { pickSites } from './sites';
import { generateKindlings } from '../kindlings/generate';

export type CampaignAction = Extract<
  ColonyAction,
  { type: 'beginStory' | 'answerEvent' | 'chooseWake' | 'startHold' | 'holdSacrifice' }
>;
export const CAMPAIGN_ACTION_TYPES: readonly CampaignAction['type'][] = [
  'beginStory',
  'answerEvent',
  'chooseWake',
  'startHold',
  'holdSacrifice',
];
export const isCampaignAction = (a: ColonyAction): a is CampaignAction =>
  (CAMPAIGN_ACTION_TYPES as readonly string[]).includes(a.type);

export type CampaignOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): CampaignOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): CampaignOutcome => ({ ok: true, events });

function beginStory(s: ColonyState, now: number): CampaignOutcome {
  const c = s.campaign;
  if (c.mode !== 'unstarted') return fail('colony.error.story_started');
  const events: ColonyEvent[] = [{ type: 'story', minute: now, what: 'begun' }];
  c.mode = 'story';
  c.act = 1;
  c.startedAt = now;
  c.phase = 'prologue';
  c.chapter = 0;
  c.sites = pickSites(s.seed, s.eden);
  // TODO(M4j prologue slice): the Kindlings fall at the end of the Eden ambush, which moves `beginStory` there; until
  // the prologue is rebuilt the wing is made here, when the story begins.
  s.kindlings = generateKindlings(s.seed, s.eden, now);
  s.aegis.act = 1;
  s.resources.rations = Math.min(
    storageCap(s.rooms, 'rations'),
    s.resources.rations + STORY_START_RATIONS,
  );
  activateVigil(s, VIGIL_ID, now + VIGIL_GRACE_MINUTES);
  const rooms = PROLOGUE_ROOMS.flatMap((type) => {
    const r = s.rooms.find((x) => x.type === type && !x.construction && !isWrecked(x));
    return r ? [r.id] : [];
  });
  if (rooms.length < 2) {
    // A ship without the rooms the strikes need: the story opens at chapter 1.
    c.flags.push('prologue_done');
    startChapter(s, 1, now, events);
  } else {
    strikePrologue(s, rooms, now, events);
  }
  return ok(events);
}

function answerEvent(
  s: ColonyState,
  a: Extract<CampaignAction, { type: 'answerEvent' }>,
  now: number,
): CampaignOutcome {
  const pending = s.campaign.events.pending;
  const def = pending ? getEvent(pending.id) : undefined;
  if (!pending || !def || pending.id !== a.eventId) return fail('colony.error.story_no_event');
  const choice = def.choices[a.choice];
  if (!Number.isInteger(a.choice) || !choice) return fail('colony.error.story_bad_choice');
  if (!canAfford(s, choice)) return fail('colony.error.cannot_afford');
  const events: ColonyEvent[] = [];
  resolveEvent(s, a.choice, now, events);
  return ok(events);
}

function chooseWake(
  s: ColonyState,
  a: Extract<CampaignAction, { type: 'chooseWake' }>,
  now: number,
): CampaignOutcome {
  const c = s.campaign;
  if (c.mode !== 'story' || c.phase !== 'chapter' || c.chapter !== 4) {
    return fail('colony.error.story_wake_not_ready');
  }
  if (c.choices.wake !== undefined) return fail('colony.error.story_wake_chosen');
  if (a.choice !== 'needed' && a.choice !== 'volunteers')
    return fail('colony.error.story_bad_choice');
  if (s.resources.cryo < WAKE_CRYO_COST) return fail('colony.error.cannot_afford');
  s.resources.cryo -= WAKE_CRYO_COST;
  c.choices.wake = a.choice;
  c.wake = { choice: a.choice, remaining: WAKE_TOTAL, nextAt: now, arrived: 0 };
  return ok([{ type: 'story', minute: now, what: 'wake_chosen', id: a.choice }]);
}

function startHold(s: ColonyState, now: number): CampaignOutcome {
  const c = s.campaign;
  const h = c.hold;
  if (c.mode !== 'story' || c.phase !== 'hold' || !h)
    return fail('colony.error.story_hold_not_ready');
  if (h.status !== 'ready') return fail('colony.error.story_hold_running');
  const base = s.eden.settlements[0];
  if (!base) return fail('colony.error.story_hold_not_ready');
  h.status = 'running';
  h.hex = settlementKey(base);
  h.elapsed = 0;
  h.waves = 0;
  h.sacrifice = null;
  h.bonus = 0;
  return ok([{ type: 'story', minute: now, what: 'hold_started' }]);
}

function holdSacrifice(
  s: ColonyState,
  a: Extract<CampaignAction, { type: 'holdSacrifice' }>,
  now: number,
): CampaignOutcome {
  const h = s.campaign.hold;
  if (!h || s.campaign.phase !== 'hold') return fail('colony.error.story_hold_not_ready');
  if (h.status !== 'running') return fail('colony.error.story_hold_not_ready');
  if (h.sacrifice) return fail('colony.error.story_sacrifice_done');
  if (!HOLD_SACRIFICES.includes(a.kind)) return fail('colony.error.story_bad_sacrifice');
  if (h.waves < HOLD_SACRIFICE_FROM_WAVE) return fail('colony.error.story_sacrifice_early');
  let target: string;
  if (a.kind === 'rearguard') {
    const c = s.colonists.find((x) => x.id === a.target);
    if (!c?.soldier || !canHoldRearguard(s, c, now)) {
      return fail('colony.error.story_bad_sacrifice');
    }
    target = c.id;
    c.soldier.woundedUntil = now + REARGUARD_MINUTES;
    c.injuredUntil = Math.max(c.injuredUntil ?? 0, now + REARGUARD_MINUTES);
    c.roomId = null;
  } else if (a.kind === 'kill_zone') {
    const key = a.target ?? '';
    const hex = edenIndex(s.eden).get(key);
    const owner = s.eden.settlements.find((st) => st.held.includes(key));
    if (
      !hex ||
      !owner ||
      isCentre(s.eden, key) ||
      hex.improvement === undefined ||
      !killableImprovement(hex.improvement)
    ) {
      return fail('colony.error.story_bad_sacrifice');
    }
    delete hex.improvement;
    if (owner.job?.hex === key) delete owner.job;
    target = key;
  } else {
    const reactor = s.rooms.find(
      (r) => r.type === 'reactor' && !r.construction && !r.down && !isWrecked(r),
    );
    if (!reactor) return fail('colony.error.story_bad_sacrifice');
    const events: ColonyEvent[] = [];
    const surge = startIncident(s, 'surge', reactor, 'overclock', now, events);
    surge.redline = true;
    reactor.overclockedAt = now;
    events.push(...commitSacrifice(s, h, a.kind, reactor.id, now));
    return ok(events);
  }
  return ok(commitSacrifice(s, h, a.kind, target, now));
}

/** Record the sacrifice, add its garrison and, if the last wave is already breaking the base, turn it back. */
function commitSacrifice(
  s: ColonyState,
  h: HoldState,
  kind: HoldSacrifice,
  target: string,
  now: number,
): ColonyEvent[] {
  const events: ColonyEvent[] = [];
  h.sacrifice = { kind, minute: now, target };
  h.bonus = HOLD_SACRIFICE_BONUS;
  const index = edenIndex(s.eden);
  for (const [id, tag] of Object.entries(s.campaign.attacks)) {
    const [name, hex] = tag.split('|') as [string, string];
    const contested = name === 'hold_final' ? index.get(hex) : undefined;
    const owner = s.eden.settlements.find((st) => settlementKey(st) === hex);
    if (!contested?.contested || !owner || s.aegis.attacks.some((x) => x.id === id)) continue;
    delete contested.contested;
    events.push({
      type: 'hex_contest_ended',
      minute: now,
      hex,
      settlementId: owner.id,
      held: true,
    });
  }
  events.push({ type: 'story', minute: now, what: 'hold_sacrifice', id: kind });
  return events;
}

export function performCampaign(s: ColonyState, a: CampaignAction, now: number): CampaignOutcome {
  switch (a.type) {
    case 'beginStory':
      return beginStory(s, now);
    case 'answerEvent':
      return answerEvent(s, a, now);
    case 'chooseWake':
      return chooseWake(s, a, now);
    case 'startHold':
      return startHold(s, now);
    case 'holdSacrifice':
      return holdSacrifice(s, a, now);
  }
}
