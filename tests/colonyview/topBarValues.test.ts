/** The top bar's words stay inside their own boxes with a late colony's numbers, on phones and in large text. */
import { describe, expect, it, vi } from 'vitest';
import { writeSetting } from '../../src/game/settings';
import { TopBar } from '../../src/game/colony/ColonyHud';
import { topBarModel } from '../../src/game/colony/colonyText';
import { fakeScene } from '../accessibility/fakePhaser';
import { begun } from '../campaign/actTwoStates';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));
const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});

interface Words {
  x: number;
  displayWidth: number;
  visible: boolean;
}
interface Chip {
  id: string;
  x: number;
  box: { width: number };
  label: Words;
  value: Words;
}

describe('the top bar with late numbers', () => {
  const model = () => {
    const m = topBarModel(begun(3));
    return {
      ...m,
      stock: m.stock.map((s) =>
        s.id === 'cryo' ? { ...s, amount: 1200, cap: 500 } : { ...s, amount: 1500, cap: 1500 },
      ),
      salvage: { ...m.salvage, shown: true, amount: 500, cap: 500 },
      power: { supply: 160, demand: 111, short: false },
      colonists: 120,
      beds: 128,
      hungry: true,
    };
  };

  it.each([
    [1, 360, 640],
    [1, 390, 844],
    [1.5, 360, 640],
    [1.5, 390, 844],
  ] as const)('text at %s on %s x %s', (size, w, h) => {
    writeSetting('textSize', size);
    const bar = new TopBar(fakeScene(w, h) as unknown as Phaser.Scene, () => {});
    // as the game does it: laid out first, the numbers arriving after
    bar.layout(w, h);
    bar.update(model());
    const out = () =>
      (bar as unknown as { chips: Chip[] }).chips
        .filter((c) => c.value.visible)
        .flatMap((c) =>
          [c.label, c.value]
            .filter((t) => t.x + t.displayWidth > c.x + c.box.width + 0.5)
            .map((t) => `${c.id} by ${Math.ceil(t.x + t.displayWidth - c.x - c.box.width)}`),
        );
    expect(out(), 'after the numbers').toEqual([]);
    bar.layout(w, h);
    expect(out(), 'laid out again').toEqual([]);
  });
});
