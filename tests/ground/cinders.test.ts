import { describe, expect, it } from 'vitest';
import {
  CINDER_COURSE_MINUTES,
  DROP_AMMO_PENALTY,
  DROP_LANDING_AP,
  DROP_MINUTES,
  DROPS_PER_DAY,
} from '../../src/data/ground/balance';
import { START_REGION } from '../../src/data/eden/regions';
import { SPIKES } from '../../src/data/signal/balance';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { simulate } from '../../src/shared/colony/sim';
import { applyAction } from '../../src/shared/colony/actions';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { isCinder, dropsAllowed, dropsInDay } from '../../src/shared/ground/rules';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { hexAt, edenIndex } from '../../src/shared/eden/rules';
import { strike } from '../aegisview/helpers';
import { launch, mission, stepTo, target } from '../missions/helpers';
import { cindersOf, crew, makeCinders, put, stepOnline, warColony } from './helpers';

const act = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, s.minute);
  if (!r.ok) throw new Error(r.error);
  return r;
};
const errorOf = (s: ColonyState, a: ColonyAction): string | null => {
  const r = applyAction(structuredClone(s), a, s.minute);
  return r.ok ? null : (r.error ?? null);
};

/** A war colony with a Drop Bay and a team of Cinders (the whole squad of four). */
function bay(tier: 1 | 2 | 3 = 1) {
  const { s, ids } = warColony();
  put(s, 'drop_bay', tier);
  makeCinders(s, ids.slice(0, 4));
  const hex = target(s, 2, 0, 'flats');
  return { s, ids: ids.slice(0, 4), hex, spare: ids[4]! };
}

describe('the Drop Bay and the Cinder course', () => {
  it('is built on the hull ring only, and is locked until Act II opens it', () => {
    const { s } = warColony();
    s.resources.alloys = 5000;
    const build = (layer: number): string | null =>
      errorOf(s, {
        type: 'build',
        roomType: 'drop_bay',
        layer,
        x: 7,
        cells: 2,
        builderId: s.colonists[0]!.id,
      } as ColonyAction);
    expect(build(2)).toBe('colony.error.hull_ring_only');
    const act1 = warColony().s;
    act1.vault.unlocks = act1.vault.unlocks.filter((g) => g !== 'drop_bay');
    act1.resources.alloys = 5000;
    expect(
      errorOf(act1, {
        type: 'build',
        roomType: 'drop_bay',
        layer: 0,
        x: 7,
        cells: 2,
        builderId: s.colonists[0]!.id,
      } as ColonyAction),
    ).toBe('colony.error.room_locked');
  });

  it('a 12-hour course makes a Cinder who keeps their class; Hale is the first', () => {
    expect(CINDER_COURSE_MINUTES).toBe(720);
    const { s, ids } = warColony();
    const id = ids[0]!;
    const start = { type: 'trainCinder', colonistId: id } as const;
    expect(errorOf(s, start)).toBe('colony.error.cinder_no_bay');
    put(s, 'drop_bay', 1);
    const rec0 = s.colonists.find((c) => c.id === id)!.soldier!;
    const klass = rec0.classId;
    const on = act(s, start).state;
    const rec = on.colonists.find((c) => c.id === id)!.soldier!;
    expect(rec.cinderUntil).toBe(s.minute + 720);
    expect(errorOf(on, start)).toBe('colony.error.cinder_course');
    // on the course they cannot go on a squad
    const hex = target(on, 2, 0, 'flats');
    expect(errorOf(on, launch('gather', hex, ids.slice(0, 4), 'auto'))).toBe(
      'colony.error.cinder_course',
    );
    const done = stepOnline(on, s.minute + 720);
    const after = done.state.colonists.find((c) => c.id === id)!;
    expect(after.soldier!.cinder).toBe(true);
    expect(after.soldier!.cinderUntil).toBeUndefined();
    expect(after.soldier!.classId).toBe(klass);
    expect(isCinder(after)).toBe(true);
    expect(done.events.some((e) => e.type === 'cinder_trained')).toBe(true);
    expect(errorOf(done.state, start)).toBe('colony.error.cinder_already');
    // Sgt. Hale is a Cinder from the start
    const hale = { named: 'hale', soldier: { cinder: false } } as never;
    expect(isCinder(hale)).toBe(true);
  }, 60_000);
});

describe('Cinder drops', () => {
  it('go 1 / 2 / 3 a day by the Drop Bay tier', () => {
    expect(DROPS_PER_DAY).toEqual([1, 2, 3]);
    for (const tier of [1, 2, 3] as const) {
      const { s } = bay(tier);
      expect(dropsAllowed(s)).toBe(tier);
    }
    // tier 1: the first drop is allowed, the second the same day is not, and one a day later is
    const { s, ids, hex } = bay(1);
    const one = act(s, launch('gather', hex, ids, 'auto', { drop: true })).state;
    expect(dropsInDay(one, one.minute)).toBe(1);
    // tier 2 allows a second the same day, and not a third
    const t2 = bay(2);
    t2.s.ground.drops.push(t2.s.minute - 60);
    expect(errorOf(t2.s, launch('gather', t2.hex, t2.ids, 'auto', { drop: true }))).toBeNull();
    t2.s.ground.drops.push(t2.s.minute - 30);
    expect(errorOf(t2.s, launch('gather', t2.hex, t2.ids, 'auto', { drop: true }))).toBe(
      'colony.error.cinder_no_drops',
    );
    // tier 1 with one drop made an hour ago: no more today, and one again a day later
    const two = warColony();
    put(two.s, 'drop_bay', 1);
    two.s.ground.drops.push(two.s.minute - 60);
    makeCinders(two.s, two.ids.slice(0, 4));
    expect(
      errorOf(
        two.s,
        launch('gather', target(two.s, 2, 0, 'flats'), two.ids.slice(0, 4), 'auto', { drop: true }),
      ),
    ).toBe('colony.error.cinder_no_drops');
    two.s.ground.drops = [two.s.minute - 1441];
    expect(
      errorOf(
        two.s,
        launch('gather', target(two.s, 2, 0, 'flats'), two.ids.slice(0, 4), 'auto', { drop: true }),
      ),
    ).toBeNull();
  });

  it('are refused for a squad that is not all Cinders, with no Drop Bay, or under an active Vigil', () => {
    const { s, ids, hex, spare } = bay();
    expect(
      errorOf(s, launch('gather', hex, [...ids.slice(0, 3), spare], 'auto', { drop: true })),
    ).toBe('colony.error.cinder_not_cinder');
    const none = warColony();
    makeCinders(none.s, none.ids.slice(0, 4));
    expect(
      errorOf(
        none.s,
        launch('gather', target(none.s, 2, 0, 'flats'), none.ids.slice(0, 4), 'auto', {
          drop: true,
        }),
      ),
    ).toBe('colony.error.cinder_no_bay');
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 0 });
    expect(errorOf(s, launch('gather', hex, ids, 'auto', { drop: true }))).toBe(
      'colony.error.support_vigil',
    );
    // a Vigil that is no longer active (its Uplink captured) does not stop it
    s.vault.vigils[0]!.active = false;
    expect(errorOf(s, launch('gather', hex, ids, 'auto', { drop: true }))).toBeNull();
  });

  it('take 15 minutes, no walk, and spike the Signal by 3 on top of the mission', () => {
    expect(DROP_MINUTES).toBe(15);
    expect(SPIKES.cinder_drop).toBe(3);
    const { s, ids, hex } = bay();
    const sent = act(s, launch('gather', hex, ids, 'auto', { drop: true })).state;
    const m = mission(sent);
    expect(m.drop).toBe(true);
    expect(m.departAt).toBe(s.minute);
    expect(m.arriveAt).toBe(s.minute + 15);
    const d0 = sent.signal!.detection;
    const landed = stepOnline(sent, m.arriveAt);
    const spikes = landed.events
      .filter((e) => e.type === 'signal_spike')
      .map((e) => (e as { source: string }).source);
    expect(spikes).toContain('cinder_drop');
    expect(landed.state.signal!.detection).toBeGreaterThan(d0);
  });

  it('come home on the next shuttle from the nearest settlement', () => {
    const { s, ids, hex } = bay();
    const sent = act(s, launch('gather', hex, ids, 'auto', { drop: true })).state;
    const m = mission(sent);
    const worked = stepTo(sent, m.completeAt!).state;
    const back = mission(worked);
    expect(back.status).toBe('returning');
    // aboard only after a walk, a shuttle run and the ride up: later than a plain squad's trip home
    expect(back.returnAt! - worked.minute).toBeGreaterThan(30);
    const home = stepTo(worked, back.returnAt!).state;
    expect(home.missions).toHaveLength(0);
    for (const id of ids)
      expect(home.colonists.find((c) => c.id === id)!.soldier!.missionId).toBeNull();
  }, 60_000);

  it('are split-invariant, in one jump or minute by minute', () => {
    const { s, ids, hex } = bay();
    const sent = act(s, launch('gather', hex, ids, 'auto', { drop: true })).state;
    sent.aegis.lastSeen = sent.minute;
    const end = mission(sent).completeAt! + 3000;
    let stepped = structuredClone(sent);
    const events = [];
    for (let t = sent.minute + 1; t <= end; t++) {
      const r = simulate(stepped, t);
      stepped = r.state;
      events.push(...r.events);
    }
    const jump = simulate(structuredClone(sent), end);
    expect(stepped).toEqual(jump.state);
    expect(events).toEqual(jump.events);
    expect(jump.state.missions).toHaveLength(0);
  }, 60_000);
});

describe('the drop landing in battle', () => {
  it('lands the team mid-map with +1 AP and 1 less ammo, and no evac zone', () => {
    const { s, ids } = bay();
    const hex = target(s, 2, 0, 'canyon', 'stronghold');
    const plain = warColony();
    makeCinders(plain.s, plain.ids.slice(0, 4));
    const hex2 = target(plain.s, 2, 0, 'canyon', 'stronghold');
    const spec = (st: ColonyState, ids4: string[], at: string, drop: boolean) => {
      const sent = act(st, launch('assault', at, ids4, 'manual', drop ? { drop: true } : {})).state;
      const arrived = stepTo(sent, mission(sent).arriveAt).state;
      return missionBattleSpec(arrived, mission(arrived).id)!;
    };
    const walked = buildMissionBattle(spec(plain.s, plain.ids.slice(0, 4), hex2, false), {});
    const dropped = buildMissionBattle(spec(s, ids, hex, true), {});
    const soldiers = (b: typeof walked) =>
      b.units.filter((u) => u.team === 'player' && u.classId !== null);
    expect(dropped.pois?.some((p) => p.tag === 'extraction') ?? false).toBe(false);
    expect(walked.pois?.some((p) => p.tag === 'extraction')).toBe(true);
    for (const [a, b] of soldiers(walked).map((u, i) => [u, soldiers(dropped)[i]!] as const)) {
      expect(b.ap).toBe(a.ap + DROP_LANDING_AP);
      expect(b.ammo).toBe(Math.max(1, (a.ammo as number) - DROP_AMMO_PENALTY));
      expect(b.pos).not.toEqual(a.pos); // not on the shuttle's landing zone
    }
    const w = dropped.grid.width;
    const h = dropped.grid.height;
    for (const u of soldiers(dropped)) {
      expect(Math.abs(u.pos.x - w / 2)).toBeLessThan(w / 3);
      expect(Math.abs(u.pos.y - h / 2)).toBeLessThan(h / 3);
    }
    expect(hexAt(edenIndex(s.eden), hex)).toBeDefined();
  });
});

describe('a Cinder defense', () => {
  function warned() {
    const r = bay();
    const atk = strike(r.s, '1,0', { choice: 'none' });
    return { ...r, atk };
  }
  const drop = (_s: ColonyState, ids: string[], attackId: string): ColonyAction => ({
    type: 'dropToDefend',
    attackId,
    soldierIds: ids,
  });

  it("adds the team's full strength to the hex's garrison for that strike", () => {
    const { s, ids, atk } = warned();
    const before = atk.garrison ?? 0;
    const r = act(s, drop(s, ids, atk.id));
    const a = r.state.aegis.attacks.find((x) => x.id === atk.id)!;
    const added = r.events.find((e) => e.type === 'cinder_defense') as { strength: number };
    expect(added.strength).toBeGreaterThan(0);
    expect(a.garrison).toBe(before + added.strength);
    expect(a.dropIds).toEqual(ids);
    expect(a.soldierIds).toEqual(expect.arrayContaining(ids));
    expect(r.state.ground.drops).toHaveLength(1);
    expect(r.events.some((e) => e.type === 'signal_spike' && e.source === 'cinder_drop')).toBe(
      true,
    );
    for (const id of ids)
      expect(r.state.colonists.find((c) => c.id === id)!.soldier!.missionId).toBe(atk.id);
    // the strike is fought with it, and the team is free again when it is over
    const over = stepOnline(r.state, atk.landAt + 600).state;
    expect(over.aegis.attacks.some((x) => x.id === atk.id)).toBe(false);
    for (const id of ids)
      expect(over.colonists.find((c) => c.id === id)!.soldier!.missionId).toBeNull();
  }, 60_000);

  it('is refused with no warning, for a non-Cinder, twice, or under an active Vigil', () => {
    const { s, ids, atk, spare } = warned();
    expect(errorOf(s, drop(s, ids, 'a999'))).toBe('colony.error.cinder_not_drop');
    expect(errorOf(s, drop(s, [spare], atk.id))).toBe('colony.error.cinder_not_cinder');
    const a = s.aegis.attacks.find((x) => x.id === atk.id)!;
    a.status = 'awaiting_battle';
    expect(errorOf(s, drop(s, ids, atk.id))).toBe('colony.error.cinder_not_drop');
    a.status = 'warning';
    const once = act(s, drop(s, ids.slice(0, 2), atk.id)).state;
    expect(errorOf(once, drop(once, ids.slice(2, 4), atk.id))).toBe('colony.error.cinder_not_drop');
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 0 });
    expect(errorOf(s, drop(s, ids, atk.id))).toBe('colony.error.support_vigil');
  });
});

describe('Cinders everywhere', () => {
  it('cindersOf lists the made ones', () => {
    const { s, ids } = bay();
    expect(cindersOf(s)).toEqual(expect.arrayContaining(ids));
    crew(s, put(s, 'hangar', 1));
  });
});
