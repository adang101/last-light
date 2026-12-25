/**
 * What Auto gives a call (M4k), over every pairing: the act's squad with no scouting stays inside its band, and the
 * best squad with the hex fully known never passes the calls' cap.
 */
import { describe, expect, it } from 'vitest';
import { CALL_CHANCE_MAX } from '../../src/data/calls';
import { callBriefing } from '../../src/shared/calls/views';
import { PAIRINGS, squad, STAGE_GEAR, stageOf, withCall } from './helpers';
import type { Gear } from './helpers';

const STRONG: Gear = { rank: 'captain', weapon: 3, armor: 3 };
/** The act's squad of five on an unscouted hex: from a hard call to an easy one, never a sure thing. */
const BAND: readonly [number, number] = [45, 86];

function chances(gear: (stage: ReturnType<typeof stageOf>) => Gear, scouted: boolean) {
  return PAIRINGS.map(([a, t]) => {
    const { s, call } = withCall(stageOf(a), a, t);
    // A call's own numbers: no modifier on top, nothing seen of the hex unless asked.
    delete s.calls!.open[0]!.modifier;
    delete s.intel[call.hex];
    if (scouted) s.intel[call.hex] = s.minute;
    const b = callBriefing(s, call.id, squad(s, gear(stageOf(a))))!;
    expect(b.refusal, `${a}:${t}`).toBeNull();
    return { id: `${a}:${t}`, chance: b.chance };
  });
}

describe('a call on Auto', () => {
  it('stays in its band for the act’s squad with no scouting', () => {
    const all = chances((stage) => STAGE_GEAR[stage], false);
    expect(all).toHaveLength(52);
    for (const c of all) {
      expect(c.chance, c.id).toBeGreaterThanOrEqual(BAND[0]);
      expect(c.chance, c.id).toBeLessThanOrEqual(BAND[1]);
    }
  }, 60_000);

  it('never passes the cap, with the best squad and the hex fully known', () => {
    const all = chances(() => STRONG, true);
    for (const c of all) expect(c.chance, c.id).toBeLessThanOrEqual(CALL_CHANCE_MAX);
    // The cap is what holds them: without it this squad would pass it.
    expect(all.some((c) => c.chance === CALL_CHANCE_MAX)).toBe(true);
  }, 60_000);
});
