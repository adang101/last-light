/** A queue held up by a price its head cannot meet: the screen and the notice say so, and one press moves it back. */
import { describe, expect, it } from 'vitest';
import { waitingList } from '../../src/game/notices/model';
import { queueModel, treeActNote, treesLayout } from '../../src/game/research/researchModel';
import { applyAction } from '../../src/shared/colony/actions';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { newCampaign } from '../../src/shared/campaign/state';
import { researchView } from '../../src/shared/research/rules';

function colony(): ColonyState {
  const s = createColony(5, 0);
  s.campaign = newCampaign('sandbox');
  // the head is Precursor and short of salvage; the node behind it can be paid
  Object.assign(s.resources, { data: 500, salvage: 0 });
  s.research.queue = [{ id: 'node_hacking', rec: true }, { id: 'hydroponics_ii' }];
  return s;
}

describe('a research queue held up at its head', () => {
  it('says what the head waits for and that the rest waits behind it', () => {
    const rows = queueModel(researchView(colony())).rows;
    expect(rows.map((r) => [r.id, r.detailKey, r.holds ?? false])).toEqual([
      ['node_hacking', 'ui.research.queue.holds', true],
      ['hydroponics_ii', 'ui.research.queue.waits_behind', false],
    ]);
    expect(rows[0]!.detailVars).toMatchObject({ data: 50, salvage: 10 });
    const lay = treesLayout(researchView(colony()), 'life', 390);
    expect(lay.queueRows.map((r) => r.later !== null)).toEqual([true, false]);
    const notice = waitingList(colony(), 0).find((n) => n.title === 'Research is held up')!;
    expect(notice.detail).toBe(
      'Node Hacking waits for 50 Data and 10 salvage. 1 more waits behind it.',
    );
  });

  it('sends the head to the back in one action, paying nothing and keeping the advice', () => {
    const s = colony();
    const r = applyAction(s, { type: 'deferResearch', nodeId: 'node_hacking' }, 0);
    expect(r.ok).toBe(true);
    expect(r.state.research.queue).toEqual([{ id: 'node_hacking', rec: true }]);
    expect(r.state.research.active.map((a) => a.id)).toEqual(['hydroponics_ii']);
    expect([r.state.resources.data, r.state.resources.salvage]).toEqual([450, 0]);
    expect(applyAction(s, { type: 'deferResearch', nodeId: 'gene_bank' }, 0).error).toBe(
      'colony.error.research_not_queued',
    );
  });

  it('is silent when the head waits only for a free place, or can be paid', () => {
    const paid = colony();
    paid.resources.salvage = 100;
    const busy = colony();
    busy.research.active = [{ id: 'field_hospital', startedAt: 0, remaining: 9, total: 30 }];
    for (const s of [paid, busy]) {
      expect(queueModel(researchView(s)).rows.some((r) => r.holds)).toBe(false);
      expect(waitingList(s, 0).some((n) => n.title === 'Research is held up')).toBe(false);
    }
  });
});

describe('the tier headings', () => {
  it('say Act III for tier 3, but not over Kindling Refit, which opens in Act II', () => {
    expect(treeActNote(3, 2, 'doctrine')).toBe(3);
    expect(treeActNote(3, 2, 'precursor')).toBeNull();
    expect(treeActNote(3, 1, 'precursor')).toBe(2);
  });
});
