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
    // begun at minute 50, finished at minute 5000 (a real gap of days): the story starts at 5000 and no minute is owed
    let s = applyAction(createColony(4, 50), { type: 'beginPrologue' }, 50).state;
    expect(s.minute).toBe(50);
    const run = playPrologue(s, 5000, {});
    s = run.state;
    expect(s.campaign.mode).toBe('story');
    expect(s.minute).toBe(5000);
    expect(s.campaign.startedAt).toBe(5000);
    expect(s.vault.prologue?.startedAt).toBe(5000);
    expect(s.aegis.lastSeen).toBe(5000);
    for (const k of s.kindlings.wing) {
      if (k.heardAt !== null) expect(k.heardAt).toBeGreaterThanOrEqual(5000);
    }
    for (const i of s.vault.incidents) expect(i.startedAt).toBeGreaterThanOrEqual(5000);
    // the vigil's grace starts at the real minute, not at the frozen one
    const grace = s.vault.pending.map((p) => p.strikeAt);
    for (const g of grace) expect(g).toBeGreaterThan(5000);
    // nothing owed: no incident, wreck or hunger is replayed for the days the player took
    const same = simulate(markSeen(s, 5000), 5000);
    expect(same.state.minute).toBe(5000);
    const soon = simulate(markSeen(s, 5030), 5030);
    const types = new Set(soon.events.map((e) => e.type));
    for (const bad of ['lance_hit', 'room_wrecked', 'hungry', 'incident_started']) {
      expect(types.has(bad as never), bad).toBe(false);
    }
    expect(soon.state.minute).toBe(5030);
    expect(simulate(markSeen(s, 5000 + 1440), 5000 + 1440).state.minute).toBe(5000 + 1440);
  });

  it('a leave-and-resume play (steps at different real minutes) ends at the last one', () => {
    let s = applyAction(createColony(6, 10), { type: 'beginPrologue' }, 10).state;
    s = playPrologue(s, 300, { until: (x) => x.campaign.opening?.step === 'fall' }).state;
    expect(s.minute).toBe(10);
    s = playPrologue(s, 9000, {}).state;
    expect(s.campaign.startedAt).toBe(9000);
    expect(s.minute).toBe(9000);
    expect(s.aegis.lastSeen).toBe(9000);
  });

  it('keeps no one hurt across the rebase: injuries end by the real clock', () => {
    const s = playPrologue(createColony(5, 10), 40, {}).state;
    for (const c of s.colonists) {
      if (c.injuredUntil !== undefined) expect(c.injuredUntil).toBeGreaterThanOrEqual(40);
    }
    expect(s.vault.vigils.find((v) => v.id === 'v1')).toBeDefined();
  });
});
