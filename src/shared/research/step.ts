/**
 * The research step (step 12 of the colony simulation, M4a): running nodes lose a minute of work, finished ones are
 * recorded (with their breakthrough and the officer's trust), and queued nodes start, one at a time and in order, as soon
 * as a place is free and the ship can pay. Pure and deterministic: everything is a function of the state and the minute,
 * so one jump equals any split, and the queue runs offline.
 */
import { STEP_MINUTES } from '../../data/colony/balance';
import { TRUST_ADVICE_FOLLOWED, TRUST_NODE_DONE } from '../../data/campaign/trust';
import { BREAKTHROUGH_DETECTION, BREAKTHROUGH_FROM_ACT } from '../../data/research/balance';
import { getNode } from '../../data/research/nodes';
import { moveTrust, officerOfTree } from '../campaign/trust';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { addSpike } from '../signal/spikes';
import { canPayNode, nodeCost, nodeMinutes, researchSlots } from './rules';

/** Start queued nodes while a place is free and the first in line can be paid. Returns true when one started. */
export function startQueued(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const r = s.research;
  let started = false;
  const slots = researchSlots(s);
  while (r.queue.length > 0 && r.active.length < slots) {
    const entry = r.queue[0]!;
    const def = getNode(entry.id);
    if (!def) {
      r.queue.shift(); // a node this build does not know: drop it
      continue;
    }
    if (!canPayNode(s, def)) break; // the queue is in order: it waits for the first node's cost
    const cost = nodeCost(def);
    s.resources.data -= cost.data;
    s.resources.salvage -= cost.salvage;
    const minutes = nodeMinutes(s, def);
    r.queue.shift();
    r.active.push({ id: def.id, startedAt: now, remaining: minutes, total: minutes });
    events.push({ type: 'research_started', minute: now, nodeId: def.id, minutes });
    // Following the officer's advice: starting the node they recommended in their briefing.
    if (entry.rec) {
      const who = officerOfTree(def.tree);
      moveTrust(s, who, TRUST_ADVICE_FOLLOWED, 'advice', now, events);
    }
    started = true;
  }
  return started;
}

/** Finish a node: record it, count its breakthrough, move its officer's trust. */
function finish(s: ColonyState, id: string, now: number, events: ColonyEvent[]): void {
  const def = getNode(id);
  const r = s.research;
  r.done.push(id);
  if (!def) return;
  const breakthrough = def.tree === 'precursor';
  const act = s.campaign.act;
  // Recorded always; counted as Detection only from Act II (M4d reads `act`). Nothing done in Act I counts.
  if (breakthrough) r.breakthroughs.push({ id, minute: now, act });
  const detection = breakthrough && act >= BREAKTHROUGH_FROM_ACT ? BREAKTHROUGH_DETECTION : 0;
  events.push({ type: 'research_done', minute: now, nodeId: id, breakthrough, detection });
  // A breakthrough is heard (M4d): the Detection it counts is added at once, doubled while a sweep passes.
  if (detection > 0) addSpike(s, 'breakthrough', detection, now, events);
  moveTrust(s, officerOfTree(def.tree), TRUST_NODE_DONE, 'research', now, events);
}

/**
 * Run research for the minute `now`. Returns true when a node finished (its effect changes what the rest of the step
 * reads, so the caller refreshes anything it cached).
 */
export function stepResearch(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  const r = s.research;
  if (r.active.length === 0 && r.queue.length === 0) return false;
  let finished = false;
  if (r.active.length > 0) {
    const stillRunning: typeof r.active = [];
    for (const a of r.active) {
      a.remaining -= STEP_MINUTES;
      if (a.remaining > 0) stillRunning.push(a);
      else {
        finish(s, a.id, now, events);
        finished = true;
      }
    }
    r.active = stillRunning;
  }
  if (r.queue.length > 0) startQueued(s, now, events);
  return finished;
}
