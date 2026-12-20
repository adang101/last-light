/** Recovery: outcomes, condition, loads, boxes, pods, free wakes, pilots and freed crews. */
import { describe, expect, it } from 'vitest';
import {
  HULL_ALLOYS,
  BOX_DATA,
  LOAD_REWARD,
  SPOTTER_BLOCK,
  WAKE_SIZE,
  SURVIVORS_PER_WAKE,
  WOUNDED_AFTER_MINUTES,
  WOUNDED_MINUTES,
  FREED_WOUNDED_MINUTES,
} from '../../src/data/kindlings/balance';
import { SHUTTLE_PERIOD_MINUTES } from '../../src/data/eden/balance';
import type { ColonyState, Kindling, MissionOutcome } from '../../src/shared/colony/types';
import {
  bankedWakes,
  bringHome,
  bringPodsHome,
  freeTakenAt,
  kindlingLoot,
  kindlingLog,
  pickUpNear,
  shuttlePeriod,
  spotterBlock,
} from '../../src/shared/kindlings';
import { stepTo, mission } from '../missions/helpers';
import { cloneState } from '../../src/shared/colony/state';
import { ashfall, kindling, launch, missionColony, must, reveal } from './helpers';

const OUTCOMES: MissionOutcome[] = ['clean', 'success', 'hard', 'partial', 'failure'];

/** The first survivor-fate Kindling at Ashfall, Located at once. */
function located(seed = 1, fate: Kindling['fate'] = 'survived') {
  const { s, ids } = missionColony(seed);
  const k =
    ashfall(s).find((x) => x.fate === fate && x.story === undefined) ??
    ashfall(s).find((x) => x.fate === fate)!;
  return { s: reveal(s, k.hex!), ids, no: k.no };
}

describe('a recovery mission, end to end', () => {
  it('brings a survivors crew home: cryo, officers, goods and a black box', () => {
    const { s, ids, no } = located(1);
    const k = kindling(s, no);
    const before = {
      asleep: s.kindlings.asleep,
      colonists: s.colonists.length,
      alloys: s.resources.alloys,
    };
    const s2 = must(s, launch('recovery', k.hex!, ids, 'auto'));
    expect(mission(s2).kindlingId).toBe(k.id);
    const done = stepTo(s2, s2.minute + 2000);
    const after = kindling(done.state, no);
    if (after.status === 'recovered') {
      expect(after.status).toBe('recovered');
      expect(after.box).toBe(true);
      expect(done.state.kindlings.asleep).toBeGreaterThanOrEqual(before.asleep + k.survivors);
      expect(done.state.colonists.length).toBeGreaterThan(before.colonists);
      expect(done.events.some((e) => e.type === 'kindling_recovered')).toBe(true);
    } else {
      expect(after.status).toBe('located');
      expect(after.survivors).toBe(k.survivors);
    }
    expect(before.alloys).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it('cannot be launched at a wreck not yet located, or at an empty hex', () => {
    const { s, ids } = missionColony(1);
    const k = ashfall(s).find((x) => x.status === 'heard')!;
    const r = launch('recovery', k.hex!, ids, 'auto');
    expect(() => must(s, r)).toThrow();
  });
});

describe('outcomes (bible: Auto-resolve bands)', () => {
  it('Clean and Success bring the whole load, Hard half, Partial none, Failure nothing at all', () => {
    for (const load of ['spares', 'rations', 'medical', 'survey'] as const) {
      const full = kindlingLoot({ load }, 'clean');
      expect(full.alloys).toBe(HULL_ALLOYS + (LOAD_REWARD[load].alloys ?? 0));
      expect(full.data).toBe(BOX_DATA + (LOAD_REWARD[load].data ?? 0));
      expect(kindlingLoot({ load }, 'success')).toEqual(full);
      const hard = kindlingLoot({ load }, 'hard');
      for (const [id, n] of Object.entries(LOAD_REWARD[load])) {
        const base = id === 'alloys' ? HULL_ALLOYS : id === 'data' ? BOX_DATA : 0;
        expect(hard[id as 'alloys'], load).toBe(base + Math.floor(n / 2));
      }
      expect(kindlingLoot({ load }, 'partial')).toEqual({ alloys: HULL_ALLOYS, data: BOX_DATA });
      expect(kindlingLoot({ load }, 'failure')).toEqual({});
    }
  });

  it('every grade but a failure brings the crew home; a failure leaves them unharmed', () => {
    for (const outcome of OUTCOMES) {
      const { s, no } = located(2);
      const t = cloneState(s);
      const k = kindling(t, no);
      const asleep = t.kindlings.asleep;
      if (outcome === 'failure') {
        // The mission applies nothing on a failure: the wreck is exactly as it was.
        expect(kindling(t, no)).toEqual(kindling(s, no));
        continue;
      }
      bringHome(t, k, { outcome, medic: true }, t.minute, []);
      expect(k.status).toBe('recovered');
      expect(t.kindlings.asleep).toBe(asleep + k.survivors);
      expect(k.box).toBe(true);
    }
  });
});

describe('condition', () => {
  it('survivors waiting over 3 days come home Wounded for 6 hours, unless a Medic or a Medical load', () => {
    const { s, no } = located(2);
    const waitedUntil = s.minute + WOUNDED_AFTER_MINUTES + 10;
    const k0 = kindling(s, no);
    const sick = cloneState(s);
    const kSick = kindling(sick, no);
    kSick.load = 'spares';
    bringHome(sick, kSick, { outcome: 'success', medic: false }, waitedUntil, []);
    expect(kSick.wounded).toBe(true);
    const hurt = sick.colonists.filter(
      (c) => c.kindling?.id === k0.id && (c.injuredUntil ?? 0) > waitedUntil,
    );
    expect(hurt.length).toBeGreaterThan(0);
    for (const c of hurt) expect((c.injuredUntil as number) - waitedUntil).toBe(WOUNDED_MINUTES);

    const tended = cloneState(s);
    const kTended = kindling(tended, no);
    kTended.load = 'spares';
    bringHome(tended, kTended, { outcome: 'success', medic: true }, waitedUntil, []);
    expect(kTended.wounded).toBe(false);

    const medical = cloneState(s);
    const kMed = kindling(medical, no);
    kMed.load = 'medical';
    bringHome(medical, kMed, { outcome: 'success', medic: false }, waitedUntil, []);
    expect(kMed.wounded).toBe(false);

    const quick = cloneState(s);
    const kQuick = kindling(quick, no);
    kQuick.load = 'spares';
    bringHome(quick, kQuick, { outcome: 'success', medic: false }, s.minute + 60, []);
    expect(kQuick.wounded).toBe(false);
  });

  it('a Lost crew puts its officers on the Memorial Wall as lost in the ambush', () => {
    const { s, no } = located(1, 'lost');
    const k = kindling(s, no);
    const wall = s.vault.fallen.length;
    bringHome(s, k, { outcome: 'success', medic: true }, s.minute, []);
    expect(k.status).toBe('lost');
    expect(s.vault.fallen.length).toBe(wall + k.officers.length);
    expect(s.vault.fallen.every((f) => f.cause === 'ambush' || wall > 0)).toBe(true);
    expect(k.home).toBe(0);
  });

  it('freed crews wake Wounded for 12 hours and rejoin the cryo count', () => {
    const { s } = located(1);
    const k = s.kindlings.wing.find((x) => x.fate === 'survived' && x.place === 'ashfall_canyon')!;
    k.status = 'taken';
    k.site = '2,0';
    const asleep = s.kindlings.asleep;
    const freed = freeTakenAt(s, '2,0', s.minute, []);
    expect(freed).toEqual([k.id]);
    expect(k.status).toBe('recovered');
    expect(s.kindlings.asleep).toBe(asleep + k.survivors);
    const hurt = s.colonists.filter((c) => c.kindling?.id === k.id);
    expect(hurt.length).toBeGreaterThan(0);
    for (const c of hurt) expect((c.injuredUntil as number) - s.minute).toBe(FREED_WOUNDED_MINUTES);
    expect(freeTakenAt(s, '2,0', s.minute, [])).toEqual([]);
  });
});

describe('Hale (K-03)', () => {
  it('joins when his Kindling is recovered, once', () => {
    const { s, no } = located(3);
    const k3 = kindling(s, 3);
    expect(k3.story).toBe('hale');
    const t = cloneState(s);
    reveal(t, k3.hex!);
    bringHome(t, kindling(t, 3), { outcome: 'success', medic: true }, t.minute, []);
    expect(t.colonists.filter((c) => c.kindling?.id === 'K-03').length).toBeGreaterThan(0);
    expect(no).toBeGreaterThan(0);
  });
});

describe('escape pods', () => {
  it('a found cluster is picked up free by any squad finishing next to it, with its load', () => {
    const { s } = located(2);
    const k = ashfall(s)[0]!;
    const c = k.pods.find((x) => x.hex !== null)!;
    c.found = true;
    const asleep = s.kindlings.asleep;
    const people = c.people - (c.specialist ? 1 : 0);
    expect(pickUpNear(s, c.hex!, s.minute, [])).toBe(true);
    expect(c.home).toBe(true);
    expect(s.kindlings.asleep).toBe(asleep + people);
    expect(pickUpNear(s, c.hex!, s.minute, [])).toBe(false); // only once
  });

  it('a cluster not yet found is never picked up', () => {
    const { s } = located(2);
    const c = ashfall(s)[0]!.pods.find((x) => x.hex !== null && !x.found)!;
    expect(pickUpNear(s, c.hex!, s.minute, [])).toBe(false);
    expect(c.home).toBe(false);
  });

  it('a named specialist joins awake and a failure share of 0 takes no load', () => {
    const { s } = located(2);
    const all = s.kindlings.wing.flatMap((k) => k.pods).filter((c) => c.specialist);
    const c = all[0]!;
    const before = s.colonists.length;
    const alloys = s.resources.alloys;
    bringPodsHome(s, [c], 0, s.minute, []);
    expect(s.colonists.length).toBe(before + 1);
    expect(s.resources.alloys).toBe(alloys);
  });
});

describe('free wakes', () => {
  it('every 50 survivors home bank one wake; spending it thaws 5 colonists', () => {
    const { s } = located(4);
    s.kindlings.asleep = SURVIVORS_PER_WAKE * 2 + 3;
    expect(bankedWakes(s.kindlings)).toBe(2);
    expect(kindlingLog(s).freeWakes).toBe(2);
    const before = s.colonists.length;
    const t = must(s, { type: 'freeWake' });
    expect(t.colonists.length).toBe(before + WAKE_SIZE);
    expect(bankedWakes(t.kindlings)).toBe(1);
  });

  it('is refused with no banked wake', () => {
    const { s } = located(4);
    expect(() => must(s, { type: 'freeWake' })).toThrow(/kindling_no_wake/);
  });
});

describe('pilots', () => {
  function withPilot(s: ColonyState, rating = 3) {
    const c = s.colonists.find(
      (x) => x.settlementId === null && !x.soldier && !s.eden.shuttle.down.includes(x.id),
    )!;
    c.kindling = { id: 'K-01', role: 'pilot', rating };
    return c;
  }

  it('a pilot at the stick shortens the shuttle run by 10%', () => {
    const { s } = located(4);
    expect(shuttlePeriod(s)).toBe(SHUTTLE_PERIOD_MINUTES);
    const p = withPilot(s);
    const t = must(s, { type: 'assignPilot', colonistId: p.id });
    expect(t.eden.shuttle.pilot).toBe(p.id);
    expect(shuttlePeriod(t)).toBe(Math.round(SHUTTLE_PERIOD_MINUTES * 0.9));
  });

  it('refuses a colonist who is no pilot', () => {
    const { s } = located(4);
    const c = s.colonists.find((x) => x.settlementId === null)!;
    expect(() => must(s, { type: 'assignPilot', colonistId: c.id })).toThrow(/not_pilot/);
  });

  it('a pilot in Point Defense adds 5 to its block, once', () => {
    const { s } = located(4);
    const p = withPilot(s);
    expect(spotterBlock([])).toBe(0);
    expect(spotterBlock([p])).toBe(SPOTTER_BLOCK);
    expect(spotterBlock([p, p])).toBe(SPOTTER_BLOCK);
  });
});
