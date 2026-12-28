/**
 * The crew's motion strips as textures (M4k). Nothing of the battle's art comes with this file: the ship loads it, and
 * `shipbattle/battleArt.ts` passes its two loaders on. The ship asks through `CrewArt`, which paints only what is
 * first needed, in a worker, and uploads at most one finished strip a frame.
 */
import type Phaser from 'phaser';
import { toCanvas } from '../../pixel/canvas';
import type { PixelBuffer } from '../../pixel/buffer';
import type { ColonistLook } from '../../pixel/ship/colonist';
import {
  CARRY,
  CREW_MOTIONS,
  FOAM,
  MOTION_H,
  MOTION_W,
  type CrewMotion,
} from '../../pixel/ship/crewMotions';
import { paintJob, type PaintJob } from './crewPaint';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;

function upload(
  scene: Phaser.Scene,
  key: string,
  b: PixelBuffer,
  frames: number,
  w: number = MOTION_W,
  h: number = MOTION_H,
): void {
  const t = scene.textures.addCanvas(key, toCanvas(b, 1));
  t?.setFilter(NEAREST);
  for (let f = 0; f < frames; f++) t?.add(String(f), 0, f * w, 0, w, h);
}

function now(scene: Phaser.Scene, key: string, frames: number, job: PaintJob): string {
  if (!scene.textures.exists(key)) upload(scene, key, paintJob(job), frames);
  return key;
}

/** One motion of one look as a strip texture `<crew>.<motion>`, painted now if it is not there. */
export const ensureCrewMotion = (
  scene: Phaser.Scene,
  crew: string,
  look: ColonistLook,
  motion: CrewMotion,
): string =>
  now(scene, `${crew}.${motion}`, CREW_MOTIONS[motion].frames, { kind: 'motion', look, motion });

/** `look` carrying `who`: `<crew>.carry.<whom>`. */
export const ensureCarried = (
  scene: Phaser.Scene,
  crew: string,
  look: ColonistLook,
  whom: string,
  who: ColonistLook,
): string => now(scene, `${crew}.carry.${whom}`, CARRY.frames, { kind: 'carry', look, who });

export const FOAM_KEY = 'crew.foam';

interface Wanted {
  key: string;
  job: PaintJob;
}

export class CrewArt {
  private readonly queue: Wanted[] = [];
  private readonly asked = new Set<string>();
  private worker: Worker | null = null;
  private busy = false;
  private done: { key: string; b: PixelBuffer } | null = null;
  /** The longest a single upload has held the main thread (ms), for checks. */
  slowest = 0;
  painted = 0;

  constructor(private readonly scene: Phaser.Scene) {
    if (typeof Worker === 'undefined') return;
    try {
      this.worker = new Worker(new URL('./crewPaint.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (
        e: MessageEvent<{ key: string; w: number; h: number; px: Uint8Array }>,
      ) => {
        const { key, w, h, px } = e.data;
        this.done = { key, b: { w, h, px } as PixelBuffer };
      };
      // a worker that cannot start leaves the painting to the frames
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = null;
        this.busy = false;
        this.asked.clear();
        this.queue.length = 0;
      };
    } catch {
      this.worker = null;
    }
  }

  destroy(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  /** The texture's key when it is ready; otherwise it is asked for and null comes back. `soon` jumps the queue. */
  private want(key: string, job: PaintJob, soon: boolean): string | null {
    if (this.scene.textures.exists(key)) return key;
    if (!this.asked.has(key)) {
      this.asked.add(key);
      if (soon) this.queue.unshift({ key, job });
      else this.queue.push({ key, job });
    } else if (soon) {
      const i = this.queue.findIndex((q) => q.key === key);
      if (i > 0) this.queue.unshift(...this.queue.splice(i, 1));
    }
    return null;
  }

  motion(crew: string, look: () => ColonistLook, m: CrewMotion, soon = false): string | null {
    const key = `${crew}.${m}`;
    if (this.scene.textures.exists(key)) return key;
    return this.want(key, { kind: 'motion', look: look(), motion: m }, soon);
  }

  carried(
    crew: string,
    look: () => ColonistLook,
    whom: string,
    who: () => ColonistLook,
  ): string | null {
    const key = `${crew}.carry.${whom}`;
    if (this.scene.textures.exists(key)) return key;
    return this.want(key, { kind: 'carry', look: look(), who: who() }, true);
  }

  foam(): string | null {
    return this.want(FOAM_KEY, { kind: 'foam' }, false);
  }

  /** Once a frame: take in what is painted and ask for the next. `holding`: a person is in the hand. */
  update(holding: boolean): void {
    if (this.done) {
      const { key, b } = this.done;
      this.done = null;
      this.busy = false;
      const t0 = performance.now();
      if (!this.scene.textures.exists(key)) {
        if (key === FOAM_KEY) upload(this.scene, key, b, FOAM.frames, FOAM.w, FOAM.h);
        else upload(this.scene, key, b, b.w / MOTION_W);
      }
      this.slowest = Math.max(this.slowest, performance.now() - t0);
      this.painted++;
      return;
    }
    if (this.busy) return;
    const next = this.queue[0];
    if (!next) return;
    if (this.worker) {
      this.queue.shift();
      this.busy = true;
      this.worker.postMessage(next);
    } else if (!holding) {
      // no worker: one strip a frame, and none while somebody is in the hand
      this.queue.shift();
      this.done = { key: next.key, b: paintJob(next.job) };
      this.busy = true;
    }
  }
}
