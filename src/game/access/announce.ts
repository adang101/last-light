/**
 * The live region (M4h): what a screen reader is told as it happens. A line said again within a few seconds is dropped,
 * and lines that come together are read as one, so nothing floods. Two hidden regions: polite, and assertive for what
 * cannot wait. Without a page (tests) the queue still works and `onSay` hears it.
 */
export type Urgency = 'polite' | 'assertive';

export const REPEAT_MS = 6000;
export const BATCH_MS = 120;
/** A batch longer than this keeps its newest lines. */
const MAX_LINES = 6;

type Sink = (text: string, urgency: Urgency) => void;

const said = new Map<string, number>();
const queue: Record<Urgency, string[]> = { polite: [], assertive: [] };
let timer: ReturnType<typeof setTimeout> | null = null;
const regions: Partial<Record<Urgency, HTMLElement>> = {};
let sink: Sink | null = null;

/** Hear what is said (tests). */
export function onSay(fn: Sink | null): void {
  sink = fn;
}

export function forgetAnnouncements(): void {
  said.clear();
  queue.polite = [];
  queue.assertive = [];
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

function region(urgency: Urgency): HTMLElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  let el = regions[urgency];
  if (!el) {
    el = document.createElement('div');
    el.id = `a11y-${urgency}`;
    el.className = 'a11y-hidden';
    el.setAttribute('aria-live', urgency);
    el.setAttribute('aria-atomic', 'true');
    el.setAttribute('role', urgency === 'assertive' ? 'alert' : 'status');
    document.body.appendChild(el);
    regions[urgency] = el;
  }
  return el;
}

function flush(): void {
  timer = null;
  for (const urgency of ['assertive', 'polite'] as const) {
    const lines = queue[urgency].splice(0).slice(-MAX_LINES);
    if (lines.length === 0) continue;
    const text = lines.join('. ').replace(/\.\. /g, '. ');
    const el = region(urgency);
    if (el) el.textContent = text;
    sink?.(text, urgency);
  }
}

/** `again`: the player asked for it (a cursor step, a pressed button), so a repeat is said too. */
export function announce(
  line: string,
  urgency: Urgency = 'polite',
  now = Date.now(),
  again = false,
): void {
  const text = line.replace(/\s+/g, ' ').trim();
  if (!text) return;
  const last = said.get(text);
  if (!again && last !== undefined && now - last < REPEAT_MS) return;
  said.set(text, now);
  if (said.size > 80) for (const [k, at] of said) if (now - at >= REPEAT_MS) said.delete(k);
  queue[urgency].push(text);
  timer ??= setTimeout(flush, BATCH_MS);
}

/** Make the regions before anything is said: a screen reader only hears changes to a region it already knows. */
export function prepareLiveRegions(): void {
  region('polite');
  region('assertive');
}

/** The events a screen reader must not miss, and how urgently: the recent-events line shows only the newest. */
const WARNINGS: Readonly<Record<string, Urgency>> = {
  incident_started: 'assertive',
  incident_spread: 'assertive',
  sweep_started: 'assertive',
  sweep_ended: 'polite',
  call_opened: 'polite',
};

export function announceWarnings<E extends { type: string }>(
  events: readonly E[],
  words: (e: E) => string,
): void {
  for (const e of events) {
    const urgency = WARNINGS[e.type];
    if (urgency) announce(words(e), urgency);
  }
}
