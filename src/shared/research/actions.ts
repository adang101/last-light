/**
 * Research actions (M4a): put a node in the queue, or take a waiting one out. Like the others they run inside colony
 * `applyAction`, which simulates first, validates on a copy and applies. Nothing is paid until a node starts, and a node
 * starts at once when a place is free and the ship can pay for it.
 */
import type { ColonyAction, ColonyErrorKey, ColonyEvent, ColonyState } from '../colony/types';
import { getNode } from '../../data/research/nodes';
import { officerOfTree } from '../campaign/trust';
import { queueRefusal, recommendedNode } from './rules';
import { startQueued } from './step';

export type ResearchAction = Extract<ColonyAction, { type: 'queueResearch' | 'unqueueResearch' }>;
export const RESEARCH_ACTION_TYPES: readonly ResearchAction['type'][] = [
  'queueResearch',
  'unqueueResearch',
];
export const isResearchAction = (a: ColonyAction): a is ResearchAction =>
  (RESEARCH_ACTION_TYPES as readonly string[]).includes(a.type);

export type ResearchOutcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): ResearchOutcome => ({ error });

export function performResearch(s: ColonyState, a: ResearchAction, now: number): ResearchOutcome {
  const events: ColonyEvent[] = [];
  if (a.type === 'queueResearch') {
    const refusal = queueRefusal(s, a.nodeId);
    if (refusal) return fail(refusal);
    const def = getNode(a.nodeId)!;
    const officer = officerOfTree(def.tree);
    // The briefing's advice is what the officer recommends at the moment the player queues it.
    const rec = recommendedNode(s, officer) === def.id;
    s.research.queue.push(rec ? { id: def.id, rec: true } : { id: def.id });
    startQueued(s, now, events);
    return { ok: true, events };
  }
  const at = s.research.queue.findIndex((q) => q.id === a.nodeId);
  if (at < 0) return fail('colony.error.research_not_queued');
  s.research.queue.splice(at, 1);
  return { ok: true, events };
}
