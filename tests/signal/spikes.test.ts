/** Spikes, the doctrines and the Aegis hating noise (bible: the Spikes table, Doctrines, "Signal link"). */
import { describe, expect, it } from 'vitest';
import {
  MISSION_SPIKE,
  RILED_MINUTES,
  SPIKES,
  SWEEP_SPIKE_FACTOR,
} from '../../src/data/signal/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState, Mission } from '../../src/shared/colony/types';
import { activateVigil } from '../../src/shared/vault';
import {
  addSpike,
  missionLanded,
  missionSpike,
  riledTier,
  signalDoctrineFits,
} from '../../src/shared/signal/spikes';
import { signalSheet } from '../../src/shared/signal/view';
import { uniformColony } from '../colony/helpers';
import { baseWithSquad, launch, target } from '../missions/helpers';
import { queue, researchColony } from '../research/helpers';
import { hexOf, loud, must } from './helpers';

const spikesIn = (events: ColonyEvent[]) => events.filter((e) => e.type === 'signal_spike');

describe('the spike table', () => {
  it('is Assault 3, Capture and Sabotage 2, Gather 1, and nothing for the rest', () => {
    expect(MISSION_SPIKE).toMatchObject({
      assault: 3,
      capture: 2,
      sabotage: 2,
      gather: 1,
      scout: 0,
      recovery: 0,
    });
    expect(SPIKES).toMatchObject({ orbital_strike: 4, cinder_drop: 3, founding: 3 });
    expect(SPIKES.probe_escaped).toBe(15);
  });

  it('adds Detection at once, and says so', () => {
    const { s } = loud();
    const events: ColonyEvent[] = [];
    expect(addSpike(s, 'gather', 1, s.minute, events)).toBe(1);
    expect(s.signal!.detection).toBe(1);
    expect(spikesIn(events)).toEqual([
      expect.objectContaining({
        source: 'gather',
        amount: 1,
        added: 1,
        detection: 1,
        doubled: false,
      }),
    ]);
  });

  it('stops at the act cap, adding only what fits', () => {
    const { s } = loud();
    s.signal!.detection = 49;
    expect(addSpike(s, 'assault', 3, s.minute, [])).toBe(1);
    expect(s.signal!.detection).toBe(50);
    expect(addSpike(s, 'assault', 3, s.minute, [])).toBe(0);
  });

  it('counts double while a sweep passes', () => {
    const { s } = loud();
    s.signal!.sweep = { start: s.minute - 10, end: s.minute + 110 };
    const events: ColonyEvent[] = [];
    expect(addSpike(s, 'capture', 2, s.minute, events)).toBe(2 * SWEEP_SPIKE_FACTOR);
    expect(spikesIn(events)[0]).toMatchObject({ doubled: true, amount: 4 });
    s.signal!.sweep = { start: s.minute - 130, end: s.minute - 10 }; // over
    s.signal!.detection = 0;
    expect(addSpike(s, 'capture', 2, s.minute, [])).toBe(2);
  });

  it('is a breakthrough in Act II: 2, recorded as research done', () => {
    const s = researchColony(2);
    s.aegis.act = 2;
    expect(s.signal).toBeUndefined();
    const q = queue(s, 'shield_theory');
    expect(q.ok).toBe(true);
    let state = q.state;
    const events: ColonyEvent[] = [];
    for (let i = 0; i < 60 && !state.research.done.includes('shield_theory'); i++) {
      const r = simulate(state, state.minute + 120);
      state = r.state;
      events.push(...r.events);
    }
    expect(state.research.done).toContain('shield_theory');
    const done = events.find((e) => e.type === 'research_done');
    expect(done).toMatchObject({ breakthrough: true, detection: 2 });
    expect(spikesIn(events).find((e) => e.source === 'breakthrough')).toMatchObject({ amount: 2 });
  }, 60_000);

  it('is a founding in Act II: 3', () => {
    const s = uniformColony(1, 0);
    s.aegis.act = 2;
    s.campaign.act = 2;
    const r = applyAction(s, { type: 'found', q: 0, r: 0 }, s.minute);
    expect(r.ok).toBe(true);
    expect(r.state.signal!.detection).toBe(3);
    expect(spikesIn(r.events ?? [])[0]).toMatchObject({ source: 'founding', amount: 3 });
  });
});

describe('doctrines', () => {
  it('Silent adds nothing, Overwhelming three times the kind, Standard, Cautious and Aggressive the kind', () => {
    expect(missionSpike('assault', 'silent')).toBe(0);
    expect(missionSpike('assault', 'overwhelming')).toBe(9);
    expect(missionSpike('capture', 'overwhelming')).toBe(6);
    expect(missionSpike('gather', 'overwhelming')).toBe(3);
    expect(missionSpike('assault', 'standard')).toBe(3);
    expect(missionSpike('capture', 'aggressive')).toBe(2);
    expect(missionSpike('scout', 'overwhelming')).toBe(0);
  });

  /** A mission that has just landed, with soldiers who do (or do not) carry a Suppressor. */
  function landing(s: ColonyState, n: number, doctrine: Mission['doctrine'], suppressed: boolean) {
    const ids = s.colonists.slice(0, 2).map((c, i) => {
      c.soldier = {
        classId: 'rifleman',
        attachments: suppressed ? ['suppressor'] : [],
        missionId: `m${n}`,
        active: true,
      } as never;
      return c.id + String(i);
    });
    const real = s.colonists.slice(0, 2).map((c) => c.id);
    void ids;
    return {
      id: `m${n}`,
      kind: 'gather',
      hex: '1,0',
      doctrine,
      signalLaunch: true,
      soldierIds: real,
      battleSeed: n + 1, // a real mission's is seeded from what the hex rolls
    } as unknown as Mission;
  }

  it('Silent is noticed 1 time in 5, or 1 in 10 when every soldier carries a Suppressor', () => {
    const count = (suppressed: boolean): number => {
      let noticed = 0;
      const { s } = loud();
      for (let n = 0; n < 2000; n++) {
        const m = landing(s, n, 'silent', suppressed);
        const events: ColonyEvent[] = [];
        s.signal!.detection = 0;
        missionLanded(s, m, s.minute, events);
        if (m.noticed) {
          noticed++;
          expect(m.doctrine).toBe('standard');
          expect(events.map((e) => e.type)).toContain('signal_noticed');
          expect(s.signal!.detection).toBe(1); // noticed: it counts as the standard gather
        } else {
          expect(m.doctrine).toBe('silent');
          expect(s.signal!.detection).toBe(0);
        }
      }
      return noticed / 2000;
    };
    expect(count(false)).toBeGreaterThan(0.17);
    expect(count(false)).toBeLessThan(0.23);
    expect(count(true)).toBeGreaterThan(0.08);
    expect(count(true)).toBeLessThan(0.12);
  });

  it('one soldier without the Suppressor spoils it', () => {
    const { s } = loud();
    const m = landing(s, 1, 'silent', true);
    s.colonists[1]!.soldier!.attachments = [];
    let noticed = 0;
    for (let n = 0; n < 1000; n++) {
      const x = { ...m, id: `q${n}`, battleSeed: 5000 + n } as Mission;
      missionLanded(s, x, s.minute, []);
      if (x.noticed) noticed++;
    }
    expect(noticed / 1000).toBeGreaterThan(0.16);
  });

  it('is decided by the mission, the same every time', () => {
    const a = loud().s;
    const b = loud().s;
    const ma = landing(a, 7, 'silent', false);
    const mb = landing(b, 7, 'silent', false);
    missionLanded(a, ma, 10, []);
    missionLanded(b, mb, 99999, []);
    expect(ma.noticed).toBe(mb.noticed);
  });

  it('lands the spike when a squad arrives (Overwhelming gather: 3)', () => {
    const { s, ids } = baseWithSquad(1);
    s.aegis.act = 2;
    s.campaign.act = 2;
    s.signal = {
      detection: 0,
      since: s.minute - 5000,
      sweep: null,
      sweepDay: -1,
      boosts: {},
      runUntil: 0,
    };
    s.resources.alloys = 5000;
    const key = target(s, 2, 0, 'flats');
    const sent = must(s, launch('gather', key, ids, 'auto', { doctrine: 'overwhelming' }));
    expect(sent.missions[0]!.doctrine).toBe('overwhelming');
    const m = sent.missions[0]!;
    const before = sent.signal!.detection;
    const r = simulate(sent, m.arriveAt + 1);
    expect(
      r.events.some((e) => e.type === 'signal_spike' && e.source === 'gather' && e.amount === 3),
    ).toBe(true);
    expect(r.state.signal!.detection).toBeGreaterThanOrEqual(before + 3 - 1);
  }, 60_000);

  it('refuses Silent and Overwhelming where there is no noise to hide or to multiply, and for a hand-played battle', () => {
    const { s, ids } = baseWithSquad(1);
    s.aegis.act = 2;
    s.campaign.act = 2;
    const key = target(s, 2, 0, 'flats');
    for (const doctrine of ['silent', 'overwhelming'] as const) {
      for (const kind of ['scout', 'recovery', 'pickup'] as const) {
        const r = applyAction(s, launch(kind, key, ids, 'auto', { doctrine }), s.minute);
        expect(r.ok, `${kind} ${doctrine}`).toBe(false);
        expect(r.error).toBe('colony.error.doctrine_no_use');
      }
      const manual = applyAction(s, launch('gather', key, ids, 'manual', { doctrine }), s.minute);
      expect(manual.ok).toBe(false);
      expect(manual.error).toBe('colony.error.doctrine_no_use');
    }
    expect(signalDoctrineFits('gather', 'auto')).toBe(true);
    expect(signalDoctrineFits('gather', 'manual')).toBe(false);
    expect(signalDoctrineFits('scout', 'auto')).toBe(false);
  });

  it('a Silent mission of a quiet kind never rolls to be noticed', () => {
    const { s } = loud();
    const m = { ...landing(s, 3, 'silent', false), kind: 'scout' } as Mission;
    const events: ColonyEvent[] = [];
    for (let n = 0; n < 200; n++) {
      const x = { ...m, id: `z${n}` } as Mission;
      missionLanded(s, x, s.minute, events);
      expect(x.noticed).toBeUndefined();
    }
    expect(events.filter((e) => e.type === 'signal_noticed')).toEqual([]);
  });

  it('a squad launched in Act I makes no spike when it lands in Act II', () => {
    const { s } = loud();
    const m = { ...landing(s, 4, 'standard', false), kind: 'assault' } as Mission;
    delete m.signalLaunch;
    const events: ColonyEvent[] = [];
    missionLanded(s, m, s.minute, events);
    expect(spikesIn(events)).toEqual([]);
    expect(s.signal!.detection).toBe(0);
    m.signalLaunch = true;
    missionLanded(s, m, s.minute, events);
    expect(spikesIn(events)).toHaveLength(1);
  });

  it('is refused in Act I: Silent and Overwhelming do not launch', () => {
    const { s, ids } = baseWithSquad(1);
    const home = s.eden.hexes.find((h) => h.revealed && `${h.q},${h.r}` !== '0,0')!;
    for (const doctrine of ['silent', 'overwhelming'] as const) {
      const r = applyAction(
        s,
        launch('scout', `${home.q},${home.r}`, ids, 'auto', { doctrine }),
        s.minute,
      );
      expect(r.ok).toBe(false);
      expect(r.error).toBe('colony.error.signal_locked');
    }
  });
});

describe('the Aegis hates noise', () => {
  it('is riled by a spike of 2 or more where it holds a Foundry', () => {
    const { s } = loud();
    hexOf(s, '1,0').feature = 'foundry';
    const r = hexOf(s, '1,0').region;
    const events: ColonyEvent[] = [];
    addSpike(s, 'gather', 1, 100, events, r);
    expect(s.signal!.boosts[r]).toBeUndefined(); // too quiet
    addSpike(s, 'capture', 2, 100, events, r);
    expect(s.signal!.boosts[r]).toBe(100 + RILED_MINUTES);
    expect(events.find((e) => e.type === 'aegis_riled')).toMatchObject({
      region: r,
      until: 100 + RILED_MINUTES,
    });
  });

  it('is riled where a Vigil is active, and not where nothing of the Aegis is', () => {
    const { s } = loud();
    for (const h of s.eden.hexes) if (h.feature === 'foundry') delete h.feature; // nothing of the Aegis on the map
    activateVigil(s, 'v1', s.minute);
    const vigil = s.vault.vigils[0]!;
    addSpike(s, 'assault', 3, 50, [], vigil.region);
    expect(s.signal!.boosts[vigil.region]).toBe(50 + RILED_MINUTES);
    vigil.active = false;
    s.signal!.boosts = {};
    addSpike(s, 'assault', 3, 60, [], vigil.region);
    expect(s.signal!.boosts).toEqual({});
    // and a noise made nowhere in particular (the Ember's own) riles no region
    activateVigil(s, 'v1', s.minute);
    addSpike(s, 'breakthrough', 2, 60, []);
    expect(s.signal!.boosts).toEqual({});
  });

  it('raises the tier by one for 24 hours, never past the cap', () => {
    const { s } = loud();
    s.signal!.boosts = { glass_flats: 1000 };
    expect(riledTier(s, 2, 'glass_flats', 999, 5)).toBe(3);
    expect(riledTier(s, 2, 'glass_flats', 1000, 5)).toBe(2);
    expect(riledTier(s, 2, 'ashfall_canyon', 999, 5)).toBe(2);
    expect(riledTier(s, 5, 'glass_flats', 999, 5)).toBe(5);
    expect(riledTier(s, 2, undefined, 999, 5)).toBe(2);
  });

  it('is forgotten after the day, and shown on the Signal sheet while it lasts', () => {
    const { s } = loud();
    s.signal!.boosts = { glass_flats: s.minute + 500 };
    expect(signalSheet(s)!.riled).toEqual([{ region: 'glass_flats', until: s.minute + 500 }]);
    const after = simulate(s, s.minute + 501).state;
    expect(after.signal!.boosts).toEqual({});
  });

  it('does nothing in Act I', () => {
    const s = uniformColony(1, 0);
    s.signal = {
      detection: 0,
      since: 0,
      sweep: null,
      sweepDay: -1,
      boosts: { glass_flats: 9999 },
      runUntil: 0,
    };
    expect(riledTier(s, 2, 'glass_flats', 10, 5)).toBe(2);
    expect(addSpike(s, 'assault', 3, 10, [], 'glass_flats')).toBe(0);
  });
});
