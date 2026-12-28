import { describe, expect, it } from 'vitest';
import { notePointer } from '../../src/game/ui/pointer';
import { t } from '../../src/i18n';
import { TIER3_SALVAGE } from '../../src/data/colony/balance';
import { applyAction, cloneState } from '../../src/shared/colony';
import type { ColonyEvent, ColonyState } from '../../src/shared/colony';
import { researchView } from '../../src/shared/research';
import { ConfirmArm, roomPanelActions } from '../../src/game/colony/roomActions';
import type { ColonyUiHost } from '../../src/game/colony/interaction';
import { salvageChip, topBarModel } from '../../src/game/colony/colonyText';
import { planMap } from '../../src/game/eden/mapPlan';
import { salvageSites } from '../../src/game/eden/salvageSites';
import { edenKeys } from '../../src/game/eden/art';
import { TRUST_METER, researchKeys } from '../../src/game/research/art';
import {
  GAP,
  MIN_TARGET,
  TILE_W,
  briefingCards,
  columnWidth,
  labAtWork,
  labRows,
  needsConfirm,
  newsFor,
  nodeSheet,
  officerNote,
  officerRows,
  officersLayout,
  pickResearchNews,
  progressFillWidth,
  progressOf,
  queueModel,
  tileModel,
  tilesPerRow,
  treesLayout,
  trustBadgeOf,
  trustMeter,
  upgradeButton,
} from '../../src/game/research/researchModel';
import { addRoom } from '../colony/helpers';
import { queue, researchColony, withDone } from '../research/helpers';

const nodeOf = (s: ColonyState, id: string) =>
  researchView(s)
    .trees.flatMap((tr) => tr.nodes)
    .find((n) => n.id === id)!;

describe('node tiles map the rules status to a frame state', () => {
  it('locked, available, queued, running, done and excluded', () => {
    let s = researchColony(2);
    // two places in a row: the first node runs, the second waits in the queue
    s = queue(s, 'hydroponics_ii').ok
      ? (queue(s, 'hydroponics_ii') as { state: ColonyState }).state
      : s;
    s = (queue(s, 'field_hospital') as { state: ColonyState }).state;
    s = withDone(s, 'fireteam_doctrine');
    const view = researchView(s);
    const state = (id: string) => tileModel(nodeOf(s, id), view).state;
    expect(state('hydroponics_ii')).toBe('running');
    expect(state('field_hospital')).toBe('queued');
    expect(state('fireteam_doctrine')).toBe('done');
    expect(state('deck_restoration')).toBe('available');
    // tier 3 opens with Act III: locked
    expect(state('mass_landing')).toBe('locked');
  });

  it('shows the other side of a chosen exclusive pair as excluded, with a dimmed glyph', () => {
    let s = researchColony(2);
    s = (queue(s, 'fortress_settlements') as { state: ColonyState }).state;
    const view = researchView(s);
    const open = tileModel(nodeOf(s, 'open_frontier'), view);
    expect(open.state).toBe('excluded');
    expect(open.look.alpha).toBeLessThan(0.5);
    expect(open.frameKey).toBe(researchKeys.frame('excluded'));
    // an act lock is plain locked, not excluded
    expect(
      tileModel(nodeOf(researchColony(1), 'fortress_settlements'), researchView(researchColony(1)))
        .state,
    ).toBe('locked');
  });

  it('numbers a queued tile by its place and fills a running tile by its progress', () => {
    let s = researchColony(1);
    s = (queue(s, 'hydroponics_ii') as { state: ColonyState }).state;
    s = (queue(s, 'field_hospital') as { state: ColonyState }).state;
    s = (queue(s, 'deck_restoration') as { state: ColonyState }).state;
    s.research.active[0]!.remaining = s.research.active[0]!.total / 2;
    const view = researchView(s);
    expect(tileModel(nodeOf(s, 'field_hospital'), view).queuePos).toBe(1);
    expect(tileModel(nodeOf(s, 'deck_restoration'), view).queuePos).toBe(2);
    expect(tileModel(nodeOf(s, 'hydroponics_ii'), view).progress).toBe(0.5);
    expect(tileModel(nodeOf(s, 'morale_programs'), view).queuePos).toBeNull();
  });

  it('flags every Precursor Engineering tile as a breakthrough', () => {
    const s = researchColony(2);
    const view = researchView(s);
    for (const tr of view.trees) {
      for (const n of tr.nodes) {
        expect(tileModel(n, view).breakthrough, n.id).toBe(tr.tree === 'precursor');
      }
    }
  });

  it('progress maths clamp to the bar', () => {
    expect(progressOf(30, 30)).toBe(0);
    expect(progressOf(0, 30)).toBe(1);
    expect(progressOf(-5, 30)).toBe(1);
    expect(progressOf(5, 0)).toBe(1);
    expect(progressFillWidth(0.5)).toBeCloseTo(23, 5);
    expect(progressFillWidth(2)).toBe(46);
    expect(progressFillWidth(-1)).toBe(0);
  });
});

describe('the node sheet', () => {
  it('says which lock keeps a node shut, with the words of the lock', () => {
    const act1 = researchColony(1);
    const sheet = nodeSheet(act1, 'ballistics_ii', false)!;
    expect(sheet.command).toBe('none');
    expect(sheet.actions).toHaveLength(1);
    expect(sheet.actions[0]).toMatchObject({
      id: 'queue',
      enabled: false,
      reasonKey: 'research.lock.act',
      reasonVars: { n: 'II' },
    });
    expect(t('research.lock.act', sheet.actions[0]!.reasonVars)).toContain('Act II');
    // the Precursor Vault gate names what is missing
    const vault = nodeSheet(researchColony(2), 'beam_lance', false)!;
    expect(vault.actions[0]!.reasonKey).toBe('research.lock.unlock.precursor_vault');
    // chapter gate
    const chap = nodeSheet(researchColony(2), 'oast_program', false)!;
    expect(chap.actions[0]).toMatchObject({
      enabled: false,
      reasonKey: 'research.lock.chapter',
      reasonVars: { n: 7 },
    });
  });

  it('closed research (before chapter 3) locks everything with the closed reason', () => {
    const s = researchColony(1);
    s.campaign.unlocks = [];
    const sheet = nodeSheet(s, 'fireteam_doctrine', false)!;
    expect(sheet.actions[0]).toMatchObject({ enabled: false, reasonKey: 'research.lock.closed' });
    expect(researchView(s).open).toBe(false);
  });

  it('shows cost, time and shortfalls: Data, salvage for Precursor nodes', () => {
    const s = researchColony(1);
    s.resources.data = 20;
    s.resources.salvage = 4;
    const sheet = nodeSheet(s, 'shield_theory', false)!;
    const kv = sheet.rows.filter((r) => r.kind === 'kv');
    expect(kv.map((r) => r.text)).toEqual(['Data', 'Precursor salvage', 'Time']);
    expect(kv[0]!.value).toBe('50 (you have 20)');
    expect(kv[1]!.value).toBe('10 (you have 4)');
    expect(kv[1]!.art?.key).toBe('colony.stock.salvage.bar');
    expect(kv[2]!.value).toBe('30 min');
    // the node can still be queued: nothing is paid until it starts
    expect(sheet.command).toBe('queue');
    expect(sheet.actions[0]).toMatchObject({ id: 'queue', enabled: true });
  });

  it('asks for a second tap on one side of an exclusive choice and names what it shuts', () => {
    notePointer('touch'); // the words for a finger
    const s = researchColony(2);
    const node = nodeOf(s, 'fortress_settlements');
    expect(needsConfirm(node)).toBe(true);
    expect(needsConfirm(nodeOf(s, 'hydroponics_ii'))).toBe(false);
    const first = nodeSheet(s, 'fortress_settlements', false)!;
    expect(first.actions[0]).toMatchObject({ id: 'queue', enabled: true });
    const armed = nodeSheet(s, 'fortress_settlements', true)!;
    expect(armed.actions[0]).toMatchObject({ id: 'confirm', danger: true });
    expect(armed.actions[0]!.vars).toEqual({ other: 'Open Frontier' });
    expect(t(armed.actions[0]!.labelKey, armed.actions[0]!.vars)).toBe(
      'Tap again: closes Open Frontier while queued, for good once started',
    );
  });

  it('offers Remove for a waiting node, a disabled Running for a running one and nothing for a done one', () => {
    let s = researchColony(1);
    s = (queue(s, 'hydroponics_ii') as { state: ColonyState }).state;
    s = (queue(s, 'field_hospital') as { state: ColonyState }).state;
    s = withDone(s, 'fireteam_doctrine');
    expect(nodeSheet(s, 'field_hospital', false)).toMatchObject({
      command: 'unqueue',
      actions: [{ id: 'unqueue', enabled: true }],
    });
    expect(nodeSheet(s, 'hydroponics_ii', false)).toMatchObject({
      command: 'none',
      actions: [{ id: 'running', enabled: false }],
    });
    expect(nodeSheet(s, 'fireteam_doctrine', false)).toMatchObject({
      command: 'none',
      actions: [],
    });
    expect(nodeSheet(s, 'no_such_node', false)).toBeNull();
  });

  it('says a Precursor node is a breakthrough and a node with no effect yet says so', () => {
    const s = researchColony(1);
    const rows = nodeSheet(s, 'shield_theory', false)!.rows.map((r) => r.text);
    expect(rows.some((r) => r.includes('breakthrough'))).toBe(true);
    expect(rows.some((r) => r.includes('later part of the game'))).toBe(true);
    const live = nodeSheet(s, 'hydroponics_ii', false)!.rows.map((r) => r.text);
    expect(live.some((r) => r.includes('later part of the game'))).toBe(false);
  });

  it('warns that a node takes 50% longer when its officer is at Low trust', () => {
    const s = researchColony(1);
    s.campaign.trust.okafor = 20;
    const sheet = nodeSheet(s, 'fireteam_doctrine', false)!;
    expect(sheet.rows.some((r) => r.kind === 'warn' && r.text.includes('50% longer'))).toBe(true);
    const time = sheet.rows.find((r) => r.kind === 'kv' && r.text === 'Time')!;
    expect(time.value).toBe('45 min');
  });
});

describe('the queue', () => {
  it('lists running nodes first, then waiting ones in order, with what each waits for', () => {
    let s = researchColony(1);
    for (const id of ['hydroponics_ii', 'field_hospital', 'deck_restoration']) {
      s = (queue(s, id) as { state: ColonyState }).state;
    }
    const q = queueModel(researchView(s));
    expect(q.rows.map((r) => `${r.kind}:${r.id}`)).toEqual([
      'active:hydroponics_ii',
      'queued:field_hospital',
      'queued:deck_restoration',
    ]);
    expect(q.rows[1]).toMatchObject({ position: 1, detailKey: 'ui.research.queue.waits_slot' });
    expect(q).toMatchObject({ running: 1, queued: 2, max: 3, slots: 1, free: 1 });
  });

  it('waits for the cost when a place is free but the ship cannot pay', () => {
    let s = researchColony(1);
    s.resources.data = 0;
    s = (queue(s, 'hydroponics_ii') as { state: ColonyState }).state;
    const q = queueModel(researchView(s));
    expect(q.rows[0]).toMatchObject({
      kind: 'queued',
      detailKey: 'ui.research.queue.waits_cost',
      detailVars: { data: 50, salvage: 0 },
    });
  });

  it('a tier 3 Lab gives a second place', () => {
    const s = researchColony(1);
    expect(queueModel(researchView(s)).slots).toBe(1);
    addRoom(s, 'lab', 1, 0, 2, { tier: 3 });
    expect(queueModel(researchView(s)).slots).toBe(2);
  });

  it('shows an empty queue as no rows', () => {
    const q = queueModel(researchView(researchColony(1)));
    expect(q.rows).toEqual([]);
    expect(q.free).toBe(3);
    expect(labAtWork(researchColony(1))).toBe(false);
  });
});

describe('trust meters', () => {
  it('crops the fill to the value and stands the needle on its end', () => {
    for (const size of ['wide', 'strip'] as const) {
      const bar = TRUST_METER[size].bar;
      const at = (v: number) => trustMeter(size, v, 'normal');
      expect(at(0).fill.w).toBe(0);
      expect(at(0).crop).toBe(0);
      expect(at(100).fill.w).toBe(bar.w);
      expect(at(50).fill.w).toBeCloseTo(bar.w / 2, 5);
      expect(at(50).needle).toEqual({ x: bar.x + bar.w / 2, y: bar.y - 3 });
      expect(at(50).trackKey).toBe(researchKeys.trustTrack(size));
    }
  });

  it('clamps and rounds the value and picks the level fill', () => {
    expect(trustMeter('wide', 140, 'high').value).toBe(100);
    expect(trustMeter('wide', -4, 'low').value).toBe(0);
    expect(trustMeter('wide', Number.NaN, 'normal').value).toBe(0);
    expect(trustMeter('wide', 33.4, 'normal').value).toBe(33);
    expect(trustMeter('strip', 72, 'high').fillKey).toBe(researchKeys.trustFill('high', 'strip'));
    expect(trustMeter('strip', 10, 'low').fillKey).toBe(researchKeys.trustFill('low', 'strip'));
  });

  it('picks the badge: silent at 10 or less, else the level', () => {
    const rows = (v: number) => {
      const s = researchColony(1);
      s.campaign.trust.wren = v;
      return officerRows(s).find((r) => r.officer === 'wren')!;
    };
    expect(rows(10).badge).toBe('silent');
    expect(rows(11).badge).toBe('low');
    expect(rows(30).badge).toBe('low');
    expect(rows(31).badge).toBe('normal');
    expect(rows(69).badge).toBe('normal');
    expect(rows(70).badge).toBe('high');
    expect(trustBadgeOf({ silent: true, level: 'high' })).toBe('silent');
    expect(rows(80).levelKey).toBe('ui.research.trust.high');
  });

  it('lists all five officers, Hale with a strip and a badge but no tree', () => {
    const s = researchColony(1);
    s.campaign.trust.hale = 75;
    const rows = officerRows(s);
    expect(rows.map((r) => r.officer)).toEqual(['okafor', 'takeda', 'moreau', 'wren', 'hale']);
    const hale = rows[4]!;
    expect(hale.tree).toBeNull();
    expect(hale.badge).toBe('high');
    expect(hale.meter.size).toBe('strip');
    expect(hale.noteKey).toBe('research.officer.hale.bonus');
    expect(officerNote(hale)).toBe(t('research.officer.hale.bonus'));
  });

  it('notes what Low costs while the tree is slowed, and that a silent officer gives no briefing', () => {
    const s = researchColony(1);
    s.campaign.trust.moreau = 20;
    s.campaign.trust.wren = 5;
    const rows = officerRows(s);
    expect(officerNote(rows.find((r) => r.officer === 'moreau')!)).toBe(
      t('research.officer.moreau.low'),
    );
    expect(officerNote(rows.find((r) => r.officer === 'takeda')!)).toBe('');
    const wren = rows.find((r) => r.officer === 'wren')!;
    expect(wren.badge).toBe('silent');
  });
});

describe('briefing cards', () => {
  it('draws one card per officer with a tree, with the portrait set by trust', () => {
    const s = researchColony(1);
    s.campaign.trust = { okafor: 85, takeda: 50, moreau: 20, wren: 5, hale: 50 };
    const cards = briefingCards(s);
    expect(cards.map((c) => c.officer)).toEqual(['okafor', 'takeda', 'moreau', 'wren']);
    const by = Object.fromEntries(cards.map((c) => [c.officer, c]));
    expect(by.okafor!.portraitKey).toBe('story.portrait.okafor_reyes.warm');
    expect(by.takeda!.portraitKey).toBe('story.portrait.takeda.neutral');
    expect(by.moreau!.portraitKey).toBe('story.portrait.moreau.stern');
    expect(by.wren!.portraitKey).toBe('story.portrait.wren.grave');
    expect(by.okafor!.cardKey).toBe(researchKeys.briefing('okafor'));
    expect(by.wren!.badge).toBe('silent');
  });

  it('recommends a node with its glyph and frame, and says nothing for a silent officer', () => {
    const s = researchColony(1);
    s.campaign.trust.wren = 5;
    const cards = briefingCards(s);
    const okafor = cards.find((c) => c.officer === 'okafor')!;
    expect(okafor.nodeId).toBe('fireteam_doctrine');
    expect(okafor.node).toMatchObject({
      glyphKey: researchKeys.node('fireteam_doctrine'),
      frameKey: researchKeys.frame('available'),
    });
    expect(okafor.textKey).toBe('research.briefing.okafor');
    const wren = cards.find((c) => c.officer === 'wren')!;
    expect(wren.nodeId).toBeNull();
    expect(wren.node).toBeNull();
    expect(wren.textKey).toBe('research.briefing.silent');
  });

  it('says briefings are closed before chapter 3', () => {
    const s = researchColony(1);
    s.campaign.unlocks = [];
    for (const c of briefingCards(s)) expect(c.textKey).toBe('research.briefing.closed');
  });

  it('puts the wide meter on the card and the cropped fill matches the value', () => {
    const s = researchColony(1);
    s.campaign.trust.okafor = 80;
    const c = briefingCards(s).find((x) => x.officer === 'okafor')!;
    expect(c.meter.size).toBe('wide');
    expect(c.meter.fill.w).toBeCloseTo(TRUST_METER.wide.bar.w * 0.8, 5);
    expect(c.value).toBe(80);
  });
});

describe('the Upgrade button and tier 3', () => {
  const base = () => {
    const s = researchColony(1);
    const lab = addRoom(s, 'lab', 1, 0, 2, { tier: 2 });
    return { s, lab };
  };
  const builder = (s: ColonyState) => s.colonists.find((c) => c.roomId === null)!.id;

  it('keeps tier 1 to 2 as it was', () => {
    const s = researchColony(1);
    const room = s.rooms.find((r) => r.type === 'quarters')!;
    const b = upgradeButton(s, room, builder(s));
    expect(b).toMatchObject({ toTier: 2, enabled: true, labelKey: 'ui.colony.action.upgrade' });
    expect(b.vars).toMatchObject({ resource: 'Alloys' });
  });

  it('names the research a tier 3 room waits for, then any two finished tier 2 nodes for rooms the tree does not name', () => {
    const { s } = base();
    const quarters = s.rooms.find((r) => r.type === 'quarters')!;
    quarters.tier = 2;
    const locked = upgradeButton(s, quarters, builder(s));
    expect(locked).toMatchObject({
      toTier: 3,
      enabled: false,
      reasonKey: 'ui.colony.action.t3_tier2',
      reasonVars: { need: 2, have: 0 },
    });
    const open = withDone(s, 'ballistics_ii', 'settler_charter');
    const q2 = open.rooms.find((r) => r.type === 'quarters')!;
    expect(upgradeButton(open, q2, builder(open))).toMatchObject({ enabled: true, toTier: 3 });
    // the Shield Array's tree names Shield Capacitors
    const arrays = researchColony(1);
    const sa = addRoom(arrays, 'shield_array', 1, 0, 1, { tier: 2 });
    const lock = upgradeButton(arrays, sa, builder(arrays));
    expect(lock).toMatchObject({
      enabled: false,
      reasonKey: 'ui.colony.action.t3_node',
      reasonVars: { node: 'Shield Capacitors' },
    });
    const ready = withDone(arrays, 'shield_capacitors');
    expect(
      upgradeButton(
        ready,
        ready.rooms.find((r) => r.id === sa.id)!,
        builder(ready),
      ).enabled,
    ).toBe(true);
  });

  it('costs 6 times the base cost per cell and 20 salvage, and says when salvage or Alloys fall short', () => {
    const { s, lab } = base();
    const ready = withDone(s, 'ballistics_ii', 'settler_charter');
    const r = ready.rooms.find((x) => x.id === lab.id)!;
    const b = upgradeButton(ready, r, builder(ready));
    expect(b.salvage).toBe(TIER3_SALVAGE);
    expect(b.alloys).toBeGreaterThan(0);
    expect(b.vars).toEqual({ alloys: b.alloys, salvage: TIER3_SALVAGE });
    expect(t(b.labelKey, b.vars)).toBe(`Tier 3 · ${b.alloys} Alloys + 20 salvage`);
    ready.resources.salvage = 5;
    expect(upgradeButton(ready, r, builder(ready))).toMatchObject({
      enabled: false,
      reasonKey: 'ui.colony.action.t3_salvage',
      reasonVars: { salvage: 20, have: 5 },
    });
    ready.resources.salvage = 100;
    ready.resources.alloys = 10;
    expect(upgradeButton(ready, r, builder(ready))).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.cannot_afford',
    });
  });

  it('stops at tier 3, and for a busy room or no builder', () => {
    const { s, lab } = base();
    const ready = withDone(s, 'ballistics_ii', 'settler_charter');
    const r = ready.rooms.find((x) => x.id === lab.id)!;
    expect(upgradeButton(ready, r, null)).toMatchObject({
      enabled: false,
      reasonKey: 'ui.colony.build.no_builder',
    });
    r.construction = { kind: 'upgrade', remaining: 10, builderId: 'x' };
    expect(upgradeButton(ready, r, 'x').reasonKey).toBe('colony.error.room_busy');
    r.construction = undefined;
    r.tier = 3;
    expect(upgradeButton(ready, r, 'x')).toMatchObject({
      enabled: false,
      toTier: null,
      reasonKey: 'colony.error.max_tier',
    });
  });

  it('the panel button agrees with the rules: enabled means the upgrade runs, and it pays Alloys and salvage', () => {
    const { s, lab } = base();
    const ready = withDone(s, 'ballistics_ii', 'settler_charter');
    const host = {
      state: ready,
      mode: { kind: 'browse' },
      dispatch(a) {
        const r = applyAction(host.state, a, host.state.minute);
        host.state = r.state;
        return r.ok ? null : (r.error as never);
      },
      setMode() {},
      select() {},
    } as ColonyUiHost & { state: ColonyState };
    const actions = roomPanelActions(host, lab.id, new ConfirmArm(() => 0));
    const up = actions.find((a) => a.id === 'upgrade')!;
    expect(up.enabled).toBe(true);
    expect(up.labelKey).toBe('ui.colony.action.upgrade_t3');
    const before = cloneState(host.state);
    up.onClick();
    const room = host.state.rooms.find((r) => r.id === lab.id)!;
    expect(room.construction?.kind).toBe('upgrade');
    expect(host.state.resources.salvage).toBe(before.resources.salvage - TIER3_SALVAGE);
    expect(host.state.resources.alloys).toBeLessThan(before.resources.alloys);
  });

  it('a Lab gets an Open Research button when the host can open it', () => {
    const { s, lab } = base();
    let opened = 0;
    const host = {
      state: s,
      mode: { kind: 'browse' },
      dispatch: () => null,
      setMode() {},
      select() {},
      openResearch: () => void opened++,
    } as unknown as ColonyUiHost;
    const actions = roomPanelActions(host, lab.id, new ConfirmArm(() => 0));
    const open = actions.find((a) => a.id === 'research')!;
    expect(open.enabled).toBe(true);
    open.onClick();
    expect(opened).toBe(1);
    // other rooms have none
    const q = s.rooms.find((r) => r.type === 'quarters')!;
    expect(roomPanelActions(host, q.id).some((a) => a.id === 'research')).toBe(false);
  });
});

describe('the Lab sheet rows and the top bar', () => {
  it('shows what the Lab is researching with a bar, or that it is idle', () => {
    const s = researchColony(1);
    expect(labRows(s).map((r) => r.kind)).toEqual(['head', 'dim']);
    const run = (queue(s, 'hydroponics_ii') as { state: ColonyState }).state;
    run.research.active[0]!.remaining = 15;
    const rows = labRows(run);
    expect(rows.map((r) => r.kind)).toEqual(['head', 'kv', 'bar']);
    expect(rows[1]!.text).toBe('Hydroponics II');
    expect(rows[2]!.frac).toBe(0.5);
    expect(labAtWork(run)).toBe(true);
  });

  it('shows the salvage chip once research is open or any salvage is aboard, with its cap', () => {
    const s = researchColony(1);
    expect(salvageChip(s)).toMatchObject({ shown: true, amount: 250, cap: 300 });
    expect(salvageChip(s).iconKey).toBe('colony.stock.salvage.bar');
    const early = cloneState(s);
    early.campaign.unlocks = [];
    early.resources.salvage = 0;
    expect(salvageChip(early).shown).toBe(false);
    early.resources.salvage = 5;
    expect(salvageChip(early).shown).toBe(true);
    // a sandbox colony is not in the story: always shown
    early.campaign.mode = 'sandbox';
    early.resources.salvage = 0;
    expect(topBarModel(early).salvage.shown).toBe(true);
    // the four stock chips keep their order
    expect(topBarModel(s).stock.map((x) => x.id)).toEqual(['rations', 'alloys', 'data', 'cryo']);
  });
});

describe('research news', () => {
  const done = (breakthrough: boolean): ColonyEvent => ({
    type: 'research_done',
    minute: 1,
    nodeId: 'hydroponics_ii',
    breakthrough,
    detection: 0,
  });
  const salvage = (amount: number): ColonyEvent => ({
    type: 'salvage_found',
    minute: 1,
    source: 'dig_site',
    amount,
  });
  const trust: ColonyEvent = {
    type: 'trust_changed',
    minute: 1,
    who: 'wren',
    from: 50,
    to: 51,
    why: 'research',
  };
  const started: ColonyEvent = {
    type: 'research_started',
    minute: 1,
    nodeId: 'hydroponics_ii',
    minutes: 30,
  };

  it('prefers a breakthrough, then a finished node, then salvage, then trust, then a start', () => {
    expect(pickResearchNews([started, trust, salvage(5), done(true), done(false)])).toMatchObject({
      type: 'research_done',
      breakthrough: true,
    });
    expect(pickResearchNews([started, trust, salvage(5), done(false)])?.type).toBe('research_done');
    expect(pickResearchNews([started, trust, salvage(5)])?.type).toBe('salvage_found');
    expect(pickResearchNews([started, trust])?.type).toBe('trust_changed');
    expect(pickResearchNews([started])?.type).toBe('research_started');
    expect(pickResearchNews([])).toBeUndefined();
  });

  it('sums the salvage found in one batch', () => {
    expect(pickResearchNews([salvage(5), salvage(10)])).toMatchObject({ amount: 15 });
  });

  it('lets graver news keep the toast, and research news take over from a plain research line', () => {
    const wreck: ColonyEvent = { type: 'room_wrecked', minute: 1, roomId: 'r1' };
    expect(newsFor(wreck, [wreck, done(false)])).toBe(wreck);
    expect(newsFor(trust, [trust, done(false)])?.type).toBe('research_done');
    expect(newsFor(undefined, [salvage(5)])?.type).toBe('salvage_found');
    expect(newsFor(undefined, [])).toBeUndefined();
  });
});

describe('layout on a phone (390 wide)', () => {
  const cw = columnWidth(390);
  const inCol = (b: { x: number; y: number; w: number; h: number }) =>
    b.x >= -0.01 && b.x + b.w <= cw + 0.01 && b.y >= 0;

  it('fits a 366 px column: five tiles a row, everything inside it', () => {
    expect(cw).toBe(366);
    expect(tilesPerRow(cw)).toBe(5);
    let s = researchColony(1);
    s = (queue(s, 'hydroponics_ii') as { state: ColonyState }).state;
    s = (queue(s, 'field_hospital') as { state: ColonyState }).state;
    const view = researchView(s);
    for (const tree of ['doctrine', 'life', 'precursor', 'signals'] as const) {
      const lay = treesLayout(view, tree, cw);
      const nodes = view.trees.find((tr) => tr.tree === tree)!.nodes;
      expect(lay.tiles).toHaveLength(nodes.length);
      for (const p of lay.tiles) {
        expect(inCol(p.tile), p.id).toBe(true);
        expect(inCol(p.cell), p.id).toBe(true);
        expect(p.tile.w).toBe(TILE_W);
        expect(p.cell.h).toBeGreaterThanOrEqual(MIN_TARGET);
        expect(p.cell.w).toBeGreaterThanOrEqual(MIN_TARGET);
      }
      for (const tab of lay.tabs) {
        expect(inCol(tab.box)).toBe(true);
        expect(tab.box.h).toBeGreaterThanOrEqual(MIN_TARGET);
        expect(tab.box.w).toBeGreaterThanOrEqual(MIN_TARGET);
      }
      expect(lay.tabs).toHaveLength(4);
    }
  });

  it('keeps tiles apart, in reading order, and tier heads above their tiles', () => {
    const lay = treesLayout(researchView(researchColony(1)), 'doctrine', cw);
    const rows = [...new Set(lay.tiles.map((p) => p.tile.y))];
    expect(rows).toEqual([...rows].sort((a, b) => a - b));
    for (const a of lay.tiles) {
      for (const b of lay.tiles) {
        if (a === b) continue;
        const apart =
          a.tile.x + a.tile.w <= b.tile.x ||
          b.tile.x + b.tile.w <= a.tile.x ||
          a.tile.y + a.tile.h <= b.tile.y ||
          b.tile.y + b.tile.h <= a.tile.y;
        expect(apart, `${a.id} ${b.id}`).toBe(true);
      }
    }
    for (const th of lay.tiers) {
      const first = lay.tiles.find((p) => p.tile.y >= th.head.y + th.head.h)!;
      expect(first).toBeDefined();
    }
    expect(GAP).toBeGreaterThan(0);
  });

  it('gives each queue row a Remove button of at least 44 px, only on waiting nodes', () => {
    let s = researchColony(1);
    for (const id of ['hydroponics_ii', 'field_hospital', 'deck_restoration']) {
      s = (queue(s, id) as { state: ColonyState }).state;
    }
    const lay = treesLayout(researchView(s), 'life', cw);
    expect(lay.queueRows).toHaveLength(3);
    expect(lay.queueRows[0]!.remove).toBeNull();
    for (const r of lay.queueRows.slice(1)) {
      expect(r.remove!.w).toBeGreaterThanOrEqual(MIN_TARGET);
      expect(r.remove!.h).toBeGreaterThanOrEqual(MIN_TARGET);
      expect(inCol(r.remove!)).toBe(true);
    }
    expect(lay.queueIdle).toBeNull();
    expect(treesLayout(researchView(researchColony(1)), 'life', cw).queueIdle).not.toBeNull();
  });

  it('lays the officers page out: five rows, four cards 344 wide and inside the column', () => {
    const lay = officersLayout(cw, [true, false, true, true, false]);
    expect(lay.rows).toHaveLength(5);
    expect(lay.rows[1]!.box.h).toBeLessThan(lay.rows[0]!.box.h);
    for (const r of lay.rows) expect(inCol(r.box)).toBe(true);
    expect(lay.cards).toHaveLength(4);
    for (const c of lay.cards) {
      expect(inCol(c.box)).toBe(true);
      expect(c.scale).toBe(1);
      expect(c.box.w).toBe(344);
      expect(c.box.h).toBe(196);
      expect(c.box.h).toBeGreaterThanOrEqual(MIN_TARGET);
    }
    // no overlaps top to bottom
    const ys = [...lay.rows.map((r) => r.box), ...lay.cards.map((c) => c.box)];
    for (let i = 1; i < ys.length; i++)
      expect(ys[i]!.y).toBeGreaterThanOrEqual(ys[i - 1]!.y + ys[i - 1]!.h);
  });

  it('shrinks the cards on a narrower column and grows the column at most to 560', () => {
    const narrow = officersLayout(300);
    expect(narrow.cards[0]!.scale).toBeCloseTo(300 / 344, 5);
    expect(narrow.cards[0]!.box.w).toBeCloseTo(300, 5);
    expect(columnWidth(1280)).toBe(560);
    expect(columnWidth(320)).toBe(296);
  });
});

describe('salvage on the war table', () => {
  const sites = (build: (s: ColonyState) => void) => {
    const s = researchColony(1);
    s.eden.settlements.push({
      id: 's1',
      q: 0,
      r: 0,
      foundedAt: 0,
      held: ['0,0', '1,0', '0,1'],
      crewOrder: ['farm', 'mine', 'dig_site', 'turret_nest'],
      stockpile: { rations: 0, alloys: 0, data: 0, cryo: 0 },
      hungry: false,
    } as never);
    build(s);
    const held = new Set(s.eden.settlements.flatMap((x) => [...x.held]));
    return { s, held };
  };
  const hex = (s: ColonyState, key: string) => s.eden.hexes.find((h) => `${h.q},${h.r}` === key)!;

  it('marks a crewed Dig Site and a held, uncontested Fabrication vault, and nothing else', () => {
    const { s, held } = sites((st) => {
      hex(st, '1,0').improvement = 'dig_site';
      hex(st, '1,0').revealed = true;
      hex(st, '0,1').feature = 'vault';
      hex(st, '0,1').revealed = true;
    });
    const crew = new Map([['1,0', { need: 2, crewed: true }]]);
    expect([...salvageSites(s.eden.hexes, held, crew)].sort()).toEqual(['0,1', '1,0']);
    // an idle Dig Site yields nothing
    const idle = new Map([['1,0', { need: 2, crewed: false }]]);
    expect([...salvageSites(s.eden.hexes, held, idle)]).toEqual(['0,1']);
    // a vault nobody holds, or one under attack, yields nothing
    expect([...salvageSites(s.eden.hexes, new Set(['1,0']), crew)]).toEqual(['1,0']);
    hex(s, '0,1').contested = { until: 1 } as never;
    expect([...salvageSites(s.eden.hexes, held, crew)]).toEqual(['1,0']);
  });

  it('adds the salvage-site decal to those hexes in the map plan, after the zone edges and before the model', () => {
    const { s } = sites((st) => {
      hex(st, '0,1').feature = 'vault';
      hex(st, '0,1').revealed = true;
    });
    const settlements = s.eden.settlements.map((x) => ({ q: x.q, r: x.r, held: x.held }));
    const plan = planMap({ hexes: s.eden.hexes, settlements, salvage: new Set(['0,1']) });
    const p = plan.find((x) => x.key === '0,1')!;
    const keys = p.layers.map((l) => l.key);
    const at = keys.indexOf(edenKeys.salvageSite);
    expect(at).toBeGreaterThan(0);
    expect(keys.indexOf(edenKeys.feature('vault'))).toBeGreaterThan(at);
    expect(
      plan.find((x) => x.key === '1,0')!.layers.some((l) => l.key === edenKeys.salvageSite),
    ).toBe(false);
    // no set: no decal anywhere
    const none = planMap({ hexes: s.eden.hexes, settlements });
    expect(none.some((x) => x.layers.some((l) => l.key === edenKeys.salvageSite))).toBe(false);
  });
});
