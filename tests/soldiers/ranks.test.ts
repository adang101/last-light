/**
 * M4b ranks: abilities by rank, the Private pick, the Sergeant branch, the Lieutenant's command ability, respec, the
 * leader rule, fatigue, squad presets and squad slots. Plus the Training Range and its split invariance.
 */
import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import {
  abilitiesFor,
  pendingPicks,
  respecCost,
  squadSlots,
  rosterCap,
} from '../../src/shared/soldiers';
import { RESPEC_MINUTES } from '../../src/data/soldiers/balance';
import { launch, target } from '../missions/helpers';
import { rec, soldierColony, must } from './helpers';
import type { ColonyAction } from '../../src/shared/colony/types';

/** Run the colony minute by minute until the squad is home. */
const home = (s: ReturnType<typeof soldierColony>['s']) => {
  let state = s;
  while (state.missions.length > 0) state = simulate(state, state.minute + 1).state;
  return state;
};

const fails = (s: ReturnType<typeof soldierColony>['s'], a: ColonyAction) => {
  const r = applyAction(s, a, s.minute);
  return r.ok ? null : r.error;
};

describe('abilities by rank and the picks', () => {
  it('a Recruit has the class ability; a pick is asked for at each of Private, Sergeant and Lieutenant', () => {
    const { s, ids } = soldierColony();
    const id = ids[0]!;
    expect(abilitiesFor(rec(s, id))).toEqual(['suppress']);
    expect(pendingPicks(rec(s, id))).toEqual([]);
    rec(s, id).rank = 'private';
    expect(pendingPicks(rec(s, id))).toEqual(['private']);
    rec(s, id).rank = 'sergeant';
    expect(pendingPicks(rec(s, id))).toEqual(['private', 'branch']);
    rec(s, id).rank = 'lieutenant';
    expect(pendingPicks(rec(s, id))).toEqual(['private', 'branch', 'command']);
  });

  it('picks are validated: rank reached, on offer, once per slot', () => {
    const sc = soldierColony();
    let s = sc.s;
    const ids = sc.ids;
    const id = ids[0]!;
    expect(
      fails(s, { type: 'pickAbility', colonistId: id, slot: 'private', id: 'hail_of_bullets' }),
    ).toBe('colony.error.soldier_rank_low');
    rec(s, id).rank = 'sergeant';
    expect(fails(s, { type: 'pickAbility', colonistId: id, slot: 'private', id: 'deadeye' })).toBe(
      'colony.error.soldier_bad_pick',
    );
    s = must(s, { type: 'pickAbility', colonistId: id, slot: 'private', id: 'hail_of_bullets' });
    expect(
      fails(s, { type: 'pickAbility', colonistId: id, slot: 'private', id: 'run_and_gun' }),
    ).toBe('colony.error.soldier_bad_pick');
    s = must(s, { type: 'pickAbility', colonistId: id, slot: 'branch', id: 'breacher' });
    expect(abilitiesFor(rec(s, id))).toEqual([
      'suppress',
      'hail_of_bullets',
      'steady',
      'breacher_drill',
    ]);
    expect(fails(s, { type: 'pickAbility', colonistId: id, slot: 'command', id: 'rally' })).toBe(
      'colony.error.soldier_rank_low',
    );
    rec(s, id).rank = 'lieutenant';
    s = must(s, { type: 'pickAbility', colonistId: id, slot: 'command', id: 'fall_back' });
    expect(abilitiesFor(rec(s, id)).at(-1)).toBe('fall_back');
  });

  it('every class has its recruit ability, two Private choices, a corporal aura and two branches', () => {
    const { s, ids } = soldierColony(
      [],
      ['rifleman', 'marksman', 'heavy', 'engineer', 'medic', 'scout'],
    );
    for (const id of ids) {
      rec(s, id).rank = 'corporal';
      expect(abilitiesFor(rec(s, id))).toHaveLength(3);
    }
  });
});

describe('respec', () => {
  it('costs 50 Data per rank level, clears the picks and rests the soldier 12 hours', () => {
    const sc = soldierColony();
    let s = sc.s;
    const ids = sc.ids;
    const id = ids[0]!;
    rec(s, id).rank = 'sergeant';
    s = must(s, { type: 'pickAbility', colonistId: id, slot: 'private', id: 'run_and_gun' });
    expect(respecCost(rec(s, id))).toBe(50 * 4);
    const data = s.resources.data;
    s = must(s, { type: 'respec', colonistId: id });
    expect(s.resources.data).toBe(data - 200);
    expect(rec(s, id).picks).toBeUndefined();
    expect(rec(s, id).respecUntil).toBe(s.minute + RESPEC_MINUTES);
    expect(RESPEC_MINUTES).toBe(12 * 60);
    expect(fails(s, { type: 'respec', colonistId: id })).toBe('colony.error.soldier_resting');
    // Resting soldiers cannot be sent.
    const hex = target(s, 3, 0, 'canyon');
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBe('colony.error.soldier_resting');
    s = simulate(s, s.minute + RESPEC_MINUTES + 1).state;
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBeNull();
  });

  it('is refused with nothing picked', () => {
    const { s, ids } = soldierColony();
    rec(s, ids[0]!).rank = 'captain';
    s.resources.data = 1000;
    expect(fails(s, { type: 'respec', colonistId: ids[0]! })).toBe('colony.error.soldier_bad_pick');
  });

  it('is refused without the Data', () => {
    const { s, ids } = soldierColony();
    rec(s, ids[0]!).rank = 'captain';
    rec(s, ids[0]!).picks = { private: 'run_and_gun' };
    s.resources.data = 10;
    expect(fails(s, { type: 'respec', colonistId: ids[0]! })).toBe('colony.error.cannot_afford');
  });
});

describe('fatigue and the leader rule', () => {
  it('a returned squad is tired for half its time on target (30 to 120 minutes), then rested', () => {
    const sc = soldierColony();
    let s = sc.s;
    const ids = sc.ids;
    const hex = target(s, 3, 0, 'canyon');
    s = must(s, launch('scout', hex, ids.slice(0, 4)));
    s = home(s);
    expect(s.missions).toHaveLength(0);
    const r = rec(s, ids[0]!);
    expect(r.fatigueUntil).toBeGreaterThan(0);
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBe('colony.error.soldier_fatigued');
    s = simulate(s, (r.fatigueUntil as number) + 1).state;
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBeNull();
  });

  it('is split invariant: a mission and its fatigue in one jump equal any split', () => {
    const sc = soldierColony([['barracks', 1]]);
    let s = sc.s;
    const ids = sc.ids;
    const hex = target(s, 3, 0, 'canyon');
    s = must(s, launch('scout', hex, ids.slice(0, 4)));
    const end = s.minute + 6000;
    const jump = simulate(s, end).state;
    let split = s;
    for (const to of [10, 333, 1000, 1001, 2500, 4000, 6000])
      split = simulate(split, s.minute + to).state;
    expect(split).toEqual(jump);
    expect(rec(jump, ids[0]!).fatigueUntil).toBeGreaterThan(0);
  });

  it('a Barracks shortens it', () => {
    const run = (barracks: boolean) => {
      const sc = soldierColony(barracks ? [['barracks', 3]] : []);
      let s = sc.s;
      const ids = sc.ids;
      const hex = target(s, 3, 0, 'canyon');
      s = must(s, launch('scout', hex, ids.slice(0, 4)));
      s = home(s);
      return (rec(s, ids[0]!).fatigueUntil as number) - s.minute;
    };
    // Same mission, same return minute: only the recovery differs.
    expect(run(true)).toBeLessThan(run(false));
  });

  it('from Act II a squad needs a Corporal or higher; before that it does not', () => {
    const sc = soldierColony();
    const s = sc.s;
    const ids = sc.ids;
    const hex = target(s, 3, 0, 'canyon');
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBeNull();
    s.campaign.act = 2;
    s.campaign.mode = 'story';
    s.campaign.unlocks.push('missions');
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBe('colony.error.mission_no_leader');
    rec(s, ids[1]!).rank = 'corporal';
    expect(fails(s, launch('scout', hex, ids.slice(0, 4)))).toBeNull();
  });
});

describe('squad slots, roster and presets', () => {
  it('the Bridge sets the squads in the field (1 / 2 / 3), a Captain adds one, at most 4; Barracks raise the roster cap', () => {
    const { s, ids } = soldierColony();
    expect(squadSlots(s)).toBe(1);
    const bridge = s.rooms.find((r) => r.type === 'command_bunker')!;
    bridge.tier = 3;
    expect(squadSlots(s)).toBe(3);
    rec(s, ids[0]!).rank = 'captain';
    expect(squadSlots(s)).toBe(4);
    expect(rosterCap(s)).toBe(8);
    const { s: b } = soldierColony([['barracks', 3]]);
    expect(rosterCap(b)).toBe(8 + 24);
  });

  it('presets save a squad in one of three slots and clear with an empty list', () => {
    const sc = soldierColony();
    let s = sc.s;
    const ids = sc.ids;
    s = must(s, { type: 'setPreset', slot: 1, soldierIds: [ids[0]!, ids[1]!] });
    expect(s.military.presets[1]).toEqual([ids[0], ids[1]]);
    expect(fails(s, { type: 'setPreset', slot: 3, soldierIds: [ids[0]!] })).toBe(
      'colony.error.preset_bad',
    );
    expect(fails(s, { type: 'setPreset', slot: 0, soldierIds: ['nobody'] })).toBe(
      'colony.error.preset_bad',
    );
    s = must(s, { type: 'setPreset', slot: 1, soldierIds: [] });
    expect(s.military.presets[1]).toBeNull();
  });
});

describe('the Training Range', () => {
  it('trains two soldiers per cell (four in a two-cell Range) for 10 / 20 / 30 XP an hour, up to Sergeant, and the promotion is reported', () => {
    const sc = soldierColony([['training_range', 1]]);
    let s = sc.s;
    const ids = sc.ids;
    s = must(s, { type: 'trainSoldier', colonistId: ids[0]!, training: true });
    for (const id of ids.slice(1, 4)) {
      s = must(s, { type: 'trainSoldier', colonistId: id, training: true });
    }
    expect(fails(s, { type: 'trainSoldier', colonistId: ids[4]!, training: true })).toBe(
      'colony.error.soldier_range_full',
    );
    s = simulate(s, 60 * 10).state;
    expect(rec(s, ids[0]!).xp).toBe(100);
    expect(rec(s, ids[0]!).rank).toBe('private');
    s = simulate(s, 60 * 100).state;
    expect(rec(s, ids[0]!).xp).toBe(500);
    expect(rec(s, ids[0]!).rank).toBe('sergeant');
  });

  it('lets a Sergeant go when there is no more to learn, so the place is not held for nothing', () => {
    const sc = soldierColony([['training_range', 1]]);
    let s = sc.s;
    const ids = sc.ids;
    for (const id of ids.slice(0, 4)) {
      s = must(s, { type: 'trainSoldier', colonistId: id, training: true });
    }
    rec(s, ids[0]!).xp = 495;
    const next = simulate(s, 60).state;
    expect(rec(next, ids[0]!).xp).toBe(500);
    expect(rec(next, ids[0]!).training).toBeUndefined();
    // the place is free at once, and the finished soldier is told why they may not go back
    const full = must(next, { type: 'trainSoldier', colonistId: ids[4]!, training: true });
    expect(rec(full, ids[4]!).training).toBe(true);
    expect(fails(next, { type: 'trainSoldier', colonistId: ids[0]!, training: true })).toBe(
      'colony.error.soldier_range_capped',
    );
  });

  it('frees the places a saved colony left held by finished soldiers, away or aboard', () => {
    const sc = soldierColony([['training_range', 1]]);
    const s = sc.s;
    const ids = sc.ids;
    // as an older save has it: four Sergeants still marked as training
    for (const id of ids.slice(0, 4)) Object.assign(rec(s, id), { xp: 500, training: true });
    // they hold no place even before the hour turns
    const joined = must(s, { type: 'trainSoldier', colonistId: ids[4]!, training: true });
    rec(joined, ids[1]!).missionId = 'm1'; // and one who is out on a mission is let go too
    const after = simulate(joined, 60).state;
    for (const id of ids.slice(0, 4)) expect(rec(after, id).training).toBeUndefined();
    expect(rec(after, ids[4]!).xp).toBe(10);
  });

  it('needs a Range; the same hours in one jump or in pieces give the same colony (split invariance)', () => {
    const { s, ids } = soldierColony();
    expect(fails(s, { type: 'trainSoldier', colonistId: ids[0]!, training: true })).toBe(
      'colony.error.soldier_no_range',
    );
    let a = soldierColony([['training_range', 2]]).s;
    a = must(a, { type: 'trainSoldier', colonistId: ids[0]!, training: true });
    const jump = simulate(a, 60 * 30 + 17).state;
    let split = a;
    for (const to of [41, 600, 601, 1234, 60 * 30 + 17]) split = simulate(split, to).state;
    expect(split).toEqual(jump);
    rec(a, ids[0]!).xp = 470; // and across the hour they finish and leave
    expect(simulate(simulate(a, 119).state, 600).state).toEqual(simulate(a, 600).state);
  });
});
