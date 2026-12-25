/**
 * Campaign actions (M3e part 2): begin the story, answer an event, choose the wake, call the night and commit its
 * sacrifice. Like the vault's they run inside colony `applyAction`, which simulates first, validates on a copy and applies.
 */
import {
  HOLD_SACRIFICE_BONUS,
  HOLD_SACRIFICE_FROM_WAVE,
  HOLD_SACRIFICES,
  REARGUARD_MINUTES,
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
import { edenIndex, isCentre, settlementKey } from '../eden/rules';
import { startIncident } from '../vault/incidents';
import { isWrecked } from '../vault/rooms';
import { chooseWreck, startActTwo, wreckChoiceOpen } from './actTwo';
import { abortConvoy, startConvoy } from './convoy';
import { canAfford } from './effects';
import { canHoldRearguard, killableImprovement } from './hold';
import { resolveEvent } from './step';

export type CampaignAction = Extract<
  ColonyAction,
  {
    type:
      | 'answerEvent'
      | 'chooseWake'
      | 'startHold'
      | 'holdSacrifice'
      | 'beginActTwo'
      | 'chooseWreck'
      | 'startConvoy'
      | 'abortConvoy';
  }
>;
export const CAMPAIGN_ACTION_TYPES: readonly CampaignAction['type'][] = [
  'answerEvent',
  'chooseWake',
  'startHold',
  'holdSacrifice',
  'beginActTwo',
  'chooseWreck',
  'startConvoy',
  'abortConvoy',
];
export const isCampaignAction = (a: ColonyAction): a is CampaignAction =>
  (CAMPAIGN_ACTION_TYPES as readonly string[]).includes(a.type);

export type CampaignOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): CampaignOutcome => ({ error });
const ok = (events: ColonyEvent[] = []): CampaignOutcome => ({ ok: true, events });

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
    delete hex.road;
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
    case 'answerEvent':
      return answerEvent(s, a, now);
    case 'chooseWake':
      return chooseWake(s, a, now);
    case 'startHold':
      return startHold(s, now);
    case 'holdSacrifice':
      return holdSacrifice(s, a, now);
    case 'beginActTwo': {
      const events: ColonyEvent[] = [];
      return startActTwo(s, now, events)
        ? ok(events)
        : fail('colony.error.story_act_two_not_ready');
    }
    case 'chooseWreck': {
      if (s.campaign.choices.wreck !== undefined) return fail('colony.error.story_wreck_chosen');
      if (!wreckChoiceOpen(s)) return fail('colony.error.story_wreck_not_ready');
      if (a.choice !== 'strip' && a.choice !== 'bury') return fail('colony.error.story_bad_choice');
      const events: ColonyEvent[] = [];
      chooseWreck(s, a.choice, now, events);
      return ok(events);
    }
    case 'startConvoy': {
      const events: ColonyEvent[] = [];
      const error = startConvoy(s, a.route, a.soldierIds, events);
      return error ? fail(error) : ok(events);
    }
    case 'abortConvoy': {
      const events: ColonyEvent[] = [];
      const error = abortConvoy(s, events);
      return error ? fail(error) : ok(events);
    }
  }
}
