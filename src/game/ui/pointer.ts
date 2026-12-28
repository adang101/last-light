/**
 * What the player last pointed with, for the words that name the gesture ("tap" or "click"). Until a pointer has moved,
 * what the device mainly has.
 */
import { t, type MessageVars } from '../../i18n';
import { forHand } from '../opening/director';
import { isTouchPrimary } from '../settings';

let mouse: boolean | null = null;

export function notePointer(type: string): void {
  mouse = type === 'mouse';
}

/** Was the last pointer a finger or a pen (or, with none yet, is this a touch device)? */
export const lastPointerTouch = (): boolean => (mouse === null ? isTouchPrimary() : !mouse);

/** A string that names a gesture, in the words of the hand last used (its `_mouse` twin says "click"). */
export const gesture = (key: string, vars?: MessageVars): string => t(gestureKey(key), vars);
/** The same for a button or a card that is handed a key and turns it into words itself. */
export const gestureKey = (key: string): string => forHand(key, lastPointerTouch());

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const note = (e: PointerEvent): void => notePointer(e.pointerType);
  // 'over' is a mouse arriving, before it has pressed anything
  for (const type of ['pointerdown', 'pointerover'] as const)
    window.addEventListener(type, note, { capture: true, passive: true });
}
