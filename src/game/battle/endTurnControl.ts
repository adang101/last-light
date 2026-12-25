/**
 * End Turn's two ways (M4h): hold it for `HOLD_MS`, or tap it and then tap Confirm. Neither has a time window:
 * an armed Confirm waits until it is tapped or something else is done.
 */
export const HOLD_MS = 500;

export class EndTurnControl {
  private holdStartAt: number | null = null;
  /** The hold already ended the turn: the release that follows is not a tap. */
  private spent = false;
  armed = false;

  press(nowMs: number): void {
    if (this.holdStartAt !== null) return;
    this.holdStartAt = nowMs;
    this.spent = false;
  }

  release(): void {
    this.holdStartAt = null;
  }

  /** A completed tap. True when it ends the turn. */
  tap(): boolean {
    if (this.spent) {
      this.spent = false;
      return false;
    }
    const end = this.armed;
    this.armed = !end;
    return end;
  }

  /** The hold's progress 0..1, and whether it has just ended the turn. */
  tick(nowMs: number): { progress: number; end: boolean } {
    if (this.holdStartAt === null) return { progress: 0, end: false };
    const p = (nowMs - this.holdStartAt) / HOLD_MS;
    if (p < 1) return { progress: p, end: false };
    this.holdStartAt = null;
    this.spent = true;
    this.armed = false;
    return { progress: 0, end: true };
  }

  disarm(): void {
    this.armed = false;
  }
}
