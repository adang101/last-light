/**
 * Covering fire on the shuttle strip (M4c screens): the run order is offered once a Point Defense is built, says what
 * it costs (Point Defense offline 30 minutes after the run) and when it cannot go, and the frames over the shuttle.
 */
import { describe, expect, it } from 'vitest';
import { COVERING_FIRE_MINUTES } from '../../src/data/vault/balance';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import { cloneState } from '../../src/shared/colony/state';
import { t } from '../../src/i18n';
import { orderOptions, orderSig, stripModel } from '../../src/game/eden/shuttleStrip';
import { edenKeys } from '../../src/game/eden/art';
import { spanText } from '../../src/game/squads/squadText';
import { addDefense, scenario } from '../vault/scenarios';

const ship = () => {
  const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
  addDefense(s);
  markSeen(s, s.minute);
  return s;
};
const covering = (s: ReturnType<typeof ship>) =>
  orderOptions(s, s.eden.shuttle.nextRun, false).find((o) => o.id === 'covering');

describe('the Covering fire order', () => {
  it('is not offered without a Point Defense, and the three plain orders are unchanged', () => {
    const bare = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
    expect(orderOptions(bare, bare.eden.shuttle.nextRun, false).map((o) => o.id)).toEqual([
      'standard',
      'burn',
      'chaff',
    ]);
  });

  it('is offered with a staffed Point Defense, free, and says what it costs the ship', () => {
    const s = ship();
    const o = covering(s)!;
    expect(o.enabled).toBe(true);
    expect(o.selected).toBe(false);
    expect(o.note).toBe(t('ui.eden.covering.ready', { n: COVERING_FIRE_MINUTES }));
    expect(o.detail).toContain('free');
    expect(o.icon).toBe(edenKeys.runOrder('covering'));
    // the chance it gives is the plain chance less 8 points (or the 2% floor)
    const plain = orderOptions(s, s.eden.shuttle.nextRun, false)[0]!;
    const num = (x: string) => Number(/(\d+)%/.exec(x)![1]);
    expect(num(o.detail)).toBe(Math.max(2, num(plain.detail) - 8));
  });

  it('cannot be chosen without crew at the Point Defense, or while the rooms are offline', () => {
    const s = ship();
    const pd = s.rooms.find((r) => r.type === 'point_defense')!;
    const cooling = cloneState(s);
    cooling.vault.coveringUntil = cooling.minute + 12;
    expect(covering(cooling)!.enabled).toBe(false);
    expect(covering(cooling)!.note).toBe(t('ui.eden.covering.cooling', { span: spanText(12) }));
    for (const c of s.colonists) if (c.roomId === pd.id) c.roomId = null;
    expect(covering(s)!.enabled).toBe(false);
    expect(covering(s)!.note).toBe(t('ui.eden.covering.needs'));
  });

  it('shows as the chosen order on the strip once set, and the strip redraws for it', () => {
    const s = ship();
    const before = stripModel(s, s.minute * 60_000, null);
    const r = applyAction(s, { type: 'runOrder', order: 'covering' }, s.minute);
    expect(r.ok).toBe(true);
    markSeen(r.state, r.state.eden.shuttle.nextRun);
    const after = stripModel(r.state, r.state.minute * 60_000, null);
    expect(after.orders.find((o) => o.selected)!.id).toBe('covering');
    expect(orderSig(after)).not.toBe(orderSig(before));
    expect(after.odds).toMatch(/order .8/);
  });
});
