/** Paints the Ember's hull for the colony off the main thread: four million px, and the ship under the hand meanwhile. */
import { paintJob, type HullJob } from '../pixel/ember/everyday';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<HullJob>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

scope.onmessage = (e) => {
  for (const p of paintJob(e.data))
    if (p)
      scope.postMessage({ ...p, b: undefined, w: p.b.w, h: p.b.h, px: p.b.px }, [p.b.px.buffer]);
  scope.postMessage(null);
};
