import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { createColony } from '../../src/shared/colony';
import type { Colonist, ColonyState } from '../../src/shared/colony';
import {
  changedJobs,
  roomCandidates,
  rosterRows,
  staffedCount,
  workerCandidates,
} from '../../src/game/colony/assignPlan';
import { colonistRows, fitFor, fullName, moraleWhy } from '../../src/game/colony/colonyText';

const patch = (s: ColonyState, id: string, p: Partial<Colonist>): ColonyState => ({
  ...s,
  colonists: s.colonists.map((c) => (c.id === id ? { ...c, ...p } : c)),
});

describe('assign plan', () => {
  const start = createColony(7, 0);
  const hydro = start.rooms.find((r) => r.type === 'hydroponics')!;
  const reactor = start.rooms.find((r) => r.type === 'reactor')!;
  // The start is fully staffed: free one seat in each working room.
  const freed = [hydro, reactor].map((r) => start.colonists.find((c) => c.roomId === r.id)!.id);
  const base: ColonyState = {
    ...start,
    colonists: start.colonists.map((c) => (freed.includes(c.id) ? { ...c, roomId: null } : c)),
  };
  const idle = base.colonists.find((c) => c.id === freed[0])!;

  it('lists rooms a colonist can work in, best fit first, with staffing', () => {
    const list = roomCandidates(base, idle.id);
    expect(list.length).toBeGreaterThan(0);
    for (let i = 1; i < list.length; i++) {
      expect(list[i - 1]!.fit).toBeGreaterThanOrEqual(list[i]!.fit);
    }
    for (const cand of list) {
      const room = base.rooms.find((r) => r.id === cand.roomId)!;
      expect(room.construction).toBeUndefined();
      expect(cand.staffed).toBe(staffedCount(base, room.id));
      expect(cand.staffed).toBeLessThan(cand.capacity);
      expect(cand.fit).toBe(fitFor(idle, room.type));
    }
    // Quarters take no workers
    expect(list.some((c) => base.rooms.find((r) => r.id === c.roomId)!.type === 'quarters')).toBe(
      false,
    );
  });

  it('keeps the colonist own room even when it is full, and drops other full rooms', () => {
    const worker = start.colonists.find((c) => c.roomId === hydro.id)!;
    const own = roomCandidates(start, worker.id).find((c) => c.roomId === hydro.id)!;
    expect(own.current).toBe(true);
    expect(own.staffed).toBe(own.capacity);
    expect(roomCandidates(start, start.colonists.find((c) => c.roomId === null)!.id)).toEqual([]);
  });

  it('marks a trait that doubles the fit and ranks by understaffing on equal fit', () => {
    const farmer = patch(base, idle.id, { traits: ['born_farmer', 'packrat', 'loyal'] });
    const cand = roomCandidates(farmer, idle.id).find((c) => c.roomId === hydro.id)!;
    expect(cand.doubled).toBe(true);
    expect(cand.fit).toBeCloseTo((idle.skills.agriculture / 5) * 2);
    const sorted = roomCandidates(farmer, idle.id);
    expect(sorted.map((c) => c.fit)).toEqual([...sorted.map((c) => c.fit)].sort((a, b) => b - a));
  });

  it('offers a builder no rooms', () => {
    const b = patch(base, idle.id, { building: true });
    expect(roomCandidates(b, idle.id)).toEqual([]);
  });

  it('lists worker candidates by fit, free first on ties, skipping builders and strikers', () => {
    let s = base;
    const others = s.colonists.filter((c) => c.id !== idle.id && c.roomId !== hydro.id);
    s = patch(s, others[0]!.id, { building: true });
    s = patch(s, others[1]!.id, { morale: 5 });
    s = patch(s, others[2]!.id, { locked: true });
    const list = workerCandidates(s, hydro.id);
    const ids = list.map((c) => c.colonistId);
    expect(ids).not.toContain(others[0]!.id);
    expect(ids).not.toContain(others[1]!.id);
    expect(list.find((c) => c.colonistId === others[2]!.id)?.locked).toBe(true);
    for (let i = 1; i < list.length; i++) {
      const [p, q] = [list[i - 1]!, list[i]!];
      expect(p.fit).toBeGreaterThanOrEqual(q.fit);
      if (p.fit === q.fit) expect(Number(p.free)).toBeGreaterThanOrEqual(Number(q.free));
    }
  });

  it('has no worker candidates for a full room, a room without workers or one under construction', () => {
    expect(workerCandidates(start, hydro.id)).toEqual([]);
    const quarters = start.rooms.find((r) => r.type === 'quarters')!;
    expect(workerCandidates(start, quarters.id)).toEqual([]);
    const building = {
      ...base,
      rooms: base.rooms.map((r) =>
        r.id === hydro.id
          ? { ...r, construction: { kind: 'build' as const, remaining: 5, builderId: idle.id } }
          : r,
      ),
    };
    expect(workerCandidates(building, hydro.id)).toEqual([]);
  });

  it('builds roster rows in every sort order', () => {
    const ids = base.colonists.map((c) => c.id);
    const s = patch(patch(base, ids[0]!, { morale: 12 }), ids[1]!, { morale: 90 });
    expect(rosterRows(s, 'name')).toHaveLength(20);
    const names = rosterRows(s, 'name').map((r) => r.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const morale = rosterRows(s, 'morale');
    expect(morale[0]!.colonistId).toBe(ids[0]);
    expect(morale[0]!.striking).toBe(true);
    expect(morale.map((r) => r.morale)).toEqual(
      [...morale.map((r) => r.morale)].sort((a, b) => a - b),
    );
    const idleFirst = rosterRows(s, 'idle');
    const firstWorking = idleFirst.findIndex((r) => !r.idle && !r.striking);
    expect(idleFirst.slice(firstWorking).every((r) => !r.idle || r.striking)).toBe(true);
    const job = rosterRows(s, 'job').map((r) => r.job);
    expect(job).toEqual([...job].sort((a, b) => a.localeCompare(b)));
    const locked = rosterRows(patch(s, ids[3]!, { locked: true }), 'name').find(
      (r) => r.colonistId === ids[3],
    )!;
    expect(locked.locked).toBe(true);
    expect(locked.best.level).toBe(Math.max(...Object.values(s.colonists[3]!.skills)));
  });

  it('counts the colonists whose job changed', () => {
    const after = patch(base, idle.id, { roomId: hydro.id });
    expect(changedJobs(base, after)).toBe(1);
    expect(changedJobs(base, base)).toBe(0);
  });
});

describe('colonist sheet', () => {
  const s = createColony(7, 0);
  const first = s.colonists[0]!.id;
  const last = s.colonists[19]!.id;
  it('explains the morale target', () => {
    const why = moraleWhy(s, first)!;
    expect(why.target).toBe(
      Math.min(
        100,
        why.parts.reduce((n, p) => n + p.amount, 0),
      ),
    );
    expect(why.parts[0]).toMatchObject({ key: 'ui.colony.people.why_base', amount: 50 });
    const starving = moraleWhy({ ...s, hungry: true }, first)!;
    expect(starving.parts.some((p) => p.key === 'ui.colony.people.why_hungry')).toBe(true);
    const lastNoBed = moraleWhy(s, last)!;
    expect(lastNoBed.parts.some((p) => p.key === 'ui.colony.people.why_no_bed')).toBe(true);
  });

  it('shows all five skills, three traits with descriptions, and the job', () => {
    const rows = colonistRows(s, first)!;
    expect(rows[0]!.text).toBe(fullName(s.colonists[0]!));
    const skillNames = ['engineering', 'combat', 'medicine', 'agriculture', 'command'].map((id) =>
      t(`skill.${id}.name`),
    );
    expect(rows.filter((r) => skillNames.includes(r.text))).toHaveLength(5);
    const heads = rows.findIndex((r) => r.kind === 'head');
    expect(rows.slice(heads, heads + 7).filter((r) => r.kind === 'text')).toHaveLength(3);
  });
});
