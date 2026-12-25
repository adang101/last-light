/** Playing a story card again changes nothing: not the save, not what the device remembers, and nothing follows it. */
import { describe, expect, it, vi } from 'vitest';
import { serializeColony } from '../../src/shared/colony';
import { storyMemory } from '../../src/game/story/storyMemory';
import { StoryUi } from '../../src/game/story/StoryUi';
import { seenCards } from '../../src/game/codex/cards';
import { fakeScene } from '../accessibility/fakePhaser';
import { at } from '../campaign/actTwoStates';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));
const ink: object = new Proxy(() => ink, { get: () => ink, apply: () => ink });
vi.stubGlobal('location', { search: '' });
vi.stubGlobal('document', {
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ink }),
});
vi.stubGlobal(
  'ImageData',
  class {
    data: Uint8ClampedArray;
    constructor(a: unknown, b: number) {
      this.data = a instanceof Uint8ClampedArray ? a : new Uint8ClampedArray((a as number) * b * 4);
    }
  },
);

describe('a replayed card', () => {
  it('leaves the save byte for byte and the memory empty', { timeout: 60_000 }, () => {
    const state = at('done');
    const before = serializeColony(state);
    const device = new Map<string, string>();
    const dispatch = vi.fn();
    const showRoom = vi.fn();
    const ui = new StoryUi(
      fakeScene(390, 844) as unknown as Phaser.Scene,
      { state, dispatch, showRoom, changed: () => {}, closeOthers: () => {} } as never,
      storyMemory(0, {
        getItem: (k) => device.get(k) ?? null,
        setItem: (k, v) => void device.set(k, v),
      }),
    );
    const cards = seenCards(state);
    expect(cards.length).toBeGreaterThan(10);
    let back = 0;
    for (const card of cards) {
      // a card that leads somewhere when first read must not do so again
      ui.replay({ ...card, then: 'wreck' }, () => back++);
      expect(ui.cardOpen).toBe(true);
      expect(ui.escape()).toBe(true);
      expect(ui.cardOpen).toBe(false);
    }
    expect(back).toBe(cards.length);
    expect(ui.isOpen).toBe(false);
    expect(device.size).toBe(0);
    expect(dispatch).not.toHaveBeenCalled();
    expect(serializeColony(state)).toBe(before);
  });
});
