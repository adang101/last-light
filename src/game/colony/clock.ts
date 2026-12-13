/**
 * The colony's time source. The rules only ever see whole minutes, and the game must never trust the
 * device clock for timers (bible: "Time and offline progress"), so everything goes through this seam.
 * `ServerClock` (server time plus a monotonic offset) is what the game uses; `DeviceClock` stays for tests.
 */
export interface ColonyClock {
  /** Whole minutes of colony time (`Math.floor(serverMs / 60_000)`). */
  nowMinute(): number;
}

const MS_PER_MINUTE = 60_000;

/**
 * The colony's clock: the server's time at the last sync plus the monotonic time elapsed since. It never
 * reads `Date.now`, so changing the device clock changes nothing. It never runs backwards, and resyncs on
 * every sync response (a response arrives after the server stamped it, so the clock lags by the latency
 * and is never ahead of the server).
 */
export class ServerClock implements ColonyClock {
  private anchorServerMs = 0;
  private anchorMono = 0;
  private last = Number.NEGATIVE_INFINITY;

  constructor(
    serverMs: number,
    private readonly mono: () => number = () => performance.now(),
  ) {
    this.resync(serverMs);
  }

  resync(serverMs: number): void {
    this.anchorServerMs = serverMs;
    this.anchorMono = this.mono();
  }

  nowMs(): number {
    return this.anchorServerMs + (this.mono() - this.anchorMono);
  }

  nowMinute(): number {
    this.last = Math.max(this.last, Math.floor(this.nowMs() / MS_PER_MINUTE));
    return this.last;
  }
}

/** Minutes from the device clock. Only for tests and the local dev backend's first fallback. */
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
