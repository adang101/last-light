/**
 * The colony's time source. The rules only ever see whole minutes, and the game must never trust the
 * device clock for timers (bible: "Time and offline progress"), so everything goes through this seam.
 * M2b replaces `DeviceClock` with the server-offset clock; nothing else changes.
 */
export interface ColonyClock {
  /** Whole minutes of colony time (`Math.floor(serverMs / 60_000)`). */
  nowMinute(): number;
}

const MS_PER_MINUTE = 60_000;

/** Minutes from the device clock. Stand-in until the server clock lands (M2b). */
export class DeviceClock implements ColonyClock {
  constructor(private readonly nowMs: () => number = Date.now) {}

  nowMinute(): number {
    return Math.floor(this.nowMs() / MS_PER_MINUTE);
  }
}

/** Dev-only: runs `speed` times faster than the base clock from the moment it is created. */
export class AcceleratedClock implements ColonyClock {
  private readonly startMs: number;

  constructor(
    private readonly speed: number,
    private readonly nowMs: () => number = Date.now,
  ) {
    this.startMs = nowMs();
  }

  nowMinute(): number {
    return Math.floor((this.startMs + (this.nowMs() - this.startMs) * this.speed) / MS_PER_MINUTE);
  }
}

export const MAX_COLONY_SPEED = 100_000;

/**
 * Speed multiplier from `?colonySpeed=N`. Only honoured in dev builds; anything missing, invalid or
 * not above 1 gives 1.
 */
export function parseColonySpeed(search: string, dev: boolean): number {
  if (!dev) return 1;
  const raw = new URLSearchParams(search).get('colonySpeed');
  if (raw === null || raw.trim() === '') return 1;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 1) return 1;
  return Math.min(n, MAX_COLONY_SPEED);
}

export interface ClockSetup {
  clock: ColonyClock;
  /** 1 for the real clock. Above 1 the colony is a throwaway test run: it is not saved. */
  speed: number;
}

export function createColonyClock(
  search: string,
  dev: boolean,
  nowMs: () => number = Date.now,
): ClockSetup {
  const speed = parseColonySpeed(search, dev);
  return {
    speed,
    clock: speed > 1 ? new AcceleratedClock(speed, nowMs) : new DeviceClock(nowMs),
  };
}
