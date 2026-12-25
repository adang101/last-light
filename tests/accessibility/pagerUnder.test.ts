/** A screen's page button is part of that screen: a sheet opened over it covers the button too. */
import { describe, expect, it, vi } from 'vitest';
import { DetailPanel, TAB_H } from '../../src/game/colony/ColonyHud';
import { writeSetting } from '../../src/game/settings';
import { fakeScene, Text, type Obj } from './fakePhaser';
import { H, W } from './sheets';
import { squadsView } from './sheets2';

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
vi.mock('../../src/game/ui/backdrop', () => ({
  backdropDpr: () => 1,
  setBackdropCanvas: () => {},
  clearBackdrop: () => {},
}));

const pagers = (all: Obj[]): Obj[] =>
  all.filter((o) =>
    (o as unknown as { list?: Obj[] }).list?.some(
      (c) => c instanceof Text && /^[▼▲]$/.test(c.text),
    ),
  );

describe('the page button under a sheet', () => {
  it('of the roster lies under the sheet’s cover', () => {
    writeSetting('textSize', 1.5);
    const scene = fakeScene(W, H);
    squadsView(scene);
    const [roster] = pagers(scene.all).filter((o) => o.shown);
    expect(roster).toBeDefined();
    const before = new Set(scene.all);
    const panel = new DetailPanel(scene as unknown as Phaser.Scene, () => {});
    panel.show([{ kind: 'title', text: 'x' }], {
      mode: 'sheet',
      screenW: W,
      screenH: H,
      top: 150,
      bottom: TAB_H,
    });
    const cover = scene.all.find((o) => !before.has(o) && o.opaque)!;
    expect(cover).toBeDefined();
    expect(roster!.depth).toBeLessThan(cover.depth);
  });
});
