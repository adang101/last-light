import { describe, expect, it } from 'vitest';
import { createBattle } from '../../src/shared/battle';
import { ANVIL_RANGE } from '../../src/data/maps/anvil_range';
import { markSeen } from '../../src/shared/aegis/online';
import {
  liveFireOutcome,
  liveFireSeed,
  liveFireSetup,
  liveFireSquad,
} from '../../src/shared/campaign';
import { isOpeningAction, openOnDuringOpening } from '../../src/shared/campaign';
import { applyAction, canPerform } from '../../src/shared/colony/actions';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { createColony, serializeColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { validateMap } from '../../src/shared/battle';
import { isWrecked } from '../../src/shared/vault';
import { legacyPrologue, playPrologue, startedStory } from './prologuePlayer';

const roundTrip = (s: ColonyState): ColonyState => migrateColony(JSON.parse(serializeColony(s)));
const stepOf = (s: ColonyState) => s.campaign.opening?.step ?? 'done';

describe('The Last Burn plays end to end', () => {
  it('goes from the Cradle to the high orbit with the story begun, for every seed', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = playPrologue(createColony(seed, 0), 0);
      const s = run.state;
      expect(s.campaign.mode, `seed ${seed}`).toBe('story');
      expect(s.campaign.phase).toBe('chapter');
      expect(s.campaign.chapter).toBe(1);
      expect(s.campaign.opening).toBeUndefined();
      expect(s.campaign.flags).toContain('prologue_done');
      // the steps, in order
      const steps = new Set<string>();
      let t = createColony(seed, 0);
      for (const a of run.actions) {
        t = applyAction(t, a, 0).state;
        steps.add(stepOf(t));
      }
      expect([...steps]).toEqual(['rooms', 'exercise', 'live_fire', 'fall', 'ambush', 'done']);
      // the ambush: all sixteen Kindlings fell, the Vigil is over the ship, the room held stands and the others are Wrecked
      expect(s.kindlings.wing).toHaveLength(16);
      expect(s.vault.vigils.find((v) => v.id === 'v1')?.active).toBe(true);
      expect(s.rooms.filter(isWrecked)).toHaveLength(2);
      expect(s.rooms.filter((r) => s.campaign.choices.saved === r.type)).toHaveLength(1);
      // live fire: the three Marines joined the roster
      expect(s.colonists.filter((c) => c.soldier?.active)).toHaveLength(3);
      // chapter 2's pod is still Kindling K-03 with Hale
      expect(s.kindlings.wing.find((k) => k.id === 'K-03')?.story).toBe('hale');
    }
  });

  it('a new colony has not begun: the first action starts the trials at their first step', () => {
    const fresh = createColony(1, 0);
    expect(fresh.campaign.mode).toBe('unstarted');
    expect(fresh.campaign.opening).toBeUndefined();
    const r = applyAction(fresh, { type: 'beginPrologue' }, 0);
    expect(r.ok).toBe(true);
    const op = r.state.campaign.opening!;
    expect([op.step, op.stage, op.t]).toEqual(['rooms', 0, 0]);
    expect(canPerform(r.state, { type: 'beginPrologue' }, 0).error).toBe(
      'colony.error.story_started',
    );
  });

  it('the rooms trial asks for a crew, a Reactor and a put-out drill fire, in that order', () => {
    let s = applyAction(createColony(2, 0), { type: 'beginPrologue' }, 0).state;
    const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
    expect(s.colonists.filter((c) => c.roomId === hydro.id)).toHaveLength(0);
    // drag the crew in
    for (const c of s.colonists.filter((x) => x.roomId === null).slice(0, 2)) {
      s = applyAction(s, { type: 'assign', colonistId: c.id, roomId: hydro.id }, 0).state;
    }
    expect(s.campaign.opening!.stage).toBe(1);
    expect(s.rooms.some((r) => r.type === 'reactor')).toBe(false); // the yard cut shore power
    const alloys = s.resources.alloys;
    const builder = s.colonists.find((c) => c.roomId === null)!;
    s = applyAction(
      s,
      { type: 'build', roomType: 'reactor', layer: 1, x: 2, cells: 1, builderId: builder.id },
      0,
    ).state;
    // builds finish in seconds, and the yard pays for the fit-out
    expect(s.campaign.opening!.stage).toBe(2);
    expect(s.rooms.find((r) => r.type === 'reactor')?.construction).toBeUndefined();
    expect(s.resources.alloys).toBe(alloys);
    // the drill fire in Quarters
    const fire = s.vault.incidents.find((i) => i.source === 'drill')!;
    expect(s.rooms.find((r) => r.id === fire.roomId)?.type).toBe('quarters');
    for (let i = 0; i < 30 && s.campaign.opening?.stage === 2; i++) {
      s = applyAction(s, { type: 'engage' }, 0).state; // the Bridge sends two if nobody was sent
    }
    expect(stepOf(s)).toBe('exercise');
  });

  it('opens only the ship chores while it runs', () => {
    const s = applyAction(createColony(2, 0), { type: 'beginPrologue' }, 0).state;
    for (const a of [
      { type: 'found', q: 0, r: 0 },
      { type: 'dig' },
      { type: 'queueResearch', nodeId: 'x' },
      { type: 'startHold' },
      { type: 'answerEvent', eventId: 'x', choice: 0 },
      { type: 'freeWake' },
    ] as ColonyAction[]) {
      expect(canPerform(s, a, 0).error, a.type).toBe('colony.error.story_locked');
    }
    expect(applyAction(createColony(2, 0), { type: 'engage' }, 0).error).toBe(
      'colony.error.prologue_not_started',
    );
    expect(applyAction(s, { type: 'playLiveFire', mode: 'auto' }, 0).error).toBe(
      'colony.error.prologue_wrong_step',
    );
    expect(applyAction(s, { type: 'engage', card: 'brace' }, 0).error).toBe(
      'colony.error.prologue_wrong_step',
    );
  });

  it('the open set is enough to finish: only the chores the trials ask for', () => {
    // the scripted player uses nothing but assign, build (the Reactor) and the prologue's own actions
    const run = playPrologue(createColony(2, 0), 0);
    expect(run.state.campaign.mode).toBe('story');
    for (const a of run.actions) {
      expect(isOpeningAction(a) || openOnDuringOpening(a), a.type).toBe(true);
    }
  });

  it('the rooms trial always completes: the Reactor is free and nothing else can be built before it', () => {
    let s = applyAction(createColony(3, 0), { type: 'beginPrologue' }, 0).state;
    const builder = () => s.colonists.find((c) => c.roomId === null && !c.building)!;
    // before the Reactor's turn nothing may be built (and nothing is spent)
    for (const roomType of ['reactor', 'mess_hall', 'quarters'] as const) {
      const r = applyAction(
        s,
        {
          type: 'build',
          roomType,
          layer: 1,
          x: 5,
          cells: roomType === 'mess_hall' ? 2 : 1,
          builderId: builder().id,
        },
        0,
      );
      expect(r.error, roomType).toBe('colony.error.prologue_wrong_step');
    }
    const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
    for (const c of s.colonists.filter((x) => x.roomId === null).slice(0, 2)) {
      s = applyAction(s, { type: 'assign', colonistId: c.id, roomId: hydro.id }, 0).state;
    }
    expect(s.campaign.opening!.stage).toBe(1);
    // other builds stay shut at the Reactor's stage
    expect(
      applyAction(
        s,
        { type: 'build', roomType: 'quarters', layer: 1, x: 5, cells: 1, builderId: builder().id },
        0,
      ).error,
    ).toBe('colony.error.prologue_wrong_step');
    // with no alloys at all, the Reactor is built free
    s.resources.alloys = 0;
    const r = applyAction(
      s,
      { type: 'build', roomType: 'reactor', layer: 1, x: 2, cells: 1, builderId: builder().id },
      0,
    );
    expect(r.ok).toBe(true);
    expect(r.state.resources.alloys).toBe(0);
    expect(r.state.campaign.opening!.stage).toBe(2);
  });

  it('a played colony keeps its upgraded Reactor when the trials begin', () => {
    const s0 = createColony(2, 0);
    const reactor = s0.rooms.find((r) => r.type === 'reactor')!;
    reactor.tier = 2;
    const s = applyAction(s0, { type: 'beginPrologue' }, 0).state;
    const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
    let t = s;
    for (const c of t.colonists.filter((x) => x.roomId === null).slice(0, 2)) {
      t = applyAction(t, { type: 'assign', colonistId: c.id, roomId: hydro.id }, 0).state;
    }
    expect(t.rooms.find((r) => r.id === reactor.id)?.tier).toBe(2);
    expect(t.campaign.opening!.stage).toBeGreaterThanOrEqual(2);
  });
});

describe('live fire', () => {
  const atRange = (seed = 1): ColonyState =>
    playPrologue(createColony(seed, 0), 0, { until: (s) => stepOf(s) === 'live_fire' }).state;

  it('is the M1 battle on the hand-made Anvil map, three Marines against Motes and Pickets', () => {
    expect(ANVIL_RANGE.width).toBeLessThan(56);
    expect(ANVIL_RANGE.height).toBeLessThan(56);
    expect(validateMap(ANVIL_RANGE)).toEqual([]);
    const drones = new Set(ANVIL_RANGE.pods.flatMap((p) => p.units.map((u) => u.defId)));
    expect([...drones].sort()).toEqual(['mote', 'skitter']);
    const s = atRange();
    const squad = s.campaign.opening!.squad!;
    expect(squad).toHaveLength(3);
    expect(squad).toEqual(liveFireSquad(s));
    const battle = createBattle(liveFireSetup(s, squad));
    expect(battle.units.filter((u) => u.team === 'player')).toHaveLength(3);
    expect(battle.units.filter((u) => u.team === 'enemy').length).toBeGreaterThan(0);
    expect(battle.seed).toBe(liveFireSeed(s) >>> 0);
  });

  it('can be skipped or auto-resolved, and either way the three join the roster', () => {
    for (const mode of ['auto', 'skip'] as const) {
      const s = applyAction(atRange(), { type: 'playLiveFire', mode }, 0).state;
      expect(stepOf(s)).toBe('fall');
      expect(s.campaign.choices.live_fire).toBe(mode === 'auto' ? 'auto' : 'skipped');
      expect(s.colonists.filter((c) => c.soldier?.active)).toHaveLength(3);
    }
  });

  it('takes a hand-played result, and a downed Marine is tagged out, never hurt', () => {
    const s = atRange(3);
    const squad = s.campaign.opening!.squad!;
    const result = {
      battleSeed: liveFireSeed(s),
      outcome: 'failure' as const,
      soldiers: squad.map((id, i) => ({
        id,
        hp: 0,
        maxHp: 8,
        wounded: true,
        dead: i === 0,
        kills: 0,
      })),
    };
    expect(liveFireOutcome(result)).toEqual({ cleared: false, taggedOut: squad });
    const r = applyAction(s, { type: 'reportBattle', missionId: 'live_fire', result }, 0);
    expect(r.ok).toBe(true);
    expect(stepOf(r.state)).toBe('fall');
    expect(r.state.campaign.choices.live_fire).toBe('tagged');
    for (const id of squad) {
      const c = r.state.colonists.find((x) => x.id === id)!;
      expect(c.soldier?.active).toBe(true);
      expect(c.soldier?.woundedUntil).toBe(0);
      expect(c.injuredUntil).toBeUndefined();
    }
    expect(r.state.colonists).toHaveLength(s.colonists.length); // nobody died
  });

  it('refuses a result that is not the range, and only at the range', () => {
    const s = atRange();
    const squad = s.campaign.opening!.squad!;
    const bad = { battleSeed: 1, outcome: 'success' as const, soldiers: [] };
    expect(
      applyAction(s, { type: 'reportBattle', missionId: 'live_fire', result: bad }, 0).error,
    ).toBe('colony.error.prologue_bad_result');
    const stranger = {
      battleSeed: liveFireSeed(s),
      outcome: 'success' as const,
      soldiers: [{ id: 'nobody', hp: 4, maxHp: 4, wounded: false, dead: false, kills: 1 }],
    };
    expect(
      applyAction(s, { type: 'reportBattle', missionId: 'live_fire', result: stranger }, 0).error,
    ).toBe('colony.error.prologue_bad_result');
    expect(squad).toHaveLength(3);
    const early = applyAction(createColony(1, 0), { type: 'beginPrologue' }, 0).state;
    expect(
      applyAction(early, { type: 'reportBattle', missionId: 'live_fire', result: bad }, 0).error,
    ).toBe('colony.error.prologue_wrong_step');
  });
});

describe('the prologue cannot be lost', () => {
  it('ends when the player only ever holds, or never chooses a room', () => {
    for (const seed of [1, 2, 3]) {
      const s = playPrologue(createColony(seed, 0), 0, { hold: true, bridge: true }).state;
      expect(s.campaign.mode).toBe('story');
      expect(s.colonists.length).toBeGreaterThanOrEqual(createColony(seed, 0).colonists.length);
      expect(s.rooms.filter(isWrecked)).toHaveLength(2);
    }
  });

  it('never kills anyone and never leaves a room unusable but the two it burns', () => {
    for (const seed of [1, 2, 3, 4]) {
      const run = playPrologue(createColony(seed, 0), 0, { hold: true });
      expect(run.state.colonists).toHaveLength(createColony(seed, 0).colonists.length);
      expect(run.events.some((e) => e.type === 'crew_died')).toBe(false);
      expect(run.state.vault.fallen).toHaveLength(0);
    }
  });
});

describe('the prologue resumes at the step and exchange where it was left', () => {
  const whole = (seed: number) => playPrologue(createColony(seed, 0), 0).state;

  it('a save taken at any point continues to the same end', () => {
    for (const seed of [1, 2]) {
      const end = JSON.stringify(whole(seed));
      // save and reload after every action of the full play
      const run = playPrologue(createColony(seed, 0), 0);
      let s = createColony(seed, 0);
      for (const a of run.actions) {
        s = roundTrip(applyAction(s, a, 0).state);
      }
      expect(JSON.stringify(s), `seed ${seed}`).toBe(end);
    }
  }, 60_000);

  it('stopped mid-engagement, the state holds the exchange and picks up there', () => {
    const mid = playPrologue(createColony(3, 0), 0, {
      until: (s) =>
        s.campaign.opening?.engagement?.id === 'ambush' &&
        s.campaign.opening.engagement.exchange === 2,
    }).state;
    expect(mid.campaign.opening?.step).toBe('ambush');
    expect(mid.campaign.opening?.engagement?.exchange).toBe(2);
    const back = roundTrip(mid);
    expect(back.campaign.opening).toEqual(mid.campaign.opening);
    const a = playPrologue(back, 0).state;
    const b = playPrologue(mid, 0).state;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.campaign.mode).toBe('story');
  });

  it('leaving for any time changes nothing: the prologue waits', () => {
    const mid = playPrologue(createColony(3, 0), 0, {
      until: (s) => s.campaign.opening?.step === 'fall',
    }).state;
    const later = simulate(markSeen(mid, 50_000), 50_000).state;
    expect(JSON.stringify(later)).toBe(JSON.stringify(mid));
    // and the player resumes much later and finishes: the story starts then, with nothing owed
    const end = playPrologue(later, 50_000, {}).state;
    expect(end.campaign.mode).toBe('story');
    expect(end.minute).toBe(50_000);
    expect(end.campaign.startedAt).toBe(50_000);
    const soon = simulate(markSeen(end, 50_060), 50_060);
    expect(soon.events.some((e) => e.type === 'lance_hit' || e.type === 'room_wrecked')).toBe(
      false,
    );
  });
});

describe('saves from before the rebuilt prologue', () => {
  it('a colony already past the ambush is unaffected', () => {
    const s = startedStory(2, 0);
    const old = JSON.parse(serializeColony(s)) as Record<string, unknown>;
    expect((old.campaign as Record<string, unknown>).opening).toBeUndefined();
    const again = migrateColony(old);
    expect(again).toEqual(s);
    expect(simulate(again, 600).state.campaign.chapter).toBeGreaterThanOrEqual(1);
  });

  it('a story colony caught in the old prologue (lances in flight) still finishes it', () => {
    const s = legacyPrologue(4, 0);
    expect(s.campaign.phase).toBe('prologue');
    const r = simulate(markSeen(s, 60), 60).state;
    expect(r.campaign.phase).toBe('chapter');
    expect(r.campaign.flags).toContain('prologue_done');
  });

  it('a new colony that has not begun runs as a plain colony and starts at the first step', () => {
    const fresh = createColony(5, 0);
    const later = simulate(fresh, 600).state;
    expect(later.minute).toBe(600);
    expect(later.campaign.opening).toBeUndefined();
    const r = applyAction(later, { type: 'beginPrologue' }, 600);
    expect(r.ok).toBe(true);
    expect(r.state.campaign.opening?.step).toBe('rooms');
    expect(r.state.minute).toBe(600);
  });
});
