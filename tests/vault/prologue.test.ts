import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { markSeen } from '../../src/shared/aegis/online';
import type { ColonyState } from '../../src/shared/colony/types';
import { strikePrologue } from '../../src/shared/vault';
import { roomOf, runningColony } from '../colony/helpers';
import { createColony } from '../../src/shared/colony/state';
import { playPrologue } from '../campaign/prologuePlayer';

/** Three rooms struck at once: Hydroponics, the Reactor and Quarters (the Barracks arrives with the campaign). */
function struck(seed: number): { s: ColonyState; ids: string[] } {
  const s = markSeen(runningColony(seed, 0), 0);
  const ids = [roomOf(s, 'hydroponics').id, roomOf(s, 'reactor').id, roomOf(s, 'quarters').id];
  strikePrologue(s, ids, s.minute);
  return { s, ids };
}

describe('the prologue incident', () => {
  it('saves exactly the room the crew were dragged into, whichever it is', () => {
    for (const seed of [1, 2, 3]) {
      for (let pick = 0; pick < 3; pick++) {
        const { s, ids } = struck(seed);
        const idle = s.colonists
          .filter((c) => c.roomId === null)
          .slice(0, 4)
          .map((c) => c.id);
        const sent = applyAction(
          s,
          { type: 'sendCrew', roomId: ids[pick]!, colonistIds: idle },
          s.minute,
        );
        expect(sent.ok).toBe(true);
        const r = simulate(sent.state, s.minute + 20).state;
        ids.forEach((id, i) => {
          const room = r.rooms.find((x) => x.id === id)!;
          if (i === pick)
            expect(room.integrity ?? 100, `seed ${seed} pick ${pick}`).toBeGreaterThan(0);
          else expect(room.integrity, `seed ${seed} pick ${pick}`).toBe(0);
        });
        expect(r.vault.incidents.filter((i) => i.roomId === ids[pick])).toHaveLength(0);
      }
    }
  });

  it('cuts the crew off from the other rooms once one is chosen', () => {
    const { s, ids } = struck(1);
    const idle = s.colonists.filter((c) => c.roomId === null).map((c) => c.id);
    const a = applyAction(
      s,
      { type: 'sendCrew', roomId: ids[0]!, colonistIds: idle.slice(0, 2) },
      s.minute,
    );
    const b = applyAction(
      a.state,
      { type: 'sendCrew', roomId: ids[1]!, colonistIds: idle.slice(2, 4) },
      s.minute,
    );
    expect(b.error).toBe('colony.error.prologue_cut_off');
  });

  it('is offline-safe: with nobody there the Bridge saves the first room and nobody dies', () => {
    const { s, ids } = struck(2);
    s.aegis.lastSeen = -1000;
    const n = s.colonists.length;
    const r = simulate(s, 60).state;
    expect(r.rooms.find((x) => x.id === ids[0])!.integrity ?? 100).toBeGreaterThan(0);
    expect(r.rooms.find((x) => x.id === ids[1])!.integrity).toBe(0);
    expect(r.rooms.find((x) => x.id === ids[2])!.integrity).toBe(0);
    expect(r.colonists).toHaveLength(n);
  });
});

describe('the prologue incident at the end of the Eden ambush (M4j)', () => {
  const lastVolley = (seed: number) =>
    playPrologue(createColony(seed, 0), 0, {
      until: (s) => s.campaign.opening?.engagement?.last === true,
    }).state;
  const typeOf = (s: ColonyState, id: string) => s.rooms.find((r) => r.id === id)!.type;

  it('strikes Hydroponics, the Reactor and Quarters once the wing is spent', () => {
    const s = lastVolley(1);
    expect(s.vault.prologue!.roomIds.map((id) => typeOf(s, id)).sort()).toEqual([
      'hydroponics',
      'quarters',
      'reactor',
    ]);
  });

  it('still saves exactly the room the crew were dragged into, whichever of the three', () => {
    for (const seed of [1, 2]) {
      for (let pick = 0; pick < 3; pick++) {
        const end = playPrologue(createColony(seed, 0), 0, { save: pick }).state;
        const kept = ['hydroponics', 'reactor', 'quarters'][pick]!;
        expect(end.campaign.choices.saved, `seed ${seed} pick ${pick}`).toBe(kept);
        const wrecked = end.rooms.filter((r) => r.integrity === 0).map((r) => r.type);
        expect(wrecked.sort(), `seed ${seed} pick ${pick}`).toEqual(
          ['hydroponics', 'reactor', 'quarters'].filter((t) => t !== kept).sort(),
        );
      }
    }
  });

  it('lets the Bridge choose after three minutes if nobody does: the first room is held', () => {
    const s = lastVolley(3);
    expect(s.vault.prologue?.saved).toBeNull();
    const end = playPrologue(s, 0, { bridge: true }).state;
    expect(end.campaign.choices.saved).toBe('hydroponics');
    expect(end.colonists).toHaveLength(s.colonists.length);
  });
});
