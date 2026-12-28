/** What can be painted for the crew, as data a worker can be asked for (M4k). DOM-free. */
import { PixelBuffer } from '../../pixel/buffer';
import type { ColonistLook } from '../../pixel/ship/colonist';
import { FOAM, carriedStrip, crewStrip, foam, type CrewMotion } from '../../pixel/ship/crewMotions';

export type PaintJob =
  | { kind: 'motion'; look: ColonistLook; motion: CrewMotion }
  | { kind: 'carry'; look: ColonistLook; who: ColonistLook }
  | { kind: 'foam' };

export function paintJob(job: PaintJob): PixelBuffer {
  if (job.kind === 'motion') return crewStrip(job.look, job.motion);
  if (job.kind === 'carry') return carriedStrip(job.look, job.who);
  const b = new PixelBuffer(FOAM.w * FOAM.frames, FOAM.h);
  for (let i = 0; i < FOAM.frames; i++) b.blit(foam(i), i * FOAM.w, 0);
  return b;
}
