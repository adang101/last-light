import { describe, expect, it } from 'vitest';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';
import { previewShot, rangeModifier } from '../../src/shared/battle';

const mod = (p: ReturnType<typeof previewShot>, key: string) =>
  p?.breakdown.find((m) => m.key === key)?.value;

/** Class aim is a tuning knob; these tests pin the formula, so they pin aim explicitly. */
const pin = <T extends ReturnType<typeof scenario>>(s: T, aim: number): T => {
  unit(s, 's1').aim = aim;
  return s;
};

/** Rifleman (aim 70, CR-7 medium band 2..7) at (2,5) shooting a skitter (defense 5) at (5,5), distance 3. */
function duel(put: Record<string, string> = {}) {
  return pin(
    scenario({
      rows: rowsWith(put),
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'skitter', pos: { x: 5, y: 5 } }],
    }),
    70,
  );
}

describe('hit chance (bible: aim + range - defense - cover + high ground, clamped 5..95)', () => {
  it('open ground: aim - defense', () => {
    const p = previewShot(duel(), 's1', 'e1')!;
    expect(p.hit).toBe(65);
    expect(p.cover).toBe('none');
    expect(p.flanked).toBe(false);
    expect(p.breakdown[0]).toEqual({ key: 'battle.mod.aim', value: 70 });
    expect(mod(p, 'battle.mod.defense')).toBe(-5);
  });

  it('half cover -20, full cover -40', () => {
    expect(previewShot(duel({ '4,5': 'h' }), 's1', 'e1')!.hit).toBe(45);
    const full = previewShot(duel({ '4,5': 'F' }), 's1', 'e1')!;
    expect(full.hit).toBe(25);
    expect(mod(full, 'battle.mod.cover_full')).toBe(-40);
  });

  it('cover only counts on the side facing the attacker', () => {
    const behind = previewShot(duel({ '6,5': 'F' }), 's1', 'e1')!;
    expect(behind.cover).toBe('none');
    expect(behind.hit).toBe(65);
  });

  it('flanked: cover elsewhere but none toward the attacker => no cover and +25 crit', () => {
    const p = previewShot(duel({ '5,4': 'F' }), 's1', 'e1')!;
    expect(p.flanked).toBe(true);
    expect(p.hit).toBe(65);
    expect(p.crit).toBe(30); // rifleman base 5 + 25
    expect(p.critBreakdown.map((m) => m.key)).toContain('battle.mod.flanked');
    expect(previewShot(duel(), 's1', 'e1')!.flanked).toBe(false);
  });

  it('hunker doubles cover', () => {
    const half = duel({ '4,5': 'h' });
    unit(half, 'e1').hunkered = true;
    const ph = previewShot(half, 's1', 'e1')!;
    expect(ph.hit).toBe(25); // 70 - 5 - 40
    expect(mod(ph, 'battle.mod.cover_half_hunkered')).toBe(-40);
    const full = duel({ '4,5': 'F' });
    unit(full, 'e1').hunkered = true;
    expect(previewShot(full, 's1', 'e1')!.hit).toBe(5); // 70 - 5 - 80 clamps to 5
    const open = duel();
    unit(open, 'e1').hunkered = true;
    expect(previewShot(open, 's1', 'e1')!.hit).toBe(65); // nothing to double
  });

  it('high ground +10 for the attacker, not when the target is also high', () => {
    expect(previewShot(duel({ '2,5': '^' }), 's1', 'e1')!.hit).toBe(75);
    expect(previewShot(duel({ '2,5': '^', '5,5': '^' }), 's1', 'e1')!.hit).toBe(65);
  });

  it('clamps to 5 and 95', () => {
    const s = pin(
      scenario({
        rows: rowsWith({ '2,5': '^' }),
        soldiers: [{ classId: 'marksman', pos: { x: 2, y: 5 } }],
        enemies: [{ defId: 'warden', pos: { x: 8, y: 5 } }],
      }),
      80,
    );
    unit(s, 's1').grit = true;
    const p = previewShot(s, 's1', 'e1')!;
    expect(p.rawHit).toBe(100); // 80 + 10 high ground + 10 grit
    expect(p.hit).toBe(95);
    const low = scenario({
      rows: rowsWith({ '5,5': 'F' }),
      soldiers: [{ classId: 'heavy', pos: { x: 6, y: 5 } }],
      enemies: [{ defId: 'warden', pos: { x: 1, y: 5 } }],
    });
    unit(low, 's1').hunkered = true;
    const lp = previewShot(low, 'e1', 's1')!;
    expect(lp.rawHit).toBeLessThan(5);
    expect(lp.hit).toBe(5);
  });

  it('range modifier: ideal band free, -4 per tile too close, -5 per tile too far', () => {
    expect(rangeModifier('medium', 2)).toBe(0);
    expect(rangeModifier('medium', 7)).toBe(0);
    expect(rangeModifier('medium', 1)).toBe(-4);
    expect(rangeModifier('medium', 9)).toBe(-10);
    expect(rangeModifier('long', 2)).toBe(-8);
    const s = pin(
      scenario({
        soldiers: [{ classId: 'medic', pos: { x: 0, y: 5 } }],
        enemies: [{ defId: 'mote', pos: { x: 8, y: 5 } }],
      }),
      60,
    );
    const p = previewShot(s, 's1', 'e1')!; // SMG (short, max 4) at 8 tiles: -20; mote defense 10
    expect(mod(p, 'battle.mod.range')).toBe(-20);
    expect(p.hit).toBe(60 - 20 - 10);
  });

  it('grit: a miss at >=60% gives +10 on the next shot, which consumes it', () => {
    let found = false;
    for (let seed = 1; seed < 200 && !found; seed++) {
      const s = pin(
        scenario({
          soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
          enemies: [{ defId: 'skitter', pos: { x: 5, y: 5 } }],
          seed,
        }),
        70,
      );
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      const shot = eventsOfType(r.events, 'shot')[0]!;
      if (shot.hit) continue;
      found = true;
      expect(shot.hitChance).toBeGreaterThanOrEqual(60);
      expect(eventsOfType(r.events, 'grit_gained')).toHaveLength(1);
      expect(unit(r.state, 's1').grit).toBe(true);
      const p = previewShot(r.state, 's1', 'e1')!;
      expect(mod(p, 'battle.mod.grit')).toBe(10);
      expect(p.hit).toBe(75);
      // Next turn, shoot again: grit is consumed whatever happens.
      const next = unit(r.state, 's1');
      next.ap = 2;
      const r2 = act(r.state, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      expect(eventsOfType(r2.events, 'shot')[0]!.hitChance).toBe(75);
    }
    expect(found).toBe(true);
  });

  it('no grit for a miss below 60%', () => {
    for (let seed = 1; seed < 100; seed++) {
      const s = pin(
        scenario({
          rows: rowsWith({ '4,5': 'F' }), // 25%
          soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
          enemies: [{ defId: 'skitter', pos: { x: 5, y: 5 } }],
          seed,
        }),
        70,
      );
      const r = act(s, { type: 'shoot', unitId: 's1', targetId: 'e1' });
      if (!eventsOfType(r.events, 'shot')[0]!.hit) {
        expect(unit(r.state, 's1').grit).toBe(false);
        return;
      }
    }
    throw new Error('no miss found');
  });
});
