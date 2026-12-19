/**
 * The M4a review fixes that live in the screens' pure layer: tier 3 progress, discounted costs and times, the deck 4
 * lock, the report's salvage, the salvage effects' batching and the Lab overlay map.
 */
import { describe, expect, it } from 'vitest';
import { TIER3_MINUTES } from '../../src/data/colony/balance';
import { REPAIR_MINUTES } from '../../src/data/vault/balance';
import { getImprovementDef } from '../../src/data/eden/improvements';
import { digModel } from '../../src/game/colony/buildPlan';
import { constructionProgress, constructionTotal } from '../../src/game/colony/colonyText';
import { incidentRows } from '../../src/game/colony/incidentModel';
import { reportModel } from '../../src/game/colony/reportText';
import { dropDeadFx, salvageFxBatch } from '../../src/game/colony/salvageFx';
import { buildOptions, hexSheetModel } from '../../src/game/eden/hexSheet';
import { settlementPanelModel } from '../../src/game/eden/settlementPanel';
import { t } from '../../src/i18n';
import { applyAction } from '../../src/shared/colony';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { hexKey } from '../../src/shared/eden/hex';
import { improveTerms, isEdgeOf, ownerOf } from '../../src/shared/eden/rules';
import { markSeen } from '../../src/shared/aegis/online';
import { lanceHit } from '../../src/shared/vault/incidents';
import { actTwoStart } from '../campaign/actTwoStart';
import { roomOf, runningColony } from '../colony/helpers';
import { founded, hexOf, must, reveal, settle } from '../eden/helpers';
import { researchColony } from '../research/helpers';

const withDone = (s: ColonyState, ...ids: string[]): ColonyState => {
  const c = structuredClone(s);
  c.research.done.push(...ids);
  return c;
};

describe('S3: a tier 3 upgrade reads its own length', () => {
  it('uses the 8 hours of tier 3, not the 2 of tier 2', () => {
    const s = researchColony(2);
    const room = roomOf(s, 'quarters');
    room.tier = 2;
    const builder = s.colonists.find((c) => c.roomId === null)!;
    s.research.done.push('ballistics_ii', 'body_armor_ii');
    const r = applyAction(s, { type: 'upgrade', roomId: room.id, builderId: builder.id }, s.minute);
    expect(r.ok).toBe(true);
    let cur = r.state;
    const up = () => cur.rooms.find((x) => x.id === room.id)!;
    expect(constructionTotal(up())).toBe(TIER3_MINUTES);
    expect(constructionProgress(up())).toBeCloseTo(0, 5);
    cur = simulate(cur, cur.minute + 240).state;
    expect(constructionProgress(up())).toBeGreaterThan(0.4);
    expect(constructionProgress(up())).toBeLessThan(0.6);
  });
});

describe('S4: Damage Control and Open Frontier show their discounts', () => {
  it('a repair bar starts at 0 and counts down the halved time', () => {
    const base = markSeen(researchColony(1), 0);
    const s = withDone(base, 'damage_control');
    const reactor = roomOf(s, 'reactor');
    s.colonists.forEach((c) => (c.roomId = c.roomId === reactor.id ? null : c.roomId));
    lanceHit(s, reactor, s.minute, []);
    const wrecked = simulate(s, s.minute + 12).state;
    const started = applyAction(
      wrecked,
      { type: 'repairRoom', roomId: reactor.id },
      wrecked.minute,
    );
    expect(started.ok).toBe(true);
    const room = roomOf(started.state, 'reactor');
    expect(room.construction?.remaining).toBe(Math.ceil(REPAIR_MINUTES / 2));
    expect(constructionProgress(room, started.state)).toBeCloseTo(0, 5);
    const rows = incidentRows(started.state, room, started.state.minute);
    expect(rows.find((r) => r.kind === 'bar')!.frac).toBeCloseTo(0, 5);
    // before it starts, the cost line says the halved time
    const idle = incidentRows(wrecked, roomOf(wrecked, 'reactor'), wrecked.minute);
    expect(idle.some((r) => r.text.includes(`${Math.ceil(REPAIR_MINUTES / 2)}`))).toBe(true);
  });

  it('improveTerms is the one place the discount is worked out; the rules, the list and the bars read it', () => {
    const { s, id } = founded(1);
    settle(s, id, 2);
    s.resources.alloys = 2000;
    // an edge hex: nobody holds it yet, and it touches the settlement's land
    const settlement = s.eden.settlements[0]!;
    const key = s.eden.hexes
      .filter(
        (h) =>
          h.terrain !== 'ash' &&
          h.feature === undefined &&
          ownerOf(s.eden, h.q, h.r) === undefined &&
          isEdgeOf(s.eden, settlement, h.q, h.r),
      )
      .map((h) => hexKey(h.q, h.r))[0]!;
    expect(key).toBeDefined();
    reveal(s, key);
    const farm = getImprovementDef('farm');
    expect(improveTerms(s, key, farm)).toEqual({ cost: farm.cost, minutes: farm.minutes });
    const f = withDone(s, 'open_frontier');
    expect(improveTerms(f, key, farm)).toEqual({
      cost: Math.ceil(farm.cost * 0.75),
      minutes: Math.ceil(farm.minutes * 0.5),
    });
    const option = buildOptions(f, key, f.minute).find((o) => o.id === 'farm')!;
    expect([option.cost, option.minutes]).toEqual([
      Math.ceil(farm.cost * 0.75),
      Math.ceil(farm.minutes * 0.5),
    ]);
    const before = f.resources.alloys;
    const built = must(f, { type: 'improve', settlementId: id, hex: key, improvement: 'farm' });
    expect(before - built.resources.alloys).toBe(option.cost);
    expect(built.eden.settlements[0]!.job!.remaining).toBe(option.minutes);
    // the job's bars start empty on both screens
    const bar = (rows: { kind: string; frac?: number }[]) =>
      rows.find((r) => r.kind === 'bar')!.frac;
    expect(bar(hexSheetModel(built, key, built.minute)!.rows)).toBeCloseTo(0, 5);
    expect(bar(settlementPanelModel(built, id, built.minute)!.rows)).toBeCloseTo(0, 5);
    expect(hexOf(built, key).improvement).toBeUndefined();
  });
});

describe('S5: Deck 4 says what it needs', () => {
  it('the dig button names Deck Restoration, not a generic research lock', () => {
    const s = actTwoStart(1);
    s.layersOpen = 3;
    s.resources.alloys = 1000;
    delete s.dig;
    const m = digModel(s);
    expect(m).toMatchObject({
      layer: 4,
      enabled: false,
      reasonKey: 'colony.error.deck_needs_research',
    });
    expect(t('colony.error.deck_needs_research')).toContain('Deck Restoration');
    expect(t('ui.colony.action.dig_needs_research', { layer: 4 })).toContain('Deck Restoration');
    const open = digModel(withDone(s, 'deck_restoration'));
    expect(open.enabled).toBe(true);
  });
});

describe('N2: the away report shows salvage, mission salvage included', () => {
  const lookup = { settlementName: () => 'x' } as unknown as Parameters<typeof reportModel>[1];
  it('adds a salvage entry to what was made', () => {
    const before = runningColony(1, 0);
    const after = structuredClone(before);
    after.minute = before.minute + 60;
    const events: ColonyEvent[] = [
      { type: 'salvage_found', minute: 10, source: 'dig_site', amount: 5, hex: '1,0' },
      {
        type: 'mission_returned',
        minute: 20,
        missionId: 'm1',
        kind: 'gather',
        hex: '1,0',
        outcome: 'success',
        auto: true,
        held: false,
        injured: 0,
        dead: 0,
        loot: { alloys: 10, salvage: 20 },
        xp: 0,
        promoted: [],
      },
    ];
    const report = buildColonyReport(before, after, events);
    expect(report.salvage).toBe(25);
    const model = reportModel(report, lookup);
    expect(model.produced.find((p) => p.id === 'salvage')?.amount).toBe(25);
  });
});

describe('N3: a burst of salvage finds shows one pulse and one pickup per hex', () => {
  it('batches a day of events', () => {
    const events: ColonyEvent[] = [];
    for (let i = 0; i < 24; i++) {
      events.push({ type: 'salvage_found', minute: i, source: 'vault', amount: 10, hex: '2,1' });
    }
    events.push({ type: 'salvage_found', minute: 30, source: 'dig_site', amount: 5, hex: '0,3' });
    events.push({ type: 'salvage_found', minute: 31, source: 'turret', amount: 5 });
    expect(salvageFxBatch(events)).toEqual({ pulse: true, hexes: ['2,1', '0,3'] });
    expect(salvageFxBatch([])).toEqual({ pulse: false, hexes: [] });
  });
});

describe('B1: the Lab overlay map forgets images a shutdown destroyed', () => {
  it('drops entries whose scene is gone and keeps live ones', () => {
    const live = { scene: {} };
    const dead = { scene: undefined };
    const map = new Map<string, { scene?: unknown }>([
      ['a', live],
      ['b', dead],
    ]);
    dropDeadFx(map);
    expect([...map.keys()]).toEqual(['a']);
  });
});
