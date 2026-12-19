/** Shared helpers for the research tests (M4a). */
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { act, runningColony } from '../colony/helpers';

/** A colony in the story at chapter 3 (research and briefings open) in Act `actNo`, with plenty to spend. */
export function researchColony(actNo = 1, seed = 1): ColonyState {
  const s = runningColony(seed, 0);
  const c = s.campaign;
  c.mode = 'story';
  c.act = actNo;
  c.chapter = actNo >= 2 ? 5 : 3;
  c.phase = actNo >= 2 ? 'complete' : 'chapter';
  c.unlocks = ['research', 'briefings'];
  s.resources.data = 5000;
  s.resources.alloys = 5000;
  s.resources.salvage = 250;
  return s;
}

export function queue(s: ColonyState, nodeId: string, minute = s.minute) {
  return act(s, { type: 'queueResearch', nodeId }, minute);
}

/** Queue `nodeId` and run until it is done; returns the state after. */
export function research(s: ColonyState, nodeId: string): ColonyState {
  const r = queue(s, nodeId);
  if (!r.ok) throw new Error(`cannot research ${nodeId}: ${String(r.error)}`);
  let state = r.state;
  for (let i = 0; i < 40 && !state.research.done.includes(nodeId); i++) {
    state = simulate(state, state.minute + 120).state;
  }
  if (!state.research.done.includes(nodeId)) throw new Error(`${nodeId} did not finish`);
  return state;
}

/** Mark nodes as done without running them (for tests of what they change). */
export function withDone(s: ColonyState, ...ids: string[]): ColonyState {
  const out = structuredClone(s);
  out.research.done.push(...ids);
  return out;
}
