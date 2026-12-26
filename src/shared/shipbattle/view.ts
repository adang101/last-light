/**
 * The read model of a battle: everything a screen draws comes from here. It never changes the state. What the sensors
 * do not show is absent, so a screen cannot draw it by mistake.
 */
import { EMBER_WEAPONS, FULL, INJURED_BELOW, SYSTEM_MAX } from '../../data/shipbattle/balance';
import { orderError } from './orders';
import {
  arrived,
  availablePips,
  bridgeHands,
  bridgeState,
  condition,
  crewAt,
  enemyDef,
  enemyEvasion,
  enemyRate,
  enemyScreenMax,
  evasion,
  flakMax,
  holdsOf,
  jumpRate,
  livePower,
  postsOf,
  sensorsLevel,
  weaponPowered,
} from './ship';
import { POWER_SYSTEMS } from './types';
import type { BattleEvent, PowerSystem, ShipBattleState, Shot } from './types';

export interface ShotView {
  id: number;
  side: Shot['side'];
  kind: Shot['kind'];
  weapon: string;
  /** An Ember room id, or an enemy room index as text. */
  target: string;
  /** 0 as it leaves to 1 as it lands. */
  progress: number;
  ticksLeft: number;
  /** Ticks from leaving to landing. */
  flight: number;
}

const share = (n: number, of: number): number => (of <= 0 ? 0 : Math.max(0, Math.min(1, n / of)));

export function shipBattleView(s: ShipBattleState) {
  const def = enemyDef(s);
  const power = livePower(s);
  const sensors = sensorsLevel(s);
  const shots: ShotView[] = s.shots.map((x) => ({
    id: x.id,
    side: x.side,
    kind: x.kind,
    weapon: x.weapon,
    target: x.target,
    progress: share(s.tick - x.fired, x.lands - x.fired),
    ticksLeft: x.lands - s.tick,
    flight: x.lands - x.fired,
  }));
  return {
    tick: s.tick,
    result: s.result,
    events: s.events.map((e) => ({ ...e })) as BattleEvent[],
    shots,
    ember: {
      hull: s.hull,
      hullMax: s.hullMax,
      rooms: s.rooms.map((r) => {
        const coming = shots.filter((x) => x.side === 'enemy' && x.target === r.id);
        return {
          id: r.id,
          type: r.type,
          role: r.role,
          tier: r.tier,
          layer: r.layer,
          x: r.x,
          cells: r.cells,
          integrity: r.integrity / FULL,
          /** As the battle opened. */
          startIntegrity: r.startIntegrity / FULL,
          wrecked: r.wrecked,
          working: condition(r),
          fire: r.fire / FULL,
          breach: r.breach / FULL,
          boarders: r.boarders / FULL,
          venting: r.venting,
          posts: postsOf(r),
          holds: holdsOf(r),
          crewIds: crewAt(s, r).map((p) => p.id),
          /** Ticks until the first shot coming for this room lands, or null. */
          warned: coming.length > 0 ? Math.min(...coming.map((x) => x.ticksLeft)) : null,
          lance: s.lanceRooms.includes(r.id),
          canAnswer: orderError(s, { type: 'answer', roomId: r.id }) === null,
        };
      }),
      crew: s.crew.map((p) => ({
        id: p.id,
        givenKey: p.givenKey,
        familyKey: p.familyKey,
        soldier: p.soldier,
        health: p.health / FULL,
        down: p.down,
        /** Went down at some point; `injured`: they leave the battle hurt. */
        hurt: p.hurt,
        injured: p.hurt || p.health < INJURED_BELOW,
        ...(p.named ? { named: p.named } : {}),
        /** Cells from the first column (the lift is at -0.5) and decks from the surface row. */
        x: p.px / 100,
        y: p.py / 100,
        roomId: p.roomId,
        walking: !arrived(s, p),
      })),
      power: {
        available: availablePips(s),
        pips: { ...power },
        max: { ...SYSTEM_MAX } as Record<PowerSystem, number>,
        free: availablePips(s) - POWER_SYSTEMS.reduce((n, k) => n + power[k], 0),
      },
      flak: { layers: s.flakLayers, max: flakMax(power) },
      evasion: evasion(s, power),
      jump: {
        progress: share(s.jump, def.jump),
        /** Points a tick now, and the seconds left at that rate (null: it is not spooling). */
        rate: jumpRate(s, power),
        secondsLeft: jumpRate(s, power) > 0 ? Math.ceil((def.jump - s.jump) / jumpRate(s, power) / 10) : null, // prettier-ignore
        bridge: bridgeState(s),
        hands: bridgeHands(s),
        shown: !def.script,
      },
      weapons: s.weapons.map((w, i) => {
        const d = EMBER_WEAPONS[i] as (typeof EMBER_WEAPONS)[number];
        return {
          id: w.id,
          kind: d.kind,
          charge: share(w.charge, d.charge),
          target: w.target,
          held: w.held,
          ammo: w.ammo,
          powered: weaponPowered(w.id, power),
        };
      }),
      wing: {
        aboard: s.wingAboard,
        craft: s.wing,
        launched: s.wingAt !== null,
        launchedAt: s.wingAt,
      },
      /** The rooms the ambush's lances are about to strike. */
      lanceRooms: [...s.lanceRooms],
      canBreakOff: orderError(s, { type: 'break_off' }) === null,
      breakingOff: s.breakOffAt === null ? null : Math.max(0, s.breakOffAt - s.tick),
    },
    enemy: {
      id: s.enemyId,
      nameKey: def.nameKey,
      hull: s.enemy.hull,
      hullMax: def.hull,
      evasion: enemyEvasion(s),
      screen: { layers: s.enemy.screen, max: enemyScreenMax(s) },
      /** 0: nothing; 1: charging and crew shown; 2: the next target as well. */
      sensors,
      rooms: s.enemy.rooms.map((r, i) => ({
        index: i,
        kind: r.kind,
        integrity: r.integrity / FULL,
        wrecked: r.wrecked,
        warned: shots.some((x) => x.side === 'ember' && x.target === String(i)),
        repairing: sensors > 0 && s.enemy.repairRoom === i && s.tick >= s.enemy.repairArrives,
      })),
      weapons: def.weapons.map((d, i) => {
        const w = s.enemy.weapons[i] as (typeof s.enemy.weapons)[number];
        return {
          id: d.id,
          kind: d.kind,
          from: d.from,
          /** Percent of its full speed it charges at. */
          rate: enemyRate(s, d.from),
          ...(sensors > 0 ? { charge: share(w.charge, d.charge * 10) } : {}),
          ...(sensors > 1 ? { nextTarget: w.target } : {}),
        };
      }),
    },
  };
}

export type ShipBattleView = ReturnType<typeof shipBattleView>;
