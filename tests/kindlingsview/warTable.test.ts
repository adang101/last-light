/** The war table's Kindling marks and the recovery briefing's path (M4j): a wreck marker on a Located hex, a fix on a Heard one, two taps to a briefing. */
import { describe, expect, it } from 'vitest';
import { edenKeys } from '../../src/game/eden/art';
import { hexSheetModel, missionKindsFor } from '../../src/game/eden/hexSheet';
import { kindlingMarks, planMap } from '../../src/game/eden/mapPlan';
import { briefingModel, defaultDraft } from '../../src/game/squads/briefingModel';
import type { ColonyState, Kindling } from '../../src/shared/colony/types';
import { ashfall, kindling, missionColony, reveal } from '../kindlings/helpers';

/** A Located wreck at Ashfall, with a squad aboard. */
function located(): { s: ColonyState; k: Kindling } {
  const { s } = missionColony(1);
  const k0 = ashfall(s).find((x) => x.story === undefined)!;
  const s2 = reveal(s, k0.hex!);
  return { s: s2, k: kindling(s2, k0.no) };
}

const plan = (s: ColonyState) =>
  planMap({
    hexes: s.eden.hexes,
    settlements: s.eden.settlements,
    kindlings: kindlingMarks(s),
  });
const layersAt = (s: ColonyState, key: string): string[] =>
  plan(s)
    .find((p) => p.key === key)!
    .layers.map((l) => l.key);

describe('wreck markers and beacon fixes on the board', () => {
  it('stands the numbered wreck marker on a Located hex, never tinted', () => {
    const { s, k } = located();
    expect(k.status).toBe('located');
    const layers = plan(s).find((p) => p.key === k.hex)!.layers;
    const mark = layers.find((l) => l.key === edenKeys.kindlingWreck(k.no, 0));
    expect(mark).toBeDefined();
    expect(mark?.tint).toBeUndefined();
    // on top of the hex's other layers
    expect(layers[layers.length - 1]).toBe(mark);
  });

  it('draws the fix decal for a Heard beacon, even under fog, and no wreck marker', () => {
    const { s } = missionColony(1);
    const k = ashfall(s)[1]!;
    k.status = 'heard';
    k.fix = k.hex!;
    const hex = s.eden.hexes.find((h) => `${h.q},${h.r}` === k.fix)!;
    for (const revealed of [false, true]) {
      hex.revealed = revealed;
      const layers = layersAt(s, k.fix);
      expect(layers).toContain(edenKeys.kindlingFix);
      expect(layers.some((l) => l.startsWith('eden.kindling.wreck'))).toBe(false);
    }
  });

  it('marks nothing for a Kindling that is not Located or Heard', () => {
    const { s } = missionColony(1);
    const marks = kindlingMarks(s);
    for (const k of s.kindlings.wing) {
      if (k.status !== 'located' && k.status !== 'heard') {
        expect(marks.wrecks.has(k.hex ?? '')).toBe(false);
      }
    }
  });

  it('changes the hex picture (its signature) when a wreck is located', () => {
    const { s: before } = missionColony(1);
    const k = ashfall(before).find((x) => x.story === undefined)!;
    const sigBefore = plan(before).find((p) => p.key === k.hex)!.sig;
    const after = reveal(before, k.hex!);
    expect(plan(after).find((p) => p.key === k.hex)!.sig).not.toBe(sigBefore);
  });
});

describe('two taps to a recovery briefing', () => {
  it('offers the recovery from the hex sheet (tap 1) and opens its briefing (tap 2)', () => {
    const { s, k } = located();
    const hex = s.eden.hexes.find((h) => `${h.q},${h.r}` === k.hex)!;
    expect(missionKindsFor(s, hex, k.hex!)).toContain('recovery');
    const sheet = hexSheetModel(s, k.hex!, s.minute)!;
    const go = sheet.actions.find((a) => a.id === 'mission_recovery')!;
    expect(go).toBeDefined();
    expect(go.labelKey).toBe('ui.squads.action.send_recovery');
    expect(go.command).toEqual({ kind: 'brief', hex: k.hex, missionKind: 'recovery' });
    const brief = briefingModel(
      s,
      'recovery',
      k.hex!,
      defaultDraft(s, 'recovery', s.minute),
      s.minute,
    );
    expect(brief).not.toBeNull();
  });

  it('offers no recovery on a hex without a Located wreck', () => {
    const { s } = missionColony(1);
    const hex = s.eden.hexes.find((h) => h.revealed)!;
    expect(missionKindsFor(s, hex, `${hex.q},${hex.r}`)).not.toContain('recovery');
  });
});
