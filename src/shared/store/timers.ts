/**
 * Every timer Cryo-stock or an ad may shorten (bible: "Store and rewarded ads"), and no other: builds (rooms, decks,
 * Eden improvements), upgrades (rooms, the hull rooms), research, crafting, healing, repairs (rooms, Hangar units),
 * the shuttle's repair and rebuild, a wake's thaw, and a squad's way home. Never a way out, time on target, fatigue,
 * training, a respec, a convoy, a warning or an ash restoration.
 *
 * A speed-up leaves at least a minute, so the simulation (never the action) finishes the timer: the split of time
 * does not matter, and nothing that happens at completion can happen early or twice.
 */
import { FORWARD_SECTIONS } from '../../data/colony/shipGrid';
import {
  BUILD_MINUTES_BY_CELLS,
  DIG_MINUTES_PER_LAYER,
  FAST_BUILDER_SKILL,
  FAST_BUILDER_SPEED,
  TIER3_MINUTES,
  UPGRADE_MINUTES,
} from '../../data/colony/balance';
import { IMPROVE_FAST_SKILL, IMPROVE_FAST_SPEED } from '../../data/eden/balance';
import { THAW_MINUTES } from '../../data/eden/cryo';
import { REBUILD_MINUTES, REPAIR_MINUTES } from '../../data/eden/shuttle';
import { SUPPORT_REPAIR_MINUTES } from '../../data/ground/balance';
import { SPEED_FLOOR_DIVISOR } from '../../data/store';
import { interceptionOdds } from '../eden/shuttle';
import { getRoomDef, pricedCells } from '../../data/colony/rooms';
import type { ColonyState, Room } from '../colony/types';
import { fixedUpgrade } from '../soldiers/actions';
import { isRunning } from '../soldiers/gear';
import { repairMinutes } from '../vault/actions';
import type { SpeedLedger } from './types';

export type TimerKind =
  | 'build'
  | 'upgrade'
  | 'repair'
  | 'dig'
  | 'eden_build'
  | 'research'
  | 'craft'
  | 'hull_upgrade'
  | 'thaw'
  | 'healing'
  | 'hangar_repair'
  | 'shuttle_repair'
  | 'shuttle_rebuild'
  | 'squad_home';

export interface Timer {
  /** Names the timer in `speedUp` (and in an ad's reward). */
  key: string;
  kind: TimerKind;
  /** Minutes until it finishes at its present pace. */
  left: number;
  /** Minutes a speed-up may still remove: 0 at the quarter floor or in the last minute. */
  removable: number;
}

export interface TimerHandle extends Timer {
  /** Remove `minutes` (a whole number from 1 to `removable`). Changes the state it was listed from. */
  remove: (minutes: number) => void;
}

/** How much of a timer of `full` minutes, with `sped` already removed and `left` to go, may still be removed. */
function allowance(full: number, sped: number, left: number): number {
  const floor = Math.floor((full * (SPEED_FLOOR_DIVISOR - 1)) / SPEED_FLOOR_DIVISOR);
  return Math.max(0, Math.min(floor - sped, left - 1));
}

/** A timer that counts work down: `work` left out of `full`, done `pace` a minute. */
function countdown(
  key: string,
  kind: TimerKind,
  work: number,
  full: number,
  sped: number,
  pace: number,
  write: (work: number, sped: number) => void,
): TimerHandle {
  return {
    key,
    kind,
    left: Math.ceil(work / pace),
    removable: Math.floor(allowance(full, sped, work) / pace),
    remove: (minutes) => {
      const off = Math.floor(minutes * pace);
      write(work - off, sped + off);
    },
  };
}

/**
 * A timer kept as an end minute. `full` is its full length where the rules know it; otherwise what was left at its
 * first speed-up, which is never more than the true length, so the quarter floor still holds.
 */
function deadline(
  key: string,
  kind: TimerKind,
  now: number,
  until: number,
  full: number | null,
  ledger: SpeedLedger | undefined,
  write: (until: number, ledger: SpeedLedger) => void,
): TimerHandle {
  const left = until - now;
  const same = ledger !== undefined && until <= ledger.until;
  const length = same ? ledger.full : (full ?? left);
  const removed = same ? ledger.removed : 0;
  return {
    key,
    kind,
    // A Medbay leaves fractions of a minute: what is shown and what is removed stay whole.
    left: Math.ceil(left),
    removable: Math.floor(allowance(length, removed, left)),
    remove: (minutes) =>
      write(until - minutes, { full: length, removed: removed + minutes, until: until - minutes }),
  };
}

/** A construction's full work, from the room it stands in. */
function roomWork(s: ColonyState, room: Room): number {
  const kind = room.construction!.kind;
  if (kind === 'build')
    return BUILD_MINUTES_BY_CELLS[pricedCells(getRoomDef(room.type), room.cells) - 1] as number;
  if (kind === 'repair') return repairMinutes(s);
  if (getRoomDef(room.type).fixed) return fixedUpgrade(room.tier)?.minutes ?? UPGRADE_MINUTES;
  return room.tier === 2 ? TIER3_MINUTES : UPGRADE_MINUTES;
}

/** The running timers a speed-up may touch, in a fixed order. Waiting queue entries have no timer yet. */
export function speedTimers(s: ColonyState): TimerHandle[] {
  const out: TimerHandle[] = [];
  const now = s.minute;

  for (const room of s.rooms) {
    const con = room.construction;
    if (!con) continue;
    const builder = s.colonists.find((c) => c.id === con.builderId);
    const fast = builder !== undefined && builder.skills.engineering >= FAST_BUILDER_SKILL;
    out.push(
      countdown(
        `room:${room.id}`,
        con.kind,
        con.remaining,
        roomWork(s, room),
        con.sped ?? 0,
        fast ? FAST_BUILDER_SPEED : 1,
        (work, sped) => {
          con.remaining = work;
          con.sped = sped;
        },
      ),
    );
  }

  const dig = s.dig;
  if (dig) {
    const full =
      dig.section !== undefined
        ? FORWARD_SECTIONS.find((f) => f.id === dig.section)!.minutes
        : DIG_MINUTES_PER_LAYER * dig.layer;
    out.push(
      countdown('dig', 'dig', dig.remaining, full, dig.sped ?? 0, 1, (work, sped) => {
        dig.remaining = work;
        dig.sped = sped;
      }),
    );
  }

  for (const st of s.eden.settlements) {
    const job = st.job;
    if (!job) continue;
    const fast = s.colonists.some(
      (c) => c.settlementId === st.id && c.skills.engineering >= IMPROVE_FAST_SKILL,
    );
    out.push(
      countdown(
        `eden:${st.id}`,
        'eden_build',
        job.remaining,
        // Without it (a job older than the store), what is known of the job: never more than its true length.
        job.total ?? job.remaining + (job.sped ?? 0),
        job.sped ?? 0,
        fast ? IMPROVE_FAST_SPEED : 1,
        (work, sped) => {
          job.remaining = work;
          job.sped = sped;
        },
      ),
    );
  }

  for (const a of s.research.active) {
    out.push(
      countdown(
        `research:${a.id}`,
        'research',
        a.remaining,
        a.total,
        a.sped ?? 0,
        1,
        (work, sped) => {
          a.remaining = work;
          a.sped = sped;
        },
      ),
    );
  }

  for (const job of s.military.queue) {
    if (!isRunning(s, job)) continue;
    out.push(
      countdown(
        `craft:${job.id}`,
        'craft',
        job.remaining,
        job.total,
        job.sped ?? 0,
        1,
        (work, sped) => {
          job.remaining = work;
          job.sped = sped;
        },
      ),
    );
  }

  for (const id of ['shuttle_bay', 'cryo_bay'] as const) {
    const up = s.military.hull[id].upgrading;
    if (!up) continue;
    const full = fixedUpgrade(s.military.hull[id].tier)?.minutes ?? up.remaining;
    out.push(
      countdown(`hull:${id}`, 'hull_upgrade', up.remaining, full, up.sped ?? 0, 1, (work, sped) => {
        up.remaining = work;
        up.sped = sped;
      }),
    );
  }

  const thaw = s.military.hull.cryo_bay.thawing;
  if (thaw) {
    out.push(
      countdown('thaw', 'thaw', thaw.remaining, THAW_MINUTES, thaw.sped ?? 0, 1, (work, sped) => {
        thaw.remaining = work;
        thaw.sped = sped;
      }),
    );
  }

  for (const c of s.colonists) {
    const injured = c.injuredUntil ?? 0;
    const wounded = c.soldier?.woundedUntil ?? 0;
    const until = Math.max(injured, wounded);
    if (until <= now) continue;
    out.push(
      deadline(`heal:${c.id}`, 'healing', now, until, null, c.healSped, (to, ledger) => {
        if (injured > now) c.injuredUntil = Math.min(injured, to);
        if (c.soldier && wounded > now) c.soldier.woundedUntil = Math.min(wounded, to);
        c.healSped = ledger;
      }),
    );
  }

  s.ground.repair.forEach((r) => {
    if (r.readyAt <= now) return;
    out.push(
      deadline(
        `hangar:${r.item}:${r.readyAt}`,
        'hangar_repair',
        now,
        r.readyAt,
        SUPPORT_REPAIR_MINUTES,
        r.sped,
        (to, ledger) => {
          // A new entry, not a changed one: clones of the state share nothing that changes.
          s.ground.repair = s.ground.repair.map((x) =>
            x === r ? { ...x, readyAt: to, sped: ledger } : x,
          );
        },
      ),
    );
  });

  const hulls = [s.eden.shuttle, s.eden.shuttle.second];
  hulls.forEach((hull, i) => {
    if (!hull || hull.destroyed) return;
    if (hull.readyAt > now) {
      // A salvage rebuild takes longer than this, so the floor computed from it still holds.
      out.push(
        deadline(
          `shuttle:${i + 1}`,
          'shuttle_rebuild',
          now,
          hull.readyAt,
          REBUILD_MINUTES,
          hull.rebuildSped,
          (to, ledger) => {
            hull.readyAt = to;
            hull.rebuildSped = ledger;
          },
        ),
      );
    } else if (hull.flyAt !== null && hull.flyAt > now) {
      // A damaged shuttle's late run. Only the repair comes off; the dice stay those of the minute it was due
      // (`rollAt`), so paying cannot reroll the interception.
      const flyAt = hull.flyAt;
      out.push(
        deadline(
          `shuttle:${i + 1}`,
          'shuttle_repair',
          now,
          flyAt,
          REPAIR_MINUTES,
          hull.repairSped,
          (to, ledger) => {
            hull.rollAt ??= flyAt;
            if (!hull.rollThreat) {
              const which = i === 0 ? 1 : 2;
              const { base, vigil, dark } = interceptionOdds(
                s,
                now,
                false,
                'standard',
                which,
              ).parts;
              hull.rollThreat = { base, vigil, dark };
            }
            hull.flyAt = to;
            hull.repairSped = ledger;
          },
        ),
      );
    }
  });

  for (const m of s.missions) {
    const returnAt = m.returnAt;
    if (m.status !== 'returning' || returnAt === null || returnAt <= now) continue;
    const left = returnAt - now;
    // A Cinder drop walks home, so without its recorded length nothing longer than what is left is known.
    const full = Math.max(m.homeMinutes ?? (m.drop ? left : m.travelBack), left);
    out.push(
      countdown(`squad:${m.id}`, 'squad_home', left, full, m.homeSped ?? 0, 1, (work, sped) => {
        m.returnAt = now + work;
        m.homeSped = sped;
        if (m.drop) m.homeMinutes ??= full;
      }),
    );
  }

  // Cinders walking home after dropping to a defense: one timer for those due back together, who share a shuttle.
  // Each keeps their own ledger and the strictest one decides, so teams sped onto the same minute reset no floor.
  const teams = new Set<number>();
  for (const c of s.colonists) {
    const homeAt = c.soldier?.homeAt;
    if (homeAt === undefined || homeAt <= now || teams.has(homeAt)) continue;
    teams.add(homeAt);
    const members = s.colonists
      .filter((x) => x.soldier?.homeAt === homeAt)
      .map((x) =>
        deadline(
          `drop:${c.id}`,
          'squad_home',
          now,
          homeAt,
          null,
          x.soldier!.dropSped,
          (to, ledger) => {
            x.soldier!.homeAt = to;
            x.soldier!.dropSped = ledger;
          },
        ),
      );
    out.push({
      ...members[0]!,
      removable: Math.min(...members.map((m) => m.removable)),
      remove: (minutes) => members.forEach((m) => m.remove(minutes)),
    });
  }
  return out;
}

export const speedTimer = (s: ColonyState, key: string): TimerHandle | undefined =>
  speedTimers(s).find((t) => t.key === key);
