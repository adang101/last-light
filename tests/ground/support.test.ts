import { describe, expect, it } from 'vitest';
import {
  CHARGE_CAP,
  CHARGE_REFILL_MINUTES,
  HANGAR_CAPACITY,
  SUPPORT_REPAIR_MINUTES,
} from '../../src/data/ground/balance';
import { START_REGION } from '../../src/data/eden/regions';
import { SPIKES } from '../../src/data/signal/balance';
import { applyAction } from '../../src/shared/colony/actions';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { chargeCap, supportHeld } from '../../src/shared/ground/rules';
import { oddsFor } from '../../src/shared/missions/plan';
import { resolveMission } from '../../src/shared/missions/resolve';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { isWalkable } from '../../src/shared/battle';
import { refreshKnowledge } from '../../src/shared/battle/engine';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { launch, mission, stepTo, target } from '../missions/helpers';
import { nextRolls } from './forcing';
import { crew, makeCinders, put, stepOnline, warColony } from './helpers';

const act = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, s.minute);
  if (!r.ok) throw new Error(r.error);
  return r;
};
const errorOf = (s: ColonyState, a: ColonyAction): string | null => {
  const r = applyAction(structuredClone(s), a, s.minute);
  return r.ok ? null : (r.error ?? null);
};
const call = (s: ColonyState, option: 'orbital' | 'reinforce' | 'medevac', soldierIds?: string[]) =>
  ({
    type: 'callSupport',
    missionId: s.missions[0]!.id,
    option,
    ...(soldierIds ? { soldierIds } : {}),
  }) as ColonyAction;

/** A war colony with a strong squad out on an Auto Gather (no event, no storm), the Weapons Deck crewed with Charge. */
function sortie(options: { deck?: boolean; charge?: number; storm?: boolean } = {}) {
  const { s, ids } = warColony();
  if (options.deck !== false) crew(s, put(s, 'weapons_deck', 1));
  s.ground.charge = options.charge ?? 2;
  const hex = target(s, 2, 0, 'flats');
  nextRolls(s, 'gather', hex, options.storm ? { only: ['storm'] } : { none: 'storm' });
  const sent = act(s, launch('gather', hex, ids.slice(0, 4), 'auto')).state;
  return { s: sent, ids, hex };
}

describe('the Weapons Deck', () => {
  it('holds 3 / 4 / 5 Charge by tier, none without a working Deck', () => {
    expect(CHARGE_CAP).toEqual([3, 4, 5]);
    const { s } = warColony();
    expect(chargeCap(s)).toBe(0);
    for (const tier of [1, 2, 3] as const) {
      const t = warColony().s;
      put(t, 'weapons_deck', tier);
      expect(chargeCap(t)).toBe(CHARGE_CAP[tier - 1]);
    }
  });

  it('refills 1 every 6 hours while staffed, and not while nobody is at the post', () => {
    expect(CHARGE_REFILL_MINUTES).toBe(360);
    const { s } = warColony();
    const deck = put(s, 'weapons_deck', 1);
    const idle = stepOnline(structuredClone(s), s.minute + 720).state;
    expect(idle.ground.charge).toBe(0);
    crew(s, deck);
    const six = stepOnline(structuredClone(s), s.minute + 359).state;
    expect(six.ground.charge).toBe(0);
    const one = stepOnline(six, s.minute + 360).state;
    expect(one.ground.charge).toBe(1);
    const lots = stepOnline(one, s.minute + 360 * 9).state;
    expect(lots.ground.charge).toBe(3); // full at tier 1
    expect(lots.ground.chargeProgress).toBe(0);
  }, 60_000);

  it('a wrecked Deck gives no strike and no Charge', () => {
    const { s } = warColony();
    const deck = put(s, 'weapons_deck', 1);
    crew(s, deck);
    deck.integrity = 0;
    expect(chargeCap(s)).toBe(0);
  });
});

describe('orbital strike', () => {
  it('spends one Charge, adds 10 points to the odds and a Detection spike of 4', () => {
    const { s } = sortie();
    const before = oddsFor(s, mission(s), 'none', s.minute).chance;
    const d0 = s.signal!.detection;
    const r = act(s, call(s, 'orbital'));
    expect(r.state.ground.charge).toBe(1);
    expect(mission(r.state).support).toMatchObject({ orbital: true });
    const after = oddsFor(r.state, mission(r.state), 'none', r.state.minute).chance;
    expect(after).toBe(Math.min(95, before + 10));
    expect(SPIKES.orbital_strike).toBe(4);
    expect(r.state.signal!.detection).toBe(d0 + 4);
    expect(r.events.some((e) => e.type === 'signal_spike' && e.source === 'orbital_strike')).toBe(
      true,
    );
  });

  it('is refused with no Charge, no Deck, in a storm, twice, or on a hand-played mission', () => {
    expect(errorOf(sortie({ charge: 0 }).s, call(sortie().s, 'orbital'))).toBe(
      'colony.error.support_no_charge',
    );
    const none = sortie({ deck: false });
    expect(errorOf(none.s, call(none.s, 'orbital'))).toBe('colony.error.support_no_charge');
    const storm = sortie({ storm: true });
    expect(errorOf(storm.s, call(storm.s, 'orbital'))).toBe('colony.error.support_storm');
    const { s } = sortie();
    const once = act(s, call(s, 'orbital')).state;
    expect(errorOf(once, call(once, 'orbital'))).toBe('colony.error.support_done');
    const hand = warColony();
    crew(hand.s, put(hand.s, 'weapons_deck', 1));
    hand.s.ground.charge = 2;
    const sent = act(
      hand.s,
      launch('gather', target(hand.s, 2, 0, 'flats'), hand.ids.slice(0, 4), 'manual'),
    ).state;
    expect(errorOf(sent, call(sent, 'orbital'))).toBe('colony.error.support_late');
  });

  it('is not an Act I option', () => {
    const { s } = sortie();
    s.aegis.act = 1;
    expect(errorOf(s, call(s, 'orbital'))).toBe('colony.error.support_unknown');
  });
});

describe('Cinder reinforcements', () => {
  function withBay() {
    const r = sortie();
    put(r.s, 'drop_bay', 1);
    makeCinders(r.s, r.ids.slice(4, 5));
    return r;
  }

  it('add 10 points and a spike of 3, commit the Cinders, and bring them home with the squad', () => {
    const { s, ids } = withBay();
    const before = oddsFor(s, mission(s), 'none', s.minute).chance;
    const d0 = s.signal!.detection;
    const r = act(s, call(s, 'reinforce', ids.slice(4, 5)));
    expect(oddsFor(r.state, mission(r.state), 'none', r.state.minute).chance).toBe(
      Math.min(95, before + 10),
    );
    expect(r.state.signal!.detection).toBe(d0 + 3);
    expect(r.state.ground.drops).toHaveLength(1);
    for (const id of ids.slice(4, 5)) {
      expect(r.state.colonists.find((c) => c.id === id)!.soldier!.missionId).toBe(
        mission(r.state).id,
      );
    }
    const m = mission(r.state);
    const home = stepTo(r.state, m.completeAt! + 4000).state;
    expect(home.missions).toHaveLength(0);
    for (const id of ids.slice(4, 5)) {
      expect(home.colonists.find((c) => c.id === id)!.soldier!.missionId).toBeNull();
    }
  }, 60_000);

  it('are refused for a soldier who is no Cinder, under an active Vigil, or with no Drop Bay', () => {
    const { s, ids } = withBay();
    expect(errorOf(s, call(s, 'reinforce', [ids[0]!]))).toBe('colony.error.cinder_not_cinder');
    const noBay = sortie();
    makeCinders(noBay.s, noBay.ids.slice(4, 5));
    expect(errorOf(noBay.s, call(noBay.s, 'reinforce', noBay.ids.slice(4, 5)))).toBe(
      'colony.error.cinder_no_bay',
    );
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 0 });
    expect(errorOf(s, call(s, 'reinforce', ids.slice(4, 5)))).toBe('colony.error.support_vigil');
    expect(errorOf(s, call(s, 'reinforce', []))).toBe('colony.error.support_no_cinders');
  });
});

describe('Medevac and Extraction', () => {
  it('a Medevac heals the wounded in half the time', () => {
    const run = (medevac: boolean) => {
      const { s } = sortie();
      if (medevac) act(s, call(s, 'medevac'));
      const sent = medevac ? act(s, call(s, 'medevac')).state : s;
      const m = mission(sent);
      const at = stepTo(sent, m.completeAt! - 1).state;
      const mm = mission(at);
      resolveMission(
        at,
        mm,
        {
          outcome: 'failure',
          roll: 90,
          chance: 40,
          auto: true,
          injured: [mm.soldierIds[0]!],
          dead: [],
        },
        at.minute,
        [],
      );
      const home = stepTo(at, mm.returnAt!).state;
      return (
        home.colonists.find((c) => c.id === mm.soldierIds[0])!.soldier!.woundedUntil - home.minute
      );
    };
    const plain = run(false);
    const med = run(true);
    expect(plain).toBeGreaterThan(0);
    expect(med).toBeLessThan(plain);
    expect(med).toBeGreaterThanOrEqual(Math.floor(plain / 2) - 1);
  }, 60_000);

  it('a Medevac is once only; Extraction pulls the squad out unharmed and empty-handed', () => {
    const { s } = sortie();
    const once = act(s, call(s, 'medevac')).state;
    expect(errorOf(once, call(once, 'medevac'))).toBe('colony.error.support_done');
    const worked = stepTo(s, mission(s).arriveAt + 5).state;
    const out = act(worked, { type: 'extractSquad', missionId: mission(worked).id });
    const m = mission(out.state);
    expect(m.status).toBe('returning');
    expect(m.result).toMatchObject({ outcome: 'failure', injured: [], dead: [], loot: {} });
    expect(m.support?.extracted).toBe(true);
    const home = stepTo(out.state, m.returnAt!).state;
    expect(home.missions).toHaveLength(0);
    // and a squad already on its way home cannot be extracted again
    expect(errorOf(out.state, { type: 'extractSquad', missionId: m.id })).toBe(
      'colony.error.extract_late',
    );
  }, 60_000);
});

describe('support units and the Hangar', () => {
  function hangared(unit = 'recon_drone') {
    const { s, ids } = warColony();
    put(s, 'hangar', 1);
    s.military.armory[`${unit}@1`] = 1;
    const hex = target(s, 2, 0, 'flats');
    return { s, ids, hex };
  }
  const supportOf = (unit: string) =>
    ({ recon_drone: 'drone', turret_kit: 'turret_kit', mule: 'mule', bulldog: 'bulldog' })[unit]!;

  it('holds 2 / 4 / 6 by tier and refuses a craft when it is full or there is none', () => {
    expect(HANGAR_CAPACITY).toEqual([2, 4, 6]);
    const { s } = hangared();
    s.resources.alloys = 5000;
    s.rooms.push(...[]);
    crew(s, put(s, 'fabricator', 1));
    expect(supportHeld(s)).toBe(1);
    const craft = (item: string) => errorOf(s, { type: 'craft', item, mark: 1 });
    expect(craft('turret_kit')).toBeNull();
    s.military.armory['mule@1'] = 1; // two held: the tier 1 Hangar is full
    expect(craft('turret_kit')).toBe('colony.error.hangar_full');
    const bare = warColony().s;
    bare.resources.alloys = 5000;
    crew(bare, put(bare, 'fabricator', 1));
    expect(errorOf(bare, { type: 'craft', item: 'turret_kit', mark: 1 })).toBe(
      'colony.error.hangar_none',
    );
  });

  it('a unit goes with the squad, adds its strength to S, and comes home to the armory', () => {
    for (const [unit, strength] of [
      ['recon_drone', 10],
      ['turret_kit', 10],
      ['mule', 20],
      ['bulldog', 30],
    ] as const) {
      const { s, ids, hex } = hangared(unit);
      const plain = oddsFor(
        s,
        { kind: 'gather', hex, soldierIds: ids.slice(0, 4), supportId: null, doctrine: 'standard' },
        'none',
        s.minute,
      );
      const r = act(
        s,
        launch('gather', hex, ids.slice(0, 4), 'auto', { supportId: supportOf(unit) }),
      );
      expect(r.state.military.armory[`${unit}@1`] ?? 0).toBe(0); // it is out with the squad
      const m = mission(r.state);
      expect(oddsFor(r.state, m, 'none', r.state.minute).strength - plain.strength).toBe(strength);
      const home = stepTo(r.state, m.completeAt! + 4000).state;
      expect(home.missions).toHaveLength(0);
      const back = (home.military.armory[`${unit}@1`] ?? 0) + home.ground.repair.length;
      expect(back).toBe(1);
    }
  }, 60_000);

  it('is refused with no Hangar, no such unit, none in stock', () => {
    const { s, ids, hex } = hangared();
    const go = (supportId: string) =>
      errorOf(s, launch('gather', hex, ids.slice(0, 4), 'auto', { supportId }));
    expect(go('mule')).toBe('colony.error.support_unavailable');
    expect(go('tank')).toBe('colony.error.mission_no_support');
    expect(go('ironclad')).toBe('colony.error.mission_no_support');
    const bare = warColony();
    bare.s.military.armory['recon_drone@1'] = 1;
    expect(
      errorOf(
        bare.s,
        launch('gather', target(bare.s, 2, 0, 'flats'), bare.ids.slice(0, 4), 'auto', {
          supportId: 'drone',
        }),
      ),
    ).toBe('colony.error.mission_no_support');
  });

  it('a failed mission damages it: 90 minutes in the Hangar before it is back in the armory', () => {
    expect(SUPPORT_REPAIR_MINUTES).toBe(90);
    const { s, ids, hex } = hangared('mule');
    const sent = act(
      s,
      launch('gather', hex, ids.slice(0, 4), 'auto', { supportId: 'mule' }),
    ).state;
    const m = mission(sent);
    const at = stepTo(sent, m.completeAt! - 1).state;
    resolveMission(
      at,
      mission(at),
      { outcome: 'failure', roll: 99, chance: 40, auto: true, injured: [], dead: [] },
      at.minute,
      [],
    );
    const ret = mission(at).returnAt!;
    const home = stepTo(at, ret).state;
    expect(home.ground.repair).toEqual([{ item: 'mule', readyAt: ret + 90 }]);
    expect(home.military.armory['mule@1'] ?? 0).toBe(0);
    const fixed = stepTo(home, ret + 90).state;
    expect(fixed.ground.repair).toEqual([]);
    expect(fixed.military.armory['mule@1']).toBe(1);
  }, 60_000);

  it('the Mule makes the walk a fifth shorter', () => {
    const plain = hangared('mule');
    const a = act(plain.s, launch('gather', plain.hex, plain.ids.slice(0, 4), 'auto')).state;
    const withMule = hangared('mule');
    const b = act(
      withMule.s,
      launch('gather', withMule.hex, withMule.ids.slice(0, 4), 'auto', { supportId: 'mule' }),
    ).state;
    const walk = (st: ColonyState) => mission(st).arriveAt - mission(st).departAt - 30; // less the dropship leg
    expect(walk(b)).toBeLessThan(walk(a));
  });
});

describe('support units in battle', () => {
  function spec(unit: string | null) {
    const { s, ids } = warColony();
    put(s, 'hangar', 1);
    if (unit) s.military.armory[`${unit === 'drone' ? 'recon_drone' : unit}@1`] = 1;
    const hex = target(s, 2, 0, 'canyon', 'stronghold');
    const sent = act(
      s,
      launch('assault', hex, ids.slice(0, 4), 'manual', unit ? { supportId: unit } : {}),
    ).state;
    const at = stepTo(sent, mission(sent).arriveAt).state;
    return missionBattleSpec(at, mission(at).id)!;
  }
  const names = {};

  it('a turret kit sets two turrets down beside the squad', () => {
    const base = buildMissionBattle(spec(null), names);
    const kit = buildMissionBattle(spec('turret_kit'), names);
    const turrets = (st: typeof kit) =>
      st.units.filter((u) => u.defId === 'turret' && u.team === 'player');
    expect(turrets(kit).length - turrets(base).length).toBe(2);
  });

  it('a Mule and a Bulldog are guns that hold the line', () => {
    const mule = buildMissionBattle(spec('mule'), names);
    const v = mule.units.find((u) => u.id === 'v1')!;
    expect([v.maxHp, v.armor]).toEqual([20, 1]);
    const dog = buildMissionBattle(spec('bulldog'), names).units.find((u) => u.id === 'v1')!;
    expect([dog.maxHp, dog.armor]).toEqual([35, 3]);
  });

  it('a recon drone shows a pod within 12 tiles that nobody can see', () => {
    const bare = spec(null);
    const flown = spec('drone');
    expect(buildMissionBattle(flown, names).recon).toBe(12);
    // Walk one soldier to a tile 6 to 12 from a pod with no sight of any of it: only the drone reveals the pod.
    const revealedFrom = (which: typeof bare, pos: { x: number; y: number }) => {
      const st = buildMissionBattle(which, names);
      st.units.find((u) => u.id === which.squad[0]!.id)!.pos = { ...pos };
      refreshKnowledge(st);
      return st.pods.filter((p) => p.revealed).length;
    };
    const start = buildMissionBattle(bare, names);
    let found = false;
    for (const enemy of start.units.filter((u) => u.team === 'enemy')) {
      for (let dy = -12; dy <= 12 && !found; dy += 2) {
        for (let dx = -12; dx <= 12 && !found; dx += 2) {
          const pos = { x: enemy.pos.x + dx, y: enemy.pos.y + dy };
          const d = dx * dx + dy * dy;
          if (d < 36 || d > 144 || !start.grid.tiles[pos.y]?.[pos.x]) continue;
          if (!isWalkable(start.grid, pos)) continue;
          found = revealedFrom(flown, pos) > revealedFrom(bare, pos);
        }
      }
      if (found) break;
    }
    expect(found).toBe(true);
  }, 60_000);
});
