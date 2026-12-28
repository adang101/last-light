import { describe, expect, it } from 'vitest';
import {
  cradleLit,
  fleetAt,
  fleetLights,
  townsDark,
  tugFlash,
  tugPushes,
} from '../../src/game/opening/harbour';
import { EDEN_DIM, edenPlace } from '../../src/game/opening/edenBackdrop';
import { EDEN_TOP, edenReveal } from '../../src/game/pixel/shipbattle/worlds';
import { battleLayout } from '../../src/game/shipbattle/layout';
import { LAMP_ROW_MS, lampsLeft, openingSky } from '../../src/game/opening/skyState';
import { MIN_CHANGE_MS } from '../../src/game/motion';
import type { CampaignState } from '../../src/shared/colony';

type Op = NonNullable<CampaignState['opening']>;
const at = (step: Op['step'], stage = 0): Pick<CampaignState, 'mode' | 'opening'> => ({
  mode: 'story',
  opening: { step, stage } as Op,
});

describe('the sky of the opening', () => {
  it('is slip nine until the jump, then nothing, then Eden', () => {
    expect(openingSky({ mode: 'unstarted' } as CampaignState)?.place).toBe('slip');
    expect(openingSky(at('slip'))).toEqual({ place: 'slip', lamps: true, fall: false });
    expect(openingSky(at('slip', 2))).toEqual({ place: 'slip', lamps: false, fall: false });
    expect(openingSky(at('escape'))).toEqual({ place: 'slip', lamps: false, fall: true });
    expect(openingSky(at('eden'))?.place).toBe('dark');
    for (const s of ['hangar', 'lances', 'orbit'] as const) expect(openingSky(at(s))).toBeNull();
    expect(openingSky({ mode: 'story' } as CampaignState)).toBeNull();
  });

  it('keeps the lamps until the page that takes the power has been read, then puts them out from the far end', () => {
    expect(openingSky(at('slip', 1), true)?.lamps).toBe(true);
    expect(openingSky(at('slip', 1), false)?.lamps).toBe(false);
    expect(lampsLeft(9, -1, false)).toBe(9);
    expect(lampsLeft(9, 0, false)).toBe(8);
    expect(lampsLeft(9, LAMP_ROW_MS * 9, false)).toBe(0);
    expect(lampsLeft(9, 0, true)).toBe(0);
    expect(LAMP_ROW_MS).toBeGreaterThanOrEqual(MIN_CHANGE_MS);
  });
});

describe('the harbour behind the escape', () => {
  it('shows each event at its place on the way, from the drive alone', () => {
    expect([fleetAt(0.24), fleetAt(0.25), fleetAt(0.4)]).toEqual([-1, 0, -1]);
    expect([0.3, 0.4].map(fleetLights)).toEqual([0, 61]);
    expect([0.39, 0.41, 0.43].map(cradleLit)).toEqual([false, true, false]);
    expect([0.69, 0.7].map(tugPushes)).toEqual([true, false]);
    expect([0.84, 0.86, 0.95].map(townsDark)).toEqual([0, 1, 4]);
  });
  it('loses lights and never gains one back', () => {
    let was = 61;
    for (let p = 0.4; p <= 1; p += 0.01) {
      const n = fleetLights(p);
      expect(n).toBeLessThanOrEqual(was);
      was = n;
    }
    expect(was).toBeGreaterThan(0);
  });
  it('flashes the tug twice', () => {
    let changes = 0;
    let on = false;
    for (let p = 0.69; p < 0.8; p += 0.0005) {
      if (tugFlash(p) !== on) changes++;
      on = tugFlash(p);
    }
    expect(changes).toBe(4);
  });
});

describe('Eden behind the fight over her', () => {
  it('has her horizon in the open sky between the ships, reaches the foot of their view, and is dim', () => {
    for (const [w, h, text] of [
      [390, 844, 1],
      [360, 640, 1],
      [390, 844, 1.4],
      [1440, 900, 1],
      [1920, 1080, 1],
      [844, 390, 1],
    ] as const) {
      const lay = battleLayout(w, h, text);
      const at = edenPlace(w, h, text);
      const name = `${w}x${h}`;
      expect(Number.isInteger(at.s), name).toBe(true);
      expect(at.gw * at.s, name).toBeGreaterThanOrEqual(w);
      const horizon = at.y + at.gh * EDEN_TOP * at.s;
      expect(horizon, name).toBeGreaterThan(lay.enemy.y);
      expect(horizon, name).toBeLessThan(lay.view.y + lay.view.h * 0.6);
      const foot = lay.kind === 'landscape' ? h : lay.weapons.y;
      expect(at.y + at.gh * at.s, name).toBeGreaterThanOrEqual(foot - 1);
    }
    expect(EDEN_DIM).toBeLessThan(0.5);
  });
  it('is the world alone: nothing of the sky round it covers the stars', () => {
    const b = edenReveal({ w: 200, h: 120, bare: true });
    expect(b.get(2, 2)).toBe(0);
    expect(b.get(100, 5)).toBe(0);
    expect(b.get(100, 100)).not.toBe(0);
    expect(edenReveal({ w: 200, h: 120 }).get(2, 2)).not.toBe(0);
  });
});
