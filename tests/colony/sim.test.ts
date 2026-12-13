import { describe, expect, it } from 'vitest';
import { CRYO_CAP } from '../../src/data/colony/balance';
import { TRAITS } from '../../src/data/colony/traits';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyEvent } from '../../src/shared/colony/types';
import {
  addRoom,
  colonist,
  deepFreeze,
  roomOf,
  runningColony,
  staff,
  uniformColony,
} from './helpers';

const of = (events: ColonyEvent[], type: ColonyEvent['type']) =>
  events.filter((e) => e.type === type);

describe('production', () => {
  it('Hydroponics with 2 average workers makes 60 per hour (60 x 1 x 1 x 2 / 2)', () => {
    const r = simulate(runningColony(), 60);
    expect(roomOf(r.state, 'hydroponics').tray).toBeCloseTo(60, 9);
    expect(r.state.resources.rations).toBe(300 - 20); // upkeep 20 colonists x 1 per hour
  });

  it('skill scales output: skill 10 + skill 5 = (2 + 1) / 2 = 1.5, so 90 per hour', () => {
    const s = runningColony();
    const [a] = s.colonists.filter((c) => c.roomId === roomOf(s, 'hydroponics').id);
    a!.skills = { ...a!.skills, agriculture: 10 };
    expect(roomOf(simulate(s, 60).state, 'hydroponics').tray).toBeCloseTo(90, 9);
  });

  it('a matching trait doubles a worker: Born Farmer skill 5 = 2, plus 1 = 1.5, so 90 per hour', () => {
    expect(TRAITS.find((t) => t.id === 'born_farmer')?.doublesIn).toBe('hydroponics');
    const s = runningColony();
    const [a] = s.colonists.filter((c) => c.roomId === roomOf(s, 'hydroponics').id);
    a!.traits = ['born_farmer', 'haunted', 'night_owl'];
    expect(roomOf(simulate(s, 60).state, 'hydroponics').tray).toBeCloseTo(90, 9);
  });

  it('a half-staffed room makes half: one average worker of two slots = 30 per hour', () => {
    const s = staff(staff(uniformColony(), 'reactor'), 'hydroponics', 0, 1);
    expect(roomOf(simulate(s, 60).state, 'hydroponics').tray).toBeCloseTo(30, 9);
  });

  it('merge bonus: a 3-cell Hydroponics with 6 average workers makes 60 x 3 x 1.2 = 216 per hour', () => {
    const s = runningColony();
    s.rooms = s.rooms.filter((r) => r.type !== 'hydroponics');
    s.colonists.forEach(
      (c) => (c.roomId = c.roomId && roomOf(s, 'reactor').id === c.roomId ? c.roomId : null),
    );
    const h = addRoom(s, 'hydroponics', 1, 3, 3);
    staff(s, 'hydroponics', 0, 0);
    s.colonists
      .filter((c) => c.roomId === null)
      .slice(0, 6)
      .forEach((c) => (c.roomId = h.id));
    // Demand 9 + 6 + 9 = 24 <= 40: powered.
    expect(roomOf(simulate(s, 60).state, 'hydroponics').tray).toBeCloseTo(216, 9);
  });

  it('morale factor: 0.75 for a worker below 40 and nothing below 15', () => {
    const s = runningColony();
    const crew = s.colonists.filter((c) => c.roomId === roomOf(s, 'hydroponics').id);
    crew.forEach((c) => (c.morale = 39)); // both x 0.75: 60 x 1.5 / 2 = 45... as (0.75 + 0.75) / 2 x 60 = 45
    const one = simulate(s, 1).state; // one step: morale has moved by only 5/60
    expect(roomOf(one, 'hydroponics').tray).toBeCloseTo(45 / 60, 9);
    crew[0]!.morale = 14;
    crew[1]!.morale = 60;
    // Striker contributes 0, the other 1: (0 + 1) / 2 x 60 = 30 per hour.
    expect(roomOf(simulate(s, 1).state, 'hydroponics').tray).toBeCloseTo(30 / 60, 9);
  });

  it('tray fills to 3 hours of output, emits tray_full once, then holds', () => {
    const r = simulate(runningColony(), 600);
    expect(roomOf(r.state, 'hydroponics').tray).toBeCloseTo(180, 9); // 3 h x 60
    expect(of(r.events, 'tray_full')).toEqual([
      { type: 'tray_full', minute: 180, roomId: roomOf(r.state, 'hydroponics').id },
    ]);
  });

  it('tray holds when the rate drops to 0 and does not empty', () => {
    const s = runningColony();
    const r1 = simulate(s, 100).state;
    const tray = roomOf(r1, 'hydroponics').tray; // 100 minutes at 60/h
    expect(tray).toBeCloseTo(100, 9);
    for (const c of r1.colonists) if (c.roomId === roomOf(r1, 'hydroponics').id) c.roomId = null;
    expect(roomOf(simulate(r1, 400).state, 'hydroponics').tray).toBe(tray);
  });

  it('a room under construction or upgrade does not produce', () => {
    const s = runningColony();
    roomOf(s, 'hydroponics').construction = { kind: 'upgrade', remaining: 1000, builderId: 'c20' };
    expect(roomOf(simulate(s, 120).state, 'hydroponics').tray).toBe(0);
  });

  it('power is not stored: reactors never fill a tray', () => {
    const r = simulate(runningColony(), 400);
    expect(roomOf(r.state, 'reactor').tray).toBe(0);
  });
});

describe('upkeep', () => {
  it('eats 1 ration per colonist per hour from stores: 300 - 20 x 5 = 200 after 5 hours', () => {
    expect(simulate(uniformColony(), 300).state.resources.rations).toBe(200);
  });

  it('is Hungry at 0 rations, exactly when they run out (15 hours), and fed again after a refill', () => {
    const r = simulate(uniformColony(), 20 * 60);
    expect(r.state.resources.rations).toBe(0);
    expect(r.state.hungry).toBe(true);
    expect(of(r.events, 'hungry')).toEqual([{ type: 'hungry', minute: 900 }]);
    const refilled = { ...r.state, resources: { ...r.state.resources, rations: 100 } };
    const r2 = simulate(refilled, 20 * 60 + 10);
    expect(of(r2.events, 'fed')).toEqual([{ type: 'fed', minute: 1201 }]);
    expect(r2.state.hungry).toBe(false);
  });

  it('whole rations only', () => {
    const r = simulate(uniformColony(), 7);
    expect(Number.isInteger(r.state.resources.rations)).toBe(true);
    expect(r.state.resources.rations).toBe(300 - Math.floor((7 * 20) / 60));
  });
});

describe('morale', () => {
  it('drifts 5 per hour toward the target: bed + fed = 50 + 10 + 10 = 70, bedless = 45', () => {
    const r = simulate(uniformColony(), 60);
    // Quarters hold 2 cells x 8 = 16 beds: colonists c1..c16 have one, c17..c20 do not.
    expect(colonist(r.state, 'c1').morale).toBeCloseTo(65, 9);
    expect(colonist(r.state, 'c20').morale).toBeCloseTo(55, 9);
    const later = simulate(uniformColony(), 6 * 60).state;
    expect(colonist(later, 'c1').morale).toBeCloseTo(70, 9); // reached, not overshot
    expect(colonist(later, 'c20').morale).toBeCloseTo(45, 9);
  });

  it('hungry gives -25 instead of +10: bed 50 - 25 + 10 = 35, no bed 50 - 25 - 15 = 10', () => {
    const s = uniformColony();
    s.resources.rations = 0;
    s.hungry = true;
    const r = simulate(s, 10 * 60).state;
    expect(colonist(r, 'c1').morale).toBeCloseTo(35, 9);
    expect(colonist(r, 'c20').morale).toBeCloseTo(10, 9);
  });

  it('the Mess Hall adds +5 (tier 1) while powered and at least half staffed, else nothing', () => {
    const base = runningColony();
    addRoom(base, 'mess_hall', 1, 4, 2);
    const crew = (s: typeof base, n: number) => {
      const mess = roomOf(s, 'mess_hall');
      s.colonists
        .filter((c) => c.roomId === null)
        .slice(0, n)
        .forEach((c) => (c.roomId = mess.id));
      return s;
    };
    // Capacity 2 x 2 = 4; half is 2. Demand 18 + 6 = 24 <= 40.
    const none = simulate(base, 10 * 60).state;
    expect(colonist(none, 'c1').morale).toBeCloseTo(70, 9);
    const one = simulate(crew(structuredClone(base), 1), 10 * 60).state;
    expect(colonist(one, 'c1').morale).toBeCloseTo(70, 9);
    const two = simulate(crew(structuredClone(base), 2), 10 * 60).state;
    expect(colonist(two, 'c1').morale).toBeCloseTo(75, 9); // 50 + 10 + 10 + 5
    // Tier 2 gives +10.
    const t2 = crew(structuredClone(base), 2);
    roomOf(t2, 'mess_hall').tier = 2;
    expect(colonist(simulate(t2, 10 * 60).state, 'c1').morale).toBeCloseTo(80, 9);
  });

  it('strikers do not count toward the Mess Hall staffing and a shut Mess Hall gives nothing', () => {
    const s = runningColony();
    const mess = addRoom(s, 'mess_hall', 1, 4, 2);
    const free = s.colonists.filter((c) => c.roomId === null);
    free[0]!.roomId = mess.id;
    free[1]!.roomId = mess.id;
    free[1]!.morale = 5; // on strike for the first 2 hours: only 1 active of 4 slots
    colonist(s, 'c1').morale = 70; // at the no-bonus target, so a bonus would show as a rise
    expect(colonist(simulate(s, 60).state, 'c1').morale).toBeCloseTo(70, 9);
    // Shut: no reactor crew.
    const dark = staff(uniformColony(), 'hydroponics');
    const m2 = addRoom(dark, 'mess_hall', 1, 4, 2);
    dark.colonists
      .filter((c) => c.roomId === null)
      .slice(0, 2)
      .forEach((c) => (c.roomId = m2.id));
    expect(colonist(simulate(dark, 600).state, 'c1').morale).toBeCloseTo(70, 9);
  });

  it('strike ends with an event when morale recovers to 15', () => {
    const s = uniformColony();
    colonist(s, 'c1').morale = 10;
    // Target 70, +5/h: 10 -> 15 takes 1 hour; "below 15" is a strike, so it ends at minute 60.
    const r = simulate(s, 120);
    expect(of(r.events, 'strike_end')).toEqual([
      { type: 'strike_end', minute: 60, colonistId: 'c1' },
    ]);
  });
});

describe('construction and digging', () => {
  it('a dig finishes after its minutes, opens the layer and emits dig_done', () => {
    const s = uniformColony();
    s.dig = { layer: 3, remaining: 90 };
    const r = simulate(s, 100);
    expect(r.state.layersOpen).toBe(3);
    expect(r.state.dig).toBeUndefined();
    expect(of(r.events, 'dig_done')).toEqual([{ type: 'dig_done', minute: 90, layer: 3 }]);
  });

  it('a normal builder takes 5 minutes for 1 cell; a fast builder (Engineering 7) 5 / 1.5 -> 4 steps', () => {
    for (const [skill, minute] of [
      [6, 5],
      [7, 4],
    ] as const) {
      const s = uniformColony();
      const b = colonist(s, 'c1');
      b.skills = { ...b.skills, engineering: skill };
      const room = addRoom(s, 'lab', 1, 4, 1, {
        construction: { kind: 'build', remaining: 5, builderId: 'c1' },
      });
      b.roomId = room.id;
      b.building = true;
      const r = simulate(s, 20);
      expect(of(r.events, 'build_done')).toEqual([{ type: 'build_done', minute, roomId: room.id }]);
      expect(colonist(r.state, 'c1')).toMatchObject({ roomId: null, building: false });
    }
  });

  it('an upgrade takes 120 minutes and ends at tier 2', () => {
    const s = uniformColony();
    const room = roomOf(s, 'hydroponics');
    room.construction = { kind: 'upgrade', remaining: 120, builderId: 'c1' };
    colonist(s, 'c1').roomId = room.id;
    colonist(s, 'c1').building = true;
    const r = simulate(s, 125);
    expect(of(r.events, 'upgrade_done')).toEqual([
      { type: 'upgrade_done', minute: 120, roomId: room.id },
    ]);
    expect(roomOf(r.state, 'hydroponics').tier).toBe(2);
  });

  it('a striking builder pauses construction', () => {
    const s = uniformColony();
    const b = colonist(s, 'c1');
    b.morale = 0;
    b.roomId = 'r5';
    b.building = true;
    addRoom(s, 'lab', 1, 4, 1, { construction: { kind: 'build', remaining: 5, builderId: 'c1' } });
    const r = simulate(s, 10); // morale 0 -> 0.83 after 10 minutes: still striking
    expect(of(r.events, 'build_done')).toEqual([]);
    expect(r.state.rooms.find((x) => x.id === 'r5')?.construction?.remaining).toBe(5);
  });
});

describe('cryo-stock', () => {
  it('+5 at the first step of each new server day, capped at 500', () => {
    const s = createColony(3, 1000); // day 0
    const r = simulate(s, 1440 * 2 + 10);
    expect(s.resources.cryo).toBe(25);
    expect(r.state.resources.cryo).toBe(35);
    expect(of(r.events, 'cryo_gift')).toEqual([
      { type: 'cryo_gift', minute: 1440, amount: 5 },
      { type: 'cryo_gift', minute: 2880, amount: 5 },
    ]);
    const full = createColony(3, 1000);
    full.resources.cryo = CRYO_CAP - 2;
    const r2 = simulate(full, 1440);
    expect(r2.state.resources.cryo).toBe(CRYO_CAP);
    expect(of(r2.events, 'cryo_gift')).toEqual([{ type: 'cryo_gift', minute: 1440, amount: 2 }]);
  });

  it('no gift within the same day', () => {
    expect(simulate(createColony(3, 0), 1439).state.resources.cryo).toBe(25);
  });
});

describe('purity', () => {
  it('never mutates its input and returns a new object', () => {
    const s = deepFreeze(runningColony());
    const r = simulate(s, 500);
    expect(r.state).not.toBe(s);
    expect(r.state.minute).toBe(500);
    expect(s.minute).toBe(0);
  });

  it('going backwards or standing still changes nothing', () => {
    const s = runningColony(1, 100);
    expect(simulate(s, 100).state).toEqual(s);
    expect(simulate(s, 50).state).toEqual(s);
  });
});
