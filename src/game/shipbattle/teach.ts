/**
 * The teaching hooks (no Phaser): a control or room lit with a hint until something is done, story lines and barks over
 * the fight, and a card that holds it. Lines never block a control; at most two wait, and older ones drop.
 */
import type { Order } from '../../shared/shipbattle';

/** `pause`, `resume`, `weapon:<id>`, `room:<id>`, `enemy:<kind>`, `power:<system>`, `wing`, `auto`, `jump`. */
export type TeachTarget = string;

export type TeachDeed =
  | { type: 'order'; order: Order }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'select'; target: TeachTarget };

export interface Hint {
  textKey: string;
  vars?: Record<string, string | number>;
  target?: TeachTarget;
  /** True when the player has done it. Absent: it stays until cleared. */
  until?: (deed: TeachDeed) => boolean;
  done?: () => void;
}

export interface Line {
  /** A speaker's name key, or none for narration. */
  speakerKey?: string;
  textKey: string;
  vars?: Record<string, string | number>;
  bark?: boolean;
}

export interface Card {
  titleKey: string;
  bodyKey: string;
  buttonKey: string;
  done?: () => void;
}

export const LINE_MS = 4200;
export const BARK_MS = 2600;
/** Barks come at least this far apart. */
export const BARK_GAP_MS = 4000;
const QUEUE = 2;

export class Teach {
  hint: Hint | null = null;
  card: Card | null = null;
  line: Line | null = null;
  private lineFor = 0;
  private readonly waiting: Line[] = [];
  private sinceBark = BARK_GAP_MS;
  private lastBark = '';
  /** Bumped whenever what is shown changes. */
  version = 0;

  /** Nothing is carried from one battle to the next. */
  clear(): void {
    this.hint = null;
    this.card = null;
    this.line = null;
    this.waiting.length = 0;
    this.sinceBark = BARK_GAP_MS;
    this.lastBark = '';
    this.version++;
  }

  show(hint: Hint | null): void {
    this.hint = hint;
    this.version++;
  }

  hold(card: Card): void {
    this.card = card;
    this.version++;
  }

  dismiss(): void {
    const card = this.card;
    this.card = null;
    this.version++;
    card?.done?.();
  }

  say(line: Line): void {
    if (line.bark) {
      // never over a line, never the same twice running, never too close together
      if (this.line || this.sinceBark < BARK_GAP_MS || line.textKey === this.lastBark) return;
      this.sinceBark = 0;
      this.lastBark = line.textKey;
      this.start(line);
    } else if (this.line && !this.line.bark) {
      this.waiting.push(line);
      if (this.waiting.length > QUEUE) this.waiting.shift();
    } else this.start(line);
  }

  private start(line: Line): void {
    this.line = line;
    this.lineFor = line.bark ? BARK_MS : LINE_MS;
    this.version++;
  }

  did(deed: TeachDeed): void {
    const h = this.hint;
    if (!h?.until?.(deed)) return;
    this.show(null);
    h.done?.();
  }

  update(dtMs: number): void {
    this.sinceBark += dtMs;
    if (!this.line) return;
    this.lineFor -= dtMs;
    if (this.lineFor > 0) return;
    this.line = null;
    this.version++;
    const next = this.waiting.shift();
    if (next) this.start(next);
  }
}
