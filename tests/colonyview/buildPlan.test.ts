import { describe, expect, it } from 'vitest';
import { AFT_COLUMNS } from '../../src/data/colony/shipGrid';
import { ROOMS } from '../../src/data/colony/rooms';
import { applyAction, canPerform, cloneState, createColony } from '../../src/shared/colony';
import type { ColonyState, RoomTypeId } from '../../src/shared/colony';
import {
  buildMenuItems,
  collectAllModel,
  digModel,
  pickBuilder,
  pickSpot,
  validBuildSpots,
  validMoveSpots,
} from '../../src/game/colony/buildPlan';

const start = (): ColonyState => createColony(7, 0);

/** A state where the given edits were applied to a clone. */
const edit = (fn: (s: ColonyState) => void): ColonyState => {
  const s = cloneState(start());
  fn(s);
  return s;
};

const byId = (s: ColonyState, id: string) => s.colonists.find((c) => c.id === id)!;

describe('pickBuilder', () => {
  it('prefers unassigned colonists, then Engineering, then the lowest id', () => {
    const s = edit((st) => {
      for (const c of st.colonists) {
        c.roomId = 'r1';
        c.skills = { ...c.skills, engineering: 3 };
      }
      st.colonists[4]!.roomId = null;
      st.colonists[4]!.skills = { ...st.colonists[4]!.skills, engineering: 2 };
      st.colonists[9]!.roomId = null;
      st.colonists[9]!.skills = { ...st.colonists[9]!.skills, engineering: 6 };
      st.colonists[12]!.skills = { ...st.colonists[12]!.skills, engineering: 10 };
    });
    // unassigned beats a better-skilled worker; of two unassigned the better engineer wins
    expect(pickBuilder(s)).toBe(s.colonists[9]!.id);
    s.colonists[9]!.skills = { ...s.colonists[9]!.skills, engineering: 2 };
    // a tie on Engineering goes to the lower id
    const lower = [s.colonists[4]!.id, s.colonists[9]!.id].sort()[0];
    expect(pickBuilder(s)).toBe(lower);
  });

  it.each([
    ['hurt', (s: ColonyState, id: string) => void (byId(s, id).injuredUntil = s.minute + 60)],
    ['flying the shuttle', (s: ColonyState, id: string) => void (s.eden.shuttle.pilot = id)],
    [
      'answering an incident',
      (s: ColonyState, id: string) => void s.vault.responders.push({ id, roomId: 'r1' } as never),
    ],
  ])('passes over a first choice who is %s, so the Build menu still offers spots', (_, busy) => {
    const s = start();
    const first = pickBuilder(s)!;
    busy(s, first);
    const next = pickBuilder(s);
    expect(next).not.toBeNull();
    expect(next).not.toBe(first);
    expect(validBuildSpots(s, 'quarters', 1).length).toBeGreaterThan(0);
  });

  it('skips builders and strikers, and gives null when nobody is free', () => {
    const s = edit((st) => {
      st.colonists.forEach((c, i) => {
        if (i % 2 === 0) c.building = true;
        else c.morale = 5;
      });
    });
    expect(pickBuilder(s)).toBeNull();
    expect(validBuildSpots(s, 'quarters', 1)).toEqual([]);
    const s2 = edit((st) => {
      st.colonists.forEach((c) => (c.building = true));
      st.colonists[3]!.building = false;
    });
    expect(pickBuilder(s2)).toBe(s2.colonists[3]!.id);
  });
});

describe('valid spots match canPerform exactly', () => {
  const states: Record<string, ColonyState> = {
    start: start(),
    deeper: edit((s) => (s.layersOpen = 4)),
    poor: edit((s) => (s.resources.alloys = 250)),
    broke: edit((s) => (s.resources.alloys = 0)),
    busy: (() => {
      const s = start();
      const first = ROOMS.find((r) => r.id === 'lab')!;
      const r = applyAction(
        s,
        {
          type: 'build',
          roomType: first.id,
          layer: 1,
          x: 5,
          cells: 2,
          builderId: pickBuilder(s)!,
        },
        0,
      );
      expect(r.ok).toBe(true);
      return r.state;
    })(),
  };
  const buildable = ROOMS.filter((r) => !r.fixed);

  for (const [name, state] of Object.entries(states)) {
    it(`build spots on "${name}"`, () => {
      for (const def of buildable) {
        for (let cells = def.minCells; cells <= def.maxCells; cells++) {
          const spots = validBuildSpots(state, def.id, cells);
          const set = new Set(spots.map((s) => `${s.layer}:${s.x}`));
          const builderId = pickBuilder(state) ?? 'none';
          for (let layer = -1; layer <= state.layersOpen + 1; layer++) {
            for (let x = -1; x <= AFT_COLUMNS; x++) {
              const ok = canPerform(
                state,
                { type: 'build', roomType: def.id, layer, x, cells, builderId },
                state.minute,
              ).ok;
              expect(set.has(`${layer}:${x}`), `${def.id} x${cells} @${layer},${x}`).toBe(ok);
            }
          }
        }
      }
    });

    it(`move spots on "${name}"`, () => {
      for (const room of state.rooms) {
        const set = new Set(validMoveSpots(state, room.id).map((s) => `${s.layer}:${s.x}`));
        for (let layer = 0; layer <= state.layersOpen; layer++) {
          for (let x = 0; x + room.cells <= AFT_COLUMNS; x++) {
            if (layer === room.layer && x === room.x) continue;
            const ok = canPerform(
              state,
              { type: 'move', roomId: room.id, layer, x },
              state.minute,
            ).ok;
            expect(set.has(`${layer}:${x}`), `${room.type} @${layer},${x}`).toBe(ok);
          }
        }
      }
    });
  }

  it('only rooms without workers have move spots', () => {
    const s = start();
    const staffed = s.rooms.find((r) => r.type === 'reactor')!;
    expect(validMoveSpots(s, staffed.id)).toEqual([]);
    const quarters = s.rooms.find((r) => r.type === 'quarters')!;
    expect(validMoveSpots(s, quarters.id).length).toBeGreaterThan(0);
    const bunker = s.rooms.find((r) => r.type === 'command_bunker')!;
    expect(validMoveSpots(s, bunker.id)).toEqual([]);
  });

  it('marks spots that touch a finished room of the same type', () => {
    const s = start(); // Quarters at layer 1, x 0..1
    const spots = validBuildSpots(s, 'quarters', 1);
    expect(spots.find((p) => p.layer === 1 && p.x === 2)).toBeUndefined(); // the reactor is there
    const next = edit((st) => {
      st.rooms = st.rooms.filter((r) => r.type !== 'reactor');
    });
    const merged = validBuildSpots(next, 'quarters', 1).find((p) => p.layer === 1 && p.x === 2)!;
    expect(merged.merges).toBe(true);
    expect(
      validBuildSpots(next, 'quarters', 1).find((p) => p.layer === 2 && p.x === 0)!.merges,
    ).toBe(false);
  });
});

describe('pickSpot', () => {
  it('chooses the spot closest to the tapped cell being the room middle', () => {
    const spots = [0, 1, 2, 3].map((x) => ({ layer: 1, x, merges: false }));
    expect(pickSpot(spots, 3, 1, 3)!.x).toBe(2);
    expect(pickSpot(spots, 3, 1, 0)!.x).toBe(0);
    expect(pickSpot(spots, 3, 2, 1)).toBeNull();
    expect(pickSpot(spots, 3, 1, 9)).toBeNull();
  });
});

describe('build menu items', () => {
  it('lists the fifteen buildable types with per-cell cost scaled by width', () => {
    const items = buildMenuItems(start(), { quarters: 3, mess_hall: 1 });
    expect(items.map((i) => i.type)).toEqual([
      'quarters',
      'mess_hall',
      'reactor',
      'hydroponics',
      'mine_shaft',
      'lab',
      'storage_depot',
      'medbay',
      'barracks',
      'training_range',
      'armory',
      'fabricator',
      'foundry',
      'chapel',
      'comms_array',
    ]);
    expect(items[0]).toMatchObject({ cells: 3, cost: 300, enabled: true });
    // the width is clamped into the type's range: a Mess Hall is always 2 cells
    expect(items[1]).toMatchObject({ cells: 2, cost: 300, minCells: 2, maxCells: 2 });
  });

  it('dims unaffordable cards and cards without a builder, with the reason', () => {
    const poor = buildMenuItems(edit((s) => (s.resources.alloys = 120)) as ColonyState);
    const byType = (t: RoomTypeId) => poor.find((i) => i.type === t)!;
    expect(byType('quarters')).toMatchObject({ enabled: true, cost: 100 });
    expect(byType('mine_shaft')).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.cannot_afford',
    });
    const dim = poor.filter((i) => !i.enabled);
    expect(dim.length).toBeGreaterThan(0);
    for (const i of poor) {
      if (i.cost > 120) expect(i.reasonKey).toBe('colony.error.cannot_afford');
    }
    const noBuilder = buildMenuItems(edit((s) => s.colonists.forEach((c) => (c.building = true))));
    expect(noBuilder.every((i) => !i.enabled && i.reasonKey === 'ui.colony.build.no_builder')).toBe(
      true,
    );
  });
});

describe('HUD button models', () => {
  it('collect all counts ready trays and follows canPerform', () => {
    const s = start();
    expect(collectAllModel(s)).toMatchObject({ count: 0, enabled: false });
    const ready = edit((st) => {
      st.rooms.find((r) => r.type === 'hydroponics')!.tray = 12.5;
    });
    expect(collectAllModel(ready)).toMatchObject({ count: 1, enabled: true });
    const full = edit((st) => {
      st.rooms.find((r) => r.type === 'hydroponics')!.tray = 12.5;
      st.resources.rations = 1000;
    });
    expect(collectAllModel(full)).toMatchObject({
      count: 1,
      enabled: false,
      reasonKey: 'colony.error.storage_full',
    });
  });

  it('dig shows the next layer cost and time, then progress, then the end', () => {
    const s = edit((st) => (st.resources.alloys = 1000));
    expect(digModel(start())).toMatchObject({
      layer: 3,
      cost: 600,
      minutes: 90,
      enabled: false,
      reasonKey: 'colony.error.cannot_afford',
    });
    expect(digModel(s)).toMatchObject({ layer: 3, cost: 600, minutes: 90, enabled: true });
    expect(digModel(edit((st) => (st.resources.alloys = 100)))).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.cannot_afford',
    });
    const digging = applyAction(s, { type: 'dig' }, 0).state;
    expect(digModel(digging)).toMatchObject({
      layer: 3,
      enabled: false,
      reasonKey: 'colony.error.dig_busy',
      progress: 0,
    });
    expect(digModel(edit((st) => (st.layersOpen = 6)))).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.max_layers',
    });
  });
});
