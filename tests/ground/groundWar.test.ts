import { describe, expect, it } from 'vitest';
import { groundKinds, missionTheme, podStage } from '../../src/game/battle/groundWar';
import { unitPixelKind } from '../../src/game/battle/battleFxModel';
import { getBattleMap } from '../../src/game/battle/battleMap';

describe('ground war battle art', () => {
  const map = getBattleMap();
  it('adds drop armour and the support unit to what a battle loads', () => {
    expect(groundKinds(['rifleman'], {})).toEqual([]);
    const drop = groundKinds(['rifleman'], { drop: true, supportId: 'mule' });
    expect(drop).toContain('cinder_rifleman');
    expect(drop).toContain('mule');
    expect(groundKinds(['rifleman'], { supportId: 'turret_kit' })).toContain('kit_turret');
  });

  it('draws a dropped soldier as a Cinder', () => {
    const u = { defId: 'rifleman', team: 'player' as const };
    expect(
      unitPixelKind({ ...u, cloaked: false, enraged: false, legsDown: false, revealed: true }),
    ).toBe('rifleman');
    expect(
      unitPixelKind({
        ...u,
        cinder: true,
        cloaked: false,
        enraged: false,
        legsDown: false,
        revealed: true,
      }),
    ).toBe('cinder_rifleman');
  });

  it('plays a pod down, open, then gone', () => {
    expect(podStage(-1)).toBeNull();
    expect(podStage(0)?.s).toBe('pod_fall');
    expect(podStage(500)?.s).toBe('pod_impact');
    expect(podStage(800)?.s).toBe('pod_landed');
    expect(podStage(1200)?.s).toBe('pod_open');
    expect(podStage(2000)).toBeNull();
  });

  it('loads the war set only for a drop or a ground-war map', () => {
    expect(missionTheme(map, {}).theme).toBeUndefined();
    expect(missionTheme(map, { drop: true }).theme?.id).toBe('ground_war');
  });
});
