/** The store's screens (M4i): nothing with the switch off, a button for each timer, and the price that is charged. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { ActionCluster } from '../../src/game/colony/ColonyControls';
import { DetailPanel, TAB_H, TopBar } from '../../src/game/colony/ColonyHud';
import { collect } from '../../src/game/access/model';
import { writeSetting } from '../../src/game/settings';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { audit } from '../accessibility/audit';
import { sheetFracFor } from '../../src/game/squads/MissionUi';
import { topBarModel } from '../../src/game/colony/colonyText';
import { setStoreClient } from '../../src/game/store/client';
import { devStoreMode } from '../../src/game/store/devStore';
import { fakeStore } from '../../src/game/store/fakeStore';
import {
  sheetTimers,
  speedSheet,
  storeSheet,
  storeShown,
  timerName,
  type SheetSubject,
} from '../../src/game/store/model';
import { StoreUi, type StoreHost } from '../../src/game/store/StoreUi';
import { t, tables } from '../../src/i18n';
import { applyAction } from '../../src/shared/colony/actions';
import type { ColonyState } from '../../src/shared/colony/types';
import { setStore, speedTimers } from '../../src/shared/store';
import { fakeScene, Text } from '../accessibility/fakePhaser';
import { everyTimer } from './helpers';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

/** Every kind of timer, in a colony past its first session (a new, unstarted one has no store). */
const busy = (): ColonyState => {
  const s = everyTimer(3);
  s.campaign.mode = 'sandbox';
  // the units under repair belong to a Hangar, whose sheet carries their timers
  s.rooms.push({ ...s.rooms[0]!, id: 'hangar', type: 'hangar', construction: undefined as never });
  return s;
};

const off = (): ColonyState => {
  const s = busy();
  setStore(s, undefined, s.minute);
  return s;
};

/** Every sheet of the game that could be about a timer. */
const subjects = (s: ColonyState): SheetSubject[] => [
  ...s.rooms.map((r) => ({ kind: 'room' as const, roomId: r.id })),
  ...s.colonists.map((c) => ({ kind: 'colonist' as const, colonistId: c.id })),
  { kind: 'hullBay', bay: 'cryo_bay' },
  { kind: 'hullBay', bay: 'shuttle_bay' },
  { kind: 'shuttleBay' },
  { kind: 'dig' },
  ...s.eden.settlements.map((x) => ({ kind: 'settlement' as const, settlementId: x.id })),
  ...s.research.active.map((x) => ({ kind: 'research' as const, nodeId: x.id })),
  ...s.missions.map((x) => ({ kind: 'mission' as const, missionId: x.id })),
];

function ui(state: ColonyState) {
  const scene = fakeScene(390, 844);
  const opened: unknown[] = [];
  const host: StoreHost = {
    scene: scene as unknown as Phaser.Scene,
    slot: 0,
    state: () => state,
    nowMinute: () => state.minute,
    openInfo: (after) => opened.push(after),
    refreshSheet: () => {},
    dispatch: () => null,
    sync: async () => {},
    say: () => {},
  };
  return { store: new StoreUi(host), opened, scene };
}

describe('the store switched off', () => {
  it('has no sheet and no button on any sheet', () => {
    const s = off();
    const { store, opened } = ui(s);
    expect(storeShown(s)).toBe(false);
    expect(storeSheet(s, s.minute, null, { kind: 'idle' })).toBeNull();
    for (const timer of speedTimers(s)) {
      expect(speedSheet(s, s.minute, timer.key, null, { kind: 'idle' })).toBeNull();
    }
    for (const subject of subjects(s)) expect(store.buttons(subject)).toEqual([]);
    store.openStore();
    store.openSpeed('dig');
    expect(opened).toEqual([]);
  });

  it('adds no control, wording or picture to the top bar or the action buttons', () => {
    const s = off();
    const scene = fakeScene(390, 844);
    const bar = new TopBar(scene as unknown as Phaser.Scene, () => {});
    bar.update(topBarModel(s));
    bar.layout(390, 844);
    const before = scene.all.length;
    bar.setStore(false, () => {});
    expect(scene.all.length).toBe(before);
    const cluster = new ActionCluster(scene as unknown as Phaser.Scene, {
      onBuild: () => {},
      onCollectAll: () => {},
      onDig: () => {},
      onSection: () => {},
    });
    cluster.update(s, false);
    expect(cluster.isEnabled('dig')).toBe(false);
    const words = scene.all.filter((o) => o instanceof Text).map((o) => (o as Text).text);
    expect(words.join(' ')).not.toMatch(/store|speed up|buy|watch an ad/i);
    const keys = (scene as unknown as { textures?: { getTextureKeys?(): string[] } }).textures;
    expect((keys?.getTextureKeys?.() ?? []).filter((k) => k.startsWith('store.'))).toEqual([]);
  });

  it('turns the Cryo-stock chip into the door only while it is on', () => {
    const s = busy();
    const scene = fakeScene(390, 844);
    const bar = new TopBar(scene as unknown as Phaser.Scene, () => {});
    bar.update(topBarModel(s));
    bar.layout(390, 844);
    const before = scene.all.length;
    bar.setStore(true, () => {});
    expect(scene.all.length).toBe(before + 1);
    const hit = scene.all[before] as unknown as { visible: boolean };
    expect(hit.visible).toBe(true);
    bar.setStore(false, () => {});
    expect(hit.visible).toBe(false);
  });
});

describe('where the store is never shown', () => {
  it('stays away in the prologue, the first session, a battle, an incident and a story choice', () => {
    const base = busy();
    expect(storeShown(base)).toBe(true);
    const cases: [string, (s: ColonyState) => void][] = [
      ['prologue', (s) => (s.campaign.opening = { step: 'slip', stage: 0, t: 0 })],
      [
        'first session',
        (s) => {
          s.campaign.mode = 'story';
          s.campaign.act = 1;
          s.campaign.chapter = 1;
          s.campaign.chapterStartedAt = s.minute - 10;
        },
      ],
      ['battle', (s) => (s.missions[0]!.status = 'in_battle')],
      ['incident', (s) => s.vault.incidents.push({ roomId: 'rr' } as never)],
      ['story', (s) => (s.campaign.events.pending = { id: 'cradle_fault', since: s.minute })],
    ];
    for (const [name, set] of cases) {
      const s = busy();
      set(s);
      expect(storeShown(s), name).toBe(false);
      expect(ui(s).store.buttons({ kind: 'dig' }), name).toEqual([]);
    }
  });
});

describe('speed-up buttons', () => {
  it('are there for exactly the timers the rules list', () => {
    const s = busy();
    const listed = speedTimers(s).map((x) => x.key);
    const { store } = ui(s);
    const offered = subjects(s).flatMap((x) =>
      store.buttons(x).map((b) => b.id.replace(/^speed:/, '')),
    );
    expect([...new Set(offered)].sort()).toEqual([...listed].sort());
    // and every kind of timer is among them
    expect(new Set(speedTimers(s).map((x) => x.kind)).size).toBe(12);
    for (const timer of speedTimers(s)) {
      expect(timerName(s, timer), timer.key).not.toMatch(/ui\.|\{|: $/);
    }
  });

  it('keeps a room’s sheet to that room’s timers', () => {
    const s = busy();
    expect(sheetTimers(s, { kind: 'room', roomId: 'rb' }).map((x) => x.key)).toEqual(['room:rb']);
    expect(sheetTimers(s, { kind: 'room', roomId: 'rr' })).toEqual([]);
  });

  it.each([400, 3])('charge exactly the cost shown, holding %d Cryo-stock', (held) => {
    for (const { key } of speedTimers(busy())) {
      const s = busy();
      s.resources.cryo = held;
      const sheet = speedSheet(s, s.minute, key, null, { kind: 'idle' })!;
      const confirm = sheet.actions.find((a) => a.id === 'confirm')!;
      const cost = sheet.rows.find((r) => r.text === t('ui.store.speed.cost'));
      if (!confirm.enabled || confirm.command.kind !== 'dispatch') continue;
      expect(cost?.value, key).toBe(t('ui.store.amount', { n: confirm.vars!.cost as number }));
      const after = applyAction(s, confirm.command.action, s.minute);
      expect(after.ok, key).toBe(true);
      expect(held - after.state.resources.cryo, key).toBe(confirm.vars!.cost);
    }
  });
});

describe('the smaller step of a speed-up', () => {
  const sheetOf = (held: number, key = 'room:rb') => {
    const s = busy();
    s.resources.cryo = held;
    return { s, sheet: speedSheet(s, s.minute, key, null, { kind: 'idle' })! };
  };

  it('spends one Cryo-stock, for what one buys, beside Confirm', () => {
    for (const { key } of speedTimers(busy())) {
      const { s, sheet } = sheetOf(400, key);
      const [confirm, step] = sheet.actions;
      expect(confirm!.id).toBe('confirm');
      if ((confirm!.vars!.cost as number) <= 1) {
        expect(
          sheet.actions.map((a) => a.id),
          key,
        ).not.toContain('step');
        continue;
      }
      expect(step, key).toMatchObject({ id: 'step', enabled: true });
      expect(step!.primary).toBeUndefined();
      if (step!.command.kind !== 'dispatch') throw new Error('not a dispatch');
      const at = speedTimers(s).findIndex((x) => x.key === key);
      const before = speedTimers(s)[at]!.left;
      const after = applyAction(s, step!.command.action, s.minute);
      expect(after.ok, key).toBe(true);
      expect(400 - after.state.resources.cryo, key).toBe(1);
      // (a unit's repair is named by when it is due, so its key moves)
      const left = speedTimers(after.state)[at]!.left;
      // what the button says, or a minute more where a fast builder's minutes round
      expect(Math.abs(before - left - (step!.vars!.minutes as number)), key).toBeLessThanOrEqual(1);
    }
  });

  it('is not offered where Confirm already spends one, or nothing can be spent', () => {
    for (const held of [1, 0]) {
      expect(sheetOf(held).sheet.actions.map((a) => a.id)).not.toContain('step');
    }
  });

  it('leaves the main button in view on a small phone in large text', () => {
    writeSetting('textSize', 1.5);
    useLegibleFonts(false);
    for (const { key } of speedTimers(busy())) {
      const { sheet } = sheetOf(400, key);
      const scene = fakeScene(360, 640);
      const panel = new DetailPanel(scene as unknown as Phaser.Scene, () => {});
      panel.setActions(
        sheet.actions.map((a) => ({ ...a, onClick: () => {} })),
        false,
      );
      panel.show(sheet.rows, {
        mode: 'sheet',
        screenW: 360,
        screenH: 640,
        top: 150,
        bottom: TAB_H,
        sheetFrac: sheetFracFor('store'), // as the game shows it
        ...(sheet.actionsFirst ? { actionsFirst: true } : {}),
      });
      const main = collect(scene.all.filter((o) => !o.parentContainer)).actions.find((a) =>
        a.label.startsWith('Confirm'),
      );
      expect(main?.rect(), key).not.toBeNull();
      expect(audit(scene, 360, 640), key).toEqual([]);
    }
    writeSetting('textSize', 1);
  });
});

describe('what cannot be done says why', () => {
  it('has a text for every refusal the store can give', () => {
    const sources = ['actions', 'server', 'views'].map((f) => `src/shared/store/${f}.ts`);
    sources.push('src/game/store/model.ts', 'src/game/store/StoreUi.ts');
    const keys = new Set(
      sources.flatMap((f) =>
        [
          ...readFileSync(f, 'utf8').matchAll(/'((?:colony\.error|ui\.store\.reason)\.[a-z_]+)'/g),
        ].map((m) => m[1]!),
      ),
    );
    expect(keys.size).toBeGreaterThan(12);
    for (const key of keys) expect(tables.en[key], key).toBeTruthy();
    for (const status of ['waiting', 'granted', 'pending']) {
      expect(tables.en[`ui.store.status.${status}`]).toBeTruthy();
    }
  });

  it('disables buying and ads with no provider, and says so', () => {
    const s = busy();
    setStore(s, { on: true }, s.minute);
    const sheet = storeSheet(s, s.minute, null, { kind: 'idle' })!;
    expect(sheet.rows.map((r) => r.text)).toContain(t('ui.store.packs_none'));
    expect(sheet.actions.map((a) => [a.id, a.enabled, a.reasonKey])).toEqual([
      ['ad', false, 'colony.error.store_no_provider'],
    ]);
  });
});

describe('the dev provider', () => {
  it('is only read in a dev build against the local backend', () => {
    expect(devStoreMode('?store=fake', true, true)).toBe('fake');
    expect(devStoreMode('?store=fake', false, true)).toBeNull();
    expect(devStoreMode('?store=fake', true, false)).toBeNull();
    expect(devStoreMode('', true, true)).toBeNull();
  });

  it('grants through the server’s handlers, once', async () => {
    const fake = fakeStore('fake', () => Date.UTC(2027, 0, 1), 0);
    expect(await fake.client!.buy(0, 'demo.1')).toEqual({ status: 'granted' });
    expect(fake.server().grants).toMatchObject([{ kind: 'cryo', cryo: 50 }]);
    fake.stored();
    expect(fake.server().grants).toEqual([]);
    expect(fake.server().marked).toHaveLength(1);
    expect((await fake.client!.buy(0, 'nothing')).status).toBe('pending');
  });

  it('shows what the server replied to a purchase', async () => {
    const s = busy();
    const { store, opened } = ui(s);
    setStoreClient({
      buy: async () => ({ status: 'failed', error: 'colony.error.store_unverified' }),
      watchAd: async () => ({ status: 'pending' }),
    });
    store.openStore();
    const after = opened[0] as { actions(): { id: string; onClick(): void }[] };
    after
      .actions()
      .find((a) => a.id === 'ad')!
      .onClick();
    expect(store.debug.status).toBe('waiting');
    await new Promise((r) => setTimeout(r, 0));
    expect(store.debug.status).toBe('pending');
    setStoreClient(null);
  });

  it('asks the provider once however often the sheet is opened while it waits', async () => {
    const s = busy();
    const { store, opened } = ui(s);
    let asked = 0;
    setStoreClient({
      buy: async () => ({ status: 'pending' }),
      watchAd: () => {
        asked++;
        return new Promise(() => {});
      },
    });
    const press = () =>
      (opened.at(-1) as { actions(): { id: string; enabled: boolean; onClick(): void }[] })
        .actions()
        .find((a) => a.id === 'ad')!;
    store.openStore();
    press().onClick();
    store.openStore();
    expect(store.debug.status).toBe('waiting');
    expect(press().enabled).toBe(false);
    press().onClick();
    expect(asked).toBe(1);
    setStoreClient(null);
  });
});

describe('the store’s manners', () => {
  it('has no prices, pressure or currency tricks in its words', () => {
    const words = Object.entries(tables.en)
      .filter(
        ([key]) => key.startsWith('ui.store.') || /^colony\.error\.(ad|speed|store)_/.test(key),
      )
      .map(([, text]) => text);
    expect(words.length).toBeGreaterThan(40);
    for (const text of words) {
      expect(text).not.toMatch(
        /[$€£¥!]|best|value|limited|hurry|last chance|ends in|discount|bonus|popular|deal|gems|coins/i,
      );
    }
  });
});
