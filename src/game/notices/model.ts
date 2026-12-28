/**
 * What is waiting for the player (M4h: the notification bell). Pure and derived: every entry is read from the colony
 * state at a given minute, so it leaves the list when it is answered or runs out, and nothing is stored.
 */
import { ROOMS } from '../../data/colony/rooms';
import { RESEARCH_NODES } from '../../data/research';
import { getArchetype } from '../../data/calls';
import { REBUILD_ALLOYS } from '../../data/eden/shuttle';
import { t } from '../../i18n';
import { convoyView, holdView, pendingEvent, wakeView, wreckView } from '../../shared/colony';
import type { ColonyState } from '../../shared/colony';
import { canStartActTwo } from '../../shared/campaign/actTwo';
import { isUnlocked } from '../../shared/campaign/state';
import { nodeCost, queueHeldUp, queueRefusal } from '../../shared/research/rules';
import { isWrecked } from '../../shared/vault/rooms';
import { strikeLines } from '../aegis/strikeText';
import { isLastHours } from '../calls/model';
import { roomName } from '../colony/colonyText';
import { eventStripText } from '../ground/groundModel';
import { kindName, placeLabel, spanText } from '../squads/squadText';

export type NoticeTarget =
  | { kind: 'hex'; hex: string }
  | { kind: 'strike'; hex: string }
  | { kind: 'mission'; missionId: string }
  | { kind: 'midEvent'; missionId: string }
  | { kind: 'call'; callId: string }
  | { kind: 'room'; roomId: string }
  | { kind: 'story'; view: 'event' | 'wake' | 'hold' | 'wreck' | 'convoy' | 'wren' }
  | { kind: 'research' }
  | { kind: 'craft'; room: 'fabricator' | 'foundry' }
  | { kind: 'build' }
  | { kind: 'shuttleBay' };

export type NoticeKind =
  | 'strike'
  | 'midEvent'
  | 'contact'
  | 'incident'
  | 'call'
  | 'choice'
  | 'shuttle'
  | 'wrecked'
  | 'research'
  | 'craft'
  | 'build';

export interface Notice {
  id: string;
  kind: NoticeKind;
  /** Needs an answer: counted on the bell. The rest is only worth a look. */
  answer: boolean;
  title: string;
  detail: string;
  target: NoticeTarget;
}

const notice = (
  kind: NoticeKind,
  key: string,
  answer: boolean,
  title: string,
  detail: string,
  target: NoticeTarget,
): Notice => ({ id: `${kind}:${key}`, kind, answer, title, detail, target });

/** The waiting entries, the ones that need an answer first. `nowMs` is the server clock. */
export function waitingList(state: ColonyState, nowMs: number): Notice[] {
  const out: Notice[] = [];
  const minute = Math.max(state.minute, Math.floor(nowMs / 60_000));
  // the prologue guides itself
  if (state.campaign.opening !== undefined || state.campaign.phase === 'prologue') return out;

  for (const line of strikeLines(state, nowMs))
    out.push(
      notice('strike', line.attackId, true, t('ui.notices.strike'), line.text, {
        kind: 'strike',
        hex: line.hex,
      }),
    );

  for (const m of state.missions) {
    const decision = eventStripText(state, m, nowMs);
    if (decision !== null) {
      out.push(
        notice('midEvent', m.id, true, t('ui.notices.mid_event'), decision, {
          kind: 'midEvent',
          missionId: m.id,
        }),
      );
    } else if (
      m.mode === 'manual' &&
      (m.status === 'awaiting_battle' || m.status === 'in_battle') &&
      !m.pendingResult &&
      !m.result
    ) {
      const vars = { kind: kindName(m), place: placeLabel(state, m.hex) };
      out.push(
        notice(
          'contact',
          m.id,
          true,
          t(m.status === 'in_battle' ? 'ui.notices.battle' : 'ui.notices.contact'),
          t('ui.notices.contact_detail', vars),
          { kind: 'mission', missionId: m.id },
        ),
      );
    }
  }

  const struck = new Map<string, string[]>();
  for (const inc of state.vault.incidents) {
    if (inc.contained || inc.source === 'drill') continue;
    const list = struck.get(inc.roomId) ?? [];
    list.push(t(`incident.kind.${inc.kind}`));
    struck.set(inc.roomId, list);
  }
  for (const [roomId, kinds] of struck) {
    const room = state.rooms.find((r) => r.id === roomId);
    if (!room) continue;
    out.push(
      notice(
        'incident',
        roomId,
        true,
        t('ui.notices.incident', { room: roomName(room) }),
        kinds.join(', '),
        { kind: 'room', roomId },
      ),
    );
  }

  for (const c of state.calls?.open ?? []) {
    if (c.missionId !== undefined || c.closesAt <= minute || !isLastHours(c.closesAt - minute))
      continue;
    out.push(
      notice(
        'call',
        c.id,
        true,
        t('ui.notices.call', { call: t(getArchetype(c.archetype).nameKey) }),
        t('ui.notices.call_detail', { time: spanText(c.closesAt - minute) }),
        { kind: 'call', callId: c.id },
      ),
    );
  }

  out.push(...choices(state));
  out.push(...idle(state, minute));
  return out.sort((a, b) => Number(b.answer) - Number(a.answer));
}

/** The story's open choices. */
function choices(state: ColonyState): Notice[] {
  const out: Notice[] = [];
  if (state.campaign.mode !== 'story') return out;
  const add = (
    view: 'event' | 'wake' | 'hold' | 'wreck' | 'convoy' | 'wren',
    title: string,
  ): void => {
    out.push(
      notice('choice', view, true, title, t('ui.notices.choice_detail'), { kind: 'story', view }),
    );
  };
  const event = pendingEvent(state);
  if (event) add('event', t(event.titleKey));
  if (wakeView(state).available) add('wake', t('ui.story.open_wake'));
  const hold = holdView(state);
  if (state.campaign.phase === 'hold' && (hold?.status === 'ready' || hold?.needsSacrifice))
    add('hold', t('ui.story.open_hold'));
  if (wreckView(state)?.choiceOpen) add('wreck', t('campaign.wreck.title'));
  if (convoyView(state)?.status === 'ready') add('convoy', t('ui.notices.convoy'));
  if (canStartActTwo(state)) add('wren', t('campaign.act2.begin'));
  return out;
}

/** Things standing idle: listed, never counted. */
function idle(state: ColonyState, minute: number): Notice[] {
  const out: Notice[] = [];
  if (state.eden.shuttle.destroyed)
    out.push(
      notice(
        'shuttle',
        'grounded',
        state.resources.alloys >= REBUILD_ALLOYS && state.campaign.mode === 'story',
        t('ui.story.chip.grounded'),
        t('ui.notices.shuttle_detail', { alloys: REBUILD_ALLOYS }),
        { kind: 'shuttleBay' },
      ),
    );
  for (const room of state.rooms) {
    if (!isWrecked(room) || room.construction) continue;
    out.push(
      notice(
        'wrecked',
        room.id,
        false,
        t('ui.notices.wrecked', { room: roomName(room) }),
        t('ui.notices.wrecked_detail'),
        { kind: 'room', roomId: room.id },
      ),
    );
  }
  const research = state.research;
  if (
    isUnlocked(state, 'research') &&
    research.active.length === 0 &&
    research.queue.length === 0 &&
    state.rooms.some((r) => r.type === 'lab' && !r.construction) &&
    RESEARCH_NODES.some((n) => queueRefusal(state, n.id) === null)
  )
    out.push(
      notice('research', 'idle', false, t('ui.notices.research'), t('ui.notices.research_detail'), {
        kind: 'research',
      }),
    );
  const held = queueHeldUp(state);
  if (held && research.queue.length > 1) {
    const cost = nodeCost(held);
    out.push(
      notice(
        'research',
        'held',
        false,
        t('ui.notices.research_held'),
        t('ui.notices.research_held_detail', {
          name: t(held.nameKey),
          data: cost.data,
          salvage: cost.salvage,
          n: research.queue.length - 1,
        }),
        { kind: 'research' },
      ),
    );
  }
  for (const type of ['fabricator', 'foundry'] as const) {
    if (!state.rooms.some((r) => r.type === type && !r.construction && !isWrecked(r))) continue;
    if (state.military.queue.some((j) => j.room === type)) continue;
    out.push(
      notice(
        'craft',
        type,
        false,
        t('ui.notices.craft', { room: t(ROOMS.find((r) => r.id === type)!.nameKey) }),
        t('ui.notices.craft_detail'),
        { kind: 'craft', room: type },
      ),
    );
  }
  if (
    minute >= 0 &&
    !state.rooms.some((r) => r.construction) &&
    !state.dig &&
    isUnlocked(state, 'missions')
  )
    out.push(
      notice('build', 'idle', false, t('ui.notices.build'), t('ui.notices.build_detail'), {
        kind: 'build',
      }),
    );
  return out;
}

/** The count on the bell. */
export const answerCount = (list: readonly Notice[]): number => list.filter((n) => n.answer).length;
