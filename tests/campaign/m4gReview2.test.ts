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
import {
  actTwoWren,
  convoySheet,
  convoyStatus,
  escortCandidates,
} from '../../src/game/story/actTwoModel';
import { eventLineWidth } from '../../src/game/colony/eventLineFit';
import { ColonyScene } from '../../src/game/colony/ColonyScene';
import { convoyView } from '../../src/shared/campaign';
import { markSeen } from '../../src/shared/aegis/online';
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
    expect(top.join(' ')).toContain(t('campaign.site.plough.brief'));
    expect(top).toContain(t('ui.squads.brief.boss_cap', { max: 50 }));
    expect(top.join(' ')).toContain(t('campaign.site.plough.counter.legs'));
    expect(brief.sheet.sheetFrac).toBeGreaterThan(0.6);
    expect(brief.sheet.actions.slice(0, 2).map((a) => a.id)).toEqual(['launch', 'mode']);
    expect(brief.sheet.rows.map((r) => r.text)).toContain(t('ui.squads.brief.lost_for_good'));
    expect(brief.sheet.actions.find((a) => a.id === 'mode')?.noteKey).toBe(
      'ui.squads.brief.lost_for_good',
    );
  }, 60_000);

  it('does not tell the ending before the fight', () => {
    const s = at('plough');
    const rows = storyBriefRows(s, s.campaign.sites.plough!).map((r) => r.text);
    expect(rows.join(' ')).not.toContain(winLine());
  }, 60_000);
});

describe('winning a story mission', () => {
  it('is told after it on Auto', () => {
    const s = autoWon();
    const after = afterAction(s, s, { missionId: s.missions[0]!.id })!;
    expect(after.rows.map((r) => r.text).join(' ')).toContain(winLine());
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
  }, 180_000);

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
    expect(model.story?.join(' ')).toBe(winLine());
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

/** The column ready, with a squad that could walk with it. */
const convoyReady = (): ColonyState => at('convoy');

/** The column out on the river road and stood at its first ambush. */
function ambushed(): ColonyState {
  const ready = convoyReady();
  const ids = escortCandidates(ready, ready.minute)
    .slice(0, 5)
    .map((c) => c.id);
  const r = applyAction(
    ready,
    { type: 'startConvoy', route: 'river', soldierIds: ids },
    ready.minute,
  );
  if (!r.ok) throw new Error(r.error);
  let s = r.state;
  const v = s.campaign.act2!.convoy!;
  v.progress = v.ambushAt[0]!;
  s.aegis.attacks = [];
  for (let i = 0; i < 40 && s.campaign.act2!.convoy!.attackId === null; i++) {
    s = simulate(markSeen(s, s.minute + 1), s.minute + 1).state;
  }
  return s;
}

describe('the convoy and the panels', () => {
  it("costs the highway's card price even in a sweep", () => {
    const s = convoyReady();
    s.signal!.detection = 10;
    s.signal!.sweep = { start: s.minute, end: s.minute + 120 } as never;
    const ids = escortCandidates(s, s.minute)
      .slice(0, 5)
      .map((c) => c.id);
    const r = applyAction(s, { type: 'startConvoy', route: 'highway', soldierIds: ids }, s.minute);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.signal!.detection).toBe(14);
  }, 60_000);

  it('does not count the wounded as ready, and says which they are', () => {
    const s = convoyReady();
    const hurt = escortCandidates(s, s.minute)[0]!;
    s.colonists.find((c) => c.id === hurt.id)!.soldier!.woundedUntil = s.minute + 600;
    expect(escortCandidates(s, s.minute).map((c) => c.id)).not.toContain(hurt.id);
    const sheet = convoySheet(s, s.minute, { kind: 'escort', route: 'river', ids: [] })!;
    const row = sheet.actions.find((a) => a.id === `escort_${hurt.id}`)!;
    expect(row).toMatchObject({ enabled: false, labelKey: 'ui.act2.convoy.wounded' });

    const p = at('plough');
    p.missions = [];
    const soldiers = p.colonists.filter((c) => c.soldier?.active);
    soldiers.forEach((c, i) => {
      Object.assign(c.soldier!, { fatigueUntil: 0, woundedUntil: i < 3 ? 0 : p.minute + 600 });
      c.soldier!.missionId = null;
      c.soldier!.stationedAt = null;
      delete c.soldier!.homeAt;
    });
    expect(actTwoWren(p, p.minute).rows.map((r) => r.text)).toContain(
      t('ui.act2.wait.no_squad', { need: 4 }),
    );
  }, 60_000);

  it('says why it cannot set out on the button, under the instruction', () => {
    const s = convoyReady();
    const sheet = convoySheet(s, s.minute, { kind: 'escort', route: 'river', ids: [] })!;
    expect(sheet.actions[0]).toMatchObject({
      id: 'convoy_start',
      enabled: false,
      reasonKey: 'ui.act2.convoy.need_more',
    });
    const at0 = sheet.rows.find(
      (r) => r.text === t('ui.act2.convoy.pick_escort', { min: 4, max: 5 }),
    );
    expect(at0?.top).toBe(true);
  }, 60_000);

  it('plans the roads only when they are read', () => {
    const s = convoyReady();
    const view = convoyView({ ...s, eden: undefined } as never)!; // a board to search would throw
    expect(view.status).toBe('ready');
    expect(() => view.routes).toThrow();
    expect(convoyView(s)!.routes).toHaveLength(2);
  }, 60_000);

  it('stops offering the answers once Defend is chosen', () => {
    const s = ambushed();
    expect(convoyStatus(s, s.minute)).toBe(t('ui.act2.convoy.ambushed'));
    const id = s.campaign.act2!.convoy!.attackId!;
    const r = applyAction(s, { type: 'respond', attackId: id, response: 'defend' }, s.minute);
    if (!r.ok) throw new Error(r.error);
    expect(convoyStatus(r.state, s.minute)).toBe(t('ui.act2.convoy.defending'));
  }, 60_000);

  it('says the beaten squad is walking home, and offers to ready the next', () => {
    const s = finale('manual');
    const m = s.missions[0]!;
    Object.assign(m, { status: 'returning', returnAt: s.minute + 90 });
    const wren = actTwoWren(s, s.minute);
    const texts = wren.rows.map((r) => r.text);
    expect(texts).not.toContain(t('ui.act2.wait.squad_out'));
    expect(texts.some((x) => x.startsWith('The squad is on its way back'))).toBe(true);
    expect(wren.actions.find((a) => a.primary)).toMatchObject({ id: 'ready_squad', enabled: true });
  }, 60_000);

  it('keeps the recent-events line off the buttons', () => {
    const height = (w: number) => (w > 250 ? 30 : 60);
    const cluster = { x: 180, y: 400, w: 170, h: 100 };
    expect(eventLineWidth(8, 100, 344, height, [cluster])).toBe(344);
    expect(eventLineWidth(8, 390, 344, height, [cluster])).toBe(166);
    expect(eventLineWidth(8, 390, 344, height, [{ x: 0, y: 400, w: 360, h: 56 }])).toBeNull();
  });

  it('holds a tip while a strike banner is up', () => {
    const shown = vi.fn();
    const scene = (strikes: number) => ({
      ready: true,
      story: { isOpen: false, cardOpen: false },
      prologue: { cardOpen: false },
      report: { isOpen: false },
      people: { isOpen: false },
      buildMenu: { open: false },
      mode: { kind: 'browse' },
      state: { campaign: {} },
      strikeUi: { current: new Array<unknown>(strikes).fill({}) },
      tips: { active: { id: 'x', key: 'ui.colony.close' } },
      tipCard: { visible: false, hide: () => {}, show: shown },
      viewport: { x: 0, y: 0, w: 360, h: 600 },
      bannerOffset: () => 0,
    });
    const refresh = (ColonyScene.prototype as unknown as { refreshTips(evaluate: boolean): void })
      .refreshTips;
    refresh.call(scene(1), false);
    expect(shown).not.toHaveBeenCalled();
    refresh.call(scene(0), false);
    expect(shown).toHaveBeenCalledTimes(1);
  });
});

describe('the words match the numbers', () => {
  it('compares the two roads as their times do', () => {
    const s = convoyReady();
    const [river, highway] = convoyView(s)!.routes;
    expect(river!.minutes / highway!.minutes).toBeGreaterThan(2);
    expect(t('campaign.convoy.river.desc')).toMatch(/twice/);
    expect(t('campaign.convoy.highway.desc')).toMatch(/Less than half/);
  }, 60_000);

  it('says what the numbers leave out, and nothing untrue', () => {
    expect(t('ui.act2.convoy.moving', { span: '1 h' })).toContain('waits at ambushes');
    expect(t('campaign.chapter.act2.9.intro.convoy')).toContain('eight people');
    expect(t('campaign.site.plough.counter.range')).toContain('spotter');
    expect(t('campaign.chapter.act2.6.outro')).not.toContain('Vault');
    expect(t('ui.act2.plough.retry')).toContain('the dead do not come back');
  });
});
