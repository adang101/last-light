import { describe, expect, it } from 'vitest';
import {
  countdownText,
  lastShuttleRun,
  secondsToRun,
  shuttleCargo,
  stripModel,
  stripNeedsLayout,
} from '../../src/game/eden/shuttleStrip';
import { t } from '../../src/i18n';
import { planShuttleRun } from '../../src/shared/eden/shuttle';
import { simulate } from '../../src/shared/colony';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony';
import { founded, must, settle, stepTo } from '../eden/helpers';

const MIN = 60_000;

function state(): ColonyState {
  const { s } = founded(1, 100); // nextRun 180
  return s;
}

describe('the countdown', () => {
  it('counts server seconds to the next run, never below zero', () => {
    const s = state();
    expect(s.eden.shuttle.nextRun).toBe(180);
    expect(secondsToRun(s, 100 * MIN)).toBe(80 * 60);
    expect(secondsToRun(s, 100 * MIN + 30_500)).toBe(80 * 60 - 30);
    expect(secondsToRun(s, 180 * MIN)).toBe(0);
    expect(secondsToRun(s, 500 * MIN)).toBe(0);
  });

  it('reads the server clock only: the device clock is not an input', () => {
    const s = state();
    const before = Date.now;
    Date.now = () => 0; // a wrong device clock changes nothing
    expect(secondsToRun(s, 100 * MIN)).toBe(4800);
    Date.now = before;
  });

  it('formats hours and minutes, minutes and seconds, then seconds', () => {
    expect(countdownText(2 * 3600 + 59 * 60 + 12)).toBe('2h 59m');
    expect(countdownText(3600)).toBe('1h 0m');
    expect(countdownText(4 * 60 + 5)).toBe('4m 05s');
    expect(countdownText(59)).toBe('59s');
    expect(countdownText(0)).toBe('0s');
    expect(countdownText(-3)).toBe('0s');
  });

  it('says departing when a run is due, and counts down otherwise', () => {
    const s = state();
    expect(stripModel(s, 100 * MIN, null).countdown).toBe(
      t('ui.eden.shuttle.next', { time: '1h 20m' }),
    );
    const due = stripModel(s, 180 * MIN, null);
    expect(due.countdown).toBe(t('ui.eden.shuttle.departing'));
    expect(due.due).toBe(true);
  });

  it('follows the simulation: after a run the next one is 180 minutes on', () => {
    const { s } = founded(1, 100);
    const after = simulate(s, 181).state;
    expect(after.eden.shuttle.nextRun).toBe(360);
    expect(secondsToRun(after, 181 * MIN)).toBe(179 * 60);
  });
});

describe('the strip lays out again only when its shape can change', () => {
  it('a ticking countdown never needs a layout; a new manifest, cargo or last run does', () => {
    const { s } = founded(1, 100);
    const a = stripModel(s, 100 * MIN, null);
    const b = stripModel(s, 100 * MIN + 1000, null);
    expect(b.countdown).not.toBe(a.countdown);
    expect(stripNeedsLayout(a, b)).toBe(false);
    expect(stripNeedsLayout(a, { ...a, cargo: 'x' })).toBe(true);
    expect(stripNeedsLayout(a, { ...a, manifest: 'x' })).toBe(true);
    expect(stripNeedsLayout(a, { ...a, last: 'x' })).toBe(true);
  });
});

describe('what the run carries', () => {
  it('counts the queued colonists down and up', () => {
    const { s, id } = founded(1, 100);
    const ship = s.colonists.map((c) => c.id);
    let q = must(s, { type: 'sendDown', colonistIds: ship.slice(0, 3), settlementId: id });
    settle(q, id, 0);
    const first = q.colonists.find((c) => c.id === ship[5])!;
    first.settlementId = id;
    q = must(q, { type: 'recall', colonistIds: [first.id] });
    expect(stripModel(q, 100 * MIN, null).manifest).toBe(
      t('ui.eden.shuttle.manifest', { down: 3, up: 1 }),
    );
  });

  it('previews the cargo exactly as the run ships it (reserve and ship room)', () => {
    const { s, id } = founded(1, 100);
    settle(s, id, 4);
    const home = s.eden.settlements[0]!;
    home.stockpile.rations = 100;
    home.stockpile.alloys = 55.9;
    home.stockpile.data = 0.4;
    s.resources.rations = 0;
    s.resources.alloys = 0;
    const cargo = shuttleCargo(s);
    expect(cargo.rations).toBe(100 - 4 * 6); // 6 hours of upkeep stay
    expect(cargo.alloys).toBe(55);
    expect(cargo.data).toBe(0);
    // the preview equals what the real run delivers
    const flown = simulate(
      { ...s, eden: { ...s.eden, shuttle: { ...s.eden.shuttle, nextRun: 180 } } },
      180,
    );
    const run = flown.events.find((e) => e.type === 'shuttle_run');
    expect(run?.type === 'shuttle_run' && run.delivered.alloys).toBe(55);
    expect(run?.type === 'shuttle_run' && run.delivered.rations).toBeGreaterThanOrEqual(
      cargo.rations - 1,
    );
  });

  it('counts the reserve on the population after the queued colonists land', () => {
    const { s, id } = founded(1, 179);
    settle(s, id, 2);
    s.eden.settlements[0]!.stockpile.rations = 100;
    s.resources.rations = 0;
    const aboard = s.colonists
      .filter((c) => c.settlementId === null && !c.building)
      .slice(0, 4)
      .map((c) => c.id);
    const q = must(s, { type: 'sendDown', colonistIds: aboard, settlementId: id }, 179);
    q.eden.settlements[0]!.stockpile.rations = 100;
    q.resources.rations = 0;
    const preview = shuttleCargo(q);
    const plan = planShuttleRun(q);
    expect(plan.down.length).toBeGreaterThan(0);
    const pop = 2 + plan.down.length;
    expect(preview.rations).toBe(100 - pop * 6);
    const run = simulate(q, 180).events.find((e) => e.type === 'shuttle_run');
    expect(run?.type === 'shuttle_run' && run.delivered).toEqual(preview);
  });

  it('previews no fraction the run will not ship: the ship holds 999.4 of 1000', () => {
    const { s, id } = founded(1, 179);
    settle(s, id, 2);
    s.eden.settlements[0]!.stockpile.alloys = 50;
    s.resources.alloys = 999.4;
    const preview = shuttleCargo(s);
    expect(preview.alloys).toBe(0);
    expect(Number.isInteger(preview.alloys)).toBe(true);
    const run = simulate(s, 180).events.find((e) => e.type === 'shuttle_run');
    expect(run?.type === 'shuttle_run' && run.delivered.alloys).toBe(0);
    expect(stripModel(s, 179 * MIN, null).cargo).toBe(t('ui.eden.shuttle.cargo_none'));
  });

  it('is limited by the room left in the ship stores', () => {
    const { s, id } = founded(1, 100);
    const home = s.eden.settlements[0]!;
    home.stockpile.alloys = 400;
    s.resources.alloys = 10_000;
    expect(shuttleCargo(s).alloys).toBe(0);
    void id;
  });

  it('puts it in words, or says none yet', () => {
    const { s, id } = founded(1, 100);
    expect(stripModel(s, 100 * MIN, null).cargo).toBe(t('ui.eden.shuttle.cargo_none'));
    settle(s, id, 2);
    s.eden.settlements[0]!.stockpile.alloys = 70;
    s.resources.alloys = 0;
    expect(stripModel(s, 100 * MIN, null).cargo).toBe(
      t('ui.eden.shuttle.cargo', { list: '+70 Alloys' }),
    );
  });
});

describe('the last run', () => {
  it('finds the latest shuttle_run event and says what it delivered', () => {
    const { s, id } = founded(1, 100);
    const ship = s.colonists.map((c) => c.id);
    let q = must(s, { type: 'sendDown', colonistIds: ship.slice(0, 2), settlementId: id });
    q.eden.settlements[0]!.stockpile.alloys = 90;
    q.resources.alloys = 0;
    const run = stepTo(q, 181);
    q = run.state;
    const last = lastShuttleRun(run.events);
    expect(last).not.toBeNull();
    expect(last!.minute).toBe(180);
    expect(last!.down).toHaveLength(2);
    expect(stripModel(q, 181 * MIN, last).last).toBe(
      t('ui.eden.shuttle.last', { list: '+90 Alloys', down: 2, up: 0 }),
    );
  });

  it('is null (and silent) before any run', () => {
    const events: ColonyEvent[] = [{ type: 'fed', minute: 5 }];
    expect(lastShuttleRun(events)).toBeNull();
    expect(lastShuttleRun([])).toBeNull();
    expect(stripModel(state(), 100 * MIN, null).last).toBeNull();
  });

  it('says nothing shipped for an empty run', () => {
    const run: ColonyEvent = {
      type: 'shuttle_run',
      minute: 180,
      delivered: { rations: 0, alloys: 0, data: 0, cryo: 0 },
      down: [],
      up: ['c1'],
    };
    expect(stripModel(state(), 100 * MIN, run).last).toBe(
      t('ui.eden.shuttle.last', { list: t('ui.eden.shuttle.last_empty'), down: 0, up: 1 }),
    );
  });
});
