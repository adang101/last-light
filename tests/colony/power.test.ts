import { describe, expect, it } from 'vitest';
import { powerStatus } from '../../src/shared/colony/power';
import { simulate } from '../../src/shared/colony/sim';
import { addRoom, colonist, roomOf, runningColony, staff, uniformColony } from './helpers';

describe('powerStatus', () => {
  it('start colony, unstaffed: no supply, demand 18, only Hydroponics can be shed', () => {
    // Demand: Command Bunker 3 cells x 3 = 9, Quarters 2 x 3 = 6, Hydroponics 1 x 3 = 3; Reactors draw none.
    const p = powerStatus(uniformColony());
    expect(p.supply).toBe(0);
    expect(p.demand).toBe(18);
    expect(p.shutdown).toEqual([roomOf(uniformColony(), 'hydroponics').id]);
  });

  it('a staffed 1-cell Reactor of average workers supplies 40', () => {
    // 40 x 1 cell x (1 + 0) x (1 + 1) / (2 workers x 1 cell) = 40.
    const s = runningColony();
    expect(powerStatus(s)).toEqual({ supply: 40, demand: 18, shutdown: [] });
  });

  it('understaffing scales supply: one average worker is half capacity, so 20', () => {
    const s = staff(uniformColony(), 'reactor', 0, 1);
    expect(powerStatus(s).supply).toBe(20);
  });

  it('shuts Lab, Mine Shaft, Mess Hall, Hydroponics in that order until demand fits', () => {
    const s = staff(uniformColony(), 'reactor', 0, 1); // supply 20
    const lab = addRoom(s, 'lab', 1, 4, 1);
    const mine = addRoom(s, 'mine_shaft', 1, 5, 1);
    const mess = addRoom(s, 'mess_hall', 1, 6, 2);
    // Demand 18 + 3 (lab) + 3 (mine) + 6 (mess) = 30 > 20.
    // Shed Lab: 27; Mine Shaft: 24; Mess Hall: 18 <= 20, so Hydroponics survives.
    const p = powerStatus(s);
    expect(p.demand).toBe(30);
    expect(p.shutdown).toEqual([lab.id, mine.id, mess.id]);
  });

  it('sheds Hydroponics last and never sheds rooms without a shutdown order', () => {
    const s = uniformColony();
    colonist(s, 'c1').skills = { ...colonist(s, 'c1').skills, engineering: 3 };
    const staffed = staff(s, 'reactor', 0, 1); // 40 x 3/5 / 2 = 12
    addRoom(staffed, 'lab', 1, 4, 1);
    const p = powerStatus(staffed);
    expect(p.supply).toBeCloseTo(12);
    // Lab and Hydroponics shed; Bunker (9) + Quarters (6) = 15 > 12 stays as an unresolved deficit.
    expect(p.shutdown).toHaveLength(2);
    expect(p.shutdown).not.toContain(roomOf(staffed, 'quarters').id);
    expect(p.shutdown).not.toContain(roomOf(staffed, 'command_bunker').id);
  });

  it('ties on shutdown order go by room id', () => {
    const s = staff(uniformColony(), 'reactor', 0, 1); // supply 20, demand 18
    const a = addRoom(s, 'lab', 1, 4, 1);
    const b = addRoom(s, 'lab', 1, 6, 1);
    // Demand 18 + 3 + 3 = 24 > 20: shedding one lab leaves 21 > 20, so both go, a before b.
    expect(powerStatus(s).shutdown).toEqual([a.id, b.id]);
  });

  it('rooms below layer 2 draw 1 extra per cell', () => {
    const s = uniformColony();
    s.layersOpen = 3;
    addRoom(s, 'lab', 3, 0, 2); // 2 x (3 + 1) = 8
    expect(powerStatus(s).demand).toBe(18 + 8);
  });

  it('rooms under construction or upgrade draw nothing and produce nothing', () => {
    const s = runningColony();
    const base = powerStatus(s).demand;
    addRoom(s, 'lab', 1, 4, 1, {
      construction: { kind: 'build', remaining: 5, builderId: 'c20' },
    });
    expect(powerStatus(s).demand).toBe(base);
    roomOf(s, 'reactor').construction = { kind: 'upgrade', remaining: 100, builderId: 'c20' };
    expect(powerStatus(s).supply).toBe(0);
  });

  it('Reactor output follows worker morale: 0.75 below 40, 0 below 15', () => {
    const s = runningColony();
    for (const id of ['c1', 'c2']) colonist(s, id).morale = 30;
    expect(powerStatus(s).supply).toBe(30);
    for (const id of ['c1', 'c2']) colonist(s, id).morale = 10;
    expect(powerStatus(s).supply).toBe(0);
  });
});

describe('power in the simulation', () => {
  it('a shut room stops producing and the events mark the shortage and recovery', () => {
    let s = staff(uniformColony(), 'hydroponics'); // no reactor crew: shortage
    const r1 = simulate(s, 60);
    expect(roomOf(r1.state, 'hydroponics').powered).toBe(false);
    expect(roomOf(r1.state, 'hydroponics').tray).toBe(0);
    expect(r1.events.filter((e) => e.type === 'power_shortage')).toEqual([
      { type: 'power_shortage', minute: 1, roomIds: [roomOf(s, 'hydroponics').id] },
    ]);
    // Staff the reactor: supply returns, hydroponics resumes next step.
    s = staff(r1.state, 'reactor');
    const r2 = simulate(s, 120);
    expect(r2.events.filter((e) => e.type === 'power_restored')).toEqual([
      { type: 'power_restored', minute: 61 },
    ]);
    // Power returns in the first step (minute 61) and production follows in the same step: 60 minutes at 60/h.
    expect(roomOf(r2.state, 'hydroponics').tray).toBeCloseTo(60);
  });
});
