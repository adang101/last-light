/** K-01 and K-02 are each in one place at a time: a wreck in a forward hangar, in a Hangar room, or in the sky. */
import { describe, expect, it } from 'vitest';
import { hullLook } from '../../src/game/colony/shipHull';
import { bayFx, groundRoomFx, type BayFx, type GroundRoomFx } from '../../src/game/ground/roomFx';
import { PixelBuffer } from '../../src/game/pixel/buffer';
import { hangarAfter, wrecks, wrecksIn } from '../../src/game/pixel/ember/forward';
import { WING_HANGARS } from '../../src/game/pixel/ember/shipPlan';
import { aboardOf, flyers, isOut } from '../../src/game/shipbattle/bays';
import { devColony } from '../../src/game/shipbattle/devShips';
import { emberState } from '../../src/game/shipbattle/geometry';
import type { ColonyState } from '../../src/shared/colony';

const STATES = ['wreck', 'repair', 'ready', 'lost'] as const;
type Status = (typeof STATES)[number];

/** A colony with this many sections cleared, `rooms` Hangars of tier 3, and the two Kindlings so. */
function colony(sections: number, rooms: number, one: Status, two: Status): ColonyState {
  const s = devColony('hangar');
  delete s.campaign.opening;
  s.campaign.mode = 'story';
  s.campaign.phase = 'chapter';
  s.sectionsOpen = sections;
  const own = s.rooms.find((r) => r.type === 'hangar')!;
  s.rooms = s.rooms.filter((r) => r !== own);
  for (let i = 0; i < rooms; i++) s.rooms.push({ ...own, id: `r${900 + i}`, x: 8 - i * 2 });
  s.hangar.kindlings.forEach((k, i) => {
    k.status = i ? two : one;
    k.until = k.status === 'repair' ? s.minute + 60 : 0;
  });
  return s;
}
const standing = (fx: readonly (GroundRoomFx | BayFx)[]): number[] =>
  fx.flatMap((f) => (f.kind === 'craft' && f.load.kind === 'kindling' ? [f.load.n] : []));

const EVERY = [0, 1, 2, 3, 4].flatMap((sections) =>
  [0, 1, 2].flatMap((rooms) =>
    STATES.flatMap((one) => STATES.map((two) => ({ sections, rooms, one, two }))),
  ),
);

describe('a Kindling is never drawn twice', () => {
  it('in the colony, whatever is cleared and however the two are', () => {
    for (const { sections, rooms, one, two } of EVERY) {
      const s = colony(sections, rooms, one, two);
      const { wrecks: lying } = hullLook(s);
      const drawn = [...lying, ...standing(groundRoomFx(s, s.minute))].sort();
      const where = JSON.stringify({ sections, rooms, one, two });
      expect(new Set(drawn).size, where).toBe(drawn.length);
      // a wreck lies in her hangar until her section is cleared; one in repair or ready stands in a Hangar; one lost is gone
      for (const [no, status] of [
        [1, one],
        [2, two],
      ] as const) {
        expect(lying.includes(no), where).toBe(status === 'wreck' && sections === 0);
        if (status === 'lost') expect(drawn, where).not.toContain(no);
      }
    }
  });

  it('in a battle, before the wing is launched and after', () => {
    for (const { sections, rooms, one, two } of EVERY)
      for (const wing of [0, 1, 2]) {
        const s = colony(sections, rooms, one, two);
        const aboard = aboardOf(s);
        const { look } = emberState(s.rooms, false, aboard.wrecks);
        const fly = flyers(aboard.bays, wing);
        for (const out of [[], fly]) {
          const inBays = aboard.bays
            .flatMap((b) => standing(bayFx(b, 3)))
            .filter((no) => !isOut(`k${no}`, out));
          const drawn = [...look.wrecks, ...inBays, ...out];
          const where = JSON.stringify({ sections, rooms, one, two, wing, out });
          expect(new Set(drawn).size, where).toBe(drawn.length);
        }
      }
  });

  it('since the wrecks are apart from their hangars in her pictures', () => {
    const covers = WING_HANGARS.flatMap((h) => [...wrecks(h.section)]);
    expect(covers.flatMap((c) => (c.boat ? [c.boat] : [])).sort()).toEqual([1, 2]);
    const at = WING_HANGARS[0]!;
    const under = covers.find((c) => !c.boat && c.x === at.x && c.y === at.y)!;
    // the hangar alone is the emptied one, and with either over it, or both, exactly the one the arrival found
    expect(under.b.px).toEqual(hangarAfter(1, []).px);
    for (const lying of [[1], [2], [1, 2]] as const) {
      const all = new PixelBuffer(under.b.w, under.b.h);
      all.blit(under.b, 0, 0);
      for (const c of covers)
        if (c.boat && (lying as readonly number[]).includes(c.boat))
          all.blit(c.b, c.x - at.x, c.y - at.y);
      expect(all.px).toEqual(hangarAfter(1, lying).px);
      expect(under.b.px).not.toEqual(all.px);
    }
  });

  it('and neither lies on the other there', () => {
    const [a, b] = wrecksIn(1).map((n) => hangarAfter(1, [n]));
    const empty = hangarAfter(1, []);
    expect(empty.px.some((c, i) => a!.px[i] !== c && b!.px[i] !== c)).toBe(false);
  });
});
