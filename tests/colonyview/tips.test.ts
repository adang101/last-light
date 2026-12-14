import { describe, expect, it } from 'vitest';
import {
  TAP_ROOM_DELAY_MS,
  TIPS,
  TIPS_OFF_KEY,
  TIPS_SEEN_KEY,
  TIP_GAP_MS,
  TIP_LIFETIME_MS,
  TipEngine,
  openWorkstations,
  rationsNetPerHour,
} from '../../src/game/colony/tips';
import type { TipContext, TipId } from '../../src/game/colony/tips';
import { cloneState, createColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import en from '../../src/i18n/locales/en.json';

function memory() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const calm: TipContext = { busy: false, elapsedMs: 0, hasSelected: true, builtSomething: false };
const ctx = (over: Partial<TipContext> = {}): TipContext => ({ ...calm, elapsedMs: 5000, ...over });
const due = (s: ColonyState, c: TipContext): TipId[] =>
  TIPS.filter((t) => t.when(s, c)).map((t) => t.id);

/** A colony with every need met: beds, power, food, no idle hands, empty trays. */
function healthy(): ColonyState {
  const s = cloneState(createColony(7, 0));
  s.resources.rations = 100_000;
  for (const c of s.colonists) c.morale = 80;
  for (const r of s.rooms) r.tray = 0;
  return s;
}

describe('tip triggers', () => {
  it('every tip has its text key in the locale', () => {
    for (const t of TIPS) {
      const text = (en as Record<string, string>)[t.key];
      expect(text, t.key).toBeTruthy();
      expect(text!.length, t.key).toBeLessThanOrEqual(120);
    }
    expect((en as Record<string, string>)['colony.tip.got_it']).toBeTruthy();
    expect((en as Record<string, string>)['colony.tip.skip']).toBeTruthy();
  });

  it('welcome waits for the view to settle', () => {
    const s = healthy();
    expect(due(s, ctx({ elapsedMs: 100 }))).not.toContain('welcome');
    expect(due(s, ctx())).toContain('welcome');
  });

  it('tap_room comes late and only before the player has opened a room', () => {
    const s = healthy();
    expect(due(s, ctx({ hasSelected: false }))).not.toContain('tap_room');
    expect(due(s, ctx({ hasSelected: false, elapsedMs: TAP_ROOM_DELAY_MS }))).toContain('tap_room');
    expect(due(s, ctx({ hasSelected: true, elapsedMs: TAP_ROOM_DELAY_MS }))).not.toContain(
      'tap_room',
    );
  });

  it('the new colony is short of beds, not of power or food', () => {
    const s = createColony(7, 0);
    expect(s.colonists.length).toBeGreaterThan(16);
    const ids = due(s, ctx());
    expect(ids).toContain('beds');
    expect(ids).not.toContain('power_short');
    expect(ids).not.toContain('rations');
    expect(ids).not.toContain('strike');
  });

  it('beds clear once there are enough', () => {
    const s = healthy();
    s.colonists.length = 16;
    expect(due(s, ctx())).not.toContain('beds');
  });

  it('trays: a half-full tray triggers it', () => {
    const s = healthy();
    expect(due(s, ctx())).not.toContain('trays');
    const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
    hydro.tray = 1e6;
    expect(due(s, ctx())).toContain('trays');
  });

  it('rations: hungry, or less than a day of stock at a falling rate', () => {
    const s = healthy();
    expect(due(s, ctx())).not.toContain('rations');
    s.hungry = true;
    expect(due(s, ctx())).toContain('rations');
    s.hungry = false;
    const net = rationsNetPerHour(s);
    if (net < 0) {
      s.resources.rations = -net * 10;
      expect(due(s, ctx())).toContain('rations');
    }
    s.resources.rations = 0;
    s.colonists.length = 1;
    s.rooms = s.rooms.filter((r) => r.type !== 'hydroponics');
    expect(due(s, ctx())).toContain('rations');
  });

  it('power: short when demand beats supply, close when nearly used', () => {
    const s = healthy();
    const reactor = s.rooms.find((r) => r.type === 'reactor')!;
    s.rooms = s.rooms.filter((r) => r !== reactor);
    expect(due(s, ctx())).toContain('power_short');
    expect(due(s, ctx())).not.toContain('power_close');
  });

  it('strike: any colonist below the strike line', () => {
    const s = healthy();
    expect(due(s, ctx())).not.toContain('strike');
    s.colonists[0]!.morale = 3;
    expect(due(s, ctx())).toContain('strike');
  });

  it('idle: colonists without a job while a workstation is free', () => {
    const s = healthy();
    for (const c of s.colonists) {
      c.roomId = null;
      c.building = false;
    }
    expect(openWorkstations(s)).toBeGreaterThan(0);
    expect(due(s, ctx())).toContain('idle');
  });

  it('build_done follows a finished room', () => {
    const s = healthy();
    expect(due(s, ctx())).not.toContain('build_done');
    expect(due(s, ctx({ builtSomething: true }))).toContain('build_done');
  });

  it('ordering: urgent needs come before the welcome follow-ups', () => {
    const ids = TIPS.map((t) => t.id);
    expect(ids[0]).toBe('welcome');
    expect(ids.indexOf('power_short')).toBeLessThan(ids.indexOf('beds'));
    expect(ids.indexOf('rations')).toBeLessThan(ids.indexOf('beds'));
    expect(ids.indexOf('beds')).toBeLessThan(ids.indexOf('trays'));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('tip engine', () => {
  it('shows one tip at a time, in order, each once', () => {
    const e = new TipEngine(memory());
    const s = createColony(7, 0);
    expect(e.update(s, ctx(), 5000)?.id).toBe('welcome');
    // still the same one while it is up
    expect(e.update(s, ctx(), 6000)?.id).toBe('welcome');
    e.dismiss(7000);
    // the gap holds the next one back
    expect(e.update(s, ctx(), 7000 + TIP_GAP_MS - 1)).toBeNull();
    expect(e.update(s, ctx(), 7000 + TIP_GAP_MS)?.id).toBe('beds');
    e.dismiss(40_000);
    // nothing else is due for the new colony, and welcome never repeats
    expect(e.update(s, ctx(), 40_000 + TIP_GAP_MS)?.id).not.toBe('welcome');
    const seen = new Set<string>(['welcome', 'beds']);
    let t = 40_000 + TIP_GAP_MS;
    for (let i = 0; i < 20; i++) {
      const a = e.active;
      if (a) {
        expect(seen.has(a.id) && a.id !== e.active?.id).toBe(false);
        seen.add(a.id);
        e.dismiss(t);
      }
      t += TIP_GAP_MS;
      e.update(s, ctx({ hasSelected: false, elapsedMs: 1e6 }), t);
    }
    expect(seen.size).toBeGreaterThan(2);
  });

  it('is silent while a sheet is open, and starts once it closes', () => {
    const e = new TipEngine(memory());
    const s = createColony(7, 0);
    expect(e.update(s, ctx({ busy: true }), 10_000)).toBeNull();
    expect(e.hasSeen('welcome')).toBe(false);
    expect(e.update(s, ctx(), 10_500)?.id).toBe('welcome');
  });

  it('remembers what it showed on the device', () => {
    const store = memory();
    const s = createColony(7, 0);
    const a = new TipEngine(store);
    a.update(s, ctx(), 5000);
    expect(JSON.parse(store.m.get(TIPS_SEEN_KEY)!)).toEqual(['welcome']);
    const b = new TipEngine(store);
    expect(b.hasSeen('welcome')).toBe(true);
    expect(b.update(s, ctx(), 5000)?.id).not.toBe('welcome');
  });

  it('an unread tip retires on its own and the gap starts then', () => {
    const e = new TipEngine(memory());
    const s = createColony(7, 0);
    e.update(s, ctx(), 5000);
    expect(e.update(s, ctx(), 5000 + TIP_LIFETIME_MS + 1)).toBeNull();
    expect(e.active).toBeNull();
  });

  it('skip turns every tip off and keeps them off', () => {
    const store = memory();
    const e = new TipEngine(store);
    const s = createColony(7, 0);
    e.update(s, ctx(), 5000);
    e.skipAll();
    expect(e.active).toBeNull();
    expect(e.update(s, ctx(), 1e9)).toBeNull();
    expect(store.m.get(TIPS_OFF_KEY)).toBe('1');
    expect(new TipEngine(store).update(s, ctx(), 1e9)).toBeNull();
  });

  it('reset brings the tips back, force shows a chosen one', () => {
    const store = memory();
    const e = new TipEngine(store);
    const s = createColony(7, 0);
    e.update(s, ctx(), 5000);
    e.skipAll();
    e.reset();
    expect(store.m.size).toBe(0);
    expect(e.update(s, ctx(), 5000)?.id).toBe('welcome');
    expect(e.force('strike', 6000)?.id).toBe('strike');
    expect(e.active?.id).toBe('strike');
  });

  it('survives broken storage', () => {
    const bad = {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {},
    };
    const e = new TipEngine(bad);
    expect(e.update(createColony(7, 0), ctx(), 5000)?.id).toBe('welcome');
  });
});
