/**
 * The one place motion is decided (M4h). Every tween, looping frame, wave and camera ease in src/game reads it, so
 * reduced motion holds everywhere and a setting changed mid-game applies on the next frame. In every mode nothing
 * flashes more than `MAX_FLASHES_PER_SECOND`: looping frames and blinks are slowed to that here.
 * `tests/accessibility/motion.test.ts` fails on an effect that goes round it.
 */
import type Phaser from 'phaser';
import { getReduceMotion } from './settings';

export const reducedMotion = (): boolean => getReduceMotion();

export const MAX_FLASHES_PER_SECOND = 3;
/** A flash is two changes (up and down), so no loop may change its picture more often than this. */
export const MIN_CHANGE_MS = Math.ceil(1000 / (2 * MAX_FLASHES_PER_SECOND));

/** The frame of a looping animation; the still frame (`phase`) under reduced motion. */
export function loopFrame(timeMs: number, frameMs: number, frames: number, phase = 0): number {
  if (frames <= 1) return 0;
  if (reducedMotion()) return phase % frames;
  return (Math.floor(timeMs / Math.max(MIN_CHANGE_MS, frameMs)) + phase) % frames;
}

/** A counter that ticks every `ms` (never faster than the flash limit); 0 under reduced motion. */
export const motionStep = (timeMs: number, ms: number): number =>
  reducedMotion() ? 0 : Math.floor(timeMs / Math.max(MIN_CHANGE_MS, ms));

/** A blinking light: lit for `halfMs`, out for `halfMs`; steadily lit under reduced motion. */
export function blinkLit(timeMs: number, halfMs: number): boolean {
  return reducedMotion() || Math.floor(timeMs / Math.max(MIN_CHANGE_MS, halfMs)) % 2 === 0;
}

/**
 * A sine wave of `sin(timeMs / period + phase)`, from -1 to 1. Under reduced motion it rests at `rest`.
 * (A period divisor of `MIN_CHANGE_MS / PI` or more keeps it under the flash limit.)
 */
export function wave(timeMs: number, period: number, phase = 0, rest = 0): number {
  if (reducedMotion()) return rest;
  return Math.sin(timeMs / Math.max(MIN_CHANGE_MS / Math.PI, period) + phase);
}

/** The share of the way a camera eases in `dtMs`: all of it (an instant move) under reduced motion. */
export const easeShare = (dtMs: number, tauMs: number): number =>
  reducedMotion() ? 1 : 1 - Math.exp(-dtMs / tauMs);

/** The tween properties that move or resize something (a fade is not motion). */
const MOVING = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'angle', 'rotation', 'fxX'] as const;
const NOT_PROPS = new Set([
  'targets',
  'duration',
  'delay',
  'ease',
  'yoyo',
  'repeat',
  'onComplete',
  'onUpdate',
  'onStart',
]);

type TweenConfig = Phaser.Types.Tweens.TweenBuilderConfig;

const endValue = (v: unknown): unknown =>
  typeof v === 'object' && v !== null && 'to' in v ? (v as { to: unknown }).to : v;

/**
 * A tween. Under reduced motion whatever it moves jumps to where it would end (or stays put, for a there-and-back),
 * fades still fade, and `onComplete` still runs after the same time.
 */
export function motionTween(scene: Phaser.Scene, config: TweenConfig): Phaser.Tweens.Tween | null {
  if (!reducedMotion()) return scene.tweens.add(config);
  const still: Record<string, unknown> = { ...config };
  const targets = ([] as unknown[]).concat(config.targets) as Record<string, unknown>[];
  for (const key of MOVING) {
    if (!(key in still)) continue;
    const v = still[key];
    delete still[key];
    if (config.yoyo) continue;
    const end = endValue(v);
    if (typeof end !== 'number') continue;
    for (const target of targets) {
      if (key === 'scale' && typeof target.setScale === 'function') {
        (target.setScale as (n: number) => void).call(target, end);
      } else target[key] = end;
    }
  }
  if (Object.keys(still).some((k) => !NOT_PROPS.has(k))) {
    return scene.tweens.add(still as unknown as TweenConfig);
  }
  const done = config.onComplete as (() => void) | undefined;
  if (done) {
    scene.time.delayedCall((Number(config.delay) || 0) + (Number(config.duration) || 0), done);
  }
  return null;
}

/** A value run from 0 to 1 (a camera or a path followed): straight to 1 under reduced motion. */
export function motionCounter(
  scene: Phaser.Scene,
  ms: number,
  step: (k: number) => void,
  done: () => void,
  ease = 'Linear',
): () => void {
  if (reducedMotion()) {
    step(1);
    done();
    return () => {};
  }
  const tween = scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: ms,
    ease,
    onUpdate: (tw) => step(tw.getValue() ?? 0),
    onComplete: done,
  });
  return () => tween.stop();
}
