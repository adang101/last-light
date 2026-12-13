/**
 * The colony simulation: fixed one-minute steps, deterministic, pure. `simulate(s, a)` then
 * `simulate(result, b)` equals `simulate(s, b)` because every step depends only on the state it starts from.
 *
 * Step order (bible: colony rules): 1 construction and dig, 2 power, 3 production, 4 upkeep, 5 morale, 6 cryo.
 * Rates in the balance file are per hour; a step covers STEP_MINUTES, so they are divided by 60.
 */
import {
  CRYO_CAP,
  CRYO_PER_DAY,
  FAST_BUILDER_SKILL,
  FAST_BUILDER_SPEED,
  MAX_OFFLINE_MINUTES,
  MORALE_BED,
  MORALE_DRIFT_PER_HOUR,
  MORALE_FED,
  MORALE_HUNGRY,
  MORALE_MAX,
  MORALE_NO_BED,
  MORALE_STRIKE,
  MORALE_TARGET_BASE,
  RATIONS_PER_COLONIST_HOUR,
  STEP_MINUTES,
  TRAY_HOURS,
} from '../../data/colony/balance';
import { bedCount, buildRuntime, fullRatePerHour, trayResource } from './core';
import type { RoomRt } from './core';
import { mergeFinished } from './merge';
import { powerOfRuntime } from './power';
import { cloneState, dayOf } from './state';
import type { ColonyEvent, ColonyState } from './types';

export interface SimResult {
  state: ColonyState;
  events: ColonyEvent[];
}

const HOUR = 60;

export function simulate(state: ColonyState, toMinute: number): SimResult {
  const s = cloneState(state);
  const events: ColonyEvent[] = [];
  const span = toMinute - s.minute;
  if (span <= 0) return { state: s, events };

  const steps = Math.floor(Math.min(span, MAX_OFFLINE_MINUTES) / STEP_MINUTES);
  const stepHours = STEP_MINUTES / HOUR;
  const drift = MORALE_DRIFT_PER_HOUR * stepHours;
  // Rations eaten by minute m in total: floor(m x colonists x rate / 60), whole and clock-independent.
  const eatenBy = (minute: number): number =>
    Math.floor((minute * s.colonists.length * RATIONS_PER_COLONIST_HOUR) / HOUR);

  let rts: RoomRt[] = buildRuntime(s);
  let beds = bedCount(s.rooms);
  const refresh = (): void => {
    rts = buildRuntime(s);
    beds = bedCount(s.rooms);
  };

  const striking = s.colonists.map((c) => c.morale < MORALE_STRIKE);
  let shutKey = s.rooms
    .filter((r) => !r.powered)
    .map((r) => r.id)
    .sort()
    .join(',');
  let eaten = eatenBy(s.minute);

  for (let step = 0; step < steps; step++) {
    s.minute += STEP_MINUTES;
    const now = s.minute;

    // 1. Construction and digging.
    let changed = false;
    for (const rt of rts) {
      const con = rt.room.construction;
      if (!con) continue;
      const builder = s.colonists.find((c) => c.id === con.builderId);
      if (builder && builder.morale < MORALE_STRIKE) continue; // a striking builder does not build
      const fast = builder !== undefined && builder.skills.engineering >= FAST_BUILDER_SKILL;
      con.remaining -= (fast ? FAST_BUILDER_SPEED : 1) * STEP_MINUTES;
      if (con.remaining > 0) continue;
      if (builder) {
        builder.roomId = null;
        builder.building = false;
      }
      delete rt.room.construction;
      changed = true;
      if (con.kind === 'upgrade') {
        rt.room.tier = 2;
        events.push({ type: 'upgrade_done', minute: now, roomId: rt.room.id });
      } else {
        const survivor = mergeFinished(s, rt.room.id);
        events.push({ type: 'build_done', minute: now, roomId: survivor });
      }
    }
    if (s.dig) {
      s.dig.remaining -= STEP_MINUTES;
      if (s.dig.remaining <= 0) {
        s.layersOpen = s.dig.layer;
        events.push({ type: 'dig_done', minute: now, layer: s.dig.layer });
        delete s.dig;
      }
    }
    if (changed) refresh();

    // 2. Power.
    const power = powerOfRuntime(rts);
    if (power.shutdown.length === 0 && shutKey === '') {
      // nothing changed: every room stays powered
    } else {
      const shut = new Set(power.shutdown);
      for (const rt of rts) rt.room.powered = !shut.has(rt.room.id);
      const key = [...power.shutdown].sort().join(',');
      if (key !== shutKey) {
        if (power.shutdown.length > 0) {
          events.push({ type: 'power_shortage', minute: now, roomIds: [...power.shutdown] });
        } else {
          events.push({ type: 'power_restored', minute: now });
        }
        shutKey = key;
      }
    }

    // 3. Production into trays.
    for (const rt of rts) {
      const resource = trayResource(rt.def);
      const room = rt.room;
      if (resource === undefined || room.construction || !room.powered) continue;
      const perHour = fullRatePerHour(rt);
      if (perHour <= 0) continue;
      const cap = perHour * TRAY_HOURS;
      if (room.tray >= cap) continue;
      room.tray = Math.min(cap, room.tray + perHour * stepHours);
      if (room.tray >= cap) events.push({ type: 'tray_full', minute: now, roomId: room.id });
    }

    // 4. Upkeep. Whole rations: the minute's share is the difference of two floors, so it is exact and
    // depends only on the absolute minute.
    const eatenNow = eatenBy(now);
    s.resources.rations = Math.max(0, s.resources.rations - (eatenNow - eaten));
    eaten = eatenNow;
    const hungry = s.resources.rations <= 0;
    if (hungry !== s.hungry) {
      s.hungry = hungry;
      events.push({ type: hungry ? 'hungry' : 'fed', minute: now });
    }

    // 5. Morale.
    let messBonus = 0;
    for (const rt of rts) {
      const bonus = rt.def.moraleBonus;
      if (!bonus || rt.room.construction || !rt.room.powered) continue;
      let active = 0;
      for (const w of rt.workers) if (w.morale >= MORALE_STRIKE) active++;
      if (active * 2 >= rt.def.workersPerCell * rt.room.cells) {
        messBonus = Math.max(messBonus, bonus[rt.room.tier - 1] as number);
      }
    }
    const base = MORALE_TARGET_BASE + (s.hungry ? MORALE_HUNGRY : MORALE_FED) + messBonus;
    for (let i = 0; i < s.colonists.length; i++) {
      const c = s.colonists[i]!;
      const target = Math.min(
        MORALE_MAX,
        Math.max(0, base + (i < beds ? MORALE_BED : MORALE_NO_BED)),
      );
      if (c.morale < target) c.morale = Math.min(target, c.morale + drift);
      else if (c.morale > target) c.morale = Math.max(target, c.morale - drift);
      const strike = c.morale < MORALE_STRIKE;
      if (strike !== striking[i]) {
        striking[i] = strike;
        events.push({ type: strike ? 'strike' : 'strike_end', minute: now, colonistId: c.id });
      }
    }

    // 6. Cryo-stock gift at the first step of each new server day.
    const day = dayOf(now);
    if (day > s.lastCryoDay) {
      s.lastCryoDay = day;
      const amount = Math.min(CRYO_PER_DAY, CRYO_CAP - s.resources.cryo);
      if (amount > 0) {
        s.resources.cryo += amount;
        events.push({ type: 'cryo_gift', minute: now, amount });
      }
    }
  }

  // Beyond the offline cap the colony waits.
  if (span > MAX_OFFLINE_MINUTES) s.minute = toMinute;
  return { state: s, events };
}
