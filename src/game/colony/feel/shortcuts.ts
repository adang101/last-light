/**
 * The keys that run the ship (M4k, pure). Tab, the arrows, Enter and Esc stay with `access/mirror.ts` and the scene.
 * No key here ever fires while a dialog or a text field has the focus.
 */
import type { ColonyState } from '../../../shared/colony';

export type Shortcut =
  | { kind: 'zoom'; dir: 1 | -1 }
  | { kind: 'frame' }
  | { kind: 'build' }
  | { kind: 'collect' }
  | { kind: 'tab'; index: number }
  | { kind: 'urgent' }
  | { kind: 'help' };

export interface KeyPress {
  /** `KeyboardEvent.key`. */
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  alt?: boolean;
  repeat?: boolean;
}

export interface KeyContext {
  /** A list, card or full-screen sheet is up. */
  dialog: boolean;
  /** A text field has the focus. */
  typing: boolean;
  /** The build menu is up: only B (which closes it) works. */
  menu: boolean;
}

export function shortcutFor(e: KeyPress, ctx: KeyContext): Shortcut | null {
  if (ctx.dialog || ctx.typing || e.ctrl || e.meta || e.alt) return null;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (ctx.menu) return key === 'b' && !e.repeat ? { kind: 'build' } : null;
  if (key === 'q' || key === '-' || key === '_') return e.repeat ? null : { kind: 'zoom', dir: -1 };
  if (key === 'e' || key === '+' || key === '=') return e.repeat ? null : { kind: 'zoom', dir: 1 };
  if (e.repeat) return null;
  if (key === 'f' || key === 'Home') return { kind: 'frame' };
  if (key === 'b') return { kind: 'build' };
  if (key === 'c') return { kind: 'collect' };
  if (key >= '1' && key <= '5' && key.length === 1) return { kind: 'tab', index: Number(key) - 1 };
  if (key === ' ') return { kind: 'urgent' };
  if (key === '?') return { kind: 'help' };
  return null;
}

/** The rows of the "?" card: the keys as printed on the cap, and the string that says what they do. */
export const KEY_HELP: readonly { keys: string; labelKey: string }[] = [
  { keys: 'W A S D', labelKey: 'ui.keys.pan' },
  { keys: 'Q E  - +', labelKey: 'ui.keys.zoom' },
  { keys: 'F  Home', labelKey: 'ui.keys.frame' },
  { keys: 'B', labelKey: 'ui.keys.build' },
  { keys: 'C', labelKey: 'ui.keys.collect' },
  { keys: '1 - 5', labelKey: 'ui.keys.tabs' },
  { keys: 'Space', labelKey: 'ui.keys.urgent' },
  { keys: 'Tab  Arrows  Enter', labelKey: 'ui.keys.choose' },
  { keys: 'Esc', labelKey: 'ui.keys.back' },
  { keys: '?', labelKey: 'ui.keys.help' },
];

export type Urgent =
  | { kind: 'incident'; roomId: string }
  | { kind: 'tray'; roomId: string }
  | { kind: 'idle'; colonistId: string };

/**
 * What Space jumps to: every incident first, then every full tray, then every idle person. Pressed again, it goes on
 * to the next of the same rank, wrapping; a higher rank always wins.
 */
export function nextUrgent(
  state: ColonyState,
  fullTrays: readonly string[],
  idle: readonly string[],
  last: Urgent | null,
): Urgent | null {
  const incidents = [...new Set(state.vault.incidents.map((i) => i.roomId))];
  const list: Urgent[] =
    incidents.length > 0
      ? incidents.map((roomId) => ({ kind: 'incident', roomId }))
      : fullTrays.length > 0
        ? fullTrays.map((roomId) => ({ kind: 'tray', roomId }))
        : idle.map((colonistId) => ({ kind: 'idle', colonistId }));
  if (list.length === 0) return null;
  const id = (u: Urgent): string => (u.kind === 'idle' ? u.colonistId : u.roomId);
  const at = last ? list.findIndex((u) => u.kind === last.kind && id(u) === id(last)) : -1;
  return list[(at + 1) % list.length]!;
}
