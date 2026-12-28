/**
 * What a screen says to a screen reader and offers the keyboard (M4h), read off the display list. Every `Button` and
 * `HudButton` speaks for itself; a tap target drawn by hand is marked with `speaks`; a sheet that scrolls marks itself
 * with `speaksSheet`, so its rows and buttons are there whether or not they are in view. Words on screen that belong to
 * none of these are read as rows, so a new screen is covered without doing anything.
 *
 * No DOM here: `mirror.ts` draws what `collect` returns.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Spoken {
  label: string;
  enabled: boolean;
  /** Why it cannot be used, when the screen knows. */
  reason?: string;
  press(): void;
  /** Where it stands on the screen (CSS px), or null when it is not in view. */
  rect(): Rect | null;
  /** What stays the same while the words change, so that focus stays put. */
  id?: unknown;
}

export interface SpokenSheet {
  heading: string;
  rows: string[];
  actions: Spoken[];
  /** The objects that draw this sheet: they are not read a second time. */
  owns: readonly unknown[];
}

export interface Reading {
  heading: string;
  /** The heading names a sheet or a card (it is announced when it changes), not just the first words on screen. */
  titled: boolean;
  rows: string[];
  actions: Spoken[];
}

/** The display list as far as it is read: Phaser's objects, and the tests' stand-ins for them. */
interface Node {
  type?: string;
  visible?: boolean;
  alpha?: number;
  depth?: number;
  text?: unknown;
  list?: unknown;
  x?: number;
  y?: number;
  input?: unknown;
  getData?(key: string): unknown;
  setData?(key: string, value: unknown): unknown;
  getWorldTransformMatrix?(): { tx: number; ty: number };
  width?: number;
  height?: number;
  displayWidth?: number;
  displayHeight?: number;
  originX?: number;
  originY?: number;
}

const SPEAK = 'a11y.speak';
const SHEET = 'a11y.sheet';
const MODAL = 'a11y.modal';
const MUTE = 'a11y.mute';

const mark = <T>(target: T, key: string, value: unknown): T => {
  (target as Node).setData?.(key, value);
  return target;
};

/** A tap target drawn by hand: what it is called and what it does; null while it is not an action. */
export const speaks = <T>(target: T, say: () => Spoken | null): T => mark(target, SPEAK, say);

/** A sheet's own account of itself, on one of the objects that are shown while it is open. */
export const speaksSheet = <T>(anchor: T, say: () => SpokenSheet | null): T =>
  mark(anchor, SHEET, say);

/** A cover over the screen under it: what lies lower is out of reach while this shows. */
export const isModal = <T>(cover: T): T => mark(cover, MODAL, true);

/** A tap target that is no action of its own (it swallows taps, or drags a list). */
export const mute = <T>(target: T): T => mark(target, MUTE, true);

/** Where a game object stands on screen, from its own size and origin. */
export function objectRect(o: unknown): Rect {
  const n = o as Node;
  const m = n.getWorldTransformMatrix?.();
  const x = m ? m.tx : (n.x ?? 0);
  const y = m ? m.ty : (n.y ?? 0);
  const w = n.displayWidth || n.width || 0;
  const h = n.displayHeight || n.height || 0;
  return { x: x - w * (n.originX ?? 0.5), y: y - h * (n.originY ?? 0.5), w, h };
}

/** Words as they are spoken: one line, single spaces. */
export const spokenText = (words: unknown): string =>
  String(Array.isArray(words) ? words.join(' ') : (words ?? ''))
    .replace(/\s+/g, ' ')
    .trim();

interface Found {
  depth: number;
  rect: Rect;
  node: unknown;
}

/** Is a cover (a card, a list, a full-screen sheet) showing among these top-level objects? */
export function modalUp(roots: readonly unknown[]): boolean {
  const walk = (node: Node): boolean => {
    if (node.visible === false || node.alpha === 0) return false;
    if (node.getData?.(MODAL)) return true;
    return Array.isArray(node.list) && (node.list as Node[]).some(walk);
  };
  return (roots as Node[]).some(walk);
}

/** Everything that can be read and pressed among these top-level objects. */
export function collect(roots: readonly unknown[]): Reading {
  const sheets: { depth: number; sheet: SpokenSheet }[] = [];
  const actions: (Found & { spoken: Spoken })[] = [];
  const words: (Found & { text: string })[] = [];
  let modal = -Infinity;
  const walk = (node: Node, depth: number): void => {
    if (node.visible === false || node.alpha === 0) return;
    const data = (key: string) => node.getData?.(key);
    if (data(MODAL)) modal = Math.max(modal, depth);
    const sheet = (data(SHEET) as (() => SpokenSheet | null) | undefined)?.();
    if (sheet) sheets.push({ depth, sheet });
    const say = data(SPEAK) as (() => Spoken | null) | undefined;
    const spoken = say?.();
    if (spoken) {
      actions.push({ depth, node, rect: spoken.rect() ?? { x: 0, y: 0, w: 0, h: 0 }, spoken });
      return; // its own words are its name
    }
    if (typeof node.text === 'string') {
      const text = spokenText(node.text);
      if (text) words.push({ depth, node, rect: objectRect(node), text });
    }
    if (Array.isArray(node.list)) for (const c of node.list as Node[]) walk(c, depth);
  };
  for (const root of roots as Node[]) walk(root, root.depth ?? 0);

  const owned = new Set<unknown>(sheets.flatMap((s) => [...s.sheet.owns]));
  const reading = (a: Found, b: Found): number =>
    Math.round(a.rect.y - b.rect.y) || Math.round(a.rect.x - b.rect.x);
  const reach = <T extends Found>(list: T[]): T[] =>
    list.filter((f) => f.depth >= modal && !owned.has(f.node)).sort(reading);
  const open = sheets.filter((s) => s.depth >= modal).sort((a, b) => b.depth - a.depth);
  const rows = [...open.flatMap((s) => s.sheet.rows), ...reach(words).map((w) => w.text)].filter(
    Boolean,
  );
  return {
    heading: open[0]?.sheet.heading ?? rows[0] ?? '',
    titled: open.length > 0 || modal > -Infinity,
    rows,
    actions: [...open.flatMap((s) => s.sheet.actions), ...reach(actions).map((a) => a.spoken)],
  };
}
