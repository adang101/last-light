/**
 * The off-screen mirror and the keyboard (M4h). A hidden page region holds the open screen's heading, its rows and a
 * real button for each action, so a screen reader can read them and Tab, Enter and Space work them; the focused one is
 * ringed on the canvas. Arrows step between buttons, or move the view's cursor when none is focused. It takes no
 * pointer input, and is rebuilt a few times a second only when what it says has changed (never per frame).
 */
import type Phaser from 'phaser';
import { t } from '../../i18n';
import { announce, prepareLiveRegions } from './announce';
import { cursorOf, type BoardCursor } from './cursor';
import { collect, type Reading, type Rect, type Spoken } from './model';

const SYNC_MS = 250;

/** What a button is called in the mirror: its name, and why it cannot be used. */
export function mirrorLabel(a: Pick<Spoken, 'label' | 'enabled' | 'reason'>): string {
  if (a.enabled) return a.label;
  return a.reason
    ? t('ui.access.unavailable_why', { label: a.label, reason: a.reason })
    : t('ui.access.unavailable', { label: a.label });
}

export class Mirror {
  private readonly root: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly rows: HTMLElement;
  private readonly list: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly buttons = new Map<unknown, HTMLButtonElement>();
  private actions = new Map<HTMLButtonElement, Spoken>();
  private sig = '';
  private headingNow = '';
  private cursor: BoardCursor | null = null;
  /** The last sync's cost in milliseconds (dev hook). */
  cost = 0;

  constructor(private readonly game: Phaser.Game) {
    const el = (tag: string, parent: HTMLElement, className = ''): HTMLElement => {
      const node = document.createElement(tag);
      node.className = className;
      parent.appendChild(node);
      return node;
    };
    this.root = el('section', document.body, 'a11y-hidden');
    this.root.id = 'a11y-mirror';
    this.root.setAttribute('aria-label', t('ui.access.mirror'));
    this.heading = el('h2', this.root);
    this.rows = el('div', this.root);
    this.list = el('div', this.root);
    this.ring = el('div', document.body, 'a11y-ring');
    this.ring.setAttribute('aria-hidden', 'true');
    this.ring.hidden = true;
    prepareLiveRegions();
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKeyUp, true);
    this.root.addEventListener('focusin', () => {
      this.clearCursor();
      this.placeRing();
    });
    this.root.addEventListener('focusout', () => queueMicrotask(() => this.placeRing()));
    window.addEventListener('pointerdown', () => this.clearCursor(), true);
    if (import.meta.env.DEV) {
      // where each named control stands, for the browser checks to press
      (window as unknown as { __targets: () => unknown }).__targets = () => {
        this.sync();
        return [...this.actions.values()].map((x) => ({ label: mirrorLabel(x), ...x.rect() }));
      };
    }
    // on the game's own step: one comparison a frame, and nothing while the page is away
    let due = 0;
    game.events.on('step', (time: number) => {
      if (time < due) return;
      due = time + SYNC_MS;
      this.sync();
    });
  }

  private read(): Reading {
    const scenes = this.game.scene.getScenes(true);
    return collect(scenes.flatMap((s) => s.children?.list ?? []));
  }

  sync(): void {
    if (document.hidden) return;
    const started = performance.now();
    const reading = this.read();
    const sig = JSON.stringify([reading.heading, reading.rows, reading.actions.map(mirrorLabel)]);
    // the handlers are taken fresh each time: a button reused for something else keeps its words but not its deed
    const next = new Map<HTMLButtonElement, Spoken>();
    const seen = new Map<unknown, number>();
    const order = reading.actions.map((a) => {
      const base = a.id ?? a.label;
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      const key = n === 0 ? base : `${String(base)}#${n}`;
      let button = this.buttons.get(key);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.addEventListener('click', (e) => this.press(e.currentTarget as HTMLButtonElement));
        this.buttons.set(key, button);
      }
      next.set(button, a);
      return button;
    });
    this.actions = next;
    // also when a canvas button was built again with the same words: its button here is new and not yet on the page
    const stale =
      this.list.children.length !== order.length ||
      order.some((button, i) => this.list.children[i] !== button);
    if (sig !== this.sig || stale) {
      this.sig = sig;
      this.write(reading, order);
    }
    this.placeRing();
    this.cost = performance.now() - started;
  }

  private write(reading: Reading, order: HTMLButtonElement[]): void {
    if (reading.heading !== this.headingNow) {
      this.headingNow = reading.heading;
      // with no sheet or card up, the heading is the region's own name, not whatever words stand first
      this.heading.textContent = reading.titled ? reading.heading : t('ui.access.mirror');
      if (reading.titled) announce(reading.heading);
    }
    this.rows.replaceChildren(
      ...reading.rows.map((row) => {
        const p = document.createElement('p');
        p.textContent = row;
        return p;
      }),
    );
    // Buttons already where they belong are not moved: moving a focused one would drop the focus.
    const keep = new Set(order);
    const held = this.focused();
    for (const [key, button] of this.buttons) {
      if (keep.has(button)) continue;
      button.remove();
      this.buttons.delete(key);
    }
    order.forEach((button, i) => {
      const a = this.actions.get(button)!;
      const label = mirrorLabel(a);
      if (button.textContent !== label) button.textContent = label;
      // not `disabled`: it stays in the Tab order, so its reason can be heard
      button.setAttribute('aria-disabled', String(!a.enabled));
      if (this.list.children[i] !== button)
        this.list.insertBefore(button, this.list.children[i] ?? null);
    });
    // the focused one gave way to another of the same words: the focus goes with the words
    if (held && !keep.has(held))
      order.find((b) => b.textContent === held.textContent)?.focus({ preventScroll: true });
  }

  private press(button: HTMLButtonElement): void {
    const a = this.actions.get(button);
    if (!a) return;
    if (!a.enabled) announce(mirrorLabel(a), 'polite', Date.now(), true);
    a.press();
    setTimeout(() => this.sync(), 0);
  }

  private focused(): HTMLButtonElement | null {
    const el = document.activeElement;
    return el instanceof HTMLButtonElement && this.list.contains(el) ? el : null;
  }

  private placeRing(): void {
    // the view the cursor belonged to has gone: so has the ring
    if (this.cursor && this.cursor !== this.activeCursor()) this.clearCursor();
    const button = this.focused();
    const rect = button
      ? (this.actions.get(button)?.rect() ?? null)
      : (this.cursor?.spot()?.rect ?? null);
    this.drawRing(rect);
  }

  private drawRing(rect: Rect | null): void {
    this.ring.hidden = !rect || rect.w <= 0;
    if (!rect || this.ring.hidden) return;
    const canvas = this.game.canvas.getBoundingClientRect();
    Object.assign(this.ring.style, {
      left: `${canvas.left + rect.x - 2}px`,
      top: `${canvas.top + rect.y - 2}px`,
      width: `${rect.w + 4}px`,
      height: `${rect.h + 4}px`,
    });
  }

  private clearCursor(): void {
    this.cursor?.clear();
    this.cursor = null;
    this.drawRing(null);
  }

  private activeCursor(): BoardCursor | null {
    const scenes = this.game.scene.getScenes(true);
    for (let i = scenes.length - 1; i >= 0; i--) {
      const c = cursorOf(scenes[i]);
      if (c) return c;
    }
    return null;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // a page dialog over the game (ui/pageNotice.ts) has its own keys
    if ((e.target as Element | null)?.closest?.('[role="alertdialog"]')) return;
    const button = this.focused();
    const arrow = ARROWS[e.key];
    const activate = e.key === 'Enter' || e.key === ' ';
    // Esc is the game's (close, go back); the ring goes with whatever it closes
    if (e.key === 'Escape') this.clearCursor();
    if (e.key === 'Tab') {
      // the browser moves the focus; the game is not told
      e.stopImmediatePropagation();
      this.sync();
      return;
    }
    if (button) {
      if (arrow) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const all = [...this.list.querySelectorAll('button')];
        const to = all.indexOf(button) + (arrow[0] + arrow[1] > 0 ? 1 : -1);
        all[(to + all.length) % all.length]?.focus({ preventScroll: true });
      } else if (activate) e.stopImmediatePropagation(); // the button's own click answers
      return;
    }
    if (arrow) {
      const cursor = this.activeCursor();
      const spot = cursor?.move(arrow[0], arrow[1]);
      if (!cursor || !spot) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.cursor = cursor;
      this.drawRing(spot.rect);
      announce(spot.label, 'polite', Date.now(), true);
      return;
    }
    if (e.key === 'Enter' && !e.repeat && this.cursor?.press()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      setTimeout(() => this.sync(), 0);
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (this.focused() && (e.key === 'Enter' || e.key === ' ')) e.stopImmediatePropagation();
  };
}

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
