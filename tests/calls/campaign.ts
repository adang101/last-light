/** A whole campaign's calls (M4k): the Act I gate's player, then the Act II gate's, both answering Eden or both not. */
import type { ColonyEvent } from '../../src/shared/colony/types';
import { runActOne } from '../campaign/actOnePlayer';
import type { ActOneRun } from '../campaign/actOnePlayer';
import { runActTwo, startOf } from '../campaign/actTwoPlayer';
import type { ActTwoRun } from '../campaign/actTwoPlayer';
import { answerCalls } from './answering';

export type Opened = Extract<ColonyEvent, { type: 'call_opened' }>;
export type Closed = Extract<ColonyEvent, { type: 'call_closed' }>;

export interface Campaign {
  seed: number;
  act1: ActOneRun;
  act2: ActTwoRun;
  opened: Opened[];
  closed: Closed[];
  sent: number;
}

/**
 * `pace`: the story is played every `pace`th session only (Eden is looked at every session). The gate players rush Act II
 * in about a week; the bible's campaign is spread over weeks, which `pace` 3 stands for.
 */
export function runCampaign(seed: number, answer: boolean, pace = 1): Campaign {
  const extra: ColonyEvent[] = [];
  let sent = 0;
  const hook = (s: Parameters<typeof answerCalls>[0], when: 'before' | 'after'): void => {
    if (answer) sent += answerCalls(s, extra, when);
  };
  // Act II starts from the Act I gate player's end state, which ignored Eden: its calls so far are that run's own.
  const act1 = runActOne(seed, { startMinute: startOf(seed) });
  const act2 = runActTwo(seed, {
    before: (s) => (hook(s, 'before'), false),
    after: (s) => hook(s, 'after'),
    ...(pace > 1 ? { attend: (i: number) => i % pace === 0, maxSessions: 40 * pace } : {}),
  });
  const events = [...act1.log.events, ...act2.log.events, ...extra];
  return {
    seed,
    act1,
    act2,
    sent,
    opened: events.filter((e): e is Opened => e.type === 'call_opened'),
    closed: events.filter((e): e is Closed => e.type === 'call_closed'),
  };
}
