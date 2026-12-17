import type { ResearchState } from '../colony/types';

/** A colony that has researched nothing. */
export function newResearch(): ResearchState {
  return { done: [], active: [], queue: [], breakthroughs: [] };
}

export function cloneResearch(r: ResearchState): ResearchState {
  return {
    done: [...r.done],
    active: r.active.map((a) => ({ ...a })),
    queue: r.queue.map((q) => ({ ...q })),
    breakthroughs: r.breakthroughs.map((b) => ({ ...b })),
  };
}
