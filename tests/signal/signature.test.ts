/** Every Signature source and dampener (bible: the Signature table), and the Act II start's scale. */
import { describe, expect, it } from 'vitest';
import { CORE_DAMPENING } from '../../src/data/signal/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { bringHome, kindlingLog } from '../../src/shared/kindlings';
import { signalSheetButtons } from '../../src/game/signal/signalText';
import { signatureBreakdown, signatureOf } from '../../src/shared/signal/signature';
import { signalMeter, signalOverlay, signalSheet } from '../../src/shared/signal/view';
import { founded } from '../eden/helpers';
import {
  AROUND,
  act2,
  crewCore,
  improve,
  locate,
  loud,
  must,
  node,
  populated,
  room,
} from './helpers';

const sig = (s: Parameters<typeof signatureOf>[0]): number => signatureOf(s);
const delta = (before: number, after: number): number => Math.round((after - before) * 100) / 100;

describe('the Act II start', () => {
  it('lies between 14 and 24 for every seed', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = act2(seed);
      const v = signatureOf(s);
      expect(v, `seed ${seed}`).toBeGreaterThanOrEqual(14);
      expect(v, `seed ${seed}`).toBeLessThanOrEqual(24);
    }
  }, 60_000);

  it('is the sum of its lines, ship and Eden', () => {
    const b = signatureBreakdown(act2(2));
    expect(b.total).toBeCloseTo(b.ship + b.eden, 9);
    const hexes = b.hexes.reduce((n, h) => n + h.net, 0);
    expect(hexes).toBeCloseTo(b.eden, 9);
    expect(b.lines.some((l) => l.id === 'settlement')).toBe(true);
  }, 60_000);
});

describe('Act I counts nothing', () => {
  it('gives 0, no lines and no read models', () => {
    const { s } = founded(1, 0);
    s.rooms.push({ ...s.rooms[2]!, id: 'rx' }); // a second Reactor, a Mine on the board: all silent
    s.eden.hexes[3]!.improvement = 'mine';
    expect(sig(s)).toBe(0);
    const b = signatureBreakdown(s);
    expect(b.lines).toEqual([]);
    expect(b.hexes).toEqual([]);
    expect(signalSheet(s)).toBeNull();
    expect(signalMeter(s)).toBeNull();
    expect(signalOverlay(s)).toBeNull();
  });
});

describe('the ship', () => {
  it('is the Ember, 3, and each Reactor cell, 1', () => {
    const { s } = loud();
    expect(signatureBreakdown(s).ship).toBe(3 + 1); // the start Reactor is one cell
    const before = sig(s);
    room(s, 'reactor', 2);
    expect(delta(before, sig(s))).toBe(2);
    // under construction, or offline, it does not count
    const r = room(s, 'reactor', 1);
    r.construction = { kind: 'build', remaining: 5, builderId: 'x' };
    expect(delta(before, sig(s))).toBe(2);
    r.down = true;
    r.construction = undefined;
    delete r.construction;
    expect(delta(before, sig(s))).toBe(2);
  });

  it('adds 2 for a Comms Array, and nothing on tight-beam', () => {
    const { s } = loud();
    const before = sig(s);
    const comms = room(s, 'comms_array', 1);
    expect(delta(before, sig(s))).toBe(2);
    const quiet = must(s, { type: 'tightBeam', roomId: comms.id, on: true });
    expect(delta(before, sig(quiet))).toBe(0);
    const loudAgain = must(quiet, { type: 'tightBeam', roomId: comms.id, on: false });
    expect(delta(before, sig(loudAgain))).toBe(2);
    // a power cut silences it too
    comms.powered = false;
    expect(delta(before, sig(s))).toBe(0);
  });

  it('refuses tight-beam in Act I and for a room that is not a Comms Array', () => {
    const a1 = founded(1, 0).s;
    const comms = room(a1, 'comms_array', 1);
    const r = applyAction(a1, { type: 'tightBeam', roomId: comms.id, on: true }, a1.minute);
    expect(r.ok).toBe(false);
    expect(r.error).toBe('colony.error.signal_locked');
    const { s } = loud();
    const reactor = s.rooms.find((x) => x.type === 'reactor')!;
    const bad = applyAction(s, { type: 'tightBeam', roomId: reactor.id, on: true }, s.minute);
    expect(bad.error).toBe('colony.error.signal_no_comms');
  });

  it('adds 1 for the hour after each shuttle run', () => {
    const { s } = populated(12);
    const base = sig(s);
    const at179 = simulate(s, 179).state;
    expect(at179.signal!.runUntil).toBe(0);
    const at180 = simulate(s, 180).state;
    expect(at180.signal!.runUntil).toBe(240);
    expect(delta(sig(at179), sig(at180))).toBe(1);
    expect(sig(simulate(s, 239).state)).toBeCloseTo(base + 1, 9);
    expect(sig(simulate(s, 240).state)).toBeCloseTo(base, 9);
  });
});

describe('Eden', () => {
  it('counts a settlement 2, and 1 more for every 10 colonists living there', () => {
    const base = sig(loud().s);
    expect(base - 4).toBe(2); // the settlement with nobody in it
    expect(sig(populated(9).s) - base).toBe(0);
    expect(sig(populated(10).s) - base).toBe(1);
    expect(sig(populated(20).s) - base).toBe(2);
  });

  it('counts each improvement: a Mine 2, a Habitat, Landing Pad, Turret Nest and Sensor Mast 1, the rest 0', () => {
    const table: [Parameters<typeof improve>[2], number][] = [
      ['mine', 2],
      ['habitat', 1],
      ['landing_pad', 1],
      ['turret_nest', 1],
      ['sensor_mast', 1],
      ['farm', 0],
      ['dig_site', 0],
      ['road', 0],
      ['wall', 0],
    ];
    for (const [id, n] of table) {
      const { s } = loud();
      const before = sig(s);
      improve(s, AROUND[0]!, id);
      expect(delta(before, sig(s)), id).toBe(n);
    }
  });

  it('counts a held power relay 1 and a held Fabrication vault 3, and nothing for the rest or an unheld one', () => {
    const table: ['relay' | 'vault' | 'foundry' | 'uplink' | 'ruin' | 'stronghold', number][] = [
      ['relay', 1],
      ['vault', 3],
      ['foundry', 0],
      ['uplink', 0],
      ['ruin', 0],
      ['stronghold', 0],
    ];
    for (const [feature, n] of table) {
      const { s } = loud();
      const before = sig(s);
      node(s, '2,-2', feature, false);
      expect(delta(before, sig(s)), `${feature} unheld`).toBe(0);
      node(s, '2,-2', feature, true);
      expect(delta(before, sig(s)), `${feature} held`).toBe(n);
    }
  });

  it('counts a located Kindling wreck 1 until it is recovered, and nothing while its crew go quiet', () => {
    const { s } = loud();
    const before = sig(s);
    locate(s, 4, '-2,2');
    locate(s, 5, '2,-2');
    expect(delta(before, sig(s))).toBe(2);
    const quiet = must(s, { type: 'goQuiet', kindlingId: 'K-04', on: true });
    expect(delta(before, sig(quiet))).toBe(1);
    expect(signatureBreakdown(quiet).lines.find((l) => l.id === 'wreck')?.count).toBe(1);
    const back = must(quiet, { type: 'goQuiet', kindlingId: 'K-04', on: false });
    expect(delta(before, sig(back))).toBe(2);
    back.kindlings.wing[4]!.status = 'recovered';
    expect(delta(before, sig(back))).toBe(1);
    // a Missing or Heard wreck adds nothing
    back.kindlings.wing[3]!.status = 'heard';
    expect(delta(before, sig(back))).toBe(0);
  });

  it('clears Go quiet when the wreck is recovered, and offers no Stop quiet button for it afterwards', () => {
    const { s } = loud();
    locate(s, 4, '-2,2');
    const quiet = must(s, { type: 'goQuiet', kindlingId: 'K-04', on: true });
    const row = (st: ColonyState) => kindlingLog(st).rows.find((r) => r.id === 'K-04')!;
    const buttons = (st: ColonyState) =>
      signalSheetButtons(st).filter((b) => b.id === 'quiet:K-04');
    expect(buttons(quiet)).toHaveLength(1);
    expect(buttons(quiet)[0]!.labelKey).toBe('ui.signal.action.stop_quiet');
    const k = quiet.kindlings.wing[3]!;
    bringHome(quiet, k, { outcome: 'success', medic: true }, quiet.minute + 100, []);
    expect(k.status).not.toBe('located');
    expect(k.quiet).toBeUndefined();
    expect(row(quiet).quiet).toBe(false);
    expect(buttons(quiet)).toEqual([]);
  });

  it('refuses Go quiet for a wreck that is not Located, and in Act I', () => {
    const { s } = loud();
    locate(s, 4, '-2,2');
    const missing = applyAction(s, { type: 'goQuiet', kindlingId: 'K-06', on: true }, s.minute);
    expect(missing.error).toBe('colony.error.kindling_not_quiet');
    const a1 = founded(1, 0).s;
    locate(a1, 4, '-2,2');
    const early = applyAction(a1, { type: 'goQuiet', kindlingId: 'K-04', on: true }, a1.minute);
    expect(early.error).toBe('colony.error.signal_locked');
  });
});

describe('dampening', () => {
  /** A Core on the deck, crewed. Tier 1 / 2 / 3 take 3 / 6 / 10 off at the most. */
  function core(engineers: number, hands: number, tier: 1 | 2 | 3 = 1) {
    const { s } = loud();
    // plenty of ship Signature to take it off: three more reactor cells and a Comms Array
    room(s, 'reactor', 3);
    const comms = room(s, 'comms_array', 1);
    expect(comms.type).toBe('comms_array');
    const before = sig(s);
    const c = room(s, 'dampener_core', 2, tier);
    crewCore(s, c.id, engineers, hands);
    return { s, before, c };
  }

  it('a Core takes 3 / 6 / 10 off by tier when Engineers staff it', () => {
    CORE_DAMPENING.forEach((n, i) => {
      const { s, before } = core(2, 0, (i + 1) as 1 | 2 | 3);
      expect(delta(before, sig(s)), `tier ${i + 1}`).toBe(
        -Math.min(n, signatureBreakdown(s).shipSources),
      );
    });
  });

  it('is half with other crew, in proportion with a mix, and nothing unstaffed or unpowered', () => {
    const full = core(2, 0, 2);
    expect(delta(full.before, sig(full.s))).toBe(-6);
    const half = core(0, 2, 2);
    expect(delta(half.before, sig(half.s))).toBe(-3);
    const mix = core(1, 1, 2);
    expect(delta(mix.before, sig(mix.s))).toBe(-4.5);
    const none = core(0, 0, 2);
    expect(delta(none.before, sig(none.s))).toBe(0);
    full.c.powered = false;
    expect(delta(full.before, sig(full.s))).toBe(0);
  });

  it('never takes the ship below 0, and never takes anything off Eden', () => {
    const { s } = populated(12);
    const eden = signatureBreakdown(s).eden;
    const c = room(s, 'dampener_core', 2, 3);
    crewCore(s, c.id, 2, 0);
    const b = signatureBreakdown(s);
    expect(b.ship).toBe(0); // the Ember's 3 and a Reactor's 1 against a tier 3 Core's 10
    expect(b.eden).toBe(eden);
    expect(b.total).toBe(eden);
  });

  it('a Dampener Pylon takes 2 off its hex and the six around it, no further', () => {
    const { s } = populated(10); // settlement 3 at the centre
    improve(s, '1,0', 'mine'); // 2 on a neighbour
    improve(s, '-1,1', 'mine'); // 2 on another
    improve(s, '3,-3', 'mine'); // 2 far away
    const before = sig(s);
    improve(s, '0,0', 'dampener_pylon'); // on the settlement hex
    // the centre 3 -> 1 and both neighbouring Mines 2 -> 0; the far Mine is untouched
    expect(delta(before, sig(s))).toBe(-(2 + 2 + 2));
    const b = signatureBreakdown(s);
    expect(b.covered.length).toBe(7);
    expect(b.covered.every((c) => c.amount === 2)).toBe(true);
  });

  it('dampening is floored per hex: a Pylon beside a quiet hex saves nothing, and two on one hex save no more than it has', () => {
    const { s } = loud();
    const before = sig(s);
    improve(s, '1,0', 'dampener_pylon'); // covers the centre (2) and nothing else loud
    expect(delta(before, sig(s))).toBe(-2);
    improve(s, '-1,0', 'dampener_pylon');
    improve(s, '0,1', 'dampener_pylon');
    expect(delta(before, sig(s))).toBe(-2); // the centre is already silent
    expect(signatureBreakdown(s).hexes.every((h) => h.net >= 0)).toBe(true);
  });

  it('Dampener Pylons II reaches two rings', () => {
    const { s } = loud();
    improve(s, '2,-1', 'mine'); // two hexes from the centre
    improve(s, '0,0', 'dampener_pylon');
    const one = sig(s);
    s.research.done.push('dampener_pylons_ii');
    expect(delta(one, sig(s))).toBe(-2); // the Mine two rings out is silenced now
    expect(signatureBreakdown(s).covered.length).toBe(19);
  });

  it('a held sensor-dampener node takes 4 off its hex and the six around it', () => {
    const { s } = populated(10);
    improve(s, '1,0', 'mine');
    improve(s, '1,-1', 'mine');
    improve(s, '-1,1', 'mine'); // out of reach
    const before = sig(s);
    node(s, '2,-1', 'dampener', false);
    expect(delta(before, sig(s))).toBe(0); // not captured
    node(s, '2,-1', 'dampener', true);
    expect(delta(before, sig(s))).toBe(-(2 + 2));
    expect(signatureBreakdown(s).covered.every((c) => c.amount === 4)).toBe(true);
  });

  it('Emission Discipline halves the Ember, and a dampened wreck is silenced by a Pylon over it', () => {
    const { s } = loud();
    const before = sig(s);
    s.research.done.push('emission_discipline');
    expect(delta(before, sig(s))).toBe(-1.5);
    locate(s, 4, '1,0');
    const withWreck = sig(s);
    improve(s, '0,1', 'dampener_pylon'); // covers 1,0 as a neighbour
    expect(sig(s)).toBeLessThan(withWreck);
  });

  it('the Pylon costs 250 Alloys and 20 salvage, and waits for Act II', () => {
    const a1 = founded(1, 0).s;
    a1.resources.alloys = 1000;
    a1.resources.salvage = 50;
    const id = a1.eden.settlements[0]!.id;
    for (const c of a1.colonists.slice(0, 4)) c.settlementId = id;
    const hex = '0,1';
    const early = applyAction(
      a1,
      { type: 'improve', settlementId: id, hex, improvement: 'dampener_pylon' },
      a1.minute,
    );
    expect(early.error).toBe('colony.error.signal_locked');
    const { s, id: sid } = populated(4);
    s.resources.alloys = 1000;
    s.resources.salvage = 19;
    const poor = applyAction(
      s,
      { type: 'improve', settlementId: sid, hex, improvement: 'dampener_pylon' },
      s.minute,
    );
    expect(poor.error).toBe('colony.error.cannot_afford');
    s.resources.salvage = 20;
    const ok = must(s, { type: 'improve', settlementId: sid, hex, improvement: 'dampener_pylon' });
    expect(ok.resources.alloys).toBe(750);
    expect(ok.resources.salvage).toBe(0);
  });
});

describe('read models', () => {
  it('list the sources, the floor and the overlay in Act II', () => {
    const s = act2(1);
    const sheet = signalSheet(s)!;
    expect(sheet.floor).toBe(8);
    expect(sheet.signature).toBeCloseTo(signatureOf(s), 9);
    expect(sheet.sources.map((r) => r.labelKey)).toContain('signal.source.ember');
    const meter = signalMeter(s)!;
    expect(meter.loud).toBe(true);
    const overlay = signalOverlay(s)!;
    expect(overlay.ship + overlay.pulses.reduce((n, h) => n + h.net, 0)).toBeCloseTo(
      signatureOf(s),
      9,
    );
  }, 60_000);
});
