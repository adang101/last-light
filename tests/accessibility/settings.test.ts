import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function fakeStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}
const load = () => import('../../src/game/settings');

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('settings store (M4h)', () => {
  it('keeps reading the keys older builds wrote', async () => {
    vi.stubGlobal(
      'localStorage',
      fakeStorage({
        'lastlight.reduceMotion': '1',
        'lastlight.battleSpeed': 'skip',
        'lastlight.signalOverlay': '0',
      }),
    );
    const s = (await load()).readSettings();
    expect(s).toMatchObject({ reducedMotion: true, battleSpeed: 'skip', signalOverlay: false });
    expect(s).toMatchObject({ textSize: 1, palette: 'off', relaxedTimers: 'standard' });
  });

  it('follows the system for reduced motion until the player chooses', async () => {
    vi.stubGlobal('localStorage', fakeStorage());
    let system = true;
    vi.stubGlobal('matchMedia', () => ({ matches: system }));
    const m = await load();
    expect(m.getReduceMotion()).toBe(true);
    system = false;
    expect(m.getReduceMotion()).toBe(false);
    m.setReduceMotion(true);
    expect(m.getReduceMotion()).toBe(true);
  });

  it('writes, signals, and reads back every setting', async () => {
    const store = fakeStorage();
    vi.stubGlobal('localStorage', store);
    const m = await load();
    const heard: string[] = [];
    const off = m.onSettingsChange((k) => heard.push(k));
    expect(m.chosenRelaxedTimers()).toBeNull();
    m.writeSetting('textSize', 1.5);
    m.writeSetting('legibleFont', true);
    m.writeSetting('palette', 'tritanopia');
    m.writeSetting('highContrast', true);
    m.writeSetting('relaxedTimers', 'off');
    expect(m.readSettings()).toMatchObject({
      textSize: 1.5,
      legibleFont: true,
      palette: 'tritanopia',
      highContrast: true,
      relaxedTimers: 'off',
    });
    expect(m.chosenRelaxedTimers()).toBe('off');
    expect(heard).toEqual(['textSize', 'legibleFont', 'palette', 'highContrast', 'relaxedTimers']);
    off();
    m.writeSetting('highContrast', false);
    expect(heard).toHaveLength(5);
  });

  it('holds a choice for the session when storage is missing or refuses', async () => {
    vi.stubGlobal('localStorage', undefined);
    const m = await load();
    expect(m.readSettings().battleSpeed).toBe('x1');
    m.setBattleSpeed('x2');
    expect(m.getBattleSpeed()).toBe('x2');
  });
});
