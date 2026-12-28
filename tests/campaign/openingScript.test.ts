import { describe, expect, it, vi } from 'vitest';
import en from '../../src/i18n/locales/en.json';
import { BREAK_BEATS, DRIVE_LINES, Director } from '../../src/game/opening/director';
import { OpeningUi } from '../../src/game/opening/OpeningUi';
import { Teach } from '../../src/game/shipbattle/teach';
import { openingBattleSetup, openingSeed } from '../../src/shared/campaign';
import { createColony } from '../../src/shared/colony/state';
import {
  captainTurn,
  createShipBattle,
  shipBattleView,
  stepShipBattle,
  CAPTAIN_EVERY,
} from '../../src/shared/shipbattle';
import { playPrologue } from './prologuePlayer';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

const words = en as Record<string, string>;
type Beat = { kind: string; line?: { textKey: string }; page?: string };

/** The beats a step queues, as the screen would play them. */
function beats(key: string, from = ''): string[] {
  const state = createColony(7, 0);
  const scene = { add: { graphics: () => ({ setDepth: () => ({}) }) } };
  const ui = new OpeningUi(
    scene as never,
    { state, slot: 0, flown: () => false } as never,
  ) as unknown as {
    enter(key: string, from: string): void;
    queue: Beat[];
  };
  ui.enter(key, from);
  return ui.queue.map((b) => b.line?.textKey ?? (b.page ? `card:${b.page}` : b.kind));
}

describe('the script of the opening', () => {
  it("plays the three lines about the order's second part, in order, before anything else", () => {
    expect(beats('escape').slice(0, 4)).toEqual([
      'ui.opening.order.0',
      'ui.opening.order.1',
      'ui.opening.order.2',
      'card:clamp',
    ]);
    expect(words['ui.opening.order.1']).toBe('The order has a second part, Commander.');
  });

  it('tells the news in order, then the Pale', () => {
    expect(beats('slip:3', 'slip:2').slice(1)).toEqual([
      'ui.opening.news.call',
      'ui.opening.news.0',
      'ui.opening.news.1',
      'ui.opening.news.2',
      'ui.opening.news.3',
      'card:pale',
    ]);
  });

  it('has words for every page, line and beat, in American spelling', () => {
    for (const s of [...DRIVE_LINES.map((d) => d[1]), ...BREAK_BEATS]) {
      expect(words[s.textKey], s.textKey).toBeTruthy();
    }
    for (const [k, v] of Object.entries(words)) {
      if (k.startsWith('ui.opening.')) {
        expect(v, k).not.toMatch(/kilometres|metres|harbour|towards|\bgrey\b|colour|armour/i);
      }
    }
  });

  it('says every beat of the wing once, in order, however the fight over Eden goes', () => {
    const s = playPrologue(createColony(7, 0), 0, {
      until: (x) => x.campaign.opening?.step === 'eden',
    }).state;
    const battle = createShipBattle(openingBattleSetup(s, 'eden'), openingSeed(s, 'eden'));
    const teach = new Teach();
    const heard: string[] = [];
    const director = new Director(
      'eden',
      {
        teach,
        touch: false,
        roomName: (id) => id,
        personName: (id) => id,
        slow: () => {},
      },
      shipBattleView(battle),
    );
    let last: unknown = null;
    const listen = () => {
      if (teach.line && teach.line !== last) heard.push(teach.line.textKey);
      last = teach.line;
    };
    while (battle.result === null) {
      if (battle.tick % CAPTAIN_EVERY === 0) captainTurn(battle);
      stepShipBattle(battle);
      director.events(battle.events, shipBattleView(battle));
      director.update(100);
      listen();
      teach.update(100);
    }
    // what the fight did not get to is said once back aboard
    const all = [...heard, ...director.unsaid().map((l) => l.textKey)];
    expect(all.filter((k) => k.startsWith('ui.opening.eden.break.'))).toEqual(
      BREAK_BEATS.map((b) => b.textKey),
    );
    expect(battle.result).toBe('ambush');
    expect(battle.wing).toBe(2);
  }, 60_000);
});
