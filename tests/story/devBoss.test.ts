/** The dev link `?storyBoss=1` over the mission demo opens the battle the story itself opens: Kel-Vas's assault. */
import { describe, expect, it } from 'vitest';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { buildMissionDemo } from '../../src/game/battle/missionDemo';
import { stageBossBattle } from '../../src/game/colony/devStory';
import { prepareMission } from '../../src/game/battle/missionHandoff';

describe('the staged Kel-Vas battle', () => {
  it('is an assault with Kel-Vas on the field, whatever the demo was', () => {
    const demo = buildMissionDemo({
      kind: 'capture',
      feature: 'pylon',
      intel: 'full',
      drop: false,
      nowMinute: 30_000_000,
    });
    const staged = stageBossBattle(demo.state);
    // as the colony screen asks for it
    const host = {
      state: () => staged,
      slot: 0,
      dispatch: () => null,
      minute: () => staged.minute,
      seq: () => 0,
      acked: () => 0,
    };
    const prepared = prepareMission(host, demo.missionId, (key) => key);
    const spec = prepared.ok ? prepared.context.spec : null;
    expect(spec).toMatchObject({
      kind: 'assault',
      missionType: 'eliminate',
      story: { site: 'canyon_mouth', boss: true },
    });
    const units = buildMissionBattle(spec!, {}).units.map((u) => u.defId);
    expect(units).toContain('kel_vas');
  }, 60_000);
});
