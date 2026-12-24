import { describe, expect, it, vi } from 'vitest';

// The story's screens draw with Phaser; the director's choice is what is under test.
vi.mock('phaser', () => {
  class Obj {}
  const any = new Proxy({}, { get: () => Obj });
  return {
    default: {
      GameObjects: any,
      Scene: Obj,
      Math: {
        Clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
        Vector2: Obj,
      },
      Input: any,
      Geom: any,
      TintModes: {},
      BlendModes: {},
      Scale: any,
      Events: any,
      Scenes: any,
    },
  };
});

import { t } from '../../src/i18n';
import { afterActionModel } from '../../src/game/battle/afterAction';
import { debriefOf, buildMissionBattle } from '../../src/game/battle/missionBattle';
import { afterAction } from '../../src/game/squads/afterAction';
import { briefingModel, openingDraft, storyBriefRows } from '../../src/game/squads/briefingModel';
import { endingWaitsOn, resultSeenId } from '../../src/game/story/actTwoModel';
import { StoryUi } from '../../src/game/story/StoryUi';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { missionBattleSpec } from '../../src/shared/missions';
import { at } from './actTwoStates';
import { runActTwo } from './actTwoPlayer';

/** The second review of M4g: the finale's briefing, its result and ending, and what the reports say of Sgt. Hale. */

/** The finale's squad, Sgt. Hale with it, sent out in `mode` and landed. */
function finale(mode: 'auto' | 'manual'): ColonyState {
  const s = at('plough');
  const soldiers = s.colonists.filter((c) => c.soldier?.active);
  const hale = soldiers.find((c) => c.named === 'hale')!;
  const squad = [hale, ...soldiers.filter((c) => c !== hale)].slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, { woundedUntil: 0, fatigueUntil: 0, stationedAt: null });
    delete c.injuredUntil;
    c.roomId = null;
  }
  const r = applyAction(
    s,
    {
      type: 'launchMission',
      kind: 'assault',
      hex: s.campaign.sites.plough!,
      soldierIds: squad.map((c) => c.id),
      mode,
    },
    s.minute,
  );
  if (!r.ok) throw new Error(r.error);
  return simulate(r.state, r.state.missions[0]!.arriveAt).state;
}

/** The finale resolved on Auto, on the first battle seed that wins it. */
function autoWon(): ColonyState {
  const landed = finale('auto');
  for (let seed = 1; seed < 60; seed++) {
    const s = cloneState(landed);
    s.missions[0]!.battleSeed = seed;
    let t2 = s;
    for (let i = 1; i <= 600 && !t2.missions[0]?.result; i++) t2 = simulate(s, s.minute + i).state;
    if (t2.campaign.flags.includes('plough_down')) return t2;
  }
  throw new Error('no seed wins on Auto');
}

const winLine = () => t('campaign.site.plough.win');

describe("a boss's briefing", () => {
  it('opens by hand, with the brief, the cap and the counters ahead of the buttons', () => {
    const s = at('plough');
    const hex = s.campaign.sites.plough!;
    const draft = openingDraft(s, 'assault', hex, s.minute);
    expect(draft.mode).toBe('manual');
    expect(openingDraft(s, 'scout', hex, s.minute).mode).toBe('auto');
    const brief = briefingModel(s, 'assault', hex, draft, s.minute)!;
    const top = brief.sheet.rows.filter((r) => r.top).map((r) => r.text);
    expect(top).toContain(t('campaign.site.plough.brief'));
    expect(top).toContain(t('ui.squads.brief.boss_cap', { max: 50 }));
    expect(top.join(' ')).toContain(t('campaign.site.plough.counter.legs'));
    expect(brief.sheet.sheetFrac).toBeGreaterThan(0.6);
    expect(brief.sheet.rows.map((r) => r.text)).toContain(t('ui.squads.brief.lost_for_good'));
    expect(brief.sheet.actions.find((a) => a.id === 'mode')?.noteKey).toBe(
      'ui.squads.brief.lost_for_good',
    );
  }, 60_000);

  it('does not tell the ending before the fight', () => {
    const s = at('plough');
    const rows = storyBriefRows(s, s.campaign.sites.plough!).map((r) => r.text);
    expect(rows).not.toContain(winLine());
  }, 60_000);
});

describe('winning a story mission', () => {
  it('is told after it on Auto', () => {
    const s = autoWon();
    const after = afterAction(s, s, { missionId: s.missions[0]!.id })!;
    expect(after.rows.map((r) => r.text)).toContain(winLine());
  }, 60_000);

  it('holds the ending until that result has been seen and closed', () => {
    const s = autoWon();
    const id = s.missions[0]!.id;
    const seen = new Set<string>();
    let open: string | null = null;
    const host = {
      resultOpen: () => open,
      sheetOpen: () => open !== null,
      showResult: vi.fn((m: string) => (open = m)),
      openEnding: vi.fn(),
    };
    const ui = {
      host,
      isOpen: false,
      memory: { has: (k: string) => seen.has(k), mark: (k: string) => seen.add(k) },
    };
    const direct = () =>
      (StoryUi.prototype as unknown as { directEnding(s: ColonyState): boolean }).directEnding.call(
        ui,
        s,
      );
    expect(endingWaitsOn(s, (k) => seen.has(k))).toBe(id);
    direct();
    expect(host.showResult).toHaveBeenCalledWith(id);
    direct(); // it is on screen: seen, and the ending still waits
    expect(seen.has(resultSeenId(id))).toBe(true);
    direct();
    expect(host.openEnding).not.toHaveBeenCalled();
    open = null;
    direct();
    expect(host.openEnding).toHaveBeenCalledTimes(1);
  }, 60_000);

  it('is told after it by hand, and spared Sgt. Hale did not fall', () => {
    const s = finale('manual');
    const m = s.missions[0]!;
    const opened = applyAction(s, { type: 'openBattle', missionId: m.id }, s.minute);
    if (!opened.ok) throw new Error(opened.error);
    const spec = missionBattleSpec(s, m.id)!;
    const hale = opened.state.colonists.find((c) => c.named === 'hale')!;
    const state = buildMissionBattle(spec, {});
    const debrief = debriefOf(
      opened.state,
      spec,
      {
        battleSeed: m.battleSeed,
        outcome: 'success',
        soldiers: spec.squad.map((x) => ({
          id: x.id,
          hp: x.id === hale.id ? 0 : 5,
          maxHp: 10,
          wounded: false,
          dead: x.id === hale.id,
          kills: 0,
        })),
      },
      state,
      {},
      opened.state.minute + 30,
    )!;
    const row = debrief.soldiers.find((x) => x.id === hale.id)!;
    expect(row).toMatchObject({ dead: false, wounded: true });
    const model = afterActionModel(debrief, 0);
    expect(model.summary).toContain(winLine());
    expect(model.summary.join(' ')).not.toContain(t('battle.after.casualties', { count: 1 }));
  }, 60_000);
});

describe('the scripted Act II player', () => {
  it('plays a seed the same whether or not its Act I was already built', () => {
    const run = () => {
      const r = runActTwo(5, { maxSessions: 15 });
      return { sessions: r.sessions, state: r.state };
    };
    expect(run()).toEqual(run()); // the first builds Act I, the second has it
  }, 60_000);
});
