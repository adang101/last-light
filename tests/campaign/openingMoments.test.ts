/** What belongs to a moment: the slip's reactor, the radio's lines, the hangar's lesson and barks, the account. */
import { describe, expect, it, vi } from 'vitest';
import { OpeningUi } from '../../src/game/opening/OpeningUi';
import { Director } from '../../src/game/opening/director';
import { StoryUi } from '../../src/game/story/StoryUi';
import { Teach } from '../../src/game/shipbattle/teach';
import { topBarModel } from '../../src/game/colony/colonyText';
import { behindCover, hangarBark, hangarLesson } from '../../src/game/battle/hangarBattle';
import { createBattle, getVisibleEnemies } from '../../src/shared/battle';
import { computeShot } from '../../src/shared/battle/combat';
import { hangarSetup, openingBattleSetup, openingSeed } from '../../src/shared/campaign';
import { applyAction } from '../../src/shared/colony/actions';
import { listSlots, serializeColony } from '../../src/shared/colony';
import { createColony } from '../../src/shared/colony/state';
import { createShipBattle, shipBattleView } from '../../src/shared/shipbattle';
import type { BattleEvent, BattleState } from '../../src/shared/battle';
import { playPrologue, startedStory } from './prologuePlayer';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

const begun = () => {
  const r = applyAction(createColony(7, 0), { type: 'beginPrologue' }, 0);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};

describe('the slip', () => {
  it('has no Reactor until one is built, and calls the power the dock’s', () => {
    const s = begun();
    expect(s.rooms.some((r) => r.type === 'reactor')).toBe(false);
    expect(topBarModel(s).power).toMatchObject({ dock: true, short: false });
    const later = playPrologue(createColony(7, 0), 0, {
      until: (x) => x.campaign.opening?.stage === 1,
    }).state;
    expect(topBarModel(later).power).toMatchObject({ short: true });
    expect(topBarModel(later).power.dock).toBeUndefined();
  });
});

describe('the radio', () => {
  it('drops what was waiting when its moment has passed, but never the order’s three lines', () => {
    const scene = { add: { graphics: () => ({ setDepth: () => ({}) }) } };
    const ui = new OpeningUi(
      scene as never,
      {
        state: createColony(7, 0),
        slot: 0,
        flown: () => false,
      } as never,
    ) as unknown as {
      enter(key: string, from: string): void;
      drop(): void;
      queue: { kind: string; line?: { textKey: string } }[];
    };
    const lines = () => ui.queue.flatMap((b) => (b.line ? [b.line.textKey] : []));
    ui.enter('slip:2', 'slip:1');
    expect(lines().length).toBeGreaterThan(2);
    ui.drop();
    expect(lines()).toEqual([]);
    ui.enter('escape', 'slip:3');
    ui.drop();
    expect(lines()).toEqual(['ui.opening.order.0', 'ui.opening.order.1', 'ui.opening.order.2']);
  });

  it('never carries a line from one battle to the next', () => {
    const teach = new Teach();
    teach.say({ textKey: 'a' });
    teach.say({ textKey: 'b' });
    teach.clear();
    expect(teach.line).toBeNull();
    // what was waiting is gone too: after the next line, nothing of the old battle comes back
    teach.say({ textKey: 'c' });
    teach.update(60_000);
    expect(teach.line).toBeNull();
  });

  it('lets a remark go stale, and teaches no lesson while Auto flies', () => {
    const s = playPrologue(createColony(7, 0), 0, {
      until: (x) => x.campaign.opening?.step === 'escape',
    }).state;
    const view = shipBattleView(
      createShipBattle(openingBattleSetup(s, 'escape'), openingSeed(s, 'escape')),
    );
    const teach = new Teach();
    let auto = false;
    const director = new Director(
      'escape',
      {
        teach,
        touch: false,
        auto: () => auto,
        roomName: (id) => id,
        personName: (id) => id,
        slow: () => {},
      },
      view,
    );
    expect(teach.hint).not.toBeNull();
    auto = true;
    director.update(100);
    director.update(100);
    expect(teach.hint).toBeNull();
    teach.clear();
    director.update(60_000);
    teach.clear();
    director.update(100);
    expect(director.unsaid()).toEqual([]);
    expect(teach.line).toBeNull();
  });
});

describe('the hangar', () => {
  const start = (): BattleState =>
    createBattle(
      hangarSetup(
        playPrologue(createColony(7, 0), 0, {
          until: (x) => x.campaign.opening?.step === 'hangar',
        }).state,
      ),
    );

  it('says to go round the side only when an enemy in sight is behind cover', () => {
    const battle = start();
    expect(hangarLesson(battle)).toBe('start');
    const enemy = battle.units.find((u) => u.team === 'enemy')!;
    const marine = battle.units.find((u) => u.team === 'player')!;
    const seen = { covered: 0, open: 0 };
    // stand the first enemy on every tile the first Marine can see, one at a time
    for (let y = 0; y < battle.grid.height; y++) {
      for (let x = 0; x < battle.grid.width; x++) {
        const s = structuredClone(battle);
        s.units = [marine, { ...enemy, pos: { x, y } }].map((u) => structuredClone(u));
        s.actionLog = [{ turn: 1, action: { type: 'endTurn' } }] as never;
        if (getVisibleEnemies(s).length === 0) continue;
        const cover = computeShot(s, s.units[0]!, s.units[1]!).cover !== 'none';
        seen[cover ? 'covered' : 'open']++;
        expect(behindCover(s)).toBe(cover);
        expect(hangarLesson(s)).toBe(cover ? 'flank' : 'shoot');
      }
    }
    expect(seen.covered).toBeGreaterThan(0);
    expect(seen.open).toBeGreaterThan(0);
  });

  it('barks at a hit, a miss and a Marine going down', () => {
    const battle = start();
    const [me] = battle.units.filter((u) => u.team === 'player');
    const [it_] = battle.units.filter((u) => u.team === 'enemy');
    const shot = (result: 'hit' | 'miss') =>
      ({ type: 'shot', attackerId: me!.id, targetId: it_!.id, result, damage: 0 }) as BattleEvent;
    expect(hangarBark([shot('hit')], battle)).toBe('hit');
    expect(hangarBark([shot('miss')], battle)).toBe('miss');
    expect(hangarBark([shot('hit'), { type: 'unit_downed', unitId: me!.id }], battle)).toBe(
      'downed',
    );
    expect(hangarBark([], battle)).toBeNull();
  });
});

describe('the account', () => {
  it('knows from its saves that a colony is past the opening', () => {
    const row = (s: ReturnType<typeof createColony>) => ({
      state: serializeColony(s),
      minute: s.minute,
      seq: 0,
      version: 14,
    });
    const list = listSlots([row(createColony(1, 0)), row(startedStory(2, 0)), null], 0);
    expect(list.slots.map((x) => x?.flown ?? false)).toEqual([false, true, false]);
  });
});

describe('a page that ends in choices', () => {
  it('is left by one of them alone, not by Enter or Esc', () => {
    let left = 0;
    const ui = Object.create(StoryUi.prototype) as unknown as {
      card: unknown;
      turnCard(): void;
      escape(): boolean;
      page: number;
      pages: number;
    };
    Object.assign(ui, { card: { choices: [] }, page: 0, pages: 1, replayed: () => left++ });
    ui.turnCard();
    ui.escape();
    expect(left).toBe(0);
    expect(ui.card).not.toBeNull();
  });
});
