/** What each of the Ember's rooms gives in a fight (bible: M4k part 2, the table). */
import { describe, expect, it } from 'vitest';
import { giveOrder, shipBattleView, stepShipBattle } from '../../src/shared/shipbattle';
import type { ShipBattleState } from '../../src/shared/shipbattle';
import { battle, room, steps } from './helpers';

function quiet(s: ShipBattleState): ShipBattleState {
  for (const w of s.enemy.weapons) w.charge = -1e9;
  s.enemy.boardersAt = null;
  return s;
}
const empty = (s: ShipBattleState, type: string): void => {
  const away = room(s, type).id;
  s.crew = s.crew.filter((p) => p.roomId !== away);
};
const man = (s: ShipBattleState, type: string, n: number): void => {
  const r = room(s, type);
  for (const p of s.crew.filter((q) => q.roomId === room(s, 'mess_hall').id).slice(0, n)) {
    Object.assign(p, { roomId: r.id, px: r.x * 100 + r.cells * 50, py: r.layer * 100 });
  }
};
const charges = (s: ShipBattleState): Record<string, number> =>
  Object.fromEntries(s.weapons.map((w) => [w.id, w.charge]));

describe('ship battle: the rooms', () => {
  it('Reactor: a staffed one gives one more pip, and a bigger or better one more', () => {
    const s = battle();
    const staffed = shipBattleView(s).ember.power.available;
    empty(s, 'reactor');
    expect(shipBattleView(s).ember.power.available).toBe(staffed - 1);
    room(s, 'reactor').tier = 3;
    expect(shipBattleView(s).ember.power.available).toBe(staffed + 1);
    room(s, 'reactor').cells = 3;
    expect(shipBattleView(s).ember.power.available).toBe(staffed + 3);
  });

  it('Bridge: its crew raise evasion and spool the jump drive twice as fast', () => {
    const s = quiet(battle());
    const crewed = shipBattleView(s).ember.evasion;
    stepShipBattle(s);
    const first = s.jump;
    empty(s, 'command_bunker');
    expect(shipBattleView(s).ember.evasion).toBeLessThan(crewed);
    stepShipBattle(s);
    expect(s.jump - first).toBeLessThan(first);
  });

  it('Engines: pips raise evasion and speed the jump', () => {
    const s = quiet(battle());
    giveOrder(s, { type: 'power', system: 'flak', pips: 0 });
    giveOrder(s, { type: 'power', system: 'engines', pips: 0 });
    const slow = shipBattleView(s).ember.evasion;
    stepShipBattle(s);
    const first = s.jump;
    giveOrder(s, { type: 'power', system: 'engines', pips: 3 });
    expect(shipBattleView(s).ember.evasion).toBe(slow + 24);
    stepShipBattle(s);
    expect(s.jump - first).toBe(first + 9);
  });

  it('Barracks: gun crews charge the deck guns faster, and nothing else', () => {
    const bare = quiet(battle());
    const manned = quiet(battle());
    man(manned, 'barracks', 3);
    giveOrder(bare, { type: 'power', system: 'engines', pips: 0 });
    giveOrder(manned, { type: 'power', system: 'engines', pips: 0 });
    for (const s of [bare, manned]) giveOrder(s, { type: 'power', system: 'guns', pips: 3 });
    steps(bare, 20);
    steps(manned, 20);
    expect(charges(manned).gun_port).toBeGreaterThan(charges(bare).gun_port!);
    expect(charges(manned).missiles).toBe(charges(bare).missiles);
  });

  it('weapons hold without a pip, without a target, or when told to', () => {
    const s = quiet(battle());
    steps(s, 200);
    expect(s.shots).toEqual([]);
    expect(charges(s).missiles).toBe(0);
    giveOrder(s, { type: 'hold', weapon: 'gun_port', held: true });
    giveOrder(s, { type: 'aim', weapon: 'gun_port', room: 1 });
    stepShipBattle(s);
    expect(s.shots).toEqual([]);
    giveOrder(s, { type: 'hold', weapon: 'gun_port', held: false });
    stepShipBattle(s);
    expect(s.shots.map((x) => x.weapon)).toEqual(['gun_port']);
  });

  it('the missile rack runs out', () => {
    const s = quiet(battle());
    giveOrder(s, { type: 'power', system: 'engines', pips: 0 });
    giveOrder(s, { type: 'power', system: 'guns', pips: 3 });
    giveOrder(s, { type: 'aim', weapon: 'missiles', room: 1 });
    s.jump = -1e9;
    let fired = 0;
    for (let i = 0; i < 2000; i++) {
      stepShipBattle(s);
      s.enemy.hull = 54;
      fired += s.events.filter((e) => e.type === 'shot_fired').length;
    }
    expect(fired).toBe(8);
  });

  it('Salvage Bay: mends the hull slowly, faster with crew; without one the hull stays', () => {
    const mended = (arrange: (s: ShipBattleState) => void): number => {
      const s = quiet(battle());
      arrange(s);
      s.hull = 5;
      steps(s, 1600);
      return s.hull - 5;
    };
    const crewed = mended(() => {});
    const idle = mended((s) => empty(s, 'mine_shaft'));
    const none = mended((s) => (s.rooms = s.rooms.filter((r) => r.type !== 'mine_shaft')));
    expect(none).toBe(0);
    expect(idle).toBeGreaterThan(0);
    expect(crewed).toBeGreaterThan(idle);
  });

  it('Medbay: heals the hurt who are brought there', () => {
    const s = quiet(battle());
    const p = s.crew.find((q) => q.roomId === room(s, 'medbay').id)!;
    const q = s.crew.find((x) => x.roomId === room(s, 'mess_hall').id)!;
    p.health = q.health = 500;
    steps(s, 20);
    expect(p.health).toBeGreaterThan(500);
    expect(q.health).toBe(500);
  });

  it('Point Defense: shoots down some missiles, more with crew', () => {
    const downed = (crewed: boolean): number => {
      const s = quiet(battle('aegis_harrier', 'strong'));
      if (!crewed) empty(s, 'point_defense');
      s.power.engines = 0;
      let n = 0;
      for (let i = 0; i < 200; i++) {
        s.hull = 30;
        for (const r of s.rooms) Object.assign(r, { integrity: 1000, fire: 0, breach: 0 });
        s.shots.push({ id: i, side: 'enemy', kind: 'missile', weapon: 'harrier_dart', target: room(s, 'quarters').id, fired: s.tick, lands: s.tick + 1 }); // prettier-ignore
        stepShipBattle(s);
        n += s.events.filter((e) => e.type === 'shot_stopped' && e.by === 'point_defense').length;
      }
      return n;
    };
    const idle = downed(false);
    expect(idle).toBeGreaterThan(20);
    expect(downed(true)).toBeGreaterThan(idle + 30);
  });

  it('the Kindlings keep the enemy guns busy', () => {
    const without = battle('aegis_vigil');
    const out = battle('aegis_vigil');
    giveOrder(out, { type: 'wing' });
    steps(without, 30);
    steps(out, 30);
    expect(out.enemy.weapons[0]!.charge).toBeLessThan(without.enemy.weapons[0]!.charge);
  });
});

describe('ship battle: hazards', () => {
  it('crew in the room beat boarders, and nobody is hurt once they are gone', () => {
    const s = quiet(battle());
    const r = room(s, 'mine_shaft');
    r.boarders = 800;
    steps(s, 100);
    expect(r.boarders).toBe(0);
    const hurt = s.crew.filter((p) => p.roomId === r.id).map((p) => p.health);
    expect(Math.min(...hurt)).toBeLessThan(1000);
    steps(s, 20);
    expect(s.crew.filter((p) => p.roomId === r.id).map((p) => p.health)).toEqual(hurt);
  });

  it('a Salvage Bay with nobody in it still mends the hull, slowly', () => {
    const s = quiet(battle());
    empty(s, 'mine_shaft');
    s.hull = 5;
    steps(s, 2000);
    expect(s.hull).toBeGreaterThan(5);
    expect(s.hull).toBeLessThan(10);
  });
});
