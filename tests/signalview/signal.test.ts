/**
 * The Signal's screens (M4d), as pure models: the top bar's meter, the Signal sheet and its buttons, the cutaway's
 * working frames, the war table's overlay and sweep, the briefing's doctrines and spikes, the report's Detection line,
 * the Kindling log's Go quiet and Wren's first-time prompt. The first thing each asserts is Act I: nothing shows.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRoomDef, ROOMS } from '../../src/data/colony/rooms';
import { MAX_PRIORITIES, PRIORITY_IDS } from '../../src/data/signal/priorities';
import { SWEEP_FROM_DETECTION, SWEEP_MINUTES } from '../../src/data/signal/balance';
import { hasKey, t } from '../../src/i18n';
import { SIGNAL_SOURCE_IDS, colonyKeys } from '../../src/game/colony/art';
import { eventText, topBarModel } from '../../src/game/colony/colonyText';
import { addSpike } from '../../src/shared/signal/spikes';
import type { ColonyEvent } from '../../src/shared/colony/types';
import { lookupFrom, reportModel } from '../../src/game/colony/reportText';
import { demoReport } from '../../src/game/colony/demoReport';
import { kindlingRows } from '../../src/game/colony/shipModel';
import { TIPS, TIPS_SEEN_KEY, TipEngine } from '../../src/game/colony/tips';
import type { TipContext } from '../../src/game/colony/tips';
import { buildOptions } from '../../src/game/eden/hexSheet';
import { quietLevel, signalLevel } from '../../src/game/eden/art';
import { signalOverlayPlan, sweepPlan, sweepWindow } from '../../src/game/signal/overlayPlan';
import {
  signalChipModel,
  signalRoomFx,
  signalSheetButtons,
  signalSheetRows,
  sweepWarning,
} from '../../src/game/signal/signalText';
import {
  briefingModel,
  defaultDraft,
  doctrinesFor,
  launchAction,
  nextDoctrine,
  switchMode,
  spikeRows,
} from '../../src/game/squads/briefingModel';
import { applyAction } from '../../src/shared/colony';
import type { ColonyAction, ColonyState } from '../../src/shared/colony';
import { signatureBreakdown } from '../../src/shared/signal/signature';
import { ensureSignal } from '../../src/shared/signal/state';
import { nextSweep } from '../../src/shared/signal/sweeps';
import { sensorLead } from '../../src/shared/vault/step';
import { buildColonyReport } from '../../src/shared/colony/report';
import { baseWithSquad, target } from '../missions/helpers';
import { improve, locate, must, populated, room, crewCore } from '../signal/helpers';
import { uniformColony } from '../colony/helpers';

afterEach(() => vi.restoreAllMocks());

/** Act II with the Signal begun, a settlement with `n` people and some noise on the board. */
function act2(n = 12): ColonyState {
  const { s } = populated(n);
  return s;
}

/** A colony loud enough that Detection climbs: Mines on the ring round the landing hex. */
function loudAct2(): ColonyState {
  const s = act2(30);
  for (const key of ['1,0', '1,-1', '0,-1']) improve(s, key, 'mine');
  return s;
}

/** The same colony still in Act I: nothing about the Signal counts. */
function act1(): ColonyState {
  const s = act2();
  s.aegis.act = 1;
  s.campaign.act = 1;
  delete s.signal;
  return s;
}

const text = (rows: { text: string; value?: string }[]): string =>
  rows.map((r) => `${r.text} ${r.value ?? ''}`).join('\n');

describe('nothing shows in Act I', () => {
  it('has no chip, sheet, buttons, cutaway frames, overlay, sweep or spikes', () => {
    const s = act1();
    expect(signalChipModel(s)).toBeNull();
    expect(topBarModel(s).signal).toBeNull();
    expect(signalSheetRows(s)).toBeNull();
    expect(signalSheetButtons(s)).toEqual([]);
    expect(signalRoomFx(s)).toEqual([]);
    expect(signalOverlayPlan(s)).toBeNull();
    expect(sweepWindow(s)).toBeNull();
    expect(sweepWarning(s)).toBe(false);
    expect(doctrinesFor(s)).toEqual(['cautious', 'standard', 'aggressive']);
    expect(nextDoctrine('aggressive', s)).toBe('cautious');
  });

  it('has no Comms Array or Dampener Core frames even when the rooms stand', () => {
    const s = act1();
    room(s, 'comms_array', 1).powered = true;
    const c = room(s, 'dampener_core', 2);
    c.powered = true;
    crewCore(s, c.id, 2, 0);
    expect(signalRoomFx(s)).toEqual([]);
  });

  it('keeps the Kindling log without Go quiet, and the briefing without spikes', () => {
    const s = act1();
    locate(s, 3, '3,0');
    expect(kindlingRows(s).some((r) => r.id.startsWith('kindling-quiet'))).toBe(false);
    const { s: b, ids } = baseWithSquad(1, 0);
    const hex = target(b, 2, 0, 'flats');
    const draft = defaultDraft(b, 'assault', 0);
    expect(draft.soldierIds).toEqual(expect.arrayContaining(ids.slice(0, 1)));
    expect(spikeRows(b, 'assault', { ...draft, doctrine: 'silent' }, 0)).toEqual([]);
    const brief = briefingModel(b, 'assault', hex, draft, 0)!;
    expect(text(brief.sheet.rows)).not.toContain(t('ui.squads.brief.spike'));
  });

  it('has no Detection line on the report and no Wren prompt', () => {
    const s = act1();
    expect(reportModel(demoReport(s), lookupFrom(s)).detection).toBeNull();
    const ctx: TipContext = {
      busy: false,
      elapsedMs: 60_000,
      hasSelected: false,
      builtSomething: false,
    };
    const tip = TIPS.find((x) => x.id === 'signal')!;
    expect(tip.when(s, ctx)).toBe(false);
  });
});

describe('the top bar chip', () => {
  it('has a short label for the phone-width bar, carried by the top bar model', () => {
    const s = act2();
    const full = signalChipModel(s)!;
    const short = signalChipModel(s, true)!;
    expect(short.signature).toBe(
      t('ui.signal.chip.signature_short', { value: full.signature.replace(/^\D+/, '') }),
    );
    expect(short.signature.length).toBeLessThan(full.signature.length);
    expect(short.detection.length).toBeLessThan(full.detection.length);
    const bar = topBarModel(s);
    expect(bar.signal).toEqual(full);
    expect(bar.signalCompact).toEqual(short);
    expect(topBarModel(act1()).signalCompact).toBeNull();
  });

  it('shows Signature with Detection under it', () => {
    const s = act2();
    s.signal!.detection = 31.7;
    const chip = signalChipModel(s)!;
    const sig = signatureBreakdown(s).total;
    expect(chip.signature).toBe(
      t('ui.signal.chip.signature', { value: String(Math.round(sig * 10) / 10) }),
    );
    expect(chip.detection).toBe(t('ui.signal.chip.detection', { value: 31 }));
    expect(chip.detectionFrac).toBeCloseTo(31.7 / 50, 5);
    expect(chip.signatureIcon).toBe(colonyKeys.signalIcon('signature'));
    expect(topBarModel(s).signal).toEqual(chip);
  });

  it('is loud above the floor and quiet at it', () => {
    const s = loudAct2();
    expect(signalChipModel(s)!.loud).toBe(true);
    const quiet = act2(0);
    expect(signatureBreakdown(quiet).total).toBeLessThanOrEqual(8);
    expect(signalChipModel(quiet)!.loud).toBe(false);
  });

  it('turns hot while a sweep passes and while Wren is warning', () => {
    const s = act2();
    s.signal!.detection = 40;
    expect(signalChipModel(s)!.hot).toBe(false);
    const next = nextSweep(s, sensorLead(s))!;
    expect(next.coming).toBe(true);
    s.minute = next.warnAt + 1;
    expect(sweepWarning(s)).toBe(true);
    expect(signalChipModel(s)!.hot).toBe(true);
    s.minute = next.at + 5;
    s.signal!.sweep = { start: next.at, end: next.at + SWEEP_MINUTES };
    expect(signalChipModel(s)!.hot).toBe(true);
    s.signal!.sweep = null;
    s.signal!.sweepDay = Math.floor(s.minute / 1440);
    s.minute = next.at + SWEEP_MINUTES + 30;
    expect(sweepWarning(s)).toBe(false);
  });
});

describe('the Signal sheet', () => {
  it('lists every source with its icon, the floor, the rate a day, the cap and the next sweep', () => {
    const s = act2();
    improve(s, '1,0', 'mine');
    s.signal!.detection = 30;
    const rows = signalSheetRows(s)!;
    const all = text(rows);
    expect(rows[0]!.kind).toBe('title');
    const b = signatureBreakdown(s);
    for (const line of b.lines) {
      expect(all).toContain(t(`signal.source.${line.id}`));
      const row = rows.find((r) => r.text.startsWith(t(`signal.source.${line.id}`)))!;
      expect(row.art?.key).toBe(colonyKeys.signalIcon(`source.${line.id}` as never));
    }
    expect(all).toContain(t('ui.signal.sheet.floor'));
    expect(all).toContain(t('ui.signal.sheet.rate'));
    expect(all).toContain(t('ui.signal.sheet.cap'));
    expect(all).toContain(t('ui.signal.sheet.sweep_next'));
    expect(rows.find((r) => r.text === t('ui.signal.sheet.floor'))!.value).toBe('8');
    expect(rows.find((r) => r.text === t('ui.signal.sheet.cap'))!.value).toBe('50');
  });

  it('gives an icon to every source id the rules can list', () => {
    for (const id of SIGNAL_SOURCE_IDS) {
      expect(hasKey(`signal.source.${id}`)).toBe(true);
    }
  });

  it('shows the rate falling when Signature is at or under the floor, and the grace day', () => {
    const quiet = act2(0);
    const rows = signalSheetRows(quiet)!;
    const rate = rows.find((r) => r.text === t('ui.signal.sheet.rate'))!;
    expect(rate.value).toBe(t('ui.signal.sheet.rate_down', { rate: '-6' }));
    expect(text(rows)).toContain(t('ui.signal.sheet.grace', { span: '24 h' }).slice(0, 12));
  });

  it('says so at the cap, and counts the days to it below it', () => {
    const s = loudAct2();
    s.signal!.detection = 10;
    s.minute += 3000; // past the grace day
    expect(text(signalSheetRows(s)!)).toMatch(/Detection reaches the cap in/);
    s.signal!.detection = 50;
    expect(text(signalSheetRows(s)!)).toContain(t('ui.signal.sheet.at_cap'));
  });

  it('shows the sweep in progress, its end and the warning window', () => {
    const s = act2();
    s.signal!.detection = 40;
    const next = nextSweep(s, sensorLead(s))!;
    s.minute = next.at + 10;
    s.signal!.sweep = { start: next.at, end: next.at + SWEEP_MINUTES };
    const rows = signalSheetRows(s)!;
    const warn = rows.find((r) => r.kind === 'warn')!;
    expect(warn.text).toBe(
      t('ui.signal.sheet.sweep_now', { until: warn.text.match(/until (.*?)\./)![1] }),
    );
    expect(rows.some((r) => r.text === t('ui.signal.sheet.sweep_next'))).toBe(false);
    // the hour before: Wren is warning
    s.signal!.sweep = null;
    s.minute = next.warnAt + 5;
    const warning = signalSheetRows(s)!;
    expect(warning.some((r) => r.text.startsWith(t('ui.signal.recon_warning')))).toBe(true);
  });

  it('says no sweep comes while Detection is low', () => {
    const s = act2();
    s.signal!.detection = SWEEP_FROM_DETECTION - 5;
    const all = text(signalSheetRows(s)!);
    expect(all).toContain(t('ui.signal.sheet.sweep_none', { from: SWEEP_FROM_DETECTION }));
  });

  it('names the regions where the Aegis is riled', () => {
    const s = act2();
    s.signal!.boosts.ashfall_canyon = s.minute + 600;
    expect(text(signalSheetRows(s)!)).toContain(t('eden.region.ashfall_canyon'));
  });

  it('words everything with string keys (no missing key is warned)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = act2();
    room(s, 'comms_array', 1).powered = true;
    locate(s, 2, '2,0');
    signalSheetRows(s);
    signalSheetButtons(s);
    signalChipModel(s);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('the Signal sheet buttons', () => {
  const run = (s: ColonyState, a: ColonyAction): ColonyState => must(s, a);

  it('toggle tight-beam on each Comms Array, and the room follows', () => {
    const s = act2();
    const c = room(s, 'comms_array', 1);
    c.powered = true;
    const [btn] = signalSheetButtons(s).filter((b) => b.id.startsWith('comms:'));
    expect(btn!.labelKey).toBe('ui.signal.action.comms_broadcast');
    expect(btn!.action).toEqual({ type: 'tightBeam', roomId: c.id, on: true });
    const after = run(s, btn!.action);
    expect(after.rooms.find((r) => r.id === c.id)!.tightBeam).toBe(true);
    const [again] = signalSheetButtons(after).filter((b) => b.id.startsWith('comms:'));
    expect(again!.labelKey).toBe('ui.signal.action.comms_tight');
    expect(again!.action).toEqual({ type: 'tightBeam', roomId: c.id, on: false });
  });

  it('offers no tight-beam without a Comms Array', () => {
    expect(signalSheetButtons(act2()).some((b) => b.id.startsWith('comms:'))).toBe(false);
  });

  it('lists the five priorities (Quiet among them), numbered in the order chosen, three at most', () => {
    let s = act2();
    const ids = () => signalSheetButtons(s).filter((b) => b.id.startsWith('priority:'));
    expect(ids().map((b) => b.id)).toEqual(PRIORITY_IDS.map((id) => `priority:${id}`));
    expect(PRIORITY_IDS).toContain('quiet');
    s = run(s, ids().find((b) => b.id === 'priority:quiet')!.action);
    s = run(s, ids().find((b) => b.id === 'priority:food')!.action);
    expect(s.priorities).toEqual(['quiet', 'food']);
    const quiet = ids().find((b) => b.id === 'priority:quiet')!;
    expect(quiet.labelKey).toBe('ui.signal.action.priority_on');
    expect(quiet.vars).toMatchObject({ n: 1, label: t('signal.priority.quiet') });
    expect(quiet.primary).toBe(true);
    s = run(s, ids().find((b) => b.id === 'priority:war')!.action);
    expect(s.priorities).toHaveLength(MAX_PRIORITIES);
    const rest = ids().filter((b) => !(s.priorities ?? []).some((p) => b.id === `priority:${p}`));
    expect(rest.every((b) => !b.enabled)).toBe(true);
    // a chosen one toggles off again
    s = run(s, ids().find((b) => b.id === 'priority:quiet')!.action);
    expect(s.priorities).toEqual(['food', 'war']);
  });

  it('offers Go quiet for each located wreck and toggles it', () => {
    let s = act2();
    locate(s, 4, '3,0');
    const quiet = () => signalSheetButtons(s).filter((b) => b.id.startsWith('quiet:'));
    expect(quiet()).toHaveLength(1);
    expect(quiet()[0]!.labelKey).toBe('ui.signal.action.go_quiet');
    expect(quiet()[0]!.vars).toEqual({ no: '04' });
    const before = signatureBreakdown(s).total;
    s = run(s, quiet()[0]!.action);
    expect(quiet()[0]!.labelKey).toBe('ui.signal.action.stop_quiet');
    expect(signatureBreakdown(s).total).toBeLessThan(before);
    s = run(s, quiet()[0]!.action);
    expect(signatureBreakdown(s).total).toBe(before);
  });
});

describe('the Kindling log', () => {
  it('has a Go quiet row for a located wreck that sends the order and shows its state', () => {
    let s = act2();
    locate(s, 5, '3,0');
    const rowOf = () => kindlingRows(s).find((r) => r.id.startsWith('kindling-quiet:'))!;
    expect(rowOf().label).toBe(t('ui.kindling.quiet', { no: '05' }));
    expect(rowOf().tag).toBe(t('ui.kindling.quiet_tag_off'));
    expect(rowOf().art).toBe(colonyKeys.signalIcon('go_quiet'));
    const action = (rowOf().action as { kind: 'dispatch'; action: ColonyAction }).action;
    expect(action).toMatchObject({ type: 'goQuiet', on: true });
    s = must(s, action);
    expect(rowOf().tag).toBe(t('ui.kindling.quiet_tag_on'));
    expect((rowOf().action as { kind: 'dispatch'; action: ColonyAction }).action).toMatchObject({
      type: 'goQuiet',
      on: false,
    });
  });

  it('has no Go quiet row for a wreck that is not located', () => {
    const s = act2();
    locate(s, 5, '3,0');
    s.kindlings.wing[4]!.status = 'heard';
    expect(kindlingRows(s).some((r) => r.id.startsWith('kindling-quiet:'))).toBe(false);
  });
});

describe('the cutaway', () => {
  it('draws the Core while it dampens (powered, crewed) and the Array in its mode', () => {
    const s = act2();
    const comms = room(s, 'comms_array', 1);
    comms.powered = true;
    const core = room(s, 'dampener_core', 2);
    core.powered = true;
    expect(signalRoomFx(s)).toEqual([{ roomId: comms.id, kind: 'comms', mode: 'broadcast' }]);
    crewCore(s, core.id, 2, 0);
    expect(signalRoomFx(s)).toContainEqual({ roomId: core.id, kind: 'core' });
    comms.tightBeam = true;
    expect(signalRoomFx(s)).toContainEqual({ roomId: comms.id, kind: 'comms', mode: 'tight' });
    core.powered = false;
    comms.powered = false;
    expect(signalRoomFx(s)).toEqual([]);
  });

  it('has a texture contract for each key the cutaway draws', () => {
    expect(colonyKeys.coreActive(0)).toBe('colony.signal.core.0');
    expect(colonyKeys.commsActive('tight', 2)).toBe('colony.signal.comms.tight.2');
  });

  it('has a sign for every room type (the plate over each room)', () => {
    for (const r of ROOMS) expect(hasKey(`ui.colony.sign.${r.id}`), r.id).toBe(true);
    expect(getRoomDef('comms_array').id).toBe('comms_array');
  });
});

describe('the war table overlay', () => {
  it('pulses each noisy hex by signalLevel and the ship at the Ember', () => {
    const s = act2(25);
    improve(s, '1,0', 'mine');
    const plan = signalOverlayPlan(s)!;
    const b = signatureBreakdown(s);
    expect(plan.pulses.length).toBe(b.hexes.filter((h) => h.net > 0).length);
    for (const p of plan.pulses) {
      const hex = b.hexes.find((h) => h.key === p.key)!;
      expect(p.level).toBe(signalLevel(hex.net));
      expect(p.level).toBeGreaterThan(0);
    }
    expect(plan.ship).toBe(signalLevel(b.ship));
    expect(plan.quiet).toEqual([]);
    expect(plan.fields).toEqual([]);
  });

  it('washes the dampened area, edges only where it ends, and gives each Pylon its field', () => {
    const s = act2();
    improve(s, '1,0', 'dampener_pylon');
    const plan = signalOverlayPlan(s)!;
    expect(plan.fields.map((f) => f.key)).toEqual(['1,0']);
    expect(plan.quiet).toHaveLength(7);
    const centre = plan.quiet.find((q) => q.key === '1,0')!;
    expect(centre.edges).toEqual([]); // every neighbour is inside the area
    expect(centre.level).toBe(quietLevel(2));
    const rim = plan.quiet.find((q) => q.key === '2,0')!;
    expect(rim.edges.length).toBeGreaterThan(0);
    expect(rim.edges.length).toBeLessThan(6);
    // two Pylons overlap and the wash deepens
    improve(s, '0,1', 'dampener_pylon');
    const more = signalOverlayPlan(s)!;
    expect(Math.max(...more.quiet.map((q) => q.level))).toBeGreaterThan(centre.level - 1);
    expect(more.fields).toHaveLength(2);
  });

  it('plans the sweep over its two hours, and the recon craft during the warning', () => {
    const s = act2();
    s.signal!.detection = 40;
    const next = nextSweep(s, sensorLead(s))!;
    // coming: the warning hour is the craft's, before it nothing
    expect(sweepWindow(s)).toEqual({ kind: 'warning', from: next.warnAt, to: next.at });
    const w = sweepWindow(s);
    expect(sweepPlan(w, next.warnAt - 1)).toBeNull();
    expect(sweepPlan(w, next.warnAt)!.kind).toBe('warning');
    expect(sweepPlan(w, (next.warnAt + next.at) / 2)!.progress).toBeCloseTo(0.5, 5);
    // passing: the curtain crosses west to east
    s.minute = next.at + 30;
    s.signal!.sweep = { start: next.at, end: next.at + SWEEP_MINUTES };
    const win = sweepWindow(s)!;
    expect(win).toEqual({ kind: 'sweep', from: next.at, to: next.at + SWEEP_MINUTES });
    expect(sweepPlan(win, next.at)!.progress).toBe(0);
    expect(sweepPlan(win, next.at + SWEEP_MINUTES / 2)!.progress).toBeCloseTo(0.5, 5);
    expect(sweepPlan(win, next.at + SWEEP_MINUTES)).toBeNull();
  });

  it('plans no sweep while Detection is too low for one', () => {
    const s = act2();
    s.signal!.detection = 5;
    expect(sweepWindow(s)).toBeNull();
  });
});

describe('the Dampener Pylon in the hex sheet', () => {
  it('is on the list in Act II and not before', () => {
    const { s } = populated(12);
    const ids = (st: ColonyState) => buildOptions(st, '1,0', st.minute).map((o) => o.id);
    expect(ids(s)).toContain('dampener_pylon');
    const one = structuredClone(s);
    one.aegis.act = 1;
    expect(ids(one)).not.toContain('dampener_pylon');
  });
});

describe('the briefing', () => {
  /** Act II with a squad of five and a target hex. */
  function brief(classes?: Parameters<typeof baseWithSquad>[2]) {
    const { s, ids } = baseWithSquad(1, 0, classes);
    s.aegis.act = 2;
    s.campaign.act = 2;
    ensureSignal(s, s.minute);
    const hex = target(s, 3, 0, 'canyon', 'stronghold');
    return { s, ids, hex };
  }

  it('cycles Silent and Overwhelming force in after the three of Act I', () => {
    const { s } = brief();
    expect(doctrinesFor(s)).toEqual([
      'cautious',
      'standard',
      'aggressive',
      'silent',
      'overwhelming',
    ]);
    expect(nextDoctrine('aggressive', s)).toBe('silent');
    expect(nextDoctrine('silent', s)).toBe('overwhelming');
    expect(nextDoctrine('overwhelming', s)).toBe('cautious');
  });

  it('offers Silent and Overwhelming only for a mission that makes noise and that the squad resolves itself', () => {
    const { s } = brief();
    for (const kind of ['scout', 'recovery', 'pickup'] as const) {
      expect(doctrinesFor(s, kind)).toEqual(['cautious', 'standard', 'aggressive']);
      expect(nextDoctrine('aggressive', s, kind)).toBe('cautious');
    }
    expect(doctrinesFor(s, 'assault', 'auto')).toContain('silent');
    expect(doctrinesFor(s, 'assault', 'manual')).toEqual(['cautious', 'standard', 'aggressive']);
    // switching to a hand-played battle drops a doctrine it cannot use, and the launch goes out Standard
    const auto = { ...defaultDraft(s, 'assault', 0), doctrine: 'overwhelming' as const };
    const manual = switchMode(auto, 'assault');
    expect(manual).toMatchObject({ mode: 'manual', doctrine: 'standard' });
    expect(launchAction('assault', '1,0', { ...auto, mode: 'manual' })).toMatchObject({
      doctrine: 'standard',
    });
    expect(switchMode(manual, 'assault').doctrine).toBe('standard');
  });

  it('shows the spike for each doctrine: standard, none for Silent, three times for Overwhelming', () => {
    const { s, hex } = brief();
    const draft = defaultDraft(s, 'assault', 0);
    const value = (doctrine: typeof draft.doctrine) => {
      const rows = briefingModel(s, 'assault', hex, { ...draft, doctrine }, 0)!.sheet.rows;
      return rows.find((r) => r.text === t('ui.squads.brief.spike'))!;
    };
    expect(value('standard').value).toBe(t('ui.squads.brief.spike_value', { n: 3 }));
    expect(value('silent').value).toBe(t('ui.squads.brief.spike_none'));
    expect(value('overwhelming').value).toBe(t('ui.squads.brief.spike_value', { n: 9 }));
    expect(value('overwhelming').art?.key).toBe(colonyKeys.signalIcon('spike'));
  });

  it('gives a Silent squad its notice chance and the Suppressor note', () => {
    const { s, ids, hex } = brief();
    const draft = { ...defaultDraft(s, 'assault', 0), doctrine: 'silent' as const };
    const all = (st: ColonyState) => text(briefingModel(st, 'assault', hex, draft, 0)!.sheet.rows);
    expect(all(s)).toContain(t('ui.squads.brief.silent_notice', { chance: 20 }));
    expect(all(s)).toContain(
      t('ui.squads.brief.suppressor_some', { n: 0, total: draft.soldierIds.length }),
    );
    for (const id of ids) {
      s.colonists.find((c) => c.id === id)!.soldier!.attachments = ['suppressor'];
    }
    expect(all(s)).toContain(t('ui.squads.brief.silent_notice', { chance: 10 }));
    expect(all(s)).toContain(t('ui.squads.brief.suppressor_all'));
  });

  it('warns that a spike counts double while a sweep passes, and shows nothing for a scout', () => {
    const { s } = brief();
    const draft = defaultDraft(s, 'assault', 0);
    s.signal!.sweep = { start: -10, end: 100 };
    expect(spikeRows(s, 'assault', draft, 0).some((r) => r.kind === 'warn')).toBe(true);
    expect(spikeRows(s, 'scout', draft, 0)).toEqual([]);
  });

  it('launches a Silent or Overwhelming mission through the rules in Act II only', () => {
    const { s, ids, hex } = brief();
    const launch = (doctrine: 'silent' | 'overwhelming'): ColonyAction => ({
      type: 'launchMission',
      kind: 'assault',
      hex,
      soldierIds: ids,
      mode: 'auto',
      doctrine,
    });
    const r = applyAction(s, launch('silent'), 0);
    expect(r.ok ? 'ok' : r.error).toBe('ok');
    const one = structuredClone(s);
    one.aegis.act = 1;
    expect(applyAction(one, launch('silent'), 0).ok).toBe(false);
  });
});

describe('the report', () => {
  it('shows Detection before and after in Act II', () => {
    const s = act2();
    const report = demoReport(s);
    expect(report.signal).toBeDefined();
    const model = reportModel(report, lookupFrom(s));
    expect(model.detection).toBe(t('colony.report.detection_value', { before: 31, after: 38 }));
    // spikes, the sweep, the riled Aegis and the noticed squad are lines of the timeline
    const lines = model.lines.map((l) => l.text).join('\n');
    expect(lines).toContain('Detection +3');
    expect(lines).toContain('doubled by the sweep');
    expect(lines).toContain('recon sweep');
    expect(lines).toContain('riled');
    expect(lines).toContain('noticed');
  });

  it('says a spike at the act cap changed nothing, instead of "Detection +0"', () => {
    const s = act2();
    s.signal!.detection = 50; // the act's cap
    const events: ColonyEvent[] = [];
    addSpike(s, 'assault', 3, s.minute, events);
    const spike = events.find((e) => e.type === 'signal_spike')!;
    expect(eventText(spike, s)).not.toMatch(/\+0/);
    expect(eventText(spike, s)).toBe(
      t('colony.event.signal_spike_capped', { source: t('signal.spike.assault') }),
    );
    const after = structuredClone(s);
    after.minute = s.minute + 10;
    const report = buildColonyReport(s, after, events);
    const lines = reportModel(report, lookupFrom(s)).lines.map((l) => l.text);
    expect(lines.join('\n')).not.toMatch(/Detection \+0/);
    expect(lines).toContain(t('colony.report.spike_capped', { source: t('signal.spike.assault') }));
  });

  it('is built from a real spike and sweep: the report carries Detection from Act II on', () => {
    const before = act2();
    const after = structuredClone(before);
    after.signal!.detection = before.signal!.detection + 4;
    after.minute = before.minute + 60;
    const report = buildColonyReport(before, after, []);
    expect(report.signal).toMatchObject({ detectionBefore: before.signal!.detection });
    const model = reportModel(report, lookupFrom(before));
    expect(model.detection).not.toBeNull();
    const one = structuredClone(before);
    one.aegis.act = 1;
    delete one.signal;
    expect(buildColonyReport(one, one, []).signal).toBeUndefined();
  });
});

describe("Wren's first Signal prompt", () => {
  const ctx = (elapsedMs: number): TipContext => ({
    busy: false,
    elapsedMs,
    hasSelected: false,
    builtSomething: false,
  });
  const storage = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };

  /** A device that has seen every plain tip but the ones named. */
  const seenExcept = (...left: string[]) => {
    const st = storage();
    st.setItem(
      TIPS_SEEN_KEY,
      JSON.stringify(TIPS.map((x) => x.id).filter((id) => !left.includes(id))),
    );
    return st;
  };

  it('is the first tip of Act II, shown once, and has words', () => {
    const s = act2();
    const st = seenExcept('signal');
    const eng = new TipEngine(st);
    // the view has not settled: nothing is due yet, and nothing else is held back by it either
    expect(eng.update(s, ctx(100), 100)).toBeNull();
    expect(eng.update(s, ctx(2000), 2000)?.id).toBe('signal');
    expect(t('colony.tip.signal')).toMatch(/^Wren:/);
    // the scene says so when it shows the card: the colony remembers it
    const told = must(s, { type: 'tellSignal' });
    eng.dismiss(3000);
    for (let ms = 40_000; ms < 400_000; ms += 40_000) {
      expect(eng.update(told, ctx(ms), ms)?.id).not.toBe('signal');
      eng.dismiss(ms);
    }
  });

  it('is remembered by the colony, not the device: a new device does not see it again, a new colony does', () => {
    const s = act2();
    const told = must(s, { type: 'tellSignal' });
    expect(told.campaign.flags).toContain('wren_signal_told');
    const fresh = new TipEngine(seenExcept()); // another device
    expect(fresh.update(told, ctx(2000), 2000)).toBeNull();
    const again = new TipEngine(seenExcept('signal')); // the same device, another colony in Act II
    expect(again.update(act2(), ctx(2000), 2000)?.id).toBe('signal');
    // and it is not on the device's seen list
    const st = seenExcept('signal');
    const eng = new TipEngine(st);
    eng.update(s, ctx(2000), 2000);
    expect(st.getItem(TIPS_SEEN_KEY) ?? '').not.toContain('signal');
  });

  it('is not silenced by "Skip tips", which is a device choice about the plain tips', () => {
    const s = act2();
    const eng = new TipEngine(storage());
    eng.skipAll();
    expect(eng.update(s, ctx(2000), 2000)?.id).toBe('signal');
    eng.dismiss(3000);
    // the plain tips stay off
    const hungry = act2();
    hungry.hungry = true;
    expect(eng.update(must(hungry, { type: 'tellSignal' }), ctx(60_000), 60_000)).toBeNull();
  });

  it('does not hold lower tips back while it waits for the view to settle', () => {
    const s = act2();
    s.hungry = true;
    const eng = new TipEngine(seenExcept('signal', 'rations'));
    expect(eng.update(s, ctx(100), 100)?.id).toBe('rations');
  });

  it('refuses to be told before Act II', () => {
    const s = uniformColony(1, 0);
    const r = applyAction(s, { type: 'tellSignal' }, s.minute);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('colony.error.signal_locked');
  });
});

describe('a plain uniform colony', () => {
  it('has no Signal state and so no models at all', () => {
    const s = uniformColony(1, 0);
    expect(signalChipModel(s)).toBeNull();
    expect(signalSheetRows(s)).toBeNull();
  });
});
