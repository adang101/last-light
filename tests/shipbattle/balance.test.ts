/** The balance targets, on fewer battles than the harness (`npm run balance:battle` prints the whole table). */
import { describe, expect, it } from 'vitest';
import { measure } from './measure';
import { SHIP_IDS } from './ships';

describe('ship battle: balance', () => {
  it("the prologue's two battles are not lost, even by a captain who does nothing", () => {
    for (const enemy of ['pale_cutter', 'aegis_vigil'] as const) {
      for (const ship of SHIP_IDS) {
        for (const captain of ['plain', 'nothing'] as const) {
          const r = measure(enemy, ship, captain, 20);
          expect(r.lost).toBe(0);
          expect(r.win).toBe(100);
          expect(r.seconds).toBeGreaterThanOrEqual(120);
          expect(r.seconds).toBeLessThanOrEqual(300);
        }
      }
    }
  }, 60_000);

  it('the raider falls to a plain captain with a normal ship about two times in three', () => {
    const r = measure('aegis_harrier', 'normal', 'plain', 400);
    expect(r.win).toBeGreaterThanOrEqual(57);
    expect(r.win).toBeLessThanOrEqual(75);
    expect(r.seconds).toBeGreaterThanOrEqual(120);
    expect(r.seconds).toBeLessThanOrEqual(300);
  }, 60_000);

  it('moving crew and moving Power each clearly matter', () => {
    const plain = measure('aegis_harrier', 'normal', 'plain', 100).win;
    expect(measure('aegis_harrier', 'normal', 'no_crew', 100).win).toBeLessThan(plain - 30);
    expect(measure('aegis_harrier', 'normal', 'no_power', 100).win).toBeLessThan(plain - 30);
    expect(measure('aegis_harrier', 'normal', 'nothing', 100).win).toBe(0);
  }, 60_000);

  it('sinking the Pale cutter is possible but hard', () => {
    const rate = measure('pale_cutter', 'strong', 'no_power', 100).sunk; // stays on the attack
    expect(rate).toBeGreaterThan(5);
    expect(rate).toBeLessThan(50);
    expect(measure('pale_cutter', 'weak', 'plain', 50).sunk).toBe(0);
  }, 60_000);
});
