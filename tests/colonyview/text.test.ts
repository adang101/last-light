import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import { applyAction, createColony, simulate } from '../../src/shared/colony';
import type { ColonyEvent } from '../../src/shared/colony';
import { planActors } from '../../src/game/colony/colonyActors';
import {
  colonistRows,
  constructionProgress,
  eventText,
  fullName,
  roomRows,
  topBarModel,
} from '../../src/game/colony/colonyText';
import { roomRect } from '../../src/game/colony/layout';

describe('colony view text and plans', () => {
  const state = createColony(7, 0);
  const find = (type: string) => state.rooms.find((r) => r.type === type)!;

  it('builds the top bar model: stock with caps, power, beds and hunger', () => {
    const m = topBarModel(state);
    expect(m.stock.map((s) => s.id)).toEqual(['rations', 'alloys', 'data', 'cryo']);
    expect(m.stock[0]).toEqual({ id: 'rations', amount: 300, cap: 1000 });
    expect(m.stock[3]).toEqual({ id: 'cryo', amount: 25, cap: 500 });
    expect(m.colonists).toBe(20);
    expect(m.beds).toBe(16);
    expect(m.power.short).toBe(false);
    expect(m.power.supply).toBeGreaterThan(m.power.demand);
    expect(m.hungry).toBe(false);
    // no reactor: demand beats supply, which the bar shows as short
    const dark = applyAction(state, { type: 'demolish', roomId: find('reactor').id }, 0).state;
    expect(topBarModel(dark).power).toMatchObject({ supply: 0, short: true });
    const starving = { ...state, hungry: true };
    expect(topBarModel(starving).hungry).toBe(true);
  });

  it('describes a working room with workers by name and fit, output and tray', () => {
    const run = simulate(state, 120).state;
    const room = run.rooms.find((r) => r.type === 'hydroponics')!;
    const rows = roomRows(run, room.id)!;
    expect(rows[0]).toEqual({ kind: 'title', text: 'Hydroponics' });
    const flat = rows.map((r) => `${r.text}|${r.value ?? ''}`).join('\n');
    expect(flat).toContain('Tier 1 · 1 cell');
    expect(flat).toContain('Output per hour');
    expect(flat).toMatch(/Tray\|\d+ \/ \d+ Rations/);
    expect(flat).toContain('Workers 2 / 2');
    const workers = run.colonists.filter((c) => c.roomId === room.id);
    for (const w of workers) expect(flat).toContain(fullName(w));
    expect(flat).toMatch(/Agriculture \d+ · fit \d/);
  });

  it('shows construction progress and the builder', () => {
    const free = state.colonists.find((c) => c.roomId === null)!;
    const built = applyAction(
      state,
      { type: 'build', roomType: 'lab', layer: 1, x: 5, cells: 2, builderId: free.id },
      0,
    );
    expect(built.ok).toBe(true);
    const lab = built.state.rooms.find((r) => r.type === 'lab')!;
    expect(constructionProgress(lab)).toBeCloseTo(0);
    const rows = roomRows(built.state, lab.id)!;
    expect(rows.some((r) => r.text === 'Under construction')).toBe(true);
    expect(rows.some((r) => r.kind === 'bar')).toBe(true);
    expect(rows.find((r) => r.text === 'Builder')?.value).toBe(fullName(free));
    const half = simulate(built.state, 7).state;
    expect(constructionProgress(half.rooms.find((r) => r.id === lab.id)!)).toBeGreaterThan(0.3);
    expect(roomRows(state, 'nope')).toBeNull();
  });

  it('reports a shut-down room', () => {
    const dark = applyAction(state, { type: 'demolish', roomId: find('reactor').id }, 0).state;
    const run = simulate(dark, 5).state;
    const hydro = run.rooms.find((r) => r.type === 'hydroponics')!;
    expect(hydro.powered).toBe(false);
    const rows = roomRows(run, hydro.id)!;
    expect(rows.some((r) => r.kind === 'warn' && r.text.includes(t('ui.colony.power_off')))).toBe(
      true,
    );
  });

  it('describes a colonist: name, age, traits with descriptions, skills, morale and job', () => {
    const c = state.colonists.find((x) => x.roomId !== null)!;
    const rows = colonistRows(state, c.id)!;
    expect(rows[0]).toEqual({ kind: 'title', text: fullName(c) });
    const flat = rows.map((r) => `${r.text}|${r.value ?? ''}`).join('\n');
    expect(flat).toContain(`Age|${c.age}`);
    for (const id of c.traits) {
      expect(flat).toContain(t(`trait.${id}.name`));
      expect(flat).toContain(t(`trait.${id}.desc`));
    }
    for (const skill of ['Engineering', 'Combat', 'Medicine', 'Agriculture', 'Command']) {
      expect(flat).toContain(skill);
    }
    expect(flat).toMatch(/Morale\|\d+ \/ 100/);
    expect(flat).toMatch(/Job\|Working in /);
    expect(colonistRows(state, 'nope')).toBeNull();
  });

  it('words every event kind', () => {
    const room = state.rooms[0]!;
    const c = state.colonists[0]!;
    const events: ColonyEvent[] = [
      { type: 'tray_full', minute: 1, roomId: room.id },
      { type: 'build_done', minute: 1, roomId: room.id },
      { type: 'upgrade_done', minute: 1, roomId: room.id },
      { type: 'dig_done', minute: 1, layer: 3 },
      { type: 'power_shortage', minute: 1, roomIds: [room.id] },
      { type: 'power_restored', minute: 1 },
      { type: 'hungry', minute: 1 },
      { type: 'fed', minute: 1 },
      { type: 'strike', minute: 1, colonistId: c.id },
      { type: 'strike_end', minute: 1, colonistId: c.id },
      { type: 'cryo_gift', minute: 1, amount: 5 },
      { type: 'collected', minute: 1, roomId: room.id, resource: 'data', amount: 12.4 },
    ];
    for (const e of events) {
      const text = eventText(e, state);
      expect(text, e.type).not.toMatch(/colony\.event|\{|\?/);
    }
    expect(eventText(events[3], state)).toBe('Deck 3 is restored.');
  });

  it('plans colonists: workers in their room, idle ones in the bunker, quarters or mess hall', () => {
    const plans = planActors(state);
    expect(plans.size).toBe(20);
    for (const c of state.colonists) {
      const plan = plans.get(c.id)!;
      const room = state.rooms.find((r) => r.id === plan.roomId)!;
      const rect = roomRect(room);
      expect(plan.x0).toBeGreaterThanOrEqual(rect.x);
      expect(plan.x1).toBeLessThanOrEqual(rect.x + rect.w);
      expect(plan.layer).toBe(room.layer);
      if (c.roomId) expect(plan.roomId).toBe(c.roomId);
      else expect(['command_bunker', 'quarters', 'mess_hall']).toContain(room.type);
    }
  });

  it('keeps builders still at their construction', () => {
    const free = state.colonists.find((c) => c.roomId === null)!;
    const built = applyAction(
      state,
      { type: 'build', roomType: 'lab', layer: 1, x: 5, cells: 2, builderId: free.id },
      0,
    ).state;
    const plan = planActors(built).get(free.id)!;
    const lab = built.rooms.find((r) => r.type === 'lab')!;
    expect(plan.roomId).toBe(lab.id);
    expect(plan.wander).toBe(false);
    expect(plan.x0).toBe(plan.x1);
  });
});
