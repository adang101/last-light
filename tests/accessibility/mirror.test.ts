/**
 * The screen reader mirror (M4h part 3), on every sheet the layout test opens: each tap target is an action with a
 * spoken name (or a cover), the mirror offers the canvas's buttons with their words and states, and its order holds.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  announce,
  announceWarnings,
  BATCH_MS,
  forgetAnnouncements,
  onSay,
  REPEAT_MS,
} from '../../src/game/access/announce';
import { step } from '../../src/game/access/cursor';
import { collect, spokenText } from '../../src/game/access/model';
import { HudButton } from '../../src/game/battle/HudButton';
import { writeSetting } from '../../src/game/settings';
import { t } from '../../src/i18n';
import { Button } from '../../src/game/ui/Button';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { fakeScene, Text, type FakeScene, type Obj } from './fakePhaser';
import { H, SHEETS, W } from './sheets';
import { BATTLE_SHEETS } from './sheets2';
import { STORY_SHEETS } from './sheets3';
import { STORE_SHEETS } from './sheets5';

vi.mock('phaser', () => import('./fakePhaser'));

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});
vi.stubGlobal('location', { search: '' });
const ink: object = new Proxy(() => ink, { get: () => ink, apply: () => ink });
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
vi.mock('../../src/game/ui/backdrop', () => ({
  backdropDpr: () => 1,
  setBackdropCanvas: () => {},
  clearBackdrop: () => {},
}));

const ALL = { ...SHEETS, ...BATTLE_SHEETS, ...STORY_SHEETS, ...STORE_SHEETS };

const roots = (scene: FakeScene): Obj[] => scene.all.filter((o) => !o.parentContainer);

/** What can be tapped but has no name for a screen reader and no mark as a mere cover. */
function unnamed(scene: FakeScene): string[] {
  const out: string[] = [];
  const walk = (o: Obj): void => {
    if (!o.visible || o.alpha === 0) return;
    const say = o.getData('a11y.speak') as (() => { label: string } | null) | undefined;
    if (say?.()) return;
    const cover = o.getData('a11y.mute') || o.getData('a11y.modal');
    if (o.interactive && !cover) out.push(`${o.constructor.name} at ${o.x},${o.y}`);
    for (const c of (o as unknown as { list?: Obj[] }).list ?? []) walk(c);
  };
  roots(scene).forEach(walk);
  return out;
}

const isButton = (o: unknown): o is Obj =>
  (o as unknown) instanceof Button || (o as unknown) instanceof HudButton;

const words = (b: Obj): string[] =>
  (b as unknown as { list: unknown[] }).list
    .filter((c): c is Text => c instanceof Text)
    .map((c) => spokenText(c.text))
    .filter(Boolean);

function open(sheet: keyof typeof ALL, size: 1 | 1.5 = 1): FakeScene {
  writeSetting('textSize', size);
  useLegibleFonts(false);
  const scene = fakeScene(W, H);
  ALL[sheet]!(scene);
  return scene;
}

describe('the mirror of every sheet', () => {
  for (const sheet of Object.keys(ALL)) {
    it(`${sheet}: every tap target is named`, () => {
      const scene = open(sheet);
      expect(unnamed(scene)).toEqual([]);
      for (const a of collect(roots(scene)).actions) expect(a.label.trim()).not.toBe('');
    });

    it(`${sheet}: offers the canvas's buttons, in an order that holds`, () => {
      const scene = open(sheet);
      const reading = collect(roots(scene));
      const modal = Math.max(
        -Infinity,
        ...scene.all.filter((o) => o.shown && o.getData('a11y.modal')).map((o) => o.depth),
      );
      const shownDepth = (o: Obj): number =>
        o.parentContainer ? shownDepth(o.parentContainer) : o.depth;
      const buttons = (scene.all as unknown[]).filter(
        (o): boolean => isButton(o) && (o as Obj).shown && shownDepth(o as Obj) >= modal,
      ) as Obj[];
      // one action for each button, with its words and its state
      const left = [...reading.actions];
      for (const b of buttons) {
        const enabled = (b as unknown as { enabled: boolean }).enabled;
        // (a picture's button, like the bell with nothing to count, goes by its own name)
        const name = words(b)[0] ?? t((b as unknown as { nameKey: string }).nameKey);
        // (a symbol's button is spoken in words)
        const i = left.findIndex(
          (a) => a.enabled === enabled && (a.label.startsWith(name) || /^[^a-z0-9]+$/i.test(name)),
        );
        expect(i, `${name} (${enabled ? 'on' : 'off'})`).toBeGreaterThanOrEqual(0);
        left.splice(i, 1);
      }
      const again = collect(roots(scene));
      expect(again.actions.map((a) => [a.label, a.enabled])).toEqual(
        reading.actions.map((a) => [a.label, a.enabled]),
      );
    });
  }

  it('has a colony sheet’s heading, rows and reasons, scrolled off or not', () => {
    const scene = open('colony/ColonyHud.ts#panel', 1.5);
    const reading = collect(roots(scene));
    expect(reading.heading).toBe('Hydroponics Bay, tier 2');
    expect(reading.rows).toContain('Output an hour: 120 Rations');
    const own = reading.actions.filter((a) => a.label === t('ui.settings.palette'));
    expect(own.map((a) => a.enabled)).toEqual([false, false, true, true]);
    expect(own[0]!.reason).toBeTruthy();
  });

  it('has every row of a long list, not only those in view', () => {
    const scene = open('colony/PickList.ts', 1.5);
    const rows = collect(roots(scene)).actions.filter((a) => a.label.startsWith('Specialist'));
    expect(rows).toHaveLength(8);
    expect(rows.filter((r) => r.rect() === null).length).toBeGreaterThan(0);
  });

  it('presses what the button on the canvas would', () => {
    writeSetting('textSize', 1);
    const scene = fakeScene(W, H);
    const pressed = vi.fn();
    new Button(scene as unknown as Phaser.Scene, 0, 0, {
      labelKey: 'ui.colony.close',
      onClick: pressed,
    });
    const [action] = collect(roots(scene)).actions;
    action!.press();
    expect(pressed).toHaveBeenCalledOnce();
  });
});

describe('the live region', () => {
  afterEach(() => {
    vi.useRealTimers();
    onSay(null);
  });

  it('drops a line said again soon, and reads lines that come together as one', () => {
    vi.useFakeTimers();
    forgetAnnouncements();
    const heard: string[] = [];
    onSay((text, urgency) => heard.push(`${urgency}: ${text}`));
    announce('A fire in the galley', 'assertive', 0);
    announce('A fire in the galley', 'assertive', 10);
    announce('Rations collected', 'polite', 10);
    announce('Alloys collected', 'polite', 20);
    vi.advanceTimersByTime(BATCH_MS);
    expect(heard).toEqual([
      'assertive: A fire in the galley',
      'polite: Rations collected. Alloys collected',
    ]);
    announce('A fire in the galley', 'assertive', REPEAT_MS + 1);
    vi.advanceTimersByTime(BATCH_MS);
    expect(heard).toHaveLength(3);
    // what the player asked for is said again at once
    announce('A fire in the galley', 'assertive', REPEAT_MS + 2, true);
    vi.advanceTimersByTime(BATCH_MS);
    expect(heard).toHaveLength(4);
  });
});

describe('the arrow keys', () => {
  const at = (p: { x: number; y: number }) => p;
  const a = { x: 0, y: 0 };
  const right = { x: 10, y: 1 };
  const far = { x: 30, y: 0 };
  const up = { x: 0, y: -10 };

  it('steps to the nearest one that way, and stays when there is none', () => {
    const all = [a, right, far, up];
    expect(step(all, null, at, 1, 0, a)).toBe(a);
    expect(step(all, a, at, 1, 0, a)).toBe(right);
    expect(step(all, a, at, 0, -1, a)).toBe(up);
    expect(step(all, a, at, -1, 0, a)).toBeNull();
  });
});

describe('warnings', () => {
  it('are all spoken, not only the newest of a tick', () => {
    vi.useFakeTimers();
    forgetAnnouncements();
    const heard: string[] = [];
    onSay((text, urgency) => heard.push(`${urgency}: ${text}`));
    const events = [{ type: 'incident_started' }, { type: 'sweep_started' }, { type: 'collected' }];
    announceWarnings(events, (e) => e.type);
    vi.advanceTimersByTime(BATCH_MS);
    expect(heard).toEqual(['assertive: incident_started. sweep_started']);
    onSay(null);
    vi.useRealTimers();
  });
});
