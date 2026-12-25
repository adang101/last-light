/**
 * Nobody dies while the player is away (bible: "Injury and death"): over seeds, start minutes and time away, from the
 * Act I start and the Act II start, a colony the player left loses no one and no `crew_died` is emitted, even with
 * boarders loose on the ship. In Act I nobody dies from boarders even with the player here.
 */
import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';
import { launchBoarding } from '../../src/shared/vault';
import { actTwoStartAt } from '../campaign/actTwoStart';
import { ashfall, missionColony, reveal, runAuto } from '../kindlings/helpers';
import { startedStory } from '../campaign/prologuePlayer';

const SEEDS = [1, 2, 3, 4, 5, 6];
const startOf = (seed: number): number => 1440 * (seed % 4) + ((seed * 197) % 1440);

/** Boarding parties on the ship, the whole crew fighting them, and the player away since `awayFor` minutes. */
function loose(s: ColonyState, away: boolean, tag: string): ColonyState {
  s.campaign.chapter = Math.max(s.campaign.chapter, 8);
  for (let k = 0; k < 3; k++) {
    for (let j = 0; j < 40; j++) {
      if (launchBoarding(s, `${tag}${k}-${j}`, 2, s.minute, [])) break;
    }
  }
  for (const inc of s.vault.incidents) inc.strength = Math.max(inc.strength, 300);
  const rooms = [...new Set(s.vault.incidents.map((i) => i.roomId))];
  s.colonists.forEach((c, i) => {
    if (rooms.length === 0) return;
    s.vault.responders.push({
      id: c.id,
      roomId: rooms[i % rooms.length]!,
      since: s.minute,
    } as never);
  });
  s.aegis.lastSeen = away ? s.minute - 120 : s.minute;
  return s;
}

function noOneLost(start: ColonyState, minutes: number): void {
  const before = start.colonists.map((c) => c.id).sort();
  const r = simulate(start, start.minute + minutes);
  expect(r.events.filter((e) => e.type === 'crew_died')).toEqual([]);
  expect(r.state.vault.fallen).toEqual(start.vault.fallen);
  const after = new Set(r.state.colonists.map((c) => c.id));
  for (const id of before) expect(after.has(id)).toBe(true);
}

describe('nobody dies offline', () => {
  it('from the Act I start, over seeds, start minutes and time away', () => {
    for (const seed of SEEDS) {
      const rng = new Rng(seed * 101);
      const startMinute = rng.int(0, 6 * 1440);
      const s = startedStory(seed, startMinute);
      s.aegis.act = 2; // a hostile act so strikes and boardings run as hard as they ever do
      s.campaign.act = 2;
      s.aegis.foundriesDestroyed = 4;
      const t = loose(s, true, `a1-${seed}-`);
      noOneLost(t, rng.int(60, 4 * 1440));
    }
  }, 120_000);

  it('from the Act II start, over seeds, start minutes and time away', () => {
    for (const seed of [1, 2, 3]) {
      const rng = new Rng(seed * 37);
      const s = actTwoStartAt(seed, startOf(seed)); // the gate's start minutes
      const t = loose(s, true, `a2-${seed}-`);
      noOneLost(t, rng.int(60, 3 * 1440));
    }
  }, 120_000);

  it('never in Act I even with the player here', () => {
    for (const seed of SEEDS) {
      const s = startedStory(seed, 0);
      s.campaign.act = 1;
      s.aegis.act = 1;
      const t = loose(markSeen(s, 0), false, `h-${seed}-`);
      t.aegis.act = 1;
      t.campaign.act = 1;
      noOneLost(t, 25);
    }
  }, 120_000);

  it('the same boarders do kill in Act II with the player here (the control)', () => {
    let deaths = 0;
    for (const seed of SEEDS) {
      const s = actTwoStartAt(seed, 0);
      const t = loose(markSeen(s, s.minute), false, `c-${seed}-`);
      deaths += simulate(t, t.minute + 25).events.filter((e) => e.type === 'crew_died').length;
    }
    expect(deaths).toBeGreaterThan(0);
  }, 120_000);
});

describe('nobody in the lost wing dies offline (M4j)', () => {
  it('no Kindling crew dies, changes fate or is harmed while the player is away, with wrecks found', () => {
    for (const seed of SEEDS) {
      const s = startedStory(seed, 0);
      s.aegis.act = 2;
      s.campaign.act = 2;
      for (const h of s.eden.hexes) h.revealed = true; // every wreck and pod is out in the open
      const before = s.kindlings;
      const t = loose(s, true, `k-${seed}-`);
      const r = simulate(t, t.minute + 4 * 1440);
      for (const k of r.state.kindlings.wing) {
        const was = before.wing.find((x) => x.id === k.id)!;
        expect(k.fate, k.id).toBe(was.fate);
        expect(k.survivors, k.id).toBe(was.survivors);
        expect(k.wounded, k.id).toBe(false);
        expect(['recovered', 'lost', 'taken'].includes(k.status), k.id).toBe(false);
      }
      expect(r.state.kindlings.asleep).toBe(before.asleep);
      expect(r.events.filter((e) => e.type === 'crew_died')).toEqual([]);
    }
  }, 120_000);

  it('an Auto recovery and a failing one in flight while the player is away change no fate and harm no one', () => {
    for (const seed of SEEDS) {
      for (const outcome of [null, 'failure'] as const) {
        const { s: base, ids } = missionColony(seed);
        const k = ashfall(base).find((x) => x.fate === 'survived' && x.story === undefined)!;
        const s = reveal(base, k.hex!);
        const before = cloneState(s);
        const { state, events } = runAuto(s, 'recovery', k.hex!, ids, outcome, true);
        const tag = `seed ${seed} ${outcome ?? 'natural'}`;
        expect(
          events.filter((e) => e.type === 'crew_died'),
          tag,
        ).toEqual([]);
        // Everyone aboard before is still aboard (soldiers are hurt at worst, never lost).
        const after = new Set(state.colonists.map((c) => c.id));
        for (const c of before.colonists) expect(after.has(c.id), `${tag} ${c.id}`).toBe(true);
        expect(state.vault.fallen, tag).toEqual(before.vault.fallen);
        for (const w of state.kindlings.wing) {
          const was = before.kindlings.wing.find((x) => x.id === w.id)!;
          expect(w.fate, `${tag} ${w.id}`).toBe(was.fate);
          expect(w.survivors, `${tag} ${w.id}`).toBe(was.survivors);
          expect(
            w.officers.map((o) => [o.role, o.alive]),
            `${tag} ${w.id}`,
          ).toEqual(was.officers.map((o) => [o.role, o.alive]));
          if (w.id !== k.id) expect(w.status, `${tag} ${w.id}`).toBe(was.status);
        }
        const target = state.kindlings.wing.find((x) => x.id === k.id)!;
        if (outcome === 'failure') {
          expect(target.status, tag).toBe('located');
          expect(target.home, tag).toBe(0);
          expect(
            target.officers.every((o) => o.colonistId === undefined),
            tag,
          ).toBe(true);
        } else if (target.status === 'recovered') {
          // A recovery that came home brings every survivor and officer; Wounded (a long wait) is the worst it does.
          expect(target.home, tag).toBe(k.survivors);
          for (const o of target.officers.filter((x) => x.alive)) {
            expect(after.has(o.colonistId as string), `${tag} ${o.role}`).toBe(true);
          }
        } else {
          expect(target.status, tag).toBe('located');
        }
      }
    }
  }, 120_000);
});

describe('nobody dies offline in the ground war (M4e)', () => {
  it('Sabotage, an event on the way, a drop and a failing mission while the player is away lose no one', async () => {
    const { warColony, put, makeCinders } = await import('../ground/helpers');
    const { nextEvent } = await import('../ground/forcing');
    const { launch, target } = await import('../missions/helpers');
    const { applyAction } = await import('../../src/shared/colony/actions');
    for (const seed of SEEDS) {
      for (const kind of ['sabotage', 'gather', 'assault'] as const) {
        const { s, ids } = warColony(seed);
        put(s, 'drop_bay', 1);
        makeCinders(s, ids.slice(0, 4));
        const feature =
          kind === 'sabotage' ? 'foundry' : kind === 'assault' ? 'stronghold' : undefined;
        const hex = target(s, 2, 0, 'canyon', feature);
        nextEvent(s, kind, hex, seed % 2 === 0);
        const r = applyAction(
          s,
          launch(kind, hex, ids.slice(0, 4), 'auto', { drop: seed % 3 === 0 }),
          s.minute,
        );
        if (!r.ok) throw new Error(`${kind} ${seed}: ${r.error}`);
        const sent = r.state;
        sent.aegis.lastSeen = sent.minute - 120; // gone from the launch on
        const before = sent.colonists.map((c) => c.id).sort();
        const out = simulate(sent, sent.minute + 3 * 1440);
        expect(
          out.events.filter((e) => e.type === 'crew_died'),
          `${kind} ${seed}`,
        ).toEqual([]);
        const resolved = out.events.filter((e) => e.type === 'mission_resolved');
        for (const e of resolved) expect(e).toMatchObject({ dead: [] });
        const after = new Set(out.state.colonists.map((c) => c.id));
        for (const id of before) expect(after.has(id), `${kind} ${seed} ${id}`).toBe(true);
      }
    }
  }, 120_000);
});
