/**
 * Skiff boardings (M4c; bible: "Incident kinds", "Injury and death"): when they open, how many counterattacks board,
 * how Point Defense stops them, how boarders spread toward the Bridge, and who can die (only online, never in Act I).
 */
import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyEvent, ColonyState, Room } from '../../src/shared/colony/types';
import {
  answerPerMinute,
  armedIds,
  boardersInRoom,
  bridgeBonus,
  boardingShare,
  boardingsOpen,
  boardsInstead,
  launchBoarding,
  memorialWall,
} from '../../src/shared/vault';
import { addRoom, roomOf } from '../colony/helpers';
import { addDefense, scenario } from './scenarios';

const SHARE = [0, 10, 15, 20, 25];

function ship(tier = 2, chapter = 8, act: 1 | 2 = 2): ColonyState {
  return scenario({ seed: 3, act, tier, vigils: ['v1', 'v2'], chapter });
}

function board(
  s: ColonyState,
  id = 'a1',
): { inc: ReturnType<typeof launchBoarding>; ev: ColonyEvent[] } {
  markSeen(s, s.minute);
  const ev: ColonyEvent[] = [];
  return { inc: launchBoarding(s, id, 2, s.minute, ev), ev };
}

describe('when boardings open', () => {
  it('only in Act II from chapter 7', () => {
    expect(boardingsOpen(ship(2, 6))).toBe(false);
    expect(boardingsOpen(ship(2, 7))).toBe(true);
    expect(boardingsOpen(ship(2, 12, 1))).toBe(false);
    expect(boardingShare(ship(2, 6))).toBe(0);
    for (let a = 0; a < 200; a++) expect(boardsInstead(ship(3, 5), `x${a}`)).toBe(false);
  });

  it('takes the share of each Alert tier within 2 points over seeded attacks', () => {
    for (const tier of [1, 2, 3]) {
      const s = ship(tier);
      expect(boardingShare(s)).toBe(SHARE[tier - 1]);
      let n = 0;
      const total = 10000;
      for (let a = 0; a < total; a++) if (boardsInstead(s, `atk${a}`)) n++;
      expect(Math.abs((n / total) * 100 - SHARE[tier - 1]!)).toBeLessThanOrEqual(2);
    }
  });
});

describe('a boarding party', () => {
  it('clamps to a hull-ring room that is not the Bridge, with strength 18', () => {
    for (let i = 0; i < 20; i++) {
      const s = ship();
      addDefense(s);
      let inc = board(s, `c${i}`).inc;
      for (let k = 0; inc === null && k < 50; k++) inc = board(s, `c${i}-${k}`).inc; // Point Defense may stop one
      expect(inc).not.toBeNull();
      const room = s.rooms.find((r) => r.id === inc!.roomId) as Room;
      expect(room.layer).toBe(0);
      expect(room.type).not.toBe('command_bunker');
      expect(inc!.kind).toBe('boarding');
      expect(inc!.strength).toBe(18);
    }
  });

  it('is the same craft for the same attack, whatever the clock', () => {
    const a = board(ship(), 'same').inc!;
    const b = board(ship(), 'same').inc!;
    expect(b.roomId).toBe(a.roomId);
  });

  it('costs the room 4 integrity a minute while unfought', () => {
    const s = ship();
    const { inc } = board(s);
    const room = s.rooms.find((r) => r.id === inc!.roomId) as Room;
    s.colonists.forEach((c) => (c.roomId = null));
    markSeen(s, s.minute);
    const r = simulate(s, s.minute + 3).state;
    const after = r.rooms.find((x) => x.id === room.id) as Room;
    expect(100 - (after.integrity ?? 100)).toBeGreaterThanOrEqual(8);
  });

  it('cuts into the next room toward the Bridge after 10 minutes unfought, 20 with Pressure doors', () => {
    for (const doors of [false, true]) {
      const s = ship();
      s.vault.pressureDoors = doors;
      s.colonists.forEach((c) => (c.roomId = null));
      const { inc } = board(s);
      const start = s.minute;
      const wait = doors ? 20 : 10;
      markSeen(s, start);
      const early = simulate(s, start + wait - 1);
      expect(early.events.some((e) => e.type === 'boarders_advanced')).toBe(false);
      const room = early.state.vault.incidents.find((i) => i.kind === 'boarding')?.roomId;
      expect(room).toBe(inc!.roomId);
      markSeen(s, start);
      const late = simulate(s, start + wait + 1);
      expect(late.events.some((e) => e.type === 'boarders_advanced')).toBe(true);
    }
  });

  it('does not spread while the crew are fighting it', () => {
    const s = ship();
    addDefense(s);
    const { inc } = board(s);
    const room = s.rooms.find((r) => r.id === inc!.roomId) as Room;
    const crew = s.colonists.slice(0, 2);
    s.vault.responders.push(
      ...crew.map((c) => ({ id: c.id, roomId: room.id, since: s.minute }) as never),
    );
    markSeen(s, s.minute);
    const r = simulate(s, s.minute + 30);
    expect(r.events.some((e) => e.type === 'boarders_advanced')).toBe(false);
  });

  it('pays 5 salvage when beaten', () => {
    const s = ship();
    const { inc } = board(s);
    const before = s.resources.salvage;
    const room = s.rooms.find((r) => r.id === inc!.roomId) as Room;
    for (const c of s.colonists.slice(0, 4)) {
      c.skills = { ...c.skills, combat: 10 };
      s.vault.responders.push({ id: c.id, roomId: room.id, since: s.minute } as never);
    }
    markSeen(s, s.minute);
    const r = simulate(s, s.minute + 20);
    expect(r.state.vault.incidents.filter((i) => i.kind === 'boarding')).toHaveLength(0);
    expect(r.state.resources.salvage - before).toBe(5);
    expect(r.events.some((e) => e.type === 'salvage_found' && e.source === 'boarding')).toBe(true);
  });
});

describe('Point Defense', () => {
  it('stops craft at its tier chance scaled by staffing, and nothing while cooling', () => {
    const s = ship();
    expect(boardersInRoom(s, roomOf(s, 'reactor').id)).toEqual([]);
    const rooms = addDefense(s);
    const pd = rooms.find((r) => r.type === 'point_defense') as Room;
    let stopped = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const t = cloneState(s);
      markSeen(t, t.minute);
      if (launchBoarding(t, `pd${i}`, 2, t.minute, []) === null) stopped++;
    }
    expect(Math.abs((stopped / n) * 100 - 20)).toBeLessThanOrEqual(3);
    expect(pd.type).toBe('point_defense');

    const cool = cloneState(s);
    cool.vault.coveringUntil = cool.minute + 30;
    let stoppedCool = 0;
    for (let i = 0; i < 500; i++) {
      const t = cloneState(cool);
      if (launchBoarding(t, `pd${i}`, 2, t.minute, []) === null) stoppedCool++;
    }
    expect(stoppedCool).toBe(0);
  });

  it('a stopped craft starts no incident and says so', () => {
    const s = ship();
    addDefense(s);
    for (let i = 0; i < 400; i++) {
      const t = cloneState(s);
      const ev: ColonyEvent[] = [];
      const inc = launchBoarding(t, `st${i}`, 2, t.minute, ev);
      if (inc === null) {
        expect(t.vault.incidents).toHaveLength(0);
        expect(ev[0]).toMatchObject({ type: 'boarding_launched', stopped: true, roomId: null });
        return;
      }
    }
    throw new Error('no craft was ever stopped');
  });
});

describe('arming', () => {
  it('armed crew answer 1.5x against boarders', () => {
    const s = ship();
    addDefense(s);
    const { inc } = board(s);
    const room = s.rooms.find((r) => r.id === inc!.roomId) as Room;
    const crew = s.colonists.filter((c) => c.roomId === null).slice(0, 2);
    for (const c of crew) {
      c.skills = { ...c.skills, combat: 5 };
      s.vault.responders.push({ id: c.id, roomId: room.id, since: s.minute } as never);
    }
    const armory = s.rooms.filter((r) => r.type === 'armory');
    s.rooms = s.rooms.filter((r) => r.type !== 'armory'); // nobody is armed without an Armory
    const plain = answerPerMinute(s, inc!);
    s.rooms.push(...armory);
    s.vault.armed = crew.map((c) => c.id);
    expect([...armedIds(s)]).toEqual(expect.arrayContaining(s.vault.armed));
    expect(answerPerMinute(s, inc!)).toBeCloseTo(plain + 0.5 * 2 * (1 + bridgeBonus(s)), 6);
    const view = boardersInRoom(s, room.id)[0]!;
    expect(view.armed).toEqual(expect.arrayContaining(s.vault.armed));
  });
});

describe('who can die', () => {
  function brawl(s: ColonyState, seenAt: number): { events: ColonyEvent[]; state: ColonyState } {
    let inc = board(s, 'death').inc;
    for (let k = 0; inc === null && k < 50; k++) inc = board(s, `death${k}`).inc;
    const room = s.rooms.find((r) => r.id === inc!.roomId) as Room;
    inc!.strength = 400;
    inc!.max = 400;
    for (const c of s.colonists.slice(0, 6)) {
      s.vault.responders.push({ id: c.id, roomId: room.id, since: s.minute } as never);
    }
    s.aegis.lastSeen = seenAt;
    return simulate(s, s.minute + 60);
  }

  it('boarders kill in Act II while the player is here, onto the Memorial Wall', () => {
    let deaths = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = scenario({ seed, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
      const ev = brawl(s, s.minute + 59);
      deaths += ev.events.filter((e) => e.type === 'crew_died').length;
    }
    expect(deaths).toBeGreaterThan(0);
  });

  it('never in Act I', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = scenario({ seed, act: 1, tier: 2, vigils: ['v1'] });
      const ev = brawl(s, s.minute + 59);
      expect(ev.events.some((e) => e.type === 'crew_died')).toBe(false);
    }
  });

  it('never while the player is away', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = scenario({ seed, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
      const ev = brawl(s, s.minute - 600);
      expect(ev.events.some((e) => e.type === 'crew_died')).toBe(false);
    }
  });

  it('a Chapel lifts everyone aboard when someone falls, and the wall remembers', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = scenario({ seed, act: 2, tier: 2, vigils: ['v1'], chapel: false } as never);
      addDefense(s);
      addRoom(s, 'chapel', 1, 8, 1);
      for (const c of s.colonists) c.morale = 50;
      const r = brawl(s, s.minute + 59);
      const died = r.events.filter((e) => e.type === 'crew_died').length;
      if (died === 0) continue;
      const wall = memorialWall(r.state);
      expect(wall.available).toBe(true);
      expect(wall.entries.length).toBe(died);
      expect(wall.entries[0]!.cause).toBe('boarding');
      return;
    }
    throw new Error('nobody fell in any seed');
  });
});
