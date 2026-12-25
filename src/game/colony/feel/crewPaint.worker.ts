/** Paints crew strips off the main thread, so a motion's first use costs the game no frame. */
import { paintJob, type PaintJob } from './crewPaint';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<{ key: string; job: PaintJob }>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

scope.onmessage = (e) => {
  const { key, job } = e.data;
  const b = paintJob(job);
  scope.postMessage({ key, w: b.w, h: b.h, px: b.px }, [b.px.buffer]);
};
