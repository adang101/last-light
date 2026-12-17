import { describe, expect, it } from 'vitest';
import { OFFICERS, TRUST_HIGH, TRUST_LOW, TRUST_SILENT } from '../../src/data/campaign/trust';
import { hasKey } from '../../src/i18n';
import {
  aimBonus,
  autoPoints,
  bridgeCap,
  bridgeResponders,
  craftCostFactor,
  haleWill,
  medbaySpeed,
  moveTrust,
  newTrust,
  trustView,
} from '../../src/shared/campaign';
import { resolveEvent } from '../../src/shared/campaign';
import { simulate } from '../../src/shared/colony/sim';
import { briefings, recommendedNode, researchView } from '../../src/shared/research';
import { battleBonuses } from '../../src/shared/research/bonuses';
import { queue, research, researchColony } from './helpers';

describe('the trust meter', () => {
  it('starts at 50 for all five officers and is kept between 0 and 100', () => {
    const s = researchColony();
    expect(Object.keys(newTrust()).sort()).toEqual([...OFFICERS].sort());
    for (const o of OFFICERS) expect(s.campaign.trust[o]).toBe(50);
    moveTrust(s, 'wren', 80, 'story', 0);
    expect(s.campaign.trust.wren).toBe(100);
    moveTrust(s, 'wren', -300, 'story', 0);
    expect(s.campaign.trust.wren).toBe(0);
  });

  it('says so in an event when it moves', () => {
    const s = researchColony();
    const events: Parameters<typeof moveTrust>[5] = [];
    moveTrust(s, 'takeda', 10, 'story', 5, events);
    expect(events).toEqual([
      { type: 'trust_changed', minute: 5, who: 'takeda', from: 50, to: 60, why: 'story' },
    ]);
    const none: NonNullable<Parameters<typeof moveTrust>[5]> = [];
    moveTrust(s, 'takeda', 0, 'story', 5, none);
    expect(none).toEqual([]);
  });

  it("switches the officers' bonuses on at High (70) and off below", () => {
    const s = researchColony();
    expect(aimBonus(s)).toBe(0);
    expect(autoPoints(s)).toBe(0);
    expect(medbaySpeed(s)).toBe(0);
    expect(craftCostFactor(s)).toBe(1);
    expect(bridgeResponders(s, 2)).toBe(2);
    expect(bridgeCap(s, 30)).toBe(30);
    expect(haleWill(s)).toBe(0);
    for (const o of OFFICERS) s.campaign.trust[o] = TRUST_HIGH;
    expect(aimBonus(s)).toBe(5);
    expect(autoPoints(s)).toBe(2);
    expect(medbaySpeed(s)).toBe(0.25);
    expect(craftCostFactor(s)).toBe(0.85);
    expect(bridgeResponders(s, 2)).toBe(3);
    expect(bridgeCap(s, 30)).toBe(40);
    expect(haleWill(s)).toBe(10);
    expect(battleBonuses(s, []).aim).toBe(5);
    s.campaign.trust.okafor = TRUST_HIGH - 1;
    expect(aimBonus(s)).toBe(0);
  });

  it('trustView lists every officer with their level and text keys', () => {
    const s = researchColony();
    s.campaign.trust.moreau = TRUST_LOW;
    s.campaign.trust.hale = 90;
    const view = trustView(s);
    expect(view.map((v) => v.officer)).toEqual([...OFFICERS]);
    expect(view.find((v) => v.officer === 'moreau')).toMatchObject({ level: 'low', slow: true });
    expect(view.find((v) => v.officer === 'hale')).toMatchObject({ level: 'high', bonusOn: true });
    for (const v of view) {
      for (const k of [v.nameKey, v.bonusKey, v.lowKey]) expect(hasKey(k), k).toBe(true);
    }
  });
});

describe('story choices', () => {
  it("an event point is 5 trust, in the choice's officer", () => {
    const s = researchColony();
    s.campaign.events.pending = { id: 'wren_static', since: 0 };
    const events: Parameters<typeof resolveEvent>[3] = [];
    resolveEvent(s, 0, 10, events);
    expect(s.campaign.trust.wren).toBe(55);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'trust_changed',
        who: 'wren',
        from: 50,
        to: 55,
        why: 'event',
      }),
    );
  });
});

describe('briefings', () => {
  it('each officer with a tree recommends the first open node of it, and hold back at 10 or less', () => {
    const s = researchColony();
    expect(recommendedNode(s, 'okafor')).toBe('fireteam_doctrine');
    expect(recommendedNode(s, 'takeda')).toBe('hydroponics_ii');
    const cards = briefings(s);
    expect(cards.map((c) => c.officer)).toEqual(['okafor', 'takeda', 'moreau', 'wren']);
    expect(cards.every((c) => c.reason === 'recommend')).toBe(true);
    for (const c of cards) expect(hasKey(c.textKey), c.textKey).toBe(true);
    s.campaign.trust.takeda = TRUST_SILENT;
    expect(briefings(s).find((c) => c.officer === 'takeda')).toMatchObject({ reason: 'silent' });
    s.campaign.unlocks = ['research'];
    expect(briefings(s).every((c) => c.reason === 'closed')).toBe(true);
  });

  it('never recommend an exclusive choice or a node that is taken', () => {
    const s = researchColony(2);
    const done = research(s, 'hydroponics_ii');
    expect(recommendedNode(done, 'takeda')).toBe('field_hospital');
    const queued = queue(s, 'hydroponics_ii').state;
    expect(recommendedNode(queued, 'takeda')).toBe('field_hospital');
    expect(researchView(s).trees.length).toBe(4);
  });

  it('starting the recommended node gives +3 trust, and finishing a node +1', () => {
    const s = researchColony();
    expect(recommendedNode(s, 'takeda')).toBe('hydroponics_ii');
    const started = queue(s, 'hydroponics_ii').state;
    expect(started.campaign.trust.takeda).toBe(53);
    const end = simulate(started, started.minute + 30).state;
    expect(end.campaign.trust.takeda).toBe(54);
    // A node that was not the advice moves only the finish.
    const other = queue(s, 'field_hospital').state;
    expect(other.campaign.trust.takeda).toBe(50);
    expect(simulate(other, other.minute + 30).state.campaign.trust.takeda).toBe(51);
  });

  it('the advice bonus counts once per briefing: queuing the tree in table order earns the +3 for the first node only', () => {
    const s = researchColony();
    s.resources.data = 5000;
    const first = recommendedNode(s, 'takeda')!;
    const one = queue(s, first).state;
    const next = recommendedNode(one, 'takeda')!;
    expect(next).not.toBe(first);
    const two = queue(one, next).state;
    expect([...two.research.queue, ...two.research.active].length).toBe(2);
    expect(two.research.queue.every((q) => q.rec !== true)).toBe(true);
    expect(two.campaign.trust.takeda).toBe(53);
    // once the tree is free again, the next briefing counts again
    const idle = simulate(two, two.minute + 24 * 60).state;
    expect(idle.research.queue.length + idle.research.active.length).toBe(0);
    const third = recommendedNode(idle, 'takeda')!;
    const before = idle.campaign.trust.takeda!;
    expect(queue(idle, third).state.campaign.trust.takeda).toBe(before + 3);
  });

  it('Low trust slows the tree and shows on the sheet', () => {
    const s = researchColony();
    s.campaign.trust.wren = 20;
    const node = researchView(s)
      .trees.find((t) => t.tree === 'signals')!
      .nodes.find((n) => n.id === 'damage_control')!;
    expect(node.slow).toBe(true);
    expect(node.minutes).toBe(45);
  });
});
