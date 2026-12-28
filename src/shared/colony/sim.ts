/**
 * The colony simulation: fixed one-minute steps, deterministic, pure. `simulate(s, a)` then
 * `simulate(result, b)` equals `simulate(s, b)` because every step depends only on the state it starts from.
 *
 * Step order (bible: colony rules): 1 construction and dig, 2 power, 3 production, 4 upkeep, 5 morale, 6 cryo,
 * 7 Eden (M3b1: settlements, improvements, the shuttle; see shared/eden/sim.ts), 8 missions (M3c: squads, see
 * shared/missions/sim.ts), 9 the Aegis (M3d: the Alert, counterattacks, Contested hexes; see shared/aegis), 10 the
 * vault (M3e: Vigil lances, incidents, wrecks, healing; see shared/vault), 11 the campaign (M3e part 2), 12 research
 * (M4a: the queue, finished nodes, breakthroughs; see shared/research), 13 soldiers (M4b: crafting, training,
 * the hull rooms; see shared/soldiers), 14 the lost wing (M4j), 15 the Signal (M4d). Colonists living on Eden are not
 * aboard: ship upkeep and beds count only the ship's colonists, and Eden's own step feeds and houses the rest.
 * Rates in the balance file are per hour; a step covers STEP_MINUTES, so they are divided by 60.
 */
import { stepHangar } from '../hangar/step';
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
import { slotsOf } from '../../data/colony/rooms';
import { nextDeparture } from '../eden/generate';
import { stepAegis } from '../aegis/counterattack';
import { edenBedHolders, edenIndex } from '../eden/rules';
import { stepCryo } from '../eden/cryo';
import { stepEden } from '../eden/sim';
import { stepMissions } from '../missions/sim';
import { stepCampaign } from '../campaign/step';
import { stepCalls } from '../calls/step';
import { moraleBonusMult } from '../research/effects';
import { stepResearch } from '../research/step';
import { stepKindlings } from '../kindlings/states';
import { shuttlePeriod } from '../kindlings/pilots';
import { stepSignal } from '../signal/step';
import { stepGround } from '../ground/step';
import { stepSoldiers } from '../soldiers/step';
import { stepVault } from '../vault/step';
import { autoAssignColonists } from './autoassign';
import { bedCount, buildRuntime, fullRatePerHour, trayResource } from './core';
import type { RoomRt } from './core';
import { mergeFinished } from './merge';
import { powerOfRuntime } from './power';
import { cloneState, dayOf } from './state';
import type { ColonyEvent, ColonyState, Tier } from './types';

export interface SimResult {
  state: ColonyState;
  events: ColonyEvent[];
}

const HOUR = 60;

export function simulate(state: ColonyState, toMinute: number): SimResult {
  const s = cloneState(state);
  const events: ColonyEvent[] = [];
  // The prologue (M4j) happens before the clock starts: the colony's minute stays where it was until the Eden ambush ends.
  if (s.campaign.opening) return { state: s, events };
  const span = toMinute - s.minute;
  if (span <= 0) {
    s.eden.shuttle.nextRun = nextDeparture(s.eden.shuttle, s.minute, shuttlePeriod(s));
    return { state: s, events };
  }

  const steps = Math.floor(Math.min(span, MAX_OFFLINE_MINUTES) / STEP_MINUTES);
  const stepHours = STEP_MINUTES / HOUR;
  const drift = MORALE_DRIFT_PER_HOUR * stepHours;
  // Rations eaten by minute m in total: floor(m x ship colonists x rate / 60), whole and clock-independent.
  // Colonists on Eden eat from their settlement's stockpile instead.
  const shipPopulation = (): number => s.colonists.filter((c) => c.settlementId === null).length;
  let shipPop = shipPopulation();
  const eatenBy = (minute: number): number =>
    Math.floor((minute * shipPop * RATIONS_PER_COLONIST_HOUR) / HOUR);
  const index = edenIndex(s.eden);

  let rts: RoomRt[] = buildRuntime(s);
  let moraleMult = moraleBonusMult(s);
  let beds = bedCount(s.rooms);
  const refresh = (): void => {
    rts = buildRuntime(s);
    beds = bedCount(s.rooms);
    moraleMult = moraleBonusMult(s);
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
    let repaired = false;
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
        rt.room.tier = (rt.room.tier + 1) as Tier; // 1 to 2, or (M4a, behind research) 2 to 3
        events.push({ type: 'upgrade_done', minute: now, roomId: rt.room.id });
      } else if (con.kind === 'repair') {
        // A repaired room is whole again; the idle crew (the room's old hands among them) take its places.
        delete rt.room.integrity;
        delete rt.room.down;
        events.push({ type: 'room_repaired', minute: now, roomId: rt.room.id });
        repaired = true;
        changed = true;
      } else {
        const survivor = mergeFinished(s, rt.room.id);
        events.push({ type: 'build_done', minute: now, roomId: survivor });
      }
    }
    if (s.dig) {
      s.dig.remaining -= STEP_MINUTES;
      if (s.dig.remaining <= 0) {
        if (s.dig.section !== undefined) {
          s.sectionsOpen++;
          events.push({ type: 'section_opened', minute: now, section: s.dig.section });
        } else {
          s.layersOpen = s.dig.layer;
          events.push({ type: 'dig_done', minute: now, layer: s.dig.layer });
        }
        delete s.dig;
      }
    }
    if (repaired) {
      autoAssignColonists(
        s,
        new Set(s.colonists.filter((c) => c.roomId === null && !c.building).map((c) => c.id)),
      );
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
      if (resource === undefined || room.construction || !room.powered || room.down) continue;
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
    // The best Mess Hall, and on top of it the best Rec Deck (M4f): each kind counts once.
    let messBonus = 0;
    let recBonus = 0;
    for (const rt of rts) {
      const bonus = rt.def.moraleBonus;
      if (!bonus || rt.room.construction || !rt.room.powered || rt.room.down) continue;
      let active = 0;
      for (const w of rt.workers) if (w.morale >= MORALE_STRIKE) active++;
      if (active * 2 >= slotsOf(rt.def, rt.room.cells)) {
        const gain = (bonus[rt.room.tier - 1] as number) * moraleMult;
        if (rt.def.id === 'rec_deck') recBonus = Math.max(recBonus, gain);
        else messBonus = Math.max(messBonus, gain);
      }
    }
    const base =
      MORALE_TARGET_BASE + (s.hungry ? MORALE_HUNGRY : MORALE_FED) + messBonus + recBonus;
    // A colonist on Eden takes hunger and housing from their settlement; the ship's Mess Hall and beds do not reach.
    const homes = new Map<string, number>();
    const edenBeds = edenBedHolders(s); // beds per colonist: the first `housing` by id
    for (const home of s.eden.settlements) {
      homes.set(home.id, MORALE_TARGET_BASE + (home.hungry ? MORALE_HUNGRY : MORALE_FED));
    }
    let shipSeat = 0;
    for (let i = 0; i < s.colonists.length; i++) {
      const c = s.colonists[i]!;
      const home = c.settlementId === null ? undefined : homes.get(c.settlementId);
      const colonistBase = home ?? base;
      const bed = c.settlementId !== null ? edenBeds.has(c.id) : shipSeat++ < beds;
      const target = Math.min(
        MORALE_MAX,
        Math.max(0, colonistBase + (bed ? MORALE_BED : MORALE_NO_BED)),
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

    // 7. Eden. A shuttle run can move colonists, which changes what the ship eats: the running total of rations
    // eaten is then restarted from the new crew size (the same restart each call makes when it begins).
    if (stepEden(s, now, events, index)) {
      shipPop = shipPopulation();
      eaten = eatenBy(now);
      striking.length = 0; // a colonist lost on a shot-down run shifts the order the strike bookkeeping uses
      for (const c of s.colonists) striking.push(c.morale < MORALE_STRIKE);
      refresh(); // returning colonists were seated: the room runtime must see them
    }

    // 8. Missions (M3c): squads travel, fight and come home. A fallen soldier leaves the colony, which changes
    // what the ship eats and shifts the colonist order the strike bookkeeping is indexed by.
    if (stepMissions(s, now, events)) {
      shipPop = shipPopulation();
      eaten = eatenBy(now);
      striking.length = 0;
      for (const c of s.colonists) striking.push(c.morale < MORALE_STRIKE);
      refresh(); // a recovery brings officers aboard and seats them
    }

    // 9. The Aegis (M3d): the Alert follows Footprint, counterattacks fall and are answered, Contested hexes count
    // down. A lost settlement sends its colonists back aboard, and a hand-played defense can lose a soldier.
    if (stepAegis(s, now, events)) {
      shipPop = shipPopulation();
      eaten = eatenBy(now);
      striking.length = 0;
      for (const c of s.colonists) striking.push(c.morale < MORALE_STRIKE);
      refresh();
    }

    // 10. The vault (M3e): lances, incidents, wrecks, patching, healing. Sending and returning crew moves colonists
    // between rooms, so the room runtime is rebuilt when it did.
    // A boarder's death removes a colonist, which changes what the ship eats (as in the steps above).
    const aboard = s.colonists.length;
    if (stepVault(s, now, events)) refresh();
    if (s.colonists.length !== aboard) {
      shipPop = shipPopulation();
      eaten = eatenBy(now);
      striking.length = 0;
      for (const c of s.colonists) striking.push(c.morale < MORALE_STRIKE);
      refresh();
    }

    // 11. The campaign (M3e part 2): chapters, story missions and attacks, events, the wake, Hold the Landfall. Colonists
    // who come aboard (the pod, the wake) change what the ship eats.
    if (stepCampaign(s, now, events)) {
      shipPop = shipPopulation();
      eaten = eatenBy(now);
      striking.length = 0;
      for (const c of s.colonists) striking.push(c.morale < MORALE_STRIKE);
      refresh();
    }

    // Calls from Eden (M4k): expired ones close, the next one opens. People a call brought home came with step 8.
    stepCalls(s, now, events);

    // 12. Research (M4a): the queue runs, finished nodes take effect (Hydroponics II and Morale Programs change what
    // steps 3 and 5 read, so the cached room runtime is rebuilt).
    if (stepResearch(s, now, events)) refresh();

    // 13. Soldiers (M4b): crafting queues, Training Range XP, the Shuttle Bay's and Cryo Bay's upgrades; a standard
    // wake's sleepers thaw here (M4f), which changes what the ship eats.
    stepSoldiers(s, now, events);
    if (stepCryo(s, now, events)) {
      shipPop = shipPopulation();
      eaten = eatenBy(now);
      striking.length = 0;
      for (const c of s.colonists) striking.push(c.morale < MORALE_STRIKE);
      refresh();
    }

    // 14. The lost wing (M4j): wrecks and pods whose hex was revealed this minute are Located and found.
    stepKindlings(s, now, events, index);

    // 15. The Signal (M4d, Act II): sweeps pass, Detection follows Signature. Inert in Act I.
    stepSignal(s, now, events);

    // 16. The ground war (M4e): Weapons Deck Charge, the day's Cinder drops, courses, Hangar repairs.
    stepGround(s, now, events);

    // 17. The craft (K8): a Kindling's repair ends.
    stepHangar(s, now, events);
  }

  // Beyond the offline cap the colony waits.
  if (span > MAX_OFFLINE_MINUTES) s.minute = toMinute;
  s.eden.shuttle.nextRun = nextDeparture(s.eden.shuttle, s.minute, shuttlePeriod(s)); // always the next multiple after now, whatever happened
  return { state: s, events };
}
