import { describe, expect, it, vi } from 'vitest';
import { writeSetting } from '../../src/game/settings';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { audit } from './audit';
import { fakeScene, type FakeScene } from './fakePhaser';

vi.mock('phaser', () => import('./fakePhaser'));

import { PickList } from '../../src/game/colony/PickList';

const W = 360;
const H = 640;
const FONTS = ['standard', 'legible'] as const;

const use = (font: (typeof FONTS)[number]): void => {
  writeSetting('textSize', 1.5);
  useLegibleFonts(font === 'legible');
};
const s = (scene: FakeScene) => scene as unknown as Phaser.Scene;
const long = 'A long line of plain words that has to wrap onto several lines on a small screen.';

const SHEETS: Record<string, (scene: FakeScene) => void> = {
  'colony/PickList.ts': (scene) => {
    const list = new PickList(s(scene));
    list.open(
      {
        title: 'Assign a worker to the Hydroponics Bay',
        rows: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
          id: `r${i}`,
          label: 'Specialist Okonkwo-Vance',
          detail: long,
          tag: 'Trait x2',
          onPick: () => {},
        })),
        tabs: ['a', 'b', 'c'].map((id) => ({ id, labelKey: 'ui.colony.close' })),
        action: { labelKey: 'ui.colony.close', onClick: () => {} },
      },
      { w: W, h: H, top: 150, bottom: 56, wide: false },
    );
    list.setNotice(long);
  },
};

describe('text at 150% on a 360 by 640 screen', () => {
  for (const [sheet, build] of Object.entries(SHEETS)) {
    it.each(FONTS)(`${sheet} fits with the %s font`, (font) => {
      use(font);
      const scene = fakeScene(W, H);
      build(scene);
      expect(audit(scene, W, H)).toEqual([]);
    });
  }
});
