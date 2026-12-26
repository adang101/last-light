/** The card beside the pointer lies over the ship: a press on it is meant for whoever stands under it. */
import type Phaser from 'phaser';
import { describe, expect, it, vi } from 'vitest';
import { HoverCard } from '../../src/game/colony/feel/HoverCard';
import { fakeScene } from './fakePhaser';
import { H, W } from './sheets';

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

describe('the hover card', () => {
  it('lets every press through to the ship', () => {
    const scene = fakeScene(W, H);
    const card = new HoverCard(scene as unknown as Phaser.Scene);
    card.show({ title: 'AGR-01', lines: ['2 of 2'] }, 100, 200, { x: 0, y: 0, w: W, h: H });
    expect(card.rect.w).toBeGreaterThan(0);
    expect(scene.all.filter((o) => o.shown).length).toBeGreaterThan(2);
    expect(scene.all.filter((o) => o.interactive)).toEqual([]);
  });
});
