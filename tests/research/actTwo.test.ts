import { describe, expect, it, vi } from 'vitest';
import { campaignView, canStartActTwo, startActTwo } from '../../src/shared/campaign';
import { simulate } from '../../src/shared/colony/sim';
import { migrateColony } from '../../src/shared/colony/migrate';
import { serializeColony } from '../../src/shared/colony/state';
import { queueRefusal } from '../../src/shared/research';
import { actTwoStart, actTwoStartTo } from '../campaign/actTwoStart';

vi.setConfig({ testTimeout: 120_000 });

describe('the Act II start', () => {
  const s = actTwoStart(4);

  it('is Act I done and Act II begun', () => {
    const c = s.campaign;
    expect(c.mode).toBe('story');
    expect(c.act).toBe(2);
    expect(c.chapter).toBe(5);
    expect(c.flags).toEqual(expect.arrayContaining(['act_1_complete', 'act_2_started']));
    expect(s.aegis.act).toBe(2);
    expect(s.vault.vigils.map((v) => v.id)).toEqual(expect.arrayContaining(['v1', 'v2']));
    expect(campaignView(s).complete).toBe(false);
    expect(canStartActTwo(s)).toBe(false);
    expect(startActTwo(structuredClone(s), s.minute)).toBe(false);
  });

  it('opens tier 2 research and keeps the colony alive and saveable', () => {
    expect(queueRefusal(s, 'ballistics_ii')).toBeNull();
    expect(queueRefusal(s, 'mass_landing')).toBe('colony.error.research_locked');
    const later = simulate(s, s.minute + 2 * 1440).state;
    expect(later.colonists.length).toBeGreaterThanOrEqual(s.colonists.length);
    expect(migrateColony(serializeColony(s))).toEqual(s);
  });

  it('can be placed at a given clock minute (for the dev URL)', () => {
    const at = 40 * 1440 + 123;
    const x = actTwoStartTo(2, at);
    expect(x.minute).toBe(at);
    expect(x.campaign.act).toBe(2);
  });
});
