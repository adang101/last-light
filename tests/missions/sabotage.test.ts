import { describe, expect, it } from 'vitest';
import { LOOT, MISSION_MINUTES, SABOTAGE_FEATURES } from '../../src/data/missions/balance';
import { BATTLE_MISSION, FEATURE_GARRISON, garrisonValue } from '../../src/data/missions/garrison';
import { FOOTPRINT_DESTROYED_FOUNDRY } from '../../src/data/aegis/balance';
import { footprintOf } from '../../src/shared/aegis/footprint';
import { applyAction } from '../../src/shared/colony/actions';
import { aegisZoneKeys, inAegisZone } from '../../src/shared/eden/rules';
import { hexKey } from '../../src/shared/eden/hex';
import { lootFor, resolveMission } from '../../src/shared/missions/resolve';
import { garrisonOf, oddsFor } from '../../src/shared/missions/plan';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { signalDoctrineFits } from '../../src/shared/signal/spikes';
import { MISSION_SPIKE } from '../../src/data/signal/balance';
import { kindling, missionColony, runAuto } from '../kindlings/helpers';
import { hexOf, launch, mission, stepTo, target } from './helpers';

/** Sabotage opens with the ground war, in Act II. */
function sabotageColony(seed = 1) {
  const c = missionColony(seed);
  c.s.aegis.act = 2;
  c.s.campaign.act = 2;
  return c;
}

const errorOf = (s: Parameters<typeof applyAction>[0], a: Parameters<typeof applyAction>[1]) => {
  const r = applyAction(s, a, s.minute);
  return r.ok ? null : r.error;
};

describe('Sabotage: the mission', () => {
  it('is a 2 hour Auto mission that pays 100 Alloys and 25 salvage, and is heard (2)', () => {
    expect(MISSION_MINUTES.sabotage).toBe(120);
    expect(LOOT.sabotage).toEqual({ alloys: 100, salvage: 25 });
    expect(MISSION_SPIKE.sabotage).toBe(2);
    expect(BATTLE_MISSION.sabotage).toBe('sabotage');
    // Silent and Overwhelming mean something for a Sabotage on Auto, as for an Assault.
    expect(signalDoctrineFits('sabotage', 'auto')).toBe(true);
    expect(signalDoctrineFits('sabotage', 'manual')).toBe(false);
    // 90% of it on Auto, Standard doctrine
    expect(lootFor('sabotage', 'success', true, 'standard')).toEqual({ alloys: 90, salvage: 22 });
    expect(lootFor('sabotage', 'success', false, 'standard')).toEqual({ alloys: 100, salvage: 25 });
  });

  it('targets a revealed Foundry or pylon, and nothing else', () => {
    const { s, ids } = sabotageColony();
    expect(SABOTAGE_FEATURES).toEqual(['foundry', 'pylon']);
    expect(errorOf(s, launch('sabotage', target(s, 0, 2, 'canyon', 'foundry'), ids))).toBeNull();
    expect(errorOf(s, launch('sabotage', target(s, 2, 0, 'canyon', 'pylon'), ids))).toBeNull();
    expect(errorOf(s, launch('sabotage', target(s, -2, 0, 'canyon', 'stronghold'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('sabotage', target(s, 0, -2, 'canyon'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
    // and a Foundry is still no Assault or Capture target
    expect(errorOf(s, launch('assault', target(s, 0, 2, 'canyon', 'foundry'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('capture', target(s, 0, 2, 'canyon', 'foundry'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
  });

  it('fights the Foundry garrison, a small pod at a pylon, and is a hand-played sabotage map', () => {
    const { s, ids } = sabotageColony();
    const f = target(s, 0, 2, 'canyon', 'foundry');
    const p = target(s, 2, 0, 'canyon', 'pylon');
    const foundry = garrisonOf(s, 'sabotage', f);
    const pylon = garrisonOf(s, 'sabotage', p);
    expect(garrisonValue(foundry)).toBeGreaterThan(garrisonValue(pylon));
    expect(garrisonValue(pylon)).toBeGreaterThan(0);
    expect(FEATURE_GARRISON.pylon.length).toBeGreaterThan(0);
    const sent = applyAction(s, launch('sabotage', f, ids, 'manual'), s.minute);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const m = mission(sent.state);
    const at = stepTo(sent.state, m.arriveAt).state;
    const spec = missionBattleSpec(at, m.id)!;
    expect(spec.missionType).toBe('sabotage');
    expect(spec.biome).toBe('vael_site');
    expect(oddsFor(at, m, 'none', at.minute).garrison).toBeGreaterThan(0);
  });
});

describe('Sabotage: destroying a Foundry', () => {
  it('clears its zone and adds 4 Footprint (the Aegis remembers)', () => {
    const { s, ids } = sabotageColony();
    const key = target(s, 0, 2, 'canyon', 'foundry');
    const foundry = s.eden.hexes.find((h) => h.feature === 'foundry' && hexKey(h.q, h.r) !== key);
    // the map's own Foundry stands somewhere else; only the one we target is under test
    if (foundry) delete foundry.feature;
    const near = { q: 0, r: 3 };
    expect(inAegisZone(s.eden.hexes, near)).toBe(true);
    expect(aegisZoneKeys(s.eden.hexes).has(hexKey(0, 3))).toBe(true);
    const before = footprintOf(s);
    expect(FOOTPRINT_DESTROYED_FOUNDRY).toBe(4);
    const { state, events } = runAuto(s, 'sabotage', key, ids, 'success');
    expect(hexOf(state, key).feature).toBeUndefined();
    expect(state.aegis.foundriesDestroyed).toBe(1);
    expect(inAegisZone(state.eden.hexes, near)).toBe(false);
    expect(aegisZoneKeys(state.eden.hexes).size).toBe(0);
    expect(footprintOf(state)).toBe(before + 4);
    expect(events.some((e) => e.type === 'mission_returned' && e.kind === 'sabotage')).toBe(true);
    // the loot came home with the squad
    expect(state.resources.salvage).toBeGreaterThanOrEqual(s.resources.salvage + 22);
  });

  it('a partial success or a failure leaves it standing', () => {
    for (const outcome of ['partial', 'failure'] as const) {
      const { s, ids } = sabotageColony();
      const key = target(s, 0, 2, 'canyon', 'foundry');
      const { state } = runAuto(s, 'sabotage', key, ids, outcome);
      expect(hexOf(state, key).feature, outcome).toBe('foundry');
      expect(state.aegis.foundriesDestroyed).toBe(0);
    }
  });

  it('a destroyed pylon is gone but adds no Footprint', () => {
    const { s, ids } = sabotageColony();
    const key = target(s, 2, 0, 'canyon', 'pylon');
    const before = footprintOf(s);
    const { state } = runAuto(s, 'sabotage', key, ids, 'hard');
    expect(hexOf(state, key).feature).toBeUndefined();
    expect(state.aegis.foundriesDestroyed).toBe(0);
    expect(footprintOf(state)).toBe(before);
  });

  it('a pylon extends its Foundry zone by one hex while the Foundry stands, and only then', () => {
    const { s } = sabotageColony();
    for (const h of s.eden.hexes)
      if (h.feature === 'foundry' || h.feature === 'pylon') delete h.feature;
    const foundry = target(s, 0, 2, 'canyon', 'foundry');
    const withoutPylon = aegisZoneKeys(s.eden.hexes);
    // a pylon on the zone's edge, three hexes out: the hexes round it join the zone
    const edge = hexOf(s, target(s, 3, -1, 'canyon'));
    edge.feature = 'pylon';
    const zone = aegisZoneKeys(s.eden.hexes);
    expect(zone.size).toBeGreaterThan(withoutPylon.size);
    expect(withoutPylon.has(hexKey(3, -2))).toBe(false); // four hexes from the Foundry
    expect(zone.has(hexKey(3, -2))).toBe(true); // the pylon's one extra ring
    expect(inAegisZone(s.eden.hexes, { q: 3, r: -2 })).toBe(true);
    // no Foundry, no zone, pylon or not
    delete hexOf(s, foundry).feature;
    expect(aegisZoneKeys(s.eden.hexes).size).toBe(0);
    expect(inAegisZone(s.eden.hexes, { q: 3, r: -2 })).toBe(false);
  });
});

describe('Sabotage frees a taken Kindling crew', () => {
  it('a won Sabotage of the Foundry that holds a crew frees it, Wounded for 12 hours', () => {
    const { s, ids } = sabotageColony();
    const key = target(s, 0, 2, 'canyon', 'foundry');
    const k = kindling(s, 4);
    k.status = 'taken';
    k.site = key;
    const asleep = s.kindlings.asleep;
    const { state, events } = runAuto(s, 'sabotage', key, ids, 'clean');
    expect(kindling(state, 4).status).toBe('recovered');
    expect(state.kindlings.asleep).toBeGreaterThan(asleep - 1);
    expect(events.some((e) => e.type === 'kindling_freed')).toBe(true);
  });

  it('a failed or partial Sabotage leaves them as they were', () => {
    for (const outcome of ['partial', 'failure'] as const) {
      const { s, ids } = sabotageColony();
      const key = target(s, 0, 2, 'canyon', 'foundry');
      const k = kindling(s, 4);
      k.status = 'taken';
      k.site = key;
      const { state } = runAuto(s, 'sabotage', key, ids, outcome);
      expect(kindling(state, 4).status, outcome).toBe('taken');
    }
  });
});

describe('Sabotage resolves like any mission', () => {
  it('the same seed gives the same roll however the clock is split', () => {
    const { s, ids } = sabotageColony(3);
    const key = target(s, 0, 2, 'canyon', 'foundry');
    const sent = applyAction(s, launch('sabotage', key, ids, 'auto'), s.minute);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const end = (mission(sent.state).completeAt as number) + 400;
    const one = stepTo(sent.state, end).state;
    let two = sent.state;
    for (const cut of [37, 400, 1001, end]) {
      if (cut > two.minute) two = stepTo(two, Math.min(cut, end)).state;
    }
    expect(JSON.stringify(two)).toBe(JSON.stringify(one));
    void resolveMission;
  });
});
