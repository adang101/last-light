/** The balance targets, on fewer battles than the harness (`npm run balance:battle` prints the whole table). */
import { describe, expect, it } from 'vitest';
import { measure } from './measure';
import { SHIP_IDS } from './ships';

describe('ship battle: balance', () => {
  it("the prologue's two battles are not lost, even by a captain who does nothing", () => {
    for (const enemy of ['pale_cutter', 'aegis_vigil'] as const) {
      for (const ship of SHIP_IDS) {
        for (const captain of ['plain', 'beginner', 'nothing'] as const) {
          const r = measure(enemy, ship, captain, 15);
          expect(r.lost).toBe(0);
          expect(r.win).toBe(100);
        }
      }
    }
  }, 60_000);

  it('the escape rewards playing: about 2 minutes well, longer learning, 230 s or more idle', () => {
    for (const ship of ['weak', 'normal'] as const) {
      const plain = measure('pale_cutter', ship, 'plain', 30);
      const beginner = measure('pale_cutter', ship, 'beginner', 30);
      const idle = measure('pale_cutter', ship, 'nothing', 30);
      expect(plain.seconds).toBeGreaterThanOrEqual(110);
      expect(plain.seconds).toBeLessThanOrEqual(145);
      expect(beginner.seconds).toBeGreaterThan(plain.seconds);
      expect(beginner.seconds).toBeLessThanOrEqual(165);
      expect(idle.seconds).toBeGreaterThanOrEqual(230);
      expect(idle.rooms).toBeGreaterThanOrEqual(2 * plain.rooms);
      expect(idle.injured).toBeGreaterThanOrEqual(2 * plain.injured);
    }
  }, 60_000);

  it('the Vigil: idle costs clearly more, a late wing costs more, and the end falls within 100 to 200 s', () => {
    for (const ship of ['weak', 'normal'] as const) {
      const plain = measure('aegis_vigil', ship, 'plain', 30);
      const late = measure('aegis_vigil', ship, 'late_wing', 30);
      const idle = measure('aegis_vigil', ship, 'nothing', 30);
      expect(idle.hull).toBeLessThan(plain.hull - 20);
      expect(idle.rooms).toBeGreaterThan(plain.rooms + 0.8);
      expect(idle.injured).toBeGreaterThan(plain.injured + 1.5);
      expect(late.hull).toBeLessThan(plain.hull - 8);
      for (const r of [plain, late, idle]) {
        expect(r.seconds).toBeGreaterThanOrEqual(100);
        expect(r.longest).toBeLessThanOrEqual(200);
      }
    }
  }, 60_000);

  it('the raider: two in three for a normal ship, some chance for a weak one', () => {
    const normal = measure('aegis_harrier', 'normal', 'plain', 300);
    expect(normal.win).toBeGreaterThanOrEqual(58);
    expect(normal.win).toBeLessThanOrEqual(75);
    const weak = measure('aegis_harrier', 'weak', 'plain', 200).win;
    expect(weak).toBeGreaterThanOrEqual(10);
    expect(weak).toBeLessThanOrEqual(33);
  }, 60_000);

  it('neglect hurts the raider fight without being hopeless', () => {
    const noCrew = measure('aegis_harrier', 'normal', 'no_crew', 300).win;
    expect(noCrew).toBeGreaterThanOrEqual(12);
    expect(noCrew).toBeLessThanOrEqual(35);
    const noPower = measure('aegis_harrier', 'normal', 'no_power', 300).win;
    expect(noPower).toBeGreaterThanOrEqual(20);
    expect(noPower).toBeLessThanOrEqual(45);
    expect(measure('aegis_harrier', 'normal', 'nothing', 50).win).toBe(0);
  }, 60_000);

  it('no battle runs past five minutes', () => {
    for (const ship of SHIP_IDS) {
      expect(measure('aegis_harrier', ship, 'nothing', 30).longest).toBeLessThanOrEqual(300);
      expect(measure('pale_cutter', ship, 'nothing', 30).longest).toBeLessThanOrEqual(300);
    }
  }, 60_000);

  it('sinking the cutter is a rare feat for one who goes for it, and nobody else manages it', () => {
    const hunter = measure('pale_cutter', 'normal', 'hunter', 200).sunk;
    expect(hunter).toBeGreaterThan(3);
    expect(hunter).toBeLessThan(30);
    for (const captain of ['plain', 'no_power', 'nothing'] as const) {
      expect(measure('pale_cutter', 'normal', captain, 60).sunk).toBe(0);
    }
  }, 60_000);

  it('there is something to notice or decide at least every 15 seconds in an ordinary battle', () => {
    for (const enemy of ['pale_cutter', 'aegis_vigil', 'aegis_harrier'] as const) {
      expect(measure(enemy, 'normal', 'plain', 30).quiet).toBeLessThanOrEqual(17);
    }
  }, 60_000);
});
