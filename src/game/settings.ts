/** Tiny client-side settings stored in localStorage (no backend round trip needed). */
/**
 * The player's options (M4h) have one typed, versionless store: a localStorage key each, read through `readSettings`
 * and written through `writeSetting`, which tells the listeners. An unknown or missing value reads as the default, so
 * old saves need no migration. Without storage (or when a write fails) a choice holds for the session.
 *
 * `ui/theme.ts` draws the palette and high contrast, `ui/fonts.ts` the legible font; what is already on screen changes
 * when its scene starts again. Text size is stored but not yet drawn. None of the four has a Settings row yet.
 */
export type BattleSpeed = 'x1' | 'x2' | 'skip';
/** Mid-mission event windows: standard, doubled, or off (the leader always decides). */
export type RelaxedTimers = 'standard' | 'doubled' | 'off';
export type PaletteId = 'off' | 'deuteranopia' | 'protanopia' | 'tritanopia';

export const TEXT_SIZES = [0.8, 1, 1.25, 1.5] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export const PALETTES: readonly PaletteId[] = ['off', 'deuteranopia', 'protanopia', 'tritanopia'];
export const BATTLE_SPEEDS: readonly BattleSpeed[] = ['x1', 'x2', 'skip'];
export const RELAXED_TIMERS: readonly RelaxedTimers[] = ['standard', 'doubled', 'off'];

export interface Settings {
  textSize: TextSize;
  legibleFont: boolean;
  palette: PaletteId;
  highContrast: boolean;
  /** Follows the system until the player chooses. */
  reducedMotion: boolean;
  battleSpeed: BattleSpeed;
  relaxedTimers: RelaxedTimers;
  /** The war table's Signature overlay (M4d). */
  signalOverlay: boolean;
}
export type SettingKey = keyof Settings;

export const SETTING_KEYS: Readonly<Record<SettingKey, string>> = {
  textSize: 'lastlight.textSize',
  legibleFont: 'lastlight.legibleFont',
  palette: 'lastlight.palette',
  highContrast: 'lastlight.highContrast',
  reducedMotion: 'lastlight.reduceMotion',
  battleSpeed: 'lastlight.battleSpeed',
  relaxedTimers: 'lastlight.relaxedTimers',
  signalOverlay: 'lastlight.signalOverlay',
};

/** Values the storage would not take, kept for this session. */
const unsaved = new Map<string, string>();

function rawGet(key: string): string | null {
  const held = unsaved.get(key);
  if (held !== undefined) return held;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function rawSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, value);
  }
}

const oneOf = <T extends string>(list: readonly T[], raw: string | null, fallback: T): T =>
  (list as readonly string[]).includes(raw ?? '') ? (raw as T) : fallback;

const flag = (raw: string | null, fallback: boolean): boolean =>
  raw === '1' ? true : raw === '0' ? false : fallback;

const systemReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function parseBattleSpeed(raw: string | null): BattleSpeed {
  return oneOf(BATTLE_SPEEDS, raw, 'x1');
}

const READ: { [K in SettingKey]: (raw: string | null) => Settings[K] } = {
  textSize: (raw) => TEXT_SIZES.find((n) => String(n) === raw) ?? 1,
  legibleFont: (raw) => flag(raw, false),
  palette: (raw) => oneOf(PALETTES, raw, 'off'),
  highContrast: (raw) => flag(raw, false),
  reducedMotion: (raw) => flag(raw, systemReducedMotion()),
  battleSpeed: parseBattleSpeed,
  relaxedTimers: (raw) => oneOf(RELAXED_TIMERS, raw, 'standard'),
  signalOverlay: (raw) => flag(raw, true),
};

export function readSetting<K extends SettingKey>(key: K): Settings[K] {
  return READ[key](rawGet(SETTING_KEYS[key]));
}

export function readSettings(): Settings {
  const keys = Object.keys(SETTING_KEYS) as SettingKey[];
  return Object.fromEntries(keys.map((k) => [k, readSetting(k)])) as unknown as Settings;
}

type Listener = (key: SettingKey) => void;
const listeners = new Set<Listener>();

/** Hear every write; returns the unsubscribe. */
export function onSettingsChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function writeSetting<K extends SettingKey>(key: K, value: Settings[K]): void {
  rawSet(SETTING_KEYS[key], typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  for (const fn of [...listeners]) fn(key);
}

/** The relaxed-timers choice made on this device, or null when none was made (a colony then keeps its own). */
export function chosenRelaxedTimers(): RelaxedTimers | null {
  return rawGet(SETTING_KEYS.relaxedTimers) === null ? null : readSetting('relaxedTimers');
}

export const getReduceMotion = (): boolean => readSetting('reducedMotion');
export const setReduceMotion = (on: boolean): void => writeSetting('reducedMotion', on);
export const getBattleSpeed = (): BattleSpeed => readSetting('battleSpeed');
export const setBattleSpeed = (speed: BattleSpeed): void => writeSetting('battleSpeed', speed);
export const getSignalOverlay = (): boolean => readSetting('signalOverlay');
export const setSignalOverlay = (on: boolean): void => writeSetting('signalOverlay', on);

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
