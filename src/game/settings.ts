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
