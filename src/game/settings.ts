/** Tiny client-side settings stored in localStorage (no backend round trip needed). */
const REDUCE_MOTION_KEY = 'lastlight.reduceMotion';

/** Reduce-motion: explicit user choice wins, otherwise follow the OS preference. */
export function getReduceMotion(): boolean {
  try {
    const saved = localStorage.getItem(REDUCE_MOTION_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    /* storage unavailable */
  }
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function setReduceMotion(on: boolean): void {
  try {
    localStorage.setItem(REDUCE_MOTION_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
}

export type BattleSpeed = 'x1' | 'x2' | 'skip';
const SPEED_STORAGE_KEY = 'lastlight.battleSpeed';

export function parseBattleSpeed(raw: string | null): BattleSpeed {
  return raw === 'x2' || raw === 'skip' ? raw : 'x1';
}

/** Playback speed (1x, 2x, Skip): persisted so it survives reloads. */
export function getBattleSpeed(): BattleSpeed {
  try {
    return parseBattleSpeed(localStorage.getItem(SPEED_STORAGE_KEY));
  } catch {
    return 'x1';
  }
}

export function setBattleSpeed(speed: BattleSpeed): void {
  try {
    localStorage.setItem(SPEED_STORAGE_KEY, speed);
  } catch {
    /* storage unavailable */
  }
}

/** True when the primary pointer is a finger: keyboard hotkey hints are hidden then. */
export function isTouchPrimary(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Render quality chosen by the automatic FPS fallback (persisted so the next visit starts there). */
export interface QualitySetting {
  dpr: number;
  ambience: boolean;
}
const QUALITY_KEY = 'lastlight.quality';

export function getQuality(): QualitySetting | null {
  try {
    const raw = localStorage.getItem(QUALITY_KEY);
    if (!raw) return null;
    const q = JSON.parse(raw) as Partial<QualitySetting>;
    const dpr = Number(q.dpr);
    if (!Number.isFinite(dpr) || dpr < 1 || dpr > 3) return null;
    return { dpr, ambience: q.ambience !== false };
  } catch {
    return null;
  }
}

export function setQuality(q: QualitySetting): void {
  try {
    localStorage.setItem(QUALITY_KEY, JSON.stringify(q));
  } catch {
    /* storage unavailable */
  }
}

/** The war table's Signature overlay (M4d): shown unless the player hid it. Persisted on the device. */
const SIGNAL_OVERLAY_KEY = 'lastlight.signalOverlay';

export function getSignalOverlay(): boolean {
  try {
    return localStorage.getItem(SIGNAL_OVERLAY_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSignalOverlay(on: boolean): void {
  try {
    localStorage.setItem(SIGNAL_OVERLAY_KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
}

const BOARD_NOTICE_KEY = 'lastlight.boardGrown.';

/** The one-time "the board has grown" notice (M4f), remembered per colony (its seed) on this device. */
export function getBoardNoticeSeen(seed: number): boolean {
  try {
    return localStorage.getItem(BOARD_NOTICE_KEY + seed) === '1';
  } catch {
    return true; // without storage it would come back on every visit
  }
}

export function setBoardNoticeSeen(seed: number): void {
  try {
    localStorage.setItem(BOARD_NOTICE_KEY + seed, '1');
  } catch {
    /* storage unavailable */
  }
}
