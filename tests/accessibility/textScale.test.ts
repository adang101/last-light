import { describe, expect, it, vi } from 'vitest';
import { writeSetting } from '../../src/game/settings';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { audit } from './audit';
import { fakeScene } from './fakePhaser';
import { H, SHEETS, W } from './sheets';
import { BATTLE_SHEETS } from './sheets2';
import { STORY_SHEETS } from './sheets3';

vi.mock('phaser', () => import('./fakePhaser'));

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
