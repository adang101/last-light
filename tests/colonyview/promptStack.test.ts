/** A strike warning and the prompt for placing or moving share the top of a phone's screen. */
import { describe, expect, it, vi } from 'vitest';
import { StrikeUi } from '../../src/game/aegis/StrikeUi';
import { ModeBanner } from '../../src/game/colony/ColonyControls';
import { ColonyScene } from '../../src/game/colony/ColonyScene';
import { writeSetting } from '../../src/game/settings';
import { fakeScene } from '../accessibility/fakePhaser';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

const line = {
  attackId: 'a1',
  status: 'warning',
  hex: '1,1',
  text: 'Aegis strike inbound at Relay, 2 hexes NE of Landfall Base. Lands in 45 min.',
  chip: 'Strike at Relay in 45 min',
  detail: 'Garrison 40 vs force 103. Station soldiers there to defend by hand.',
  tone: 'bad',
  actions: [
    { id: 'auto', labelKey: 'ui.colony.close', enabled: true },
    { id: 'leave', labelKey: 'ui.colony.close', enabled: true },
  ],
};

const none = { x: 0, y: 0, w: 0, h: 0 };
const still = {
  setVisible: () => {},
  setPosition: () => {},
  width: 60,
  height: 44,
  visible: false,
};

/** The scene's own placing of what stands at the top, over just what it reads. */
function place(
  w: number,
  h: number,
  sheetWide: boolean,
  mode: 'browse' | 'place' | 'move',
  warnings = 1,
) {
  const scene = fakeScene(w, h);
  const strikeUi = new StrikeUi(scene as unknown as Phaser.Scene, {} as never);
  strikeUi.setLines(
    Array.from({ length: warnings }, (_, i) => ({ ...line, attackId: `a${i}` })) as never,
  );
  const banner = new ModeBanner(scene as unknown as Phaser.Scene, () => {});
  const viewport = { x: 0, y: 190, w, h: h - 250 };
  if (mode !== 'browse') banner.show('ui.colony.mode.place', { room: 'Hangar' }, viewport);
  const fake = {
    scale: (scene as unknown as { scale: unknown }).scale,
    missionUi: { extraTop: 0, bannerRect: none, place: () => {} },
    strikeUi,
    banner,
    viewport,
    tab: 'colony',
    mode: { kind: mode },
    panelMode: () => (sheetWide ? 'side' : 'sheet'),
    anySheetOpen: () => false,
    shortTab: () => false,
    sheetSpace: () => ({ sheet: null }),
    story: { cardOpen: false },
    convoyStrip: { place: () => {}, rect: none },
    state: { minute: 0 },
    zoomBtn: still,
    keysBtn: still,
    cluster: { rect: none },
    callsUi: { placeChip: () => {} },
    crowded: () => true,
  };
  // the convoy's strip and the calls read the colony: a state with nothing of either
  Object.assign(fake.state, { campaign: { mode: 'sandbox' } });
  (
    ColonyScene.prototype as unknown as { placeMissionStrip(this: unknown): void }
  ).placeMissionStrip.call(fake);
  return { strike: strikeUi.rect, prompt: banner.rect, viewport };
}

describe('a strike warning while a room is being placed or moved', () => {
  it('stands over the prompt on a phone, at normal and large text', () => {
    for (const size of [1, 1.5] as const) {
      writeSetting('textSize', size);
      for (const [w, h] of [
        [360, 640],
        [390, 844],
      ] as const)
        for (const mode of ['place', 'move'] as const) {
          const { strike, prompt, viewport } = place(w, h, false, mode);
          expect(strike.h, 'the warning is not lost').toBeGreaterThan(0);
          expect(prompt.y, `${w} ${size} ${mode}`).toBeGreaterThanOrEqual(strike.y + strike.h);
          expect(prompt.y + prompt.h).toBeLessThan(viewport.y + viewport.h);
          // one line, not the card with its answers: the ship stays in reach under them
          expect(strike.h).toBeLessThan(place(w, h, false, 'browse').strike.h);
        }
    }
    writeSetting('textSize', 1);
  });

  it('stands over the prompt on a desktop too, whole where there is room', () => {
    for (const size of [1, 1.5] as const) {
      writeSetting('textSize', size);
      for (const [w, h] of [
        [1024, 768],
        [1280, 800],
        [1440, 900],
      ] as const)
        for (const warnings of [1, 2]) {
          const { strike, prompt, viewport } = place(w, h, true, 'place', warnings);
          const where = `${w} ${size} ${warnings}`;
          expect(strike.h, where).toBeGreaterThan(0);
          expect(prompt.y, where).toBeGreaterThanOrEqual(strike.y + strike.h);
          // the ship keeps the lower half of the view
          expect(prompt.y + prompt.h, where).toBeLessThan(viewport.y + viewport.h * 0.6);
        }
    }
    writeSetting('textSize', 1);
    // one card at normal size is kept with its answers
    expect(place(1440, 900, true, 'place').strike.h).toBe(
      place(1440, 900, true, 'browse').strike.h,
    );
  });
});
