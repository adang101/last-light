import { describe, expect, it } from 'vitest';
import { createColony } from '../../src/shared/colony';
import { hangarBays } from '../../src/shared/hangar/rules';
import { shipBattleSetup } from '../../src/shared/shipbattle';
import { bayFx, groundRoomFx } from '../../src/game/ground/roomFx';
import { flyers, isOut } from '../../src/game/shipbattle/bays';
import { devColony } from '../../src/game/shipbattle/devShips';

describe('what stands in the Hangars in a ship battle', () => {
  it('is what the colony shows in them', () => {
    const colony = devColony('hangar');
    const [bay] = hangarBays(colony);
    const room = shipBattleSetup(colony, 'aegis_harrier').rooms.find((r) => r.id === bay!.roomId);
    const drawn = bayFx(bay!, room!.tier);
    expect(drawn).toEqual(groundRoomFx(colony, colony.minute));
    expect(drawn.map((f) => (f.kind === 'craft' ? f.id : f.kind))).toEqual([
      'fitting',
      'number',
      'k1',
      'c1',
    ]);
  });

  it('is nothing before the Fall: she has no Hangar rooms', () => {
    expect(hangarBays(createColony(1, 0))).toEqual([]);
    expect(flyers([], 16)).toEqual([]);
  });

  it('is without the Kindlings that have flown, and only those ready fly', () => {
    const colony = devColony('hangar');
    const second = colony.hangar.kindlings.find((k) => k.no === 2)!;
    second.status = 'repair';
    expect(flyers(hangarBays(colony), 2)).toEqual([1]);
    second.status = 'ready';
    const bays = hangarBays(colony);
    expect(flyers(bays, 2)).toEqual([1, 2]);
    expect(flyers(bays, 1)).toEqual([1]);
    expect(flyers(bays, 0)).toEqual([]);
    colony.hangar.kindlings.find((k) => k.no === 1)!.status = 'repair';
    // K-02 flies alone: K-01 stays in her cradle
    const out = flyers(hangarBays(colony), 2);
    expect(out).toEqual([2]);
    expect(['k1', 'k2', 'c1', 'c2'].filter((id) => isOut(id, out))).toEqual(['k2']);
  });
});
