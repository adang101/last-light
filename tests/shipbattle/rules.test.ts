import { describe, expect, it } from 'vitest';
import { walkTicks } from '../../src/shared/shipbattle/orders';
import {
  applyShipBattleOutcome,
  autoShipBattle,
  createShipBattle,
  giveOrder,
  shipBattleOutcome,
  shipBattleSetup,
  shipBattleView,
  stepShipBattle,
  advanceShipBattle,
} from '../../src/shared/shipbattle';
import type { BattleEvent, ShipBattleState, Shot } from '../../src/shared/shipbattle';
import { ENEMIES } from '../../src/data/shipbattle/enemies';
import { hasKey } from '../../src/i18n';
import { ENEMY_IDS, battle, room, setupFor, steps } from './helpers';
import { shipColony } from './ships';

/** A battle nobody shoots in, so a rule can be watched on its own. */
function quiet(s: ShipBattleState): ShipBattleState {
  for (const w of s.enemy.weapons) w.charge = -1e9;
  s.enemy.boardersAt = null;
  return s;
}

const incoming = (s: ShipBattleState, kind: Shot['kind'], target: string, weapon: string): void => {
  s.shots.push({ id: s.nextShot++, side: 'enemy', kind, weapon, target, fired: s.tick, lands: s.tick + 1 }); // prettier-ignore
};

describe('ship battle: rules', () => {
  it('every shot shows its target before it lands, for at least two seconds', () => {
    for (const enemy of ENEMY_IDS) {
      const s = battle(enemy);
      const fired = new Map<number, number>();
      while (s.result === null) {
        stepShipBattle(s);
        for (const e of s.events) {
          if (e.type === 'shot_fired' && e.side === 'enemy') {
            fired.set(e.shot, s.tick);
            const view = shipBattleView(s);
            expect(view.ember.rooms.find((r) => r.id === e.target)?.warned).toBeGreaterThan(0);
          }
          if (e.type === 'shot_hit' && e.side === 'enemy') {
            expect(s.tick - fired.get(e.shot)!).toBeGreaterThanOrEqual(20);
          }
        }
      }
      expect(fired.size).toBeGreaterThan(3);
    }
  }, 60_000);

  it('a Flak layer stops one deck shot and comes back; a missile goes past it', () => {
    const s = quiet(battle('aegis_harrier', 'weak'));
    s.power = { flak: 2, guns: 0, engines: 0, dawnbreaker: 0 };
    s.flakLayers = 1;
    const target = room(s, 'quarters').id;
    incoming(s, 'deck', target, 'pulse_left');
    stepShipBattle(s);
    expect(s.events).toContainEqual({
      type: 'shot_stopped',
      shot: 1,
      by: 'flak',
      side: 'enemy',
      weapon: 'pulse_left',
      target,
    });
    expect(s.flakLayers).toBe(0);
    steps(s, 80);
    expect(s.flakLayers).toBe(1);
    incoming(s, 'missile', target, 'harrier_dart');
    stepShipBattle(s);
    expect(s.flakLayers).toBe(1);
    expect(s.events).not.toContainEqual(expect.objectContaining({ by: 'flak' }));
  });

  it('a wrecked Reactor costs pips, shed from the Dawnbreaker first, and they return when it is mended', () => {
    const s = quiet(battle());
    const all = shipBattleView(s).ember.power.available;
    giveOrder(s, { type: 'power', system: 'engines', pips: 0 });
    giveOrder(s, { type: 'power', system: 'dawnbreaker', pips: 1 });
    // Wrecked by a hit, as in a fight.
    s.power.flak = 0;
    s.flakLayers = 0;
    const reactor = room(s, 'reactor');
    reactor.integrity = 1;
    for (let i = 0; i < 20 && !reactor.wrecked; i++) {
      incoming(s, 'deck', reactor.id, 'pulse_left');
      stepShipBattle(s);
    }
    expect(reactor.wrecked).toBe(true);
    reactor.integrity = 0;
    reactor.fire = 0;
    reactor.breach = 0;
    const low = shipBattleView(s).ember.power;
    expect(low.available).toBeLessThan(all);
    expect(low.pips.dawnbreaker).toBe(0);
    reactor.integrity = 1000;
    reactor.wrecked = false;
    expect(shipBattleView(s).ember.power.pips.dawnbreaker).toBe(1);
  });

  it('a wrecked room does nothing until the crew in it have mended it', () => {
    const s = quiet(battle());
    const bridge = room(s, 'command_bunker');
    bridge.integrity = 0;
    bridge.wrecked = true;
    const jump = s.jump;
    let mendedAt = 0;
    while (bridge.wrecked && s.tick < 600) {
      stepShipBattle(s);
      if (s.events.some((e) => e.type === 'room_mended')) mendedAt = s.tick;
      else expect(s.jump).toBe(jump);
    }
    expect(mendedAt).toBeGreaterThan(50);
    steps(s, 5);
    expect(s.jump).toBeGreaterThan(jump);
  });

  it('fire spreads when nobody is there and goes out when somebody is', () => {
    const s = quiet(battle('aegis_harrier', 'weak'));
    for (const p of s.crew) {
      p.roomId = room(s, 'command_bunker').id;
      p.px = 150;
      p.py = 0;
    }
    const hydro = room(s, 'hydroponics');
    hydro.fire = 500;
    steps(s, 160);
    expect(s.rooms.filter((r) => r.fire > 0).length).toBeGreaterThan(1);
    const burning = s.rooms.find((r) => r.fire > 0 && r.integrity > 0)!;
    // long enough for the party to come by the lift, which is amidships, and then to put it out
    const way = walkTicks({ px: 150, py: 0 }, burning);
    expect(giveOrder(s, { type: 'answer', roomId: burning.id })).toMatchObject({ ok: true });
    steps(s, way + 72);
    expect(burning.fire).toBe(0);
  });

  it('venting puts a fire out and hurts whoever stays', () => {
    const s = quiet(battle());
    const r = room(s, 'mine_shaft');
    r.fire = 500;
    giveOrder(s, { type: 'vent', roomId: r.id, open: true });
    const there = s.crew.filter((p) => p.roomId === r.id);
    expect(there.length).toBeGreaterThan(0);
    steps(s, 25);
    expect(r.fire).toBe(0);
    for (const p of there) expect(p.health).toBeLessThan(900);
  });

  it('boarders left alone cut toward the Bridge', () => {
    const s = quiet(battle('aegis_harrier', 'weak'));
    const hydro = room(s, 'hydroponics');
    for (const p of s.crew) {
      p.roomId = room(s, 'command_bunker').id;
      p.px = 150;
      p.py = 0;
    }
    hydro.boarders = 800;
    steps(s, 160);
    expect(hydro.boarders).toBe(0);
    expect(s.rooms.some((r) => r.boarders > 0 && r.id !== hydro.id)).toBe(true);
  });

  it('a person at no health is carried to the Medbay and gets up there; nobody dies', () => {
    const s = quiet(battle());
    const r = room(s, 'mine_shaft');
    const p = s.crew.find((q) => q.roomId === r.id)!;
    p.health = 1;
    r.breach = 500;
    steps(s, 2);
    expect(p.down).toBe(true);
    expect(p.roomId).toBe(room(s, 'medbay').id);
    steps(s, 1200);
    expect(p.down).toBe(false);
    expect(s.crew).toContain(p);
  });

  it('walking takes longer the further it is, and by the lift', () => {
    const s = quiet(battle('aegis_harrier', 'weak'));
    const time = (from: string, to: string): number => {
      const c = quiet(battle('aegis_harrier', 'weak'));
      const p = c.crew.find((q) => q.roomId === room(s, from).id)!;
      c.crew = [p]; // so there is space where they are going
      giveOrder(c, { type: 'move', personId: p.id, roomId: room(s, to).id });
      let n = 0;
      while (shipBattleView(c).ember.crew.find((q) => q.id === p.id)!.walking) {
        stepShipBattle(c);
        n++;
      }
      return n;
    };
    expect(time('quarters', 'reactor')).toBeGreaterThan(0);
    expect(time('quarters', 'hydroponics')).toBeGreaterThan(time('quarters', 'reactor'));
    expect(time('quarters', 'command_bunker')).toBeGreaterThan(time('quarters', 'reactor'));
  });

  it('the Dawnbreaker pierces the screen and hits a line of rooms', () => {
    const s = quiet(battle());
    s.enemy.screen = 2;
    s.shots.push({ id: 99, side: 'ember', kind: 'dawnbreaker', weapon: 'dawnbreaker', target: '1', fired: 0, lands: 1 }); // prettier-ignore
    stepShipBattle(s);
    expect(s.enemy.rooms[1]!.integrity).toBeLessThan(1000);
    expect(s.enemy.rooms[2]!.integrity).toBeLessThan(1000);
    expect(s.enemy.rooms[3]!.integrity).toBe(1000);
    expect(s.enemy.screen).toBe(2);
  });

  it('knocking out an enemy room knocks out what it does', () => {
    const s = battle();
    for (const r of s.enemy.rooms) Object.assign(r, { integrity: 0, wrecked: true });
    s.enemy.repairRoom = -1;
    for (const w of s.enemy.weapons) w.charge = 0;
    stepShipBattle(s);
    expect(s.enemy.screen).toBe(0);
    expect(s.enemy.weapons.every((w) => w.charge === 0)).toBe(true);
    expect(shipBattleView(s).enemy.evasion).toBe(0);
  });

  it('sensors: nothing without a Lab, charge with one, the next target with it crewed', () => {
    const none = shipBattleView(battle('aegis_harrier', 'weak'));
    expect(none.enemy.sensors).toBe(0);
    expect(none.enemy.weapons[0]).not.toHaveProperty('charge');
    expect(none.enemy.weapons[0]).not.toHaveProperty('nextTarget');
    const s = battle();
    expect(shipBattleView(s).enemy.weapons[0]).toHaveProperty('nextTarget');
    for (const p of s.crew) if (p.roomId === room(s, 'lab').id) p.down = true;
    const unmanned = shipBattleView(s).enemy;
    expect(unmanned.sensors).toBe(1);
    expect(unmanned.weapons[0]).toHaveProperty('charge');
    expect(unmanned.weapons[0]).not.toHaveProperty('nextTarget');
  });

  it('shots in flight move from 0 to 1', () => {
    const s = battle();
    let shot: number | undefined;
    const seen: number[] = [];
    for (let i = 0; i < 400; i++) {
      stepShipBattle(s);
      const shots = shipBattleView(s).shots;
      shot ??= shots[0]?.id;
      const mine = shots.find((x) => x.id === shot);
      if (mine) seen.push(mine.progress);
    }
    expect(seen[0]).toBe(0);
    expect(seen.length).toBeGreaterThan(20);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(seen.at(-1)).toBeGreaterThan(0.9);
  });
});

describe('ship battle: endings', () => {
  it('the ambush ends the same way whatever is done: the wing breaks, then three lances', () => {
    for (const run of [
      () => autoShipBattle(setupFor('aegis_vigil'), 2).state,
      () => {
        const s = battle('aegis_vigil');
        advanceShipBattle(s, 9999);
        return s;
      },
    ]) {
      const s = run();
      expect(s.result).toBe('ambush');
      expect(s.wing).toBe(2); // sixteen launch, fourteen fall
      expect(s.dawnShots).toBeGreaterThan(0);
      expect(s.hull).toBeGreaterThanOrEqual(ENEMIES.aegis_vigil.hullFloor);
      expect(s.enemy.hull).toBeGreaterThan(0);
      expect(shipBattleOutcome(s)!.lances.map((id) => s.rooms.find((r) => r.id === id)!.type).sort()) // prettier-ignore
        .toEqual(['hydroponics', 'quarters', 'reactor']);
      expect(s.tick).toBeGreaterThanOrEqual(1200);
      expect(s.tick).toBeLessThanOrEqual(3000);
    }
  });

  it('the lances are warned before the end', () => {
    const s = battle('aegis_vigil');
    let warned = 0;
    while (s.result === null) {
      stepShipBattle(s);
      if (s.events.some((e: BattleEvent) => e.type === 'lance_warning')) warned = s.tick;
    }
    expect(s.tick - warned).toBeGreaterThanOrEqual(50);
  });

  it('the Ember can be lost, except where the story says not', () => {
    const s = quiet(battle('aegis_harrier', 'weak'));
    s.hull = 1;
    s.power.flak = 0;
    s.flakLayers = 0;
    for (let i = 0; i < 20 && s.result === null; i++) {
      incoming(s, 'deck', room(s, 'quarters').id, 'pulse_left');
      stepShipBattle(s);
    }
    expect(s.result).toBe('lost');
    const p = quiet(battle('pale_cutter', 'weak'));
    p.flakLayers = 0;
    for (let i = 0; i < 100; i++) incoming(p, 'missile', room(p, 'quarters').id, 'cold_spine');
    steps(p, 2);
    expect(p.hull).toBe(ENEMIES.pale_cutter.hullFloor);
    expect(p.result).toBeNull();
  });

  it('the outcome applies to a copy: rooms, injuries and salvage', () => {
    const colony = shipColony('normal');
    const s = quiet(createFor(colony));
    const hydro = room(s, 'hydroponics');
    const lab = room(s, 'lab');
    hydro.integrity = 0;
    hydro.wrecked = true;
    lab.integrity = 505;
    for (const p of s.crew) if (p.roomId === lab.id || p.roomId === hydro.id) p.hurt = true;
    s.enemy.hull = 0;
    // Nobody must mend them before the end is read.
    for (const p of s.crew) p.worth.engineering = 0;
    stepShipBattle(s);
    expect(s.result).toBe('won');
    const out = shipBattleOutcome(s)!;
    expect(out.rooms).toEqual(
      expect.arrayContaining([
        { id: hydro.id, integrity: 0 },
        { id: lab.id, integrity: 51 },
      ]),
    );
    expect(out.salvage).toBe(ENEMIES.aegis_harrier.salvage);
    const before = structuredClone(colony);
    const after = applyShipBattleOutcome(colony, out);
    expect(colony).toEqual(before);
    expect(after.rooms.find((r) => r.id === hydro.id)).toMatchObject({ integrity: 0, down: true });
    expect(after.rooms.find((r) => r.id === lab.id)!.integrity).toBe(51);
    expect(after.colonists.filter((c) => c.roomId === hydro.id)).toEqual([]);
    for (const id of out.injured) {
      expect(after.colonists.find((c) => c.id === id)!.injuredUntil).toBeGreaterThan(after.minute);
    }
    expect(after.resources.salvage).toBe(colony.resources.salvage + out.salvage);
  });

  it('a story fight leaves its rooms at least partly whole', () => {
    const s = quiet(battle('pale_cutter', 'weak'));
    for (const r of s.rooms) Object.assign(r, { integrity: 0, wrecked: true });
    for (const p of s.crew) p.worth.engineering = 0;
    s.jump = 1e9;
    stepShipBattle(s);
    const out = shipBattleOutcome(s)!;
    expect(out.result).toBe('escaped');
    expect(out.rooms.length).toBe(s.rooms.length);
    for (const r of out.rooms) expect(r.integrity).toBe(ENEMIES.pale_cutter.keepRoomsAt / 10);
  });

  it('every enemy and its rooms have their words', () => {
    for (const def of Object.values(ENEMIES)) {
      expect(hasKey(def.nameKey)).toBe(true);
      for (const kind of def.rooms) expect(hasKey(`shipbattle.enemy_room.${kind}`)).toBe(true);
    }
  });
});

function createFor(colony: ReturnType<typeof shipColony>): ShipBattleState {
  return createShipBattle(shipBattleSetup(colony, 'aegis_harrier'), 1);
}
