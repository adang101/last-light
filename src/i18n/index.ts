import { IntlMessageFormat } from 'intl-messageformat';
import en from './locales/en.json';
import { pseudoLocalizeTable } from './pseudo';

export type Locale = 'en' | 'en-XA';
export type MessageVars = Record<string, string | number | boolean | Date | null | undefined>;
type Table = Record<string, string>;

/** Add a locale: drop a JSON file in ./locales, load it here, and list it in LOCALES. */
const TABLES: Record<Locale, Table> = {
  en,
  'en-XA': pseudoLocalizeTable(en),
};

export const LOCALES = Object.keys(TABLES) as Locale[];
export const DEFAULT_LOCALE: Locale = 'en';

/** Placeholder names live in the table (`name.*` keys) and are injected into every message. */
const GLOBAL_VAR_KEYS: Record<string, string> = {
  gameTitle: 'name.game',
  vael: 'name.vael',
  meridian: 'name.meridian',
  cinder: 'name.cinder',
  wren: 'name.wren',
};

let current: Locale = DEFAULT_LOCALE;
const listeners = new Set<(locale: Locale) => void>();
const formatCache = new Map<string, IntlMessageFormat>();

export function getLocale(): Locale {
  return current;
}

export function isLocale(value: string): value is Locale {
  return (LOCALES as string[]).includes(value);
}

export function setLocale(locale: Locale): void {
  if (!isLocale(locale)) throw new Error(`Unknown locale: ${locale}`);
  if (locale === current) return;
  current = locale;
  for (const listener of [...listeners]) listener(locale);
}

/** Subscribe to locale changes; returns an unsubscribe function. */
export function onLocaleChange(listener: (locale: Locale) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasKey(key: string, locale: Locale = current): boolean {
  return key in TABLES[locale];
}

function globalVars(locale: Locale): MessageVars {
  const vars: MessageVars = {};
  for (const [name, key] of Object.entries(GLOBAL_VAR_KEYS)) {
    // The current locale's table wins, so a real translation can rename a placeholder. The
    // pseudo-locale leaves `name.*` values unaccented (see pseudo.ts) so they stay recognizable.
    vars[name] = TABLES[locale][key] ?? TABLES[DEFAULT_LOCALE][key] ?? key;
  }
  return vars;
}

/** Translate a string key. Missing keys warn and return the key itself. */
export function t(key: string, vars?: MessageVars): string {
  const message = TABLES[current][key] ?? TABLES[DEFAULT_LOCALE][key];
  if (message === undefined) {
    console.warn(`[i18n] missing string key "${key}" (locale ${current})`);
    return key;
  }
  const cacheKey = `${current}\u0000${key}`;
  let format = formatCache.get(cacheKey);
  if (!format) {
    format = new IntlMessageFormat(message, current);
    formatCache.set(cacheKey, format);
  }
  return String(format.format({ ...globalVars(current), ...vars }));
}

/** Locale-aware number formatting via the browser's Intl. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(current, options).format(value);
}

/** Raw tables, exposed for tooling and tests. */
export const tables: Readonly<Record<Locale, Readonly<Table>>> = TABLES;
