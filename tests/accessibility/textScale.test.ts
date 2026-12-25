import { describe, expect, it, vi } from 'vitest';
import { writeSetting } from '../../src/game/settings';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { audit } from './audit';
import { fakeScene } from './fakePhaser';
import { H, SHEETS, W } from './sheets';
import { BATTLE_SHEETS } from './sheets2';
import { STORY_SHEETS } from './sheets3';

vi.mock('phaser', () => import('./fakePhaser'));

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});
vi.stubGlobal('location', { search: '' });
// painting canvases are accepted and left blank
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
// the title's painted backdrop is not drawn here
vi.mock('../../src/game/ui/backdrop', () => ({
  backdropDpr: () => 1,
  setBackdropCanvas: () => {},
  clearBackdrop: () => {},
}));

const FONTS = ['standard', 'legible'] as const;

describe('text at 150% on a 360 by 640 screen', () => {
  for (const [sheet, build] of Object.entries({ ...SHEETS, ...BATTLE_SHEETS, ...STORY_SHEETS })) {
    it.each(FONTS)(`${sheet} fits with the %s font`, (font) => {
      writeSetting('textSize', 1.5);
      useLegibleFonts(font === 'legible');
      const scene = fakeScene(W, H);
      const built = build(scene);
      expect(audit(scene, W, H)).toEqual([]);
      built?.then?.();
      expect(audit(scene, W, H)).toEqual([]);
    });
  }
});
