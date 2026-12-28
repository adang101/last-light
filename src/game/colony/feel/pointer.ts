/**
 * What a press means (M4k, pure): dragging a person always carries, dragging anything else always pans, and a drag
 * that begins on a full tray sweeps up every tray it crosses. No press has to be held still for any of it.
 */
export type Button = 'left' | 'middle' | 'right';
export type Hit = 'person' | 'tray' | 'room' | 'empty';
export type DragKind = 'carry' | 'pan' | 'sweep';

/** Travel (CSS px) before a press becomes a drag. A finger wobbles more than a mouse. */
export const DRAG_SLOP = { mouse: 3, touch: 8 } as const;

export const isDrag = (dx: number, dy: number, touch: boolean): boolean =>
  Math.hypot(dx, dy) > (touch ? DRAG_SLOP.touch : DRAG_SLOP.mouse);

export function dragKind(hit: Hit, button: Button, browsing: boolean, canCarry = true): DragKind {
  if (button !== 'left' || !browsing) return 'pan';
  if (hit === 'person') return canCarry ? 'carry' : 'pan';
  if (hit === 'tray') return 'sweep';
  return 'pan';
}

export const buttonName = (button: number): Button =>
  button === 1 ? 'middle' : button === 2 ? 'right' : 'left';

// --- the wheel and the trackpad ----------------------------------------------------------------------------
export interface WheelInput {
  dx: number;
  dy: number;
  /** 0 pixels, 1 lines, 2 pages. */
  mode: number;
  ctrl: boolean;
  shift: boolean;
  /** Milliseconds. */
  t: number;
}

export type WheelMeaning =
  { kind: 'zoom'; factor: number } | { kind: 'pan'; dx: number; dy: number };

/** Events this close together are one gesture and keep the device the first one showed. */
export const WHEEL_GESTURE_MS = 250;
/** A first step of this many px or more, straight up or down, is a mouse wheel's notch. */
export const NOTCH_PX = 40;
const NOTCH_RATE = 0.0018;
const PINCH_RATE = 0.01;

/**
 * Sorts wheel events: a mouse wheel zooms, a trackpad's two-finger scroll pans, and its pinch (which browsers send
 * as a wheel with Ctrl) zooms. A trackpad shows itself by small or sideways steps.
 */
export class WheelReader {
  private device: 'wheel' | 'pad' | null = null;
  private last = -Infinity;

  read(e: WheelInput): WheelMeaning {
    const unit = e.mode === 1 ? 33 : e.mode === 2 ? 400 : 1;
    const dx = e.dx * unit;
    const dy = e.dy * unit;
    if (e.ctrl) {
      // a real Ctrl+wheel notch is large: capped, so one notch is one gentle step
      const d = Math.max(-25, Math.min(25, dy));
      return { kind: 'zoom', factor: Math.exp(-d * PINCH_RATE) };
    }
    if (this.device === null || e.t - this.last > WHEEL_GESTURE_MS) {
      const sideways = dx !== 0 && !e.shift;
      this.device = e.mode === 0 && (sideways || Math.abs(dy) < NOTCH_PX) ? 'pad' : 'wheel';
    }
    this.last = e.t;
    if (e.shift) return { kind: 'pan', dx: dx || dy, dy: 0 };
    if (this.device === 'pad') return { kind: 'pan', dx, dy };
    const d = Math.max(-240, Math.min(240, dy));
    return { kind: 'zoom', factor: Math.exp(-d * NOTCH_RATE) };
  }
}
