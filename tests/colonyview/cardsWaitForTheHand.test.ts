/** A story card never lands on a hand: while a press is down on the ship, the director holds it back. */
import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { ShipInput } from '../../src/game/colony/feel/ShipInput';
import type { ShipInputHost } from '../../src/game/colony/feel/ShipInput';
import { StoryUi } from '../../src/game/story/StoryUi';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));
vi.mock('../../src/game/story/storyModel', async (original) => ({
  ...(await original<object>()),
  nextCard: () => ({ id: 'act2:sweep' }),
}));

/** A ship input over a scene that only keeps the listeners and the pointers. */
function hand() {
  const on = new Map<string, (p: unknown) => void>();
  const pointer = (id: number) => ({ id, isDown: false, x: 0, y: 0, button: 0, wasTouch: false });
  const pointers = [pointer(0), pointer(1), pointer(2)];
  const input = {
    manager: { pointers, pointersTotal: 3 },
    pointer1: pointers[1]!,
    pointer2: pointers[2]!,
    activePointer: pointers[0]!,
    on: (e: string, fn: (p: unknown) => void) => on.set(e, fn),
    off: () => {},
    hitTestPointer: () => [],
  };
  const canvas = { style: { cursor: '' }, addEventListener: () => {} };
  const host = {
    active: () => true,
    dialog: () => false,
    camera: () => ({ view: { zoom: 1, scrollX: 0, scrollY: 0 } }),
    target: () => ({ kind: 'empty', id: '' }),
    browsing: () => true,
    hover: () => {},
    tap: () => {},
    zone: () => ({ on: (e: string, fn: (p: unknown) => void) => on.set(`zone:${e}`, fn) }),
  };
  const ship = new ShipInput(
    { input, game: { canvas } } as unknown as Phaser.Scene,
    host as unknown as ShipInputHost,
  );
  const send = (e: string, i: number, isDown: boolean) => {
    pointers[i]!.isDown = isDown;
    on.get(e)!(pointers[i]);
  };
  return { ship, send, pointers };
}

describe('a story card and a hand on the ship', () => {
  it('knows the hand is on her from the press to the release', () => {
    const { ship, send, pointers } = hand();
    expect(ship.inHand).toBe(false);
    send('zone:pointerdown', 0, true);
    expect(ship.inHand).toBe(true);
    send('pointerup', 0, false);
    expect(ship.inHand).toBe(false);
    // a release nothing heard does not hold the cards back for ever
    send('zone:pointerdown', 0, true);
    pointers[0]!.isDown = false;
    expect(ship.inHand).toBe(false);
  });

  it('knows two fingers until both have lifted', () => {
    const { ship, send, pointers } = hand();
    pointers[2]!.isDown = true;
    send('zone:pointerdown', 1, true);
    expect(ship.inHand).toBe(true);
    send('pointerup', 1, false);
    expect(ship.inHand).toBe(true);
    send('pointerup', 2, false);
    expect(ship.inHand).toBe(false);
  });

  it('holds the card back until the hand lifts', () => {
    let held = true;
    const shown = vi.fn();
    const ui = Object.create(StoryUi.prototype) as unknown as { direct(): void };
    Object.assign(ui, {
      card: null,
      memory: { has: () => false },
      host: { state: {}, busy: () => false, handOn: () => held, closeOthers: () => {} },
      close: () => {},
      showCard: shown,
    });
    ui.direct();
    expect(shown).not.toHaveBeenCalled();
    held = false;
    ui.direct();
    expect(shown).toHaveBeenCalledTimes(1);
  });
});
