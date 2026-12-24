import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { createColony } from '../../src/shared/colony/state';
import { playPrologue } from './prologuePlayer';

describe('the colony clock during the prologue', () => {
  it('stays where it began, minute for minute, until the ambush ends', () => {
    for (const start of [0, 777, 4000]) {
      const s0 = createColony(2, start);
      let s = s0;
      const run = playPrologue(s0, start, { until: () => false });
      for (const a of run.actions) {
        const before = s.campaign.mode;
        const r = applyAction(s, a, start);
        s = r.state;
        if (s.campaign.opening) {
          expect(s.minute, `${a.type} at ${start}`).toBe(start);
          expect(s.campaign.mode).toBe(before === 'unstarted' ? 'unstarted' : before);
        }
      }
      expect(s.campaign.opening).toBeUndefined();
      expect(s.minute).toBe(start);
    }
  });

  it('is not moved by time passing while the prologue waits', () => {
    const mid = playPrologue(createColony(3, 100), 100, {
      until: (x) => x.campaign.opening?.step === 'live_fire',
    }).state;
    for (const later of [101, 5000, 100_000]) {
      const r = simulate(markSeen(mid, later), later).state;
      expect(r.minute).toBe(100);
      expect(r.campaign.opening).toEqual(mid.campaign.opening);
    }
  });

  it('is the real minute when the ambush ends, whatever the player took to play it', () => {
    // the player began at minute 50 and finished the prologue at minute 90: the story starts at 90, and no minute is owed
    let s = createColony(4, 50);
    const run = playPrologue(s, 90, {});
    s = run.state;
    expect(s.campaign.mode).toBe('story');
    expect(s.minute).toBe(90);
    expect(s.campaign.startedAt ?? 90).toBe(90);
    for (const k of s.kindlings.wing) {
      expect(k.heardAt ?? 90).toBeGreaterThanOrEqual(90);
    }
    // nothing owed: simulating to the same minute is a no-op, and a day later is a day of colony time
    expect(simulate(markSeen(s, 90), 90).state.minute).toBe(90);
    expect(simulate(markSeen(s, 90 + 1440), 90 + 1440).state.minute).toBe(90 + 1440);
  });

  it('keeps no one hurt across the rebase: injuries end by the real clock', () => {
    const s = playPrologue(createColony(5, 10), 40, {}).state;
    for (const c of s.colonists) {
      if (c.injuredUntil !== undefined) expect(c.injuredUntil).toBeGreaterThanOrEqual(40);
    }
    expect(s.vault.vigils.find((v) => v.id === 'v1')).toBeDefined();
  });
});
