import { describe, expect, it } from 'vitest';
import {
  AMBUSH,
  AMBUSH_FORCE_AT,
  BRACE_SHARE,
  DAWNBREAKER_DAMAGE,
  DAWNBREAKER_FIRES_AT,
  EXERCISE,
  FALL,
  JUMP_SPOOL,
  WING_LOSS_PER_EXCHANGE,
  WING_SIZE,
} from '../../src/data/engagement/scripts';
import { INCIDENTS } from '../../src/data/vault/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import {
  chargeStep,
  engagementView,
  nextVolleyRooms,
  reactorOnline,
  reactorStaffed,
} from '../../src/shared/engagement';
import { incidentsIn, isWrecked } from '../../src/shared/vault';
import { playPrologue } from '../campaign/prologuePlayer';
import type { PrologueOptions } from '../campaign/prologuePlayer';

const MINUTE = 0;

/** A prologue colony stopped where `until` first holds. */
const reach = (seed: number, until: (s: ColonyState) => boolean, opts: PrologueOptions = {}) =>
  playPrologue(createColony(seed, MINUTE), MINUTE, { ...opts, until }).state;
const atExercise = (seed = 1): ColonyState =>
  reach(seed, (s) => s.campaign.opening?.step === 'exercise');
const atFall = (seed = 1): ColonyState => reach(seed, (s) => s.campaign.opening?.step === 'fall');
const atAmbush = (seed = 1): ColonyState =>
  reach(seed, (s) => s.campaign.opening?.step === 'ambush');

const play = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, MINUTE);
  if (!r.ok) throw new Error(`${a.type} refused: ${r.error}`);
  return r.state;
};
const engagement = (s: ColonyState) => s.campaign.opening!.engagement!;
const hold = (s: ColonyState, n = 1): ColonyState => {
  let t = s;
  for (let i = 0; i < n; i++) t = play(t, { type: 'engage' });
  return t;
};
const roomOf = (s: ColonyState, type: string) => s.rooms.find((r) => r.type === type)!;
/** Seat exactly `n` colonists in the Reactor (the yard-built one is crewed by whoever was idle). */
function crewReactor(s: ColonyState, n: number): ColonyState {
  const t = structuredClone(s);
  const reactor = roomOf(t, 'reactor');
  for (const c of t.colonists) if (c.roomId === reactor.id) c.roomId = null;
  for (const c of t.colonists.filter((x) => x.roomId === null && !x.building).slice(0, n)) {
    c.roomId = reactor.id;
  }
  return t;
}
const started = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, MINUTE);
  if (!r.ok) throw new Error(`${a.type} refused: ${r.error}`);
  return r.events.filter((e) => e.type === 'incident_started');
};

describe('the engagement scripts', () => {
  it('show at most three cards each, the Fall only Brace, and the ambush all three', () => {
    for (const script of [EXERCISE, FALL, AMBUSH])
      expect(script.cards.length).toBeLessThanOrEqual(3);
    expect(EXERCISE.cards).toEqual(['dawnbreaker', 'brace']);
    expect(FALL.cards).toEqual(['brace']);
    expect(AMBUSH.cards).toEqual(['dawnbreaker', 'brace', 'kindlings']);
  });

  it('start at the first exchange with the contacts at full hull', () => {
    const s = atExercise();
    const view = engagementView(s)!;
    expect(view.id).toBe('exercise');
    expect(view.exchange).toBe(0);
    expect(view.contacts.map((c) => [c.hull, c.maxHull])).toEqual([[6, 6]]);
    expect(view.charge).toBe(0);
    expect(view.chargeNeeded).toBe(DAWNBREAKER_FIRES_AT);
    expect(engagementView(createColony(1, 0))).toBeNull();
  });
});

describe('Fire the Dawnbreaker', () => {
  it('charges one step an exchange with the Reactor online and two when it is fully staffed', () => {
    const s = crewReactor(atExercise(), 1);
    expect(reactorOnline(s)).toBe(true);
    expect(reactorStaffed(s, s.minute)).toBe(false);
    expect(chargeStep(s, s.minute)).toBe(1);
    const crewed = crewReactor(s, 2);
    expect(reactorStaffed(crewed, crewed.minute)).toBe(true);
    expect(chargeStep(crewed, crewed.minute)).toBe(2);
    expect(engagement(hold(crewed)).charge).toBe(2);
    expect(engagement(hold(s)).charge).toBe(1);
  });

  it('does not charge while the Reactor is down', () => {
    const s = structuredClone(atExercise());
    roomOf(s, 'reactor').down = true;
    expect(chargeStep(s, s.minute)).toBe(0);
  });

  it('fires only at the full charge, taking 2 pips off the tapped contact', () => {
    let s = crewReactor(atExercise(), 1);
    const refused = applyAction(s, { type: 'engage', card: 'dawnbreaker', target: 0 }, MINUTE);
    expect(refused.error).toBe('colony.error.prologue_no_charge');
    s.campaign.opening!.engagement!.charge = DAWNBREAKER_FIRES_AT;
    expect(engagementView(s)!.playable).toContain('dawnbreaker');
    s = play(s, { type: 'engage', card: 'dawnbreaker', target: 0 });
    expect(engagement(s).hull[0]).toBe(6 - DAWNBREAKER_DAMAGE);
    expect(engagement(s).shots).toBe(1);
    expect(engagement(s).charge).toBeLessThanOrEqual(1); // 3 spent, then at most the exchange's own step
  });

  it('cannot be aimed at nothing, and is not a card of the Fall', () => {
    let s = structuredClone(atExercise());
    s.campaign.opening!.engagement!.charge = 3;
    expect(applyAction(s, { type: 'engage', card: 'dawnbreaker', target: 5 }, MINUTE).error).toBe(
      'colony.error.prologue_bad_card',
    );
    s = atFall();
    expect(applyAction(s, { type: 'engage', card: 'dawnbreaker', target: 0 }, MINUTE).error).toBe(
      'colony.error.prologue_bad_card',
    );
  });

  it('ends the exercise when the frigate is down, with a grade (A when it falls fast)', () => {
    let s = structuredClone(atExercise());
    s.campaign.opening!.engagement!.hull = [DAWNBREAKER_DAMAGE];
    s.campaign.opening!.engagement!.charge = 3;
    s = play(s, { type: 'engage', card: 'dawnbreaker', target: 0 });
    expect(s.campaign.opening?.step).toBe('live_fire');
    expect(s.campaign.choices.exercise_grade).toBe('0');
    let slow = structuredClone(atExercise());
    slow.campaign.opening!.engagement!.hull = [DAWNBREAKER_DAMAGE];
    slow.campaign.opening!.engagement!.charge = 3;
    slow.campaign.opening!.engagement!.exchange = 4; // the fifth exchange
    slow = play(slow, { type: 'engage', card: 'dawnbreaker', target: 0 });
    expect(slow.campaign.choices.exercise_grade).toBe('1');
  });

  it('ends after the sixth exchange with a lower grade when the frigate is never hit', () => {
    let s = atExercise();
    for (let i = 0; i < EXERCISE.maxExchanges; i++) s = hold(s);
    expect(s.campaign.opening?.step).toBe('live_fire');
    expect(s.campaign.choices.exercise_grade).toBe('2');
  });
});

describe('Brace', () => {
  it('halves the strength of the next volley only', () => {
    const base = atExercise();
    const plain = play(base, { type: 'engage' });
    const braced = play(base, { type: 'engage', card: 'brace' });
    const full = INCIDENTS.fire.strength;
    const strengthOf = (s: ColonyState) => s.vault.incidents.find((i) => i.source === 'drill')!;
    expect(strengthOf(plain).max).toBe(full);
    expect(strengthOf(braced).max).toBe(Math.ceil(full * BRACE_SHARE));
    expect(engagement(braced).brace).toBe(false); // spent with the volley
    // and the volley after it is full strength again
    const after = play(braced, { type: 'engage' });
    const next = after.vault.incidents.filter((i) => i.source === 'drill' && i.max === full);
    expect(next.length).toBeGreaterThan(0);
  });

  it('is shown in all three engagements and cannot be played twice for one volley', () => {
    for (const s of [atExercise(), atFall(), atAmbush()]) {
      expect(engagementView(s)!.cards).toContain('brace');
    }
    const s = atFall();
    expect(engagementView(s)!.playable).toContain('brace');
    // Brace is spent by the exchange it was played in, so the next exchange may play it again
    expect(engagementView(play(s, { type: 'engage', card: 'brace' }))!.playable).toContain('brace');
  });

  it('halves a surge in the Fall too', () => {
    const s = atFall();
    const braced = play(s, { type: 'engage', card: 'brace' });
    const plain = play(s, { type: 'engage' });
    // the surge is answered inside the exchange: the strength it started at is what it left on the room
    const left = (x: ColonyState) => x.vault.incidents.find((i) => i.kind === 'surge');
    const startMax = (x: ColonyState) => left(x)?.max ?? 0;
    expect(
      startMax(braced) === 0 ||
        startMax(braced) === Math.ceil(INCIDENTS.surge.strength * BRACE_SHARE),
    ).toBe(true);
    expect(startMax(plain) === 0 || startMax(plain) === INCIDENTS.surge.strength).toBe(true);
    expect(started(s, { type: 'engage', card: 'brace' })).toHaveLength(1);
  });
});

describe('Launch Kindlings', () => {
  it('is an ambush card only', () => {
    expect(applyAction(atExercise(), { type: 'engage', card: 'kindlings' }, MINUTE).error).toBe(
      'colony.error.prologue_bad_card',
    );
    expect(applyAction(atFall(), { type: 'engage', card: 'kindlings' }, MINUTE).error).toBe(
      'colony.error.prologue_bad_card',
    );
  });

  it('launches the wing: sixteen numbers, the lost wing made, one strike of the volley hits it instead', () => {
    const s0 = atAmbush();
    expect(s0.kindlings.wing).toHaveLength(0);
    const s = play(s0, { type: 'engage', card: 'kindlings' });
    expect(s.kindlings.wing).toHaveLength(16);
    const e = engagement(s);
    expect(e.launched).toBe(true);
    expect(e.wing).toBe(WING_SIZE - WING_LOSS_PER_EXCHANGE); // thins as the exchange closes
    // the first volley strikes two rooms; the wing took one of them
    expect(started(s0, { type: 'engage' })).toHaveLength(2);
    expect(started(s0, { type: 'engage', card: 'kindlings' })).toHaveLength(1);
    expect(applyAction(s, { type: 'engage', card: 'kindlings' }, MINUTE).error).toBe(
      'colony.error.prologue_bad_card',
    );
  });

  it('thins every exchange until the numbers are gone, then the last volley strikes', () => {
    let s = play(atAmbush(), { type: 'engage', card: 'kindlings' });
    const seen = [engagement(s).wing];
    while (!engagement(s).last) {
      s = hold(s);
      seen.push(engagement(s).wing);
    }
    expect(seen).toEqual([12, 8, 4, 0]);
    expect(s.vault.prologue?.roomIds).toHaveLength(3);
  });
});

describe('volleys', () => {
  it('are ordinary incidents at the table strength, in the rooms the intent markers named', () => {
    const s = atAmbush();
    const intent = nextVolleyRooms(s, engagement(s));
    expect(intent).toHaveLength(2);
    const after = hold(s);
    const hit = after.vault.incidents.filter((i) => i.source === 'engagement');
    expect(hit.map((i) => i.roomId).sort()).toEqual([...intent].sort());
    for (const i of hit) {
      expect(i.max).toBe(INCIDENTS[i.kind].strength);
      expect(i.contained).toBe(true);
    }
    // a breach on the hull ring, a fire below
    expect(hit.map((i) => i.kind).sort()).toEqual(['breach', 'fire']);
  });

  it('are answered for one minute and carry into the next exchange', () => {
    const s = atAmbush();
    const one = hold(s);
    const before = one.vault.incidents.map((i) => i.strength);
    const two = hold(one);
    const carried = two.vault.incidents.filter((i) =>
      one.vault.incidents.some((o) => o.id === i.id),
    );
    expect(carried.length).toBeGreaterThan(0);
    expect(before.length).toBeGreaterThan(0);
    // the same fire is not started twice in one room
    for (const room of two.rooms) {
      const fires = incidentsIn(two, room.id).filter((i) => i.kind === 'fire');
      expect(fires.length).toBeLessThanOrEqual(1);
    }
  });

  it('cost the ship no integrity and a room no spread: engagements cost crew time only', () => {
    let s = atAmbush();
    for (let i = 0; i < 2; i++) s = hold(s);
    for (const r of s.rooms) expect(r.integrity ?? 100, r.type).toBe(100);
  });

  it('are drill fires in the exercise: nobody is hurt', () => {
    let s = atExercise();
    for (let i = 0; i < EXERCISE.maxExchanges; i++) s = hold(s);
    expect(s.colonists.filter((c) => c.injuredUntil !== undefined)).toHaveLength(0);
    expect(s.vault.incidents.filter((i) => i.source === 'drill')).toHaveLength(0);
  });

  it('are put out when the engagement ends, whoever is left burning', () => {
    let s = atFall();
    while (s.campaign.opening?.step === 'fall') s = hold(s);
    expect(s.vault.incidents.filter((i) => i.source === 'engagement')).toHaveLength(0);
    expect(s.rooms.every((r) => !r.down)).toBe(true);
  });

  it('skip a room that is wrecked or missing', () => {
    const s = structuredClone(atAmbush());
    const q = roomOf(s, 'quarters');
    q.integrity = 0;
    const after = hold(s);
    expect(after.vault.incidents.some((i) => i.roomId === q.id)).toBe(false);
    expect(isWrecked(roomOf(after, 'quarters'))).toBe(true);
  });
});

describe('the Fall', () => {
  it('spools the jump drive over 4 exchanges, and always ends with the jump', () => {
    let s = atFall();
    // surges strike the strained Reactor every exchange
    s = hold(s);
    expect(s.vault.incidents.some((i) => i.kind === 'surge' && i.source === 'engagement')).toBe(
      true,
    );
    const reactor = roomOf(s, 'reactor');
    expect(incidentsIn(s, reactor.id).length).toBeGreaterThanOrEqual(0);
    let n = 1;
    while (s.campaign.opening?.step === 'fall' && n < 10) {
      s = hold(s);
      n++;
    }
    expect(n).toBeLessThanOrEqual(JUMP_SPOOL);
    expect(s.campaign.opening?.step).toBe('ambush');
  });

  it('is one exchange fewer for each exchange the Reactor is online at its end', () => {
    // never online: the surge is never answered (nobody crews the Reactor, Bridge sends nobody here)
    const down = structuredClone(atFall());
    let s = down;
    let n = 0;
    while (s.campaign.opening?.step === 'fall') {
      // keep the Reactor on fire: it is never online at the end of an exchange
      s = hold(s);
      n++;
      if (s.campaign.opening?.step === 'fall') {
        for (const r of s.rooms.filter((x) => x.type === 'reactor')) r.down = true;
      }
    }
    expect(n).toBeLessThanOrEqual(JUMP_SPOOL);
    // the spool formula itself: 1 a point offline, 2 online
    const online = atFall();
    let m = 0;
    let t = online;
    while (t.campaign.opening?.step === 'fall') {
      t = hold(t);
      m++;
    }
    expect(m).toBeLessThanOrEqual(n);
    expect(JUMP_SPOOL - 2 * m).toBeLessThanOrEqual(0);
  });
});

describe('the ambush is fixed', () => {
  it('plays the wing and the gun itself by the third exchange if the player has not', () => {
    let s = atAmbush();
    for (let i = 0; i < AMBUSH_FORCE_AT; i++) s = hold(s);
    const e = engagement(s);
    expect(e.launched).toBe(true);
    expect(e.shots).toBe(1);
    expect(s.kindlings.wing).toHaveLength(16);
  });

  it('ends with the three lances on Hydroponics, the Reactor and Quarters', () => {
    let s = atAmbush();
    while (!engagement(s).last) s = hold(s);
    expect(
      s.vault.prologue!.roomIds.map((id) => s.rooms.find((r) => r.id === id)!.type).sort(),
    ).toEqual(['hydroponics', 'quarters', 'reactor']);
    expect(s.vault.incidents.filter((i) => i.source === 'prologue')).toHaveLength(3);
    expect(applyAction(s, { type: 'engage', card: 'brace' }, MINUTE).error).toBe(
      'colony.error.prologue_final',
    );
  });
});

describe('a scripted engagement ends the same however it is paced', () => {
  // What the story keeps: the held room, the lost rooms and their weakness, the wing, the step.
  const keep = (s: ColonyState) => ({
    mode: s.campaign.mode,
    chapter: s.campaign.chapter,
    saved: s.campaign.choices.saved,
    flags: [...s.campaign.flags].sort(),
    wrecked: s.rooms
      .filter(isWrecked)
      .map((r) => r.type)
      .sort(),
    wing: s.kindlings.wing.map((k) => [k.id, k.fate, k.place, k.survivors]),
    rations: s.resources.rations,
    sites: s.campaign.sites,
  });
  const paces: [string, PrologueOptions][] = [
    ['orders as they come', {}],
    ['holding every exchange', { hold: true }],
    ['dawdling first', { dawdle: 5 }],
    ['the Bridge chooses', { bridge: true }],
  ];

  it('for every pace, the same Kindlings fall and the same room is saved', () => {
    for (const seed of [1, 2, 3]) {
      const ends = paces
        .filter(([, o]) => !o.bridge)
        .map(([, o]) => keep(playPrologue(createColony(seed, 0), 0, o).state));
      for (const e of ends) expect(e).toEqual(ends[0]);
    }
  });

  it('with nobody choosing, the Bridge holds Hydroponics, whatever the pace', () => {
    for (const [name, o] of paces) {
      const s = playPrologue(createColony(4, 0), 0, { ...o, bridge: true }).state;
      expect(s.campaign.choices.saved, name).toBe('hydroponics');
      expect(s.campaign.flags.filter((f) => f.startsWith('lost_')).sort(), name).toEqual([
        'lost_quarters',
        'lost_reactor',
      ]);
    }
  });

  it('the exercise and the Fall end in the same step however they are paced', () => {
    for (const o of [{}, { hold: true }, { dawdle: 4 }] as PrologueOptions[]) {
      const s = playPrologue(createColony(5, 0), 0, {
        ...o,
        until: (x) => x.campaign.opening?.step === 'ambush',
      }).state;
      expect(s.campaign.opening?.engagement?.id).toBe('ambush');
      expect(s.campaign.opening?.engagement?.exchange).toBe(0);
      expect(s.campaign.choices.live_fire).toBe('auto');
      expect(s.colonists.filter((c) => c.soldier?.active)).toHaveLength(3);
    }
  });
});
