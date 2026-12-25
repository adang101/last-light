import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CALL_FRAME_MS } from '../../src/game/eden/art';
import { flashStart } from '../../src/game/battle/pixelPose';
import {
  MAX_FLASHES_PER_SECOND,
  blinkLit,
  easeShare,
  loopFrame,
  motionCounter,
  motionStep,
  motionTween,
  wave,
} from '../../src/game/motion';
import { setReduceMotion } from '../../src/game/settings';
import { POSE_MS } from '../../src/game/pixel/units';

afterEach(() => setReduceMotion(false));

/** The most changes of `value` within any one second of `ms` steps over ten seconds. */
function changesPerSecond(value: (ms: number) => unknown): number {
  const at: number[] = [];
  let last = value(0);
  for (let t = 1; t <= 10_000; t++) {
    const v = value(t);
    if (v !== last) at.push(t);
    last = v;
  }
  return Math.max(0, ...at.map((from) => at.filter((t) => t >= from && t < from + 1000).length));
}

describe('nothing flashes more than 3 times a second, in any mode', () => {
  const limit = 2 * MAX_FLASHES_PER_SECOND; // a flash is a change and a change back

  it('slows looping frames, counters and blinks that ask to go faster', () => {
    expect(MAX_FLASHES_PER_SECOND).toBe(3);
    for (const ms of [16, 90, 120, 160]) {
      expect(changesPerSecond((t) => loopFrame(t, ms, 4))).toBeLessThanOrEqual(limit);
      expect(changesPerSecond((t) => loopFrame(t, ms, 2))).toBeLessThanOrEqual(limit);
      expect(changesPerSecond((t) => motionStep(t, ms) % 2)).toBeLessThanOrEqual(limit);
      expect(changesPerSecond((t) => blinkLit(t, ms))).toBeLessThanOrEqual(limit);
    }
  });

  it('slows a wave that asks to swing faster', () => {
    expect(changesPerSecond((t) => wave(t, 1) >= 0)).toBeLessThanOrEqual(limit);
  });

  it('keeps the hit flash and the downed blink inside the limit', () => {
    let start: number | null = null;
    const starts = new Set<number>();
    for (let t = 0; t < 1000; t += 50) starts.add((start = flashStart(start, t)));
    expect(starts.size).toBeLessThanOrEqual(MAX_FLASHES_PER_SECOND);
    expect(POSE_MS.downed).toBeGreaterThanOrEqual(1000 / limit);
    expect(CALL_FRAME_MS).toBeGreaterThanOrEqual(1000 / limit);
  });
});

describe('reduced motion', () => {
  it('holds loops, blinks, waves and eases still, and changes at once with the setting', () => {
    setReduceMotion(false);
    expect(loopFrame(400, 200, 4)).toBe(2);
    expect(blinkLit(500, 500)).toBe(false);
    expect(easeShare(16, 70)).toBeLessThan(1);
    setReduceMotion(true);
    expect(loopFrame(400, 200, 4, 1)).toBe(1);
    expect(motionStep(4000, 200)).toBe(0);
    expect(blinkLit(500, 500)).toBe(true);
    expect(wave(400, 260, 0, 0.2)).toBe(0.2);
    expect(easeShare(16, 70)).toBe(1);
  });

  const scene = () => {
    const tweens: Record<string, unknown>[] = [];
    const calls: number[] = [];
    return {
      tweens: { add: (c: Record<string, unknown>) => tweens.push(c), addCounter: vi.fn() },
      time: { delayedCall: (ms: number) => calls.push(ms) },
      added: tweens,
      calls,
    };
  };

  it('puts what a tween would move at its end at once and keeps the fade', () => {
    setReduceMotion(true);
    const s = scene();
    const o = { x: 0, fxX: 3, y: 7 };
    motionTween(s as never, {
      targets: o,
      x: 90,
      fxX: { from: 5, to: 0 },
      alpha: 0,
      duration: 200,
    });
    expect(o).toMatchObject({ x: 90, fxX: 0 });
    expect(s.added).toEqual([{ targets: o, alpha: 0, duration: 200 }]);
  });

  it('runs a movement-only tween as a wait, and a there-and-back one in place', () => {
    setReduceMotion(true);
    const s = scene();
    const o = { x: 0 };
    motionTween(s as never, {
      targets: o,
      x: 5,
      yoyo: true,
      delay: 10,
      duration: 90,
      onComplete: () => {},
    });
    expect(o.x).toBe(0);
    expect(s.added).toHaveLength(0);
    expect(s.calls).toEqual([100]);
  });

  it('jumps a camera run straight to its end', () => {
    setReduceMotion(true);
    const s = scene();
    const seen: number[] = [];
    let done = false;
    motionCounter(
      s as never,
      900,
      (k) => seen.push(k),
      () => (done = true),
    );
    expect(seen).toEqual([1]);
    expect(done).toBe(true);
    expect(s.tweens.addCounter).not.toHaveBeenCalled();
  });
});

// --- the guard: an effect that goes round the helper --------------------------------------------------------

/** What a new effect would be written with, if it skipped `src/game/motion.ts`. */
const FORBIDDEN: readonly [string, RegExp][] = [
  ['a camera shake', /\.shake\(/],
  ['a camera effect', /(cameras\.\w+|\bcam(era)?)\s*\.\s*(flash|fade|fadeIn|fadeOut|pan|zoomTo)\(/],
  ['a tween', /tweens\s*\.\s*(add|addCounter|chain|create)\(/],
  ['slow motion', /timeScale/],
  ['a wave on the clock', /Math\.(sin|cos)\([\s(]*(\w+\.)*(time|timeMs|now|nowMs|elapsed)\b/],
  ['a loop on the clock', /Math\.floor\(\s*(\w+\.)*(time|timeMs|now|nowMs)\s*\/(?!\s*(60|MS_PER))/],
  ['an endless repeat', /repeat:\s*-1|\.anims\.(create|play)\(/],
  ['a frame callback of its own', /setInterval\(/],
];

/** Timers that poll the server or the save: they draw nothing. */
const TIMER_LOOPS: Readonly<Record<string, number>> = {
  'colony/ColonyScene.ts': 2,
  'battle/BattleScene.ts': 1,
};

/**
 * The Calls' board markers belong to another change: they are still under reduced motion already and blink every
 * `CALL_FRAME_MS`, which the test below holds inside the flash limit.
 */
const ELSEWHERE: Readonly<Record<string, readonly string[]>> = {
  'calls/markers.ts': ['a loop on the clock'],
};

const root = join(__dirname, '../../src/game');
/** `motion.ts` is the helper; `pixel/lab.ts` is the art test page, not the game. */
const SKIP = new Set(['motion.ts', 'pixel/lab.ts']);
const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => f.endsWith('.ts') && !SKIP.has(f));

const offences = (source: string): string[] =>
  FORBIDDEN.filter(([, re]) => re.test(source)).map(([what]) => what);

describe('every effect in src/game reads the motion helper', () => {
  it('finds no tween, shake, wave or loop of its own', () => {
    const bad = files.flatMap((f) =>
      offences(readFileSync(join(root, f), 'utf8'))
        .filter((what) => !ELSEWHERE[f]?.includes(what))
        .map((what) => `${f}: ${what}`),
    );
    expect(bad).toEqual([]);
  });

  it('adds no looping timer beyond the sync ones', () => {
    for (const f of files) {
      const loops = readFileSync(join(root, f), 'utf8').match(/loop:\s*true/g)?.length ?? 0;
      expect({ f, loops }).toEqual({ f, loops: TIMER_LOOPS[f] ?? 0 });
    }
  });

  it('would catch a new shake or looping effect', () => {
    expect(offences('this.cameras.main.shake(200, 0.01);')).toContain('a camera shake');
    expect(offences('this.tweens.add({ targets: a, repeat: -1 });')).toEqual([
      'a tween',
      'an endless repeat',
    ]);
    expect(offences('const a = Math.sin(time / 90);')).toContain('a wave on the clock');
    expect(offences('const f = Math.floor(timeMs / 80) % 2;')).toContain('a loop on the clock');
  });
});
