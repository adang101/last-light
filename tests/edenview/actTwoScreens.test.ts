/** The M4f screens: the hex sheet's founding offer, and the strip and Shuttle Bay with two shuttles. */
import { describe, expect, it } from 'vitest';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { shuttleBayModel } from '../../src/game/eden/shuttleBay';
import { stripModel } from '../../src/game/eden/shuttleStrip';
import { t } from '../../src/i18n';
import type { ColonyState } from '../../src/shared/colony';
import { interceptionOdds } from '../../src/shared/eden/shuttle';
import { actTwo } from '../eden/actTwoBoard';

const MIN = 60_000;

describe('founding on the hex sheet', () => {
  it('is offered up to the act’s cap, at the price the rules charge', () => {
    const { s } = actTwo(1);
    const base = s.eden.settlements[0]!;
    for (let i = 0; i < 2; i++) {
      s.eden.settlements.push({ ...structuredClone(base), id: `x${i}`, q: 20 + i, held: [] });
    }
    s.research.done.push('settler_charter');
    const h = s.eden.hexes.find((x) => x.region === 'silverrun_basin' && !x.feature)!;
    h.revealed = true;
    const offer = hexSheetModel(s, `${h.q},${h.r}`, s.minute)!.actions.find(
      (a) => a.id === 'found',
    );
    expect(offer).toMatchObject({ vars: { cost: 200 } });
  });
});

describe('two shuttles', () => {
  function two(): ColonyState {
    const { s } = actTwo(1);
    s.eden.shuttle.second = { flyAt: null, readyAt: 0, destroyed: false };
    return s;
  }

  it('show each run’s own odds', () => {
    const s = two();
    s.eden.shuttle.upgrades = [];
    const model = stripModel(s, s.minute * MIN, null);
    const lines = model.odds.split('\n');
    expect(lines).toHaveLength(2);
    const second = interceptionOdds(s, s.eden.shuttle.nextRun, false, undefined, 2).chance;
    expect(lines[1]).toContain(`Shuttle 2: interception chance ${second}%`);
  });

  it('are not called grounded while one flies', () => {
    const s = two();
    s.eden.shuttle.destroyed = true;
    const model = stripModel(s, s.minute * MIN, null);
    expect(model.countdown).not.toBe(t('ui.eden.shuttle.down'));
    expect(model.line).toContain(model.countdown);
    expect(model.line).not.toContain('grounded');
    expect(model.status).toContain('Shuttle 1 shot down');
    expect(model.grounded).toBe(true); // the Bay still asks for the rebuild
    expect(model.odds).toContain('Shuttle 2');
    expect(model.odds).not.toContain('Shuttle 1');
    const bay = shuttleBayModel(s, s.minute);
    const words = bay.rows.map((r) => ('text' in r ? r.text : '')).join('\n');
    expect(words).not.toContain('grounded');
    expect(words).toContain('Shuttle 2: Shuttle ready.');
    expect(bay.actions.some((a) => a.id === 'rebuild')).toBe(true);
  });

  it('offer the Bay’s rebuild when the second is lost, and say grounded only when both are', () => {
    const s = two();
    s.eden.shuttle.second!.destroyed = true;
    expect(shuttleBayModel(s, s.minute).actions.some((a) => a.id === 'rebuild')).toBe(true);
    s.eden.shuttle.destroyed = true;
    expect(stripModel(s, s.minute * MIN, null).countdown).toBe(t('ui.eden.shuttle.down'));
  });
});
