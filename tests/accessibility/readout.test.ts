/** The hit-chance box beside a target holds its longest line, at the designed text size and in large text. */
import { describe, expect, it, vi } from 'vitest';
import { TargetReadout } from '../../src/game/battle/TargetReadout';
import { writeSetting } from '../../src/game/settings';
import { fakeScene } from './fakePhaser';

vi.mock('phaser', () => import('./fakePhaser'));
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});

interface Line {
  x: number;
  y: number;
  width: number;
  height: number;
}

describe('the hit-chance box', () => {
  it.each([1, 1.5] as const)('holds its lines at text size %s', (size) => {
    writeSetting('textSize', size);
    const readout = new TargetReadout(fakeScene(390, 844) as unknown as Phaser.Scene);
    readout.show('e1', { hit: 100, graze: 100, crit: 100, damageMin: 10, damageMax: 18 } as never);
    const box = readout as unknown as Record<'label' | 'pct' | 'sub', Line> & {
      cardW: number;
      cardH: number;
    };
    for (const line of [box.label, box.pct, box.sub]) {
      expect(line.x + line.width).toBeLessThanOrEqual(box.cardW - 6);
    }
    expect(box.sub.y + box.sub.height).toBeLessThanOrEqual(box.cardH + 1);
  });
});
