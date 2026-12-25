/**
 * First-time tips for the colony view (M2f). Pure: an ordered list of tips, each with a string key and a
 * trigger over the colony state and a little UI context, and an engine that picks at most one tip at a time,
 * shows each once (remembered per device) and keeps quiet while a sheet is open or just after another tip.
 * The scene draws the card (`TipCard`); nothing here touches Phaser.
 */
import { slotsOf } from '../../data/colony/rooms';
import { MORALE_STRIKE, RATIONS_PER_COLONIST_HOUR } from '../../data/colony/balance';
import { bedCount, buildRuntime, fullRatePerHour } from '../../shared/colony/core';
import { isCrew } from '../../shared/colony/colonists';
import { powerStatus } from '../../shared/colony/power';
import { belowAMine, nothingMining } from '../../shared/eden/income';
import { hasFlag } from '../../shared/campaign/state';
import { WREN_SIGNAL_FLAG } from '../../shared/signal/actions';
import { signalOn } from '../../shared/signal/state';
import type { ColonyState } from '../../shared/colony/types';
import { isWrecked } from '../../shared/vault/rooms';
import { roomStatuses } from './roomStatus';

export const TIPS_SEEN_KEY = 'lastlight.tips.seen';
export const TIPS_OFF_KEY = 'lastlight.tips.off';

/** Quiet time between the end of one tip and the start of the next, and how long an unread tip stays up. */
export const TIP_GAP_MS = 25_000;
export const TIP_LIFETIME_MS = 30_000;
/** The welcome tip waits this long after the colony appears so the view has settled. */
export const WELCOME_DELAY_MS = 1500;
/** The "tap a room" tip comes once the player has looked around this long without opening a room. */
export const TAP_ROOM_DELAY_MS = 20_000;

export type TipId =
  | 'signal'
  | 'calls'
  | 'welcome'
  | 'tap_room'
  | 'power_short'
  | 'power_wrecked'
  | 'rations'
  | 'strike'
  | 'beds'
  | 'alloys'
  | 'trays'
  | 'idle'
  | 'power_close'
  | 'build_done';

/** What the view knows that the colony state does not. */
export interface TipContext {
  /** A sheet, menu, roster or placement mode is open: no new tips. */
  busy: boolean;
  /** Milliseconds the colony view has been up. */
  elapsedMs: number;
  /** The player has opened a room or colonist this session. */
  hasSelected: boolean;
  /** A room finished building this session. */
  builtSomething: boolean;
}

export interface TipDef {
  id: TipId;
  /** The view must have been up this long before the tip shows. A tip that is not yet due does not hold the others back. */
  delayMs?: number;
  /**
   * A story beat the colony remembers (a campaign flag its `when` reads), not the device: it is not on the device's seen
   * list and "Skip tips" does not silence it.
   */
  colonyBeat?: boolean;
  /** String key of the text (`colony.tip.<id>`). */
  key: string;
  when: (state: ColonyState, ctx: TipContext) => boolean;
}

/** Rations per hour the colony eats minus what its running Hydroponics rooms make. */
export function rationsNetPerHour(state: ColonyState): number {
  let made = 0;
  for (const rt of buildRuntime(state)) {
    if (rt.room.construction || !rt.room.powered) continue;
    if (rt.def.produces?.resource === 'rations') made += fullRatePerHour(rt);
  }
  // Colonists on Eden eat from their settlement's stockpile, not the ship's stores.
  const crew = state.colonists.filter((c) => c.settlementId === null).length;
  return made - crew * RATIONS_PER_COLONIST_HOUR;
}

/** Workstations nobody stands at, in finished rooms. */
export function openWorkstations(state: ColonyState): number {
  let open = 0;
  for (const rt of buildRuntime(state)) {
    if (rt.room.construction) continue;
    open += Math.max(0, slotsOf(rt.def, rt.room.cells) - rt.workers.length);
  }
  return open;
}

/**
 * No money and none coming: fewer Alloys than a Mine costs and nothing mining. Only once missions are open, since the
 * way out the tip names is a Gather mission.
 */
export function alloysDry(s: ColonyState): boolean {
  if (s.campaign.mode === 'story' && !s.campaign.unlocks.includes('missions')) return false;
  return belowAMine(s.resources.alloys) && nothingMining(s);
}

const tip = (id: TipId, when: TipDef['when'], delayMs?: number, colonyBeat = false): TipDef => ({
  id,
  key: `colony.tip.${id}`,
  when,
  ...(delayMs === undefined ? {} : { delayMs }),
  ...(colonyBeat ? { colonyBeat: true } : {}),
});

/** In priority order: when several are due, the first one wins. */
export const TIPS: readonly TipDef[] = [
  tip('welcome', (_s, c) => c.elapsedMs >= WELCOME_DELAY_MS),
  // Wren's first word about the Signal (M4d): once for the colony (a campaign flag), when Act II has begun.
  tip(
    'signal',
    (s) => signalOn(s) && !hasFlag(s.campaign, WREN_SIGNAL_FLAG),
    WELCOME_DELAY_MS,
    true,
  ),
  // Wren's word on calls from Eden (M4k): an ordinary tip, once on the device, at the first open call.
  tip('calls', (s) => (s.calls?.open.length ?? 0) > 0),
  // a wrecked Reactor is repaired, not built again
  tip('power_wrecked', (s) => {
    const p = powerStatus(s);
    return p.demand > p.supply && s.rooms.some((r) => r.type === 'reactor' && isWrecked(r));
  }),
  tip('power_short', (s) => {
    const p = powerStatus(s);
    return p.demand > p.supply && !s.rooms.some((r) => r.type === 'reactor' && isWrecked(r));
  }),
  tip('rations', (s) => {
    if (s.hungry) return true;
    const net = rationsNetPerHour(s);
    // less than a day of stock left at the current rate
    return net < 0 && s.resources.rations < -net * 24;
  }),
  tip('strike', (s) => s.colonists.some((c) => c.morale < MORALE_STRIKE)),
  tip('beds', (s) => s.colonists.filter((c) => c.settlementId === null).length > bedCount(s.rooms)),
  tip('alloys', alloysDry),
  tip('trays', (s) => {
    for (const st of roomStatuses(s).values()) if (st.fill !== null && st.fill >= 0.5) return true;
    return false;
  }),
  tip(
    'idle',
    (s) => s.colonists.some((c) => c.roomId === null && isCrew(s, c)) && openWorkstations(s) > 0,
  ),
  tip('tap_room', (_s, c) => !c.hasSelected && c.elapsedMs >= TAP_ROOM_DELAY_MS),
  tip('power_close', (s) => {
    const p = powerStatus(s);
    return p.supply > 0 && p.demand >= p.supply * 0.9;
  }),
  tip('build_done', (_s, c) => c.builtSomething),
];

export function tipById(id: string): TipDef | undefined {
  return TIPS.find((t) => t.id === id);
}

/** The slice of `Storage` the engine uses (so tests need no DOM). */
export interface TipStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function deviceStorage(): TipStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class TipEngine {
  private seen = new Set<string>();
  private off = false;
  private current: { def: TipDef; at: number } | null = null;
  private endedAt = -Infinity;

  constructor(private readonly storage: TipStorage | null = deviceStorage()) {
    try {
      const raw = storage?.getItem(TIPS_SEEN_KEY);
      const list: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) for (const id of list) if (typeof id === 'string') this.seen.add(id);
      this.off = storage?.getItem(TIPS_OFF_KEY) === '1';
    } catch {
      /* unreadable storage or a bad value: start fresh */
    }
  }

  /** The tip on screen now, if any. */
  get active(): TipDef | null {
    return this.current?.def ?? null;
  }

  get disabled(): boolean {
    return this.off;
  }

  hasSeen(id: TipId): boolean {
    return this.seen.has(id);
  }

  /**
   * Call on every tick. Retires a tip nobody read, then, if nothing is showing, nothing is busy and the gap has
   * passed, starts the first due tip that has not been seen. Returns the active tip.
   */
  update(state: ColonyState, ctx: TipContext, nowMs: number): TipDef | null {
    if (this.current && nowMs - this.current.at > TIP_LIFETIME_MS) this.dismiss(nowMs);
    if (this.current || ctx.busy || nowMs - this.endedAt < TIP_GAP_MS) return this.active;
    for (const def of TIPS) {
      // A colony's story beat is on its own: not on the device's seen list, and not silenced by "Skip tips".
      if (
        def.colonyBeat
          ? !def.when(state, ctx)
          : this.off || this.seen.has(def.id) || !def.when(state, ctx)
      )
        continue;
      if (def.delayMs !== undefined && ctx.elapsedMs < def.delayMs) continue; // not yet: the others go on
      this.start(def, nowMs);
      break;
    }
    return this.active;
  }

  /** Show a tip now whatever its trigger (dev helper); it counts as seen. */
  force(id: TipId, nowMs: number): TipDef | null {
    const def = tipById(id);
    if (!def) return null;
    this.start(def, nowMs);
    return def;
  }

  /** "Got it": close the card; the gap before the next tip starts now. */
  dismiss(nowMs: number): void {
    if (!this.current) return;
    this.current = null;
    this.endedAt = nowMs;
  }

  /** "Skip tips": close the card and never show another on this device. */
  skipAll(): void {
    this.current = null;
    this.off = true;
    this.write(TIPS_OFF_KEY, '1');
  }

  /** Forget everything (dev helper): all tips and the skip choice come back. */
  reset(): void {
    this.current = null;
    this.seen.clear();
    this.off = false;
    this.endedAt = -Infinity;
    try {
      this.storage?.removeItem(TIPS_SEEN_KEY);
      this.storage?.removeItem(TIPS_OFF_KEY);
    } catch {
      /* storage unavailable */
    }
  }

  private start(def: TipDef, nowMs: number): void {
    this.current = { def, at: nowMs };
    if (def.colonyBeat) return;
    this.seen.add(def.id);
    this.write(TIPS_SEEN_KEY, JSON.stringify([...this.seen]));
  }

  private write(key: string, value: string): void {
    try {
      this.storage?.setItem(key, value);
    } catch {
      /* storage unavailable: tips may repeat next visit */
    }
  }
}
