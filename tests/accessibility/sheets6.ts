/** The ship battle's controls (M4k): the whole panel with its longest words, a refusal, and the results card. */
import { vi } from 'vitest';
import { t } from '../../src/i18n';
import { Hud, type HudModel } from '../../src/game/shipbattle/hud';
import { battleLayout } from '../../src/game/shipbattle/layout';
import { textScale } from '../../src/game/ui/theme';
import { H, W, type Build } from './sheets';
import type { FakeScene } from './fakePhaser';

// the icons are pixel art, painted on a canvas this test has not got
vi.mock('../../src/game/shipbattle/battleArt', () => ({ ensureBattleTexture: () => false }));

const IDS = ['gun_port', 'gun_star', 'missiles', 'dawnbreaker', 'wing'] as const;
const SYSTEMS = ['flak', 'guns', 'engines', 'dawnbreaker'] as const;

function model(): HudModel {
  const bar = (name: string) => ({ name, value: '30 / 30', share: 0.5, note: 'Flak 1/2 · 33%' });
  return {
    ember: bar(t('shipbattle.ui.ember')),
    enemy: bar(t('shipbattle.enemy.aegis_harrier')),
    drive: bar(t('shipbattle.ui.drive')),
    paused: true,
    speed: 1,
    auto: false,
    weapons: IDS.map((id, i) => ({
      id,
      number: i + 1,
      name: id === 'wing' ? t('shipbattle.ui.wing', { craft: 16 }) : t(`shipbattle.weapon.${id}`),
      short: id === 'wing' ? '16' : t(`shipbattle.ui.short.${id}`, { ammo: 8 }),
      icon: 'guns',
      charge: 0.5,
      state: t('shipbattle.ui.weapon.no_power'),
      tone: 'bad',
      selected: i === 0,
    })),
    power: SYSTEMS.map((id) => ({
      id,
      name: t(`shipbattle.system.${id}`),
      icon: id,
      pips: 1,
      max: 3,
    })),
    powerFree: 2,
    powerTakers: ['guns', 'engines'],
    enemyWeapons: [],
    prompt: t('shipbattle.ui.prompt.aim', { weapon: t('shipbattle.weapon.gun_star') }),
    actions: [
      { key: 'hold', labelKey: 'shipbattle.ui.hold' },
      { key: 'cancel', labelKey: 'shipbattle.ui.cancel' },
    ],
  };
}

function hud(scene: FakeScene): Hud {
  const made = new Hud(
    scene as unknown as Phaser.Scene,
    battleLayout(W, H, textScale()),
    { press: () => {}, weapon: () => {}, pips: () => {}, system: () => {} },
    IDS.map((id) => ({ id })),
    SYSTEMS,
  );
  made.update(model());
  return made;
}

export const SHIPBATTLE_SHEETS: Record<string, Build> = {
  'shipbattle/hud.ts#controls': (scene) => {
    hud(scene);
    return { shows: ['Ember', 'Jump drive', 'Cancel', 'No Power'] };
  },
};
