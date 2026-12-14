/** Client helpers must not treat colonists on Eden, or queued for the shuttle, as idle ship crew. */
import { describe, expect, it } from 'vitest';
import { RATIONS_PER_COLONIST_HOUR } from '../../src/data/colony/balance';
import { t } from '../../src/i18n';
import { rosterRows, workerCandidates } from '../../src/game/colony/assignPlan';
import { pickBuilder } from '../../src/game/colony/buildPlan';
import { planActors } from '../../src/game/colony/colonyActors';
import { jobText, moraleWhy } from '../../src/game/colony/colonyText';
import { TIPS, rationsNetPerHour } from '../../src/game/colony/tips';
import {
  cloneState,
  createColony,
  isAboard,
  summarizeRow,
  serializeColony,
} from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { must } from '../eden/helpers';

/** The starting colony, founded, with c-first on Eden and the next one queued for the shuttle. */
function split(): { s: ColonyState; onEden: string; queued: string } {
  let s = cloneState(createColony(7, 0));
  s = must(s, { type: 'found', q: 0, r: 0 });
  const id = s.eden.settlements[0]!.id;
  const [a, b] = s.colonists;
  a!.roomId = null;
  a!.settlementId = id;
  b!.roomId = null;
  s.eden.shuttle.down.push(b!.id);
  s.eden.shuttle.bound[b!.id] = id;
  return { s, onEden: a!.id, queued: b!.id };
}

describe('isAboard', () => {
  it('is false on Eden and in the shuttle queue, true for the crew', () => {
    const { s, onEden, queued } = split();
    const by = (id: string) => s.colonists.find((c) => c.id === id)!;
    expect(isAboard(s, by(onEden))).toBe(false);
    expect(isAboard(s, by(queued))).toBe(false);
    expect(s.colonists.filter((c) => isAboard(s, c)).length).toBe(s.colonists.length - 2);
  });
});

describe('client helpers skip colonists who are not aboard', () => {
  it('pickBuilder never picks them', () => {
    const { s, onEden, queued } = split();
    for (const c of s.colonists) if (c.id !== onEden && c.id !== queued) c.roomId = 'r1';
    const pick = pickBuilder(s);
    expect(pick).not.toBeNull();
    expect([onEden, queued]).not.toContain(pick);
    for (const c of s.colonists) if (c.id !== onEden && c.id !== queued) c.building = true;
    expect(pickBuilder(s)).toBeNull();
  });

  it('workerCandidates and rosterRows leave them out of the idle crew', () => {
    const { s, onEden, queued } = split();
    const room = s.rooms.find((r) => r.type === 'hydroponics')!;
    for (const c of s.colonists) if (c.roomId === room.id) c.roomId = null;
    const ids = workerCandidates(s, room.id).map((w) => w.colonistId);
    expect(ids).not.toContain(onEden);
    expect(ids).not.toContain(queued);
    const rows = rosterRows(s, 'idle');
    expect(rows).toHaveLength(s.colonists.length); // still listed
    expect(rows.find((r) => r.colonistId === onEden)!.idle).toBe(false);
    expect(rows.find((r) => r.colonistId === queued)!.idle).toBe(false);
  });

  it('jobText says where they are', () => {
    const { s, onEden, queued } = split();
    const by = (id: string) => s.colonists.find((c) => c.id === id)!;
    expect(jobText(s, by(onEden))).toBe(
      t('ui.colony.job_on_eden', { settlement: t('eden.settlement.landfall') }),
    );
    expect(jobText(s, by(onEden))).toMatch(/^On Eden · /);
    expect(jobText(s, by(queued))).toBe('Waiting for the shuttle');
  });

  it('the ration tip counts only the crew who eat from the ship; the idle tip ignores Eden', () => {
    const { s, onEden } = split();
    const homeAgain = cloneState(s);
    homeAgain.colonists.find((c) => c.id === onEden)!.settlementId = null;
    // The settler eats from Eden's stockpile: putting them back aboard costs the ship one colonist's hourly ration.
    expect(rationsNetPerHour(homeAgain) - rationsNetPerHour(s)).toBe(-RATIONS_PER_COLONIST_HOUR);
    const idle = TIPS.find((x) => x.id === 'idle')!;
    for (const c of s.colonists) if (c.id !== s.eden.shuttle.down[0]) c.roomId = 'r1'; // everyone aboard has a post
    expect(
      idle.when(s, { busy: false, elapsedMs: 0, hasSelected: true, builtSomething: false }),
    ).toBe(false);
  });

  it('are not drawn aboard', () => {
    const { s, onEden, queued } = split();
    const plans = planActors(s);
    expect(plans.has(onEden)).toBe(false);
    expect(plans.has(queued)).toBe(false);
    expect(plans.size).toBe(s.colonists.length - 2);
  });

  it('the slot summary still counts every colonist', () => {
    const { s } = split();
    const sum = summarizeRow({
      state: serializeColony(s),
      minute: 0,
      seq: 0,
      version: 2,
      updatedMs: 0,
    });
    expect(sum!.colonists).toBe(s.colonists.length);
  });

  it('moraleWhy mirrors beds per colonist', () => {
    const { s } = split();
    const id = s.eden.settlements[0]!.id;
    const ids: string[] = [];
    for (const c of s.colonists) {
      if (ids.length >= 14) break;
      if (c.settlementId !== null || s.eden.shuttle.down.includes(c.id)) continue;
      c.settlementId = id;
      ids.push(c.id);
    }
    const living = s.colonists.filter((c) => c.settlementId === id).map((c) => c.id);
    const order = [...living].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    const bed = (c: string) =>
      moraleWhy(s, c)!.parts.some((p) => p.key === 'ui.colony.people.why_bed');
    expect(order.slice(0, 12).every(bed)).toBe(true);
    expect(order.slice(12).some(bed)).toBe(false);
  });

  it('the plural line is right for one colonist', () => {
    expect(t('colony.report.shuttle_people', { down: 1, up: 2 })).toBe(
      '1 colonist down, 2 colonists up',
    );
  });
});
