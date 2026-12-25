/** The bell takes a place in the top bar without adding a row: the heights are the bar's from before it. */
import { describe, expect, it, vi } from 'vitest';
import { writeSetting, type TextSize } from '../../src/game/settings';
import { TopBar } from '../../src/game/colony/ColonyHud';
import { topBarModel } from '../../src/game/colony/colonyText';
import { audit } from '../accessibility/audit';
import { fakeScene } from '../accessibility/fakePhaser';
import { runningColony } from '../colony/helpers';
import { begun } from '../campaign/actTwoStates';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});

/** Bar heights by size and text: act I quiet, act I with a warning or two, act II (any). */
const BEFORE: [TextSize, number, number, (act: number, hungry: boolean, off: boolean) => number][] =
  [
    [1, 390, 844, () => 140],
    [1, 360, 640, (act, hungry, off) => (act === 1 && !hungry && !off ? 96 : 140)],
    [1, 1280, 800, (act, hungry, off) => (act === 2 && hungry && off ? 96 : 52)],
    [1.5, 390, 844, () => 194],
    [1.5, 360, 640, () => 194],
    [1.5, 1280, 800, (act, hungry) => (act === 1 && !hungry ? 70 : 132)],
  ];

describe('the bell in the top bar', () => {
  it('adds no row and covers nothing', { timeout: 60_000 }, () => {
    const colonies = [runningColony(3), begun(3)];
    for (const [size, w, h, before] of BEFORE) {
      writeSetting('textSize', size);
      for (const [i, colony] of colonies.entries()) {
        for (const hungry of [false, true]) {
          for (const off of [false, true]) {
            const where = `${size} ${w}x${h} act ${i + 1} ${hungry} ${off}`;
            const scene = fakeScene(w, h);
            const bar = new TopBar(scene as unknown as Phaser.Scene, () => {});
            bar.update({ ...topBarModel(colony), hungry });
            bar.setOffline(off);
            bar.bell.setCount(12);
            expect(bar.layout(w, h), where).toBeLessThanOrEqual(before(i + 1, hungry, off));
            expect(bar.bell.y, where).toBeLessThan(bar.height);
            expect(audit(scene, w, h), where).toEqual([]);
          }
        }
      }
    }
  });
});
