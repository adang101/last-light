/** The prologue screens' models (M4j): cards per phase, the rooms guide, the plot strip's layout, the card row, the last volley. */
import { describe, expect, it } from 'vitest';
import { engagementView } from '../../src/shared/engagement';
import { createColony } from '../../src/shared/colony/state';
import { applyAction } from '../../src/shared/colony/actions';
import type { ColonyState } from '../../src/shared/colony/types';
import {
  cardRow,
  hasStrip,
  lastModel,
  prologueCard,
  prologuePhase,
  roomsGuide,
  stripLayout,
  validTarget,
} from '../../src/game/prologue/prologueModel';
import { playPrologue } from '../campaign/prologuePlayer';

const fresh = (): ColonyState => createColony(21, 0);
const upTo = (until: (s: ColonyState) => boolean): ColonyState =>
  playPrologue(fresh(), 0, { until }).state;
const step = (name: string) => (s: ColonyState) => s.campaign.opening?.step === name;
const none = new Set<string>();

describe('the phases and their cards', () => {
  it('opens a new colony on the intro card that begins the trials', () => {
    const s = fresh();
    expect(prologuePhase(s)).toBe('intro');
    const card = prologueCard(s, none);
    expect(card?.id).toBe('intro');
    const begin = card?.buttons[0];
    expect(begin?.command).toEqual({ kind: 'dispatch', action: { type: 'beginPrologue' } });
  });

  it('shows no card for the rooms trial, a card at the start of each later step, once', () => {
    const s0 = applyAction(fresh(), { type: 'beginPrologue' }, 0);
    expect(s0.ok).toBe(true);
    const rooms = (s0 as { state: ColonyState }).state;
    expect(prologuePhase(rooms)).toBe('rooms');
    expect(prologueCard(rooms, none)).toBeNull();
    const ex = upTo(step('exercise'));
    expect(prologuePhase(ex)).toBe('exercise');
    expect(prologueCard(ex, none)?.id).toBe('exercise');
    expect(prologueCard(ex, new Set(['exercise']))).toBeNull();
    const live = upTo(step('live_fire'));
    const lc = prologueCard(live, none);
    expect(lc?.id).toBe('live_fire');
    expect(lc?.buttons.map((b) => b.id)).toEqual(['play', 'auto', 'skip']);
    expect(lc?.buttons[0]?.command.kind).toBe('range');
    expect(lc?.buttons[1]?.command).toEqual({
      kind: 'dispatch',
      action: { type: 'playLiveFire', mode: 'auto' },
    });
    expect(hasStrip(prologuePhase(live))).toBe(false);
    expect(hasStrip('exercise')).toBe(true);
    expect(prologueCard(upTo(step('fall')), none)?.id).toBe('fall');
    expect(prologueCard(upTo(step('ambush')), none)?.id).toBe('fall_end');
  });

  it('shows nothing once the story has begun', () => {
    const s = playPrologue(fresh(), 0).state;
    expect(s.campaign.mode).toBe('story');
    expect(prologuePhase(s)).toBe('none');
    expect(prologueCard(s, none)).toBeNull();
  });
});

describe('the rooms trial guide', () => {
  const rooms = (stage: number): ColonyState => {
    const r = applyAction(fresh(), { type: 'beginPrologue' }, 0);
    const s = (r as { state: ColonyState }).state;
    s.campaign.opening = { step: 'rooms', stage, t: 0 };
    return s;
  };

  it('names each stage, its goal and what to tap', () => {
    const g0 = roomsGuide(rooms(0));
    expect(g0?.target.kind).toBe('room');
    expect(g0?.progress).toContain('0');
    expect(g0?.action).toBeNull();
    const g1 = roomsGuide(rooms(1));
    expect(g1?.target).toEqual({ kind: 'build' });
    expect(g1?.goal.length).toBeGreaterThan(0);
    expect(g1?.hint).not.toBe(g0?.hint);
  });

  it('is nothing outside the trial', () => {
    expect(roomsGuide(upTo(step('exercise')))).toBeNull();
  });
});

describe('the plot strip', () => {
  const view = (s: ColonyState) => engagementView(s)!;

  it('fits the Fall fleets on a 390 px phone without overlap', () => {
    const v = view(upTo(step('fall')));
    const layout = stripLayout(v, 390);
    const contacts = layout.sprites.filter((s) => s.role === 'contact');
    expect(contacts).toHaveLength(2);
    for (const s of layout.sprites) {
      expect(s.x - s.cropLeft + s.w).toBeLessThanOrEqual(layout.w + 0.001);
    }
    const sorted = [...layout.sprites].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1]!;
      const b = sorted[i]!;
      expect(a.x + a.w - a.cropLeft).toBeLessThanOrEqual(b.x + 0.001);
    }
  });

  it('crops, rather than overlaps, on a narrower screen', () => {
    const v = view(upTo(step('fall')));
    const layout = stripLayout(v, 320);
    const sorted = [...layout.sprites].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1]!;
      const b = sorted[i]!;
      expect(a.x + a.w - a.cropLeft).toBeLessThanOrEqual(b.x + 0.001);
    }
    expect(layout.sprites.some((s) => s.cropLeft > 0)).toBe(true);
  });

  it('draws the ambush wing only once the Kindlings launch', () => {
    const v = view(upTo((s) => engagementView(s)?.id === 'ambush'));
    expect(stripLayout(v, 390).sprites.some((s) => s.role === 'wing')).toBe(false);
  });
});

describe('the card row', () => {
  it('shows the Dawnbreaker with its charge pips, Brace and Hold, dispatching engage', () => {
    const s = upTo(step('exercise'));
    const v = engagementView(s)!;
    const row = cardRow(v, validTarget(v, null), true);
    expect(row.map((c) => c.id)).toEqual(['dawnbreaker', 'brace', 'hold']);
    const gun = row[0]!;
    expect(gun.pips).toHaveLength(v.chargeNeeded);
    expect(gun.pips?.[0]).toBe('charging');
    const brace = row.find((c) => c.id === 'brace')!;
    expect(brace.action).toEqual({ type: 'engage', card: 'brace' });
    expect(row.find((c) => c.id === 'hold')?.action).toEqual({ type: 'engage' });
  });

  it('offers all three cards in the ambush', () => {
    const s = upTo((st) => engagementView(st)?.id === 'ambush');
    const v = engagementView(s)!;
    expect(cardRow(v, null, true).map((c) => c.id)).toEqual([
      'dawnbreaker',
      'brace',
      'kindlings',
      'hold',
    ]);
  });
});

describe('the last volley and resuming', () => {
  it('asks which room to save and lists the struck rooms', () => {
    const s = upTo((st) => prologuePhase(st) === 'last');
    const m = lastModel(s);
    expect(m).not.toBeNull();
    expect(m?.roomIds.length).toBe(3);
  });

  it('is a pure function of the state: a reloaded step gives the same screens', () => {
    const s = upTo(step('fall'));
    const copy = structuredClone(s);
    expect(prologuePhase(copy)).toBe('fall');
    expect(prologueCard(copy, none)).toEqual(prologueCard(s, none));
    expect(stripLayout(engagementView(copy)!, 390)).toEqual(stripLayout(engagementView(s)!, 390));
  });
});
