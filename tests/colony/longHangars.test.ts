/** Save v17: a Hangar that was 2 columns by 3 decks is 4 by 2. Nothing is dropped, nothing overlaps, no other room moves. */
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION } from '../../src/data/colony/balance';
import { FORWARD_SECTIONS, SHIP_COLUMNS, SHIP_DECKS } from '../../src/data/colony/shipGrid';
import { createColony, migrateColony, MIGRATIONS } from '../../src/shared/colony';
import { cellOpen, placeRefusal, rectsOverlap, roomRect } from '../../src/shared/colony/grid';
import type { ColonyState, Room } from '../../src/shared/colony';
import { hangarBays } from '../../src/shared/hangar/rules';

type Spot = [layer: number, x: number];
const hangar = (i: number, [layer, x]: Spot, more: object = {}): Room =>
  ({
    id: `h${i}`,
    type: 'hangar',
    layer,
    x,
    cells: 2,
    tier: 2,
    tray: 0,
    powered: true,
    ...more,
  }) as Room;

function save(rooms: Room[], layersOpen: number, sectionsOpen: number, extra: object = {}) {
  const s = createColony(5, 100);
  return {
    ...(structuredClone(s) as unknown as Record<string, unknown>),
    rooms: [...s.rooms, ...rooms],
    layersOpen,
    sectionsOpen,
    version: 16,
    ...extra,
  } as Record<string, unknown> & { rooms: Room[] };
}

/** Every room stands in open ship, none across another, and every one that is no Hangar is where it was. */
function expectSound(s: ColonyState, was: { rooms: Room[] }) {
  const rects = s.rooms.map(roomRect);
  for (let i = 0; i < rects.length; i++) {
    expect(placeRefusal(s, rects[i]!), s.rooms[i]!.id).toBeNull();
    for (let j = i + 1; j < rects.length; j++)
      expect(rectsOverlap(rects[i]!, rects[j]!), `${s.rooms[i]!.id} ${s.rooms[j]!.id}`).toBe(false);
  }
  for (const r of was.rooms) {
    const now = s.rooms.find((q) => q.id === r.id);
    if (r.type !== 'hangar') expect(now).toEqual(r);
    else expect(now).toEqual({ ...r, cells: 4, layer: now!.layer, x: now!.x });
  }
}
const where = (s: ColonyState): Spot[] =>
  s.rooms.filter((r) => r.type === 'hangar').map((r) => [r.layer, r.x]);

describe('v17: Hangars 4 long by 2 decks', () => {
  it('leaves one Hangar where it stands, with everything it held', () => {
    const was = save([hangar(0, [0, 13], { integrity: 40, tier: 3 })], 6, 1);
    const s = migrateColony(was);
    expect(s.version).toBe(COLONY_VERSION);
    expectSound(s, was);
    expect(where(s)).toEqual([[0, 13]]);
    expect(s.sectionsOpen).toBe(1);
  });

  it('keeps one in construction under its builder', () => {
    const construction = { kind: 'build', remaining: 12, builderId: 'c1' };
    const was = save([hangar(0, [4, 13], { construction })], 6, 2);
    const s = migrateColony(was);
    expectSound(s, was);
    expect(where(s)).toEqual([[4, 13]]);
    expect(s.rooms.at(-1)!.construction).toEqual(construction);
  });

  it('keeps a Kindling in repair in the Hangar', () => {
    const was = save([hangar(0, [0, 13])], 6, 1);
    const k = (was.hangar as ColonyState['hangar']).kindlings[0]!;
    Object.assign(k, { status: 'repair', until: 4000 });
    const s = migrateColony(was);
    expect(s.hangar).toEqual(was.hangar);
    const [bay] = hangarBays(s);
    expect(bay!.roomId).toBe('h0');
    expect(bay!.craft.map((c) => [c.kind, c.state])).toEqual([['kindling', 'repair']]);
  });

  it('finds room for several without moving anything else', () => {
    const spots: Spot[] = [[0, 13], [0, 15], [4, 13], [4, 15]]; // prettier-ignore
    const was = save(
      spots.map((at, i) => hangar(i, at)),
      6,
      2,
    );
    const s = migrateColony(was);
    expectSound(s, was);
    expect(where(s)).toHaveLength(4);
  });

  it('opens the next forward section free when nothing open will hold one', () => {
    // every aft deck shut: only the first section, and it holds one 4 by 2
    const was = save(packed([[0, 13], [0, 15]], 1, 1), 1, 1); // prettier-ignore
    const s = migrateColony(was);
    expectSound(s, was);
    expect(s.sectionsOpen).toBe(2);
  });

  it('ends a paid-for opening of a section it opens, and gives the price back', () => {
    const was = save(
      packed(
        [
          [0, 13],
          [0, 15],
        ],
        1,
        1,
      ),
      1,
      1,
      {
        // prettier-ignore
        dig: { section: 'lower_mid', remaining: 90 },
      },
    );
    const alloys = (was.resources as ColonyState['resources']).alloys;
    const s = migrateColony(was);
    expect(s.dig).toBeUndefined();
    expect(s.resources.alloys).toBe(alloys + FORWARD_SECTIONS[1]!.cost);
  });

  /** One-cell rooms in every open cell the given Hangars leave. */
  function packed(spots: Spot[], layersOpen = 6, sectionsOpen = 4): Room[] {
    const rooms = spots.map((at, i) => hangar(i, at));
    const open = { layersOpen, sectionsOpen };
    let n = 0;
    for (let layer = 0; layer < SHIP_DECKS; layer++)
      for (let x = 0; x < SHIP_COLUMNS; x++) {
        const taken = rooms.some((r) =>
          rectsOverlap(
            r.type === 'hangar' ? { x: r.x, deck: r.layer, cols: 2, decks: 3 } : roomRect(r),
            { x, deck: layer, cols: 1, decks: 1 },
          ),
        );
        if (!taken && cellOpen(open, layer, x))
          rooms.push({ ...hangar(0, [layer, x]), id: `q${n++}`, type: 'quarters', cells: 1 });
      }
    // the start rooms are in the save already
    const start = createColony(5, 100).rooms;
    return rooms.filter((r) => !start.some((s) => rectsOverlap(roomRect(s), roomRect(r))));
  }

  it('shapes a full ship into the space the old Hangars leave, where it is enough', () => {
    // two tall ones side by side leave 4 by 3
    const was = save(packed([[0, 13], [0, 15]]), 6, 4); // prettier-ignore
    const s = migrateColony(was);
    const kept = s.rooms.filter((r) => r.type === 'hangar');
    expect(where(s)).toEqual([[0, 13]]);
    expect(kept).toHaveLength(1);
  });

  it('takes a Hangar down for its full price only when there is no room anywhere', () => {
    const builder = {
      construction: { kind: 'upgrade' as const, remaining: 9, builderId: 'c1' },
    };
    const rooms: Room[] = packed([[0, 13]]).map((r) => (r.id === 'h0' ? { ...r, ...builder } : r));
    const was = save(rooms, 6, 4);
    const colonists = was.colonists as ColonyState['colonists'];
    Object.assign(
      colonists.find((c) => c.id === 'c1')!,
      { building: true, roomId: 'h0' },
    );
    const alloys = (was.resources as ColonyState['resources']).alloys;
    const s = migrateColony(was);
    expect(s.rooms.some((r) => r.type === 'hangar')).toBe(false);
    expect(s.rooms).toEqual(was.rooms.filter((r) => r.type !== 'hangar'));
    // 2 cells at 350, and its tier 2 upgrade
    expect(s.resources.alloys).toBe(alloys + 700 + 1750);
    expect(s.colonists.find((c) => c.id === 'c1')).toMatchObject({ building: false, roomId: null });
    expect(s.hangar).toEqual(was.hangar);
  });

  it('brings a v14 save through every step', () => {
    for (const n of [1, 2, 3, 6]) {
      const was = save(
        Array.from({ length: n }, (_, i) => hangar(i, [2, i * 2])),
        6,
        0,
      ) as Record<string, unknown> & { rooms: Room[] };
      delete was.sectionsOpen;
      delete was.hangar;
      was.version = 14;
      const s = migrateColony(was);
      expectSound(s, { rooms: was.rooms.filter((r) => r.type !== 'hangar') });
      expect(where(s), `${n}`).toHaveLength(n);
      // the v14 step still makes what it always made
      const v15 = migrateColony(was, MIGRATIONS, 15);
      expect(where(v15)[0]).toEqual([0, 13]);
    }
  });
});
