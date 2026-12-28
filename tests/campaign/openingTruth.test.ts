/** The opening says what is so: the hull over Eden, the room that was saved, the Marines who were hurt. */
import { describe, expect, it } from 'vitest';
import { topBarModel } from '../../src/game/colony/colonyText';
import { roomStatuses } from '../../src/game/colony/roomStatus';
import { powerStatus } from '../../src/shared/colony/power';
import { isWrecked } from '../../src/shared/vault/rooms';
import { hangarEnd } from '../../src/game/battle/hangarBattle';
import { openingBattleSetup, openingSeed } from '../../src/shared/campaign';
import { createColony } from '../../src/shared/colony/state';
import {
  CAPTAIN_EVERY,
  captainTurn,
  createShipBattle,
  stepShipBattle,
} from '../../src/shared/shipbattle';
import { t } from '../../src/i18n';
import type { BattleState } from '../../src/shared/battle';
import { playPrologue } from './prologuePlayer';

describe('over Eden', () => {
  it('starts with a patched hull, and still comes to the lances whatever is ordered', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = playPrologue(createColony(seed, 0), 0, {
        until: (x) => x.campaign.opening?.step === 'eden',
      }).state;
      const setup = openingBattleSetup(s, 'eden');
      expect(setup.hull).toBe(24);
      for (const auto of [true, false]) {
        const b = createShipBattle(setup, openingSeed(s, 'eden'));
        while (b.result === null) {
          if (auto && b.tick % CAPTAIN_EVERY === 0) captainTurn(b);
          stepShipBattle(b);
        }
        expect(b.result, `seed ${seed}`).toBe('ambush');
      }
    }
  }, 60_000);
});

describe("chapter 1's first card", () => {
  it('names the saved room, with its article where it takes one', () => {
    const line = (room: string) => t('campaign.prologue.done', { room });
    expect(line('reactor')).toMatch(/^The Reactor had been saved\. The other two rooms were /);
    expect(line('quarters')).toMatch(/^Quarters had been saved\./);
    expect(line('hydroponics')).toMatch(/^Hydroponics had been saved\./);
  });
});

describe("the hangar's last word", () => {
  const fight = (status: string, hp: number) =>
    ({
      outcome: 'victory',
      units: [{ team: 'player', status, hp, maxHp: 6 }],
    }) as unknown as BattleState;

  it('speaks of wounded only when somebody went down', () => {
    expect(hangarEnd(fight('active', 2))).toBe('won');
    expect(hangarEnd(fight('downed', 0))).toBe('wounded');
  });
});

describe('the Aegis chip', () => {
  it('is not on the bar until the opening reaches orbit', () => {
    let seen = 0;
    playPrologue(createColony(7, 0), 0, {
      until: (s) => {
        const op = s.campaign.opening;
        if (op && op.step !== 'orbit') {
          expect(topBarModel(s).alert, op.step).toBeNull();
          seen++;
        } else if (op) expect(topBarModel(s).alert).not.toBeNull();
        return false;
      },
    });
    expect(seen).toBeGreaterThan(4);
  });
});

describe('the lamps after the lances', () => {
  it('are green on no room that is burned out or has no power', () => {
    const s = playPrologue(createColony(7, 0), 0).state;
    const lights = roomStatuses(s);
    const shut = powerStatus(s).shutdown;
    let burned = 0;
    for (const r of s.rooms) {
      if (!isWrecked(r) && !shut.includes(r.id)) continue;
      burned++;
      expect(lights.get(r.id)?.light, r.type).toBe('red');
    }
    expect(burned).toBeGreaterThanOrEqual(2);
  });
});
