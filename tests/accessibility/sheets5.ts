/** The Store sheet and a speed-up sheet (M4i), on the panel they are shown on. */
import { DetailPanel, TAB_H } from '../../src/game/colony/ColonyHud';
import { DEMO_PACKS } from '../../src/game/store/fakeStore';
import { speedSheet, storeSheet, type StoreSheet } from '../../src/game/store/model';
import { everyTimer } from '../store/helpers';
import { H, W, type Build } from './sheets';
import type { FakeScene } from './fakePhaser';

const busy = () => {
  const state = everyTimer(3);
  state.campaign.mode = 'sandbox';
  return state;
};

const client = {
  demoPacks: DEMO_PACKS,
  buy: async () => ({ status: 'granted' as const }),
  watchAd: async () => ({ status: 'granted' as const }),
};

function show(scene: FakeScene, sheet: StoreSheet): void {
  const panel = new DetailPanel(scene as unknown as Phaser.Scene, () => {});
  panel.setActions(
    sheet.actions.map((a) => ({ ...a, onClick: () => {} })),
    false,
  );
  panel.show(sheet.rows, {
    mode: 'sheet',
    screenW: W,
    screenH: H,
    top: 150,
    bottom: TAB_H,
    ...(sheet.actionsFirst ? { actionsFirst: true } : {}),
  });
}

export const STORE_SHEETS: Record<string, Build> = {
  'store/model.ts#store': (scene) => {
    const state = busy();
    show(scene, storeSheet(state, state.minute, client, { kind: 'granted' })!);
    return { shows: ['Store', 'Cryo-stock'] };
  },
  'store/model.ts#speed': (scene) => {
    const state = busy();
    show(scene, speedSheet(state, state.minute, 'room:rb', client, { kind: 'idle' })!);
    return { shows: ['Speed up', 'Time left', 'You have'] };
  },
};
