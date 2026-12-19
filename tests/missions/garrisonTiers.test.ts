/** M4b: garrisons follow the escalation table at every Alert tier and on every map feature. */
import { describe, expect, it } from 'vitest';
import { ATTACK_FORCE } from '../../src/data/aegis/balance';
import { FEATURE_GARRISON, garrisonPods } from '../../src/data/missions/garrison';
import type { FeatureId, MissionKind } from '../../src/shared/colony/types';
import { applyAlertTier } from '../../src/game/battle/missionBattle';
import { createBattle } from '../../src/shared/battle';
import { resolveMission } from '../../src/shared/missions/resolve';
import { applyAction } from '../../src/shared/colony';
import { rangeCapacity } from '../../src/shared/soldiers/actions';
import { rec, soldierColony, must } from '../soldiers/helpers';

const FEATURES = Object.keys(FEATURE_GARRISON) as FeatureId[];
const KINDS: MissionKind[] = ['scout', 'gather', 'capture', 'assault'];
const TIERS = [1, 2, 3, 4, 5];

const unitsOf = (pods: readonly (readonly string[])[]) => pods.flat();
const count = (pods: readonly (readonly string[])[], id: string) =>
  unitsOf(pods).filter((u) => u === id).length;

describe('garrisons by Alert tier', () => {
  it('never field a unit before its tier', () => {
    for (const f of FEATURES)
      for (const tier of TIERS) {
        const pods = garrisonPods('assault', f, 2, tier);
        const u = unitsOf(pods);
        const tag = `${f} tier ${tier}`;
        expect(u.includes('skiff'), tag).toBe(false);
        if (tier < 2) expect(u.includes('sentry'), tag).toBe(false);
        if (tier < 3) expect(u.includes('colossus') || u.includes('stalker'), tag).toBe(false);
        if (tier < 4) expect(u.includes('walker') || u.includes('hierarch'), tag).toBe(false);
      }
  });

  it('Act I (tiers 1 and 2) fields only Motes, Pickets, Sentinels and Lancers', () => {
    for (const f of FEATURES)
      for (const kind of KINDS)
        for (const tier of [1, 2])
          for (const id of unitsOf(garrisonPods(kind, f, 2, tier)))
            expect(['mote', 'skitter', 'warden', 'sentry'], `${f} ${kind} ${tier}`).toContain(id);
  });

  it('tier 2: at most one Lancer a pod and never in the first', () => {
    for (const f of FEATURES) {
      const pods = garrisonPods('assault', f, 2, 2);
      expect(pods[0]!.includes('sentry')).toBe(false);
      for (const p of pods) expect(p.filter((u) => u === 'sentry').length).toBeLessThanOrEqual(1);
    }
  });

  it('tier 3: Bulwarks come in pairs and every stronghold has exactly one Stalker', () => {
    for (const f of FEATURES) {
      const pods = garrisonPods('assault', f, 2, 3);
      expect(count(pods, 'colossus') % 2, f).toBe(0);
      for (const p of pods) expect(p.filter((u) => u === 'colossus').length % 2).toBe(0);
    }
    expect(count(garrisonPods('assault', 'stronghold', 2, 3), 'stalker')).toBe(1);
    expect(count(garrisonPods('assault', 'relay', 2, 3), 'stalker')).toBe(0);
  });

  it('tier 4: a Castellan commands every stronghold, and only strongholds', () => {
    expect(count(garrisonPods('assault', 'stronghold', 2, 4), 'hierarch')).toBe(1);
    expect(count(garrisonPods('assault', 'stronghold', 2, 3), 'hierarch')).toBe(0);
    for (const f of FEATURES.filter((x) => x !== 'stronghold'))
      expect(count(garrisonPods('assault', f, 2, 5), 'hierarch'), f).toBe(0);
  });

  it('counterattack Bulwarks are pairs at every tier', () => {
    for (const force of ATTACK_FORCE)
      for (const pod of force) expect(pod.filter((u) => u === 'colossus').length % 2).toBe(0);
  });
});

describe('the tier rows in battle', () => {
  const state = () => {
    const s = createBattle({
      seed: 1,
      map: {
        id: 't',
        width: 6,
        height: 6,
        rows: Array.from({ length: 6 }, () => '......'),
        soldierSpawns: [{ x: 0, y: 0 }],
        pods: [
          {
            id: 'p1',
            units: [
              { defId: 'warden', pos: { x: 4, y: 4 } },
              { defId: 'sentry', pos: { x: 5, y: 4 } },
            ],
          },
        ],
      } as never,
      squad: [],
    });
    return s;
  };
  const enemy = (s: ReturnType<typeof state>, id: string) => s.units.find((u) => u.defId === id)!;

  it('Sentinels +2 shield from tier 2, Lancers cloaked from tier 3, +20% HP at tier 5', () => {
    const base = state();
    const w0 = enemy(base, 'warden').maxShield;
    const hp0 = enemy(base, 'warden').maxHp;
    for (const tier of TIERS) {
      const s = state();
      applyAlertTier(s, tier);
      expect(enemy(s, 'warden').maxShield, `shield ${tier}`).toBe(w0 + (tier >= 2 ? 2 : 0));
      expect(!!enemy(s, 'sentry').cloaked, `cloak ${tier}`).toBe(tier >= 3);
      expect(enemy(s, 'warden').maxHp, `hp ${tier}`).toBe(tier >= 5 ? Math.ceil(hp0 * 1.2) : hp0);
    }
  });
});

describe('gear and a death (M4b review)', () => {
  const dieOn = (outcome: 'success' | 'failure') => {
    const sc = soldierColony([['fabricator', 1]]);
    let s = sc.s;
    const ids = sc.ids;
    s.military.armory['br9@1'] = 1;
    s = must(s, { type: 'equip', colonistId: ids[0]!, slot: 'weapon', item: 'br9', mark: 1 });
    expect(s.military.armory['br9@1']).toBeUndefined();
    const m = {
      id: 'm1',
      kind: 'gather',
      hex: '0,1',
      soldierIds: [ids[0], ids[1]],
      doctrine: 'standard',
      travelBack: 10,
      status: 'in_battle',
    } as never;
    s.missions.push(m);
    rec(s, ids[0]!).missionId = 'm1';
    rec(s, ids[1]!).missionId = 'm1';
    resolveMission(
      s,
      m,
      { outcome, roll: null, chance: null, auto: false, injured: [], dead: [ids[0]!], kills: {} },
      s.minute,
      [],
    );
    return s;
  };
  it('is lost only when the mission failed', () => {
    expect(dieOn('failure').military.armory['br9@1']).toBeUndefined();
    expect(dieOn('success').military.armory['br9@1']).toBe(1);
  });

  it('a pick and a respec are refused on a mission or with nothing picked', () => {
    const { s, ids } = soldierColony();
    const id = ids[0]!;
    rec(s, id).rank = 'private';
    const pick = {
      type: 'pickAbility',
      colonistId: id,
      slot: 'private',
      id: 'run_and_gun',
    } as const;
    rec(s, id).missionId = 'x';
    expect(applyAction(s, pick, s.minute).ok).toBe(false);
    rec(s, id).missionId = null;
    expect(applyAction(s, { type: 'respec', colonistId: id }, s.minute).ok).toBe(false);
    expect(applyAction(s, pick, s.minute).ok).toBe(true);
  });

  it('a trainee away on a mission frees its Training Range seat', () => {
    const { s, ids } = soldierColony([['training_range', 1]]);
    const seats = rangeCapacity(s);
    for (let i = 0; i < seats; i++) {
      must(s, { type: 'trainSoldier', colonistId: ids[i]!, training: true });
      rec(s, ids[i]!).training = true;
    }
    const extra = ids[seats]!;
    expect(
      applyAction(s, { type: 'trainSoldier', colonistId: extra, training: true }, s.minute).ok,
    ).toBe(false);
    rec(s, ids[0]!).missionId = 'x';
    expect(
      applyAction(s, { type: 'trainSoldier', colonistId: extra, training: true }, s.minute).ok,
    ).toBe(true);
  });
});
