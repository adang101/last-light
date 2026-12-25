/**
 * The mirror's hidden page (M4h): a canvas button destroyed and built again with the same words, as the prologue does,
 * must still have a button on the page that works it.
 */
import { describe, expect, it, vi } from 'vitest';
import { Mirror } from '../../src/game/access/mirror';
import { speaks } from '../../src/game/access/model';

/** As much of a page as the mirror uses. */
class Node {
  parent: Node | null = null;
  children: Node[] = [];
  textContent = '';
  className = '';
  id = '';
  type = '';
  hidden = false;
  style = {};
  private heard = new Map<string, ((e: unknown) => void)[]>();

  constructor(readonly tag: string) {}
  get isConnected(): boolean {
    return this.tag === 'body' || (this.parent?.isConnected ?? false);
  }
  appendChild(child: Node): Node {
    return this.insertBefore(child, null);
  }
  insertBefore(child: Node, before: Node | null): Node {
    child.remove();
    const at = before ? this.children.indexOf(before) : this.children.length;
    this.children.splice(at, 0, child);
    child.parent = this;
    return child;
  }
  replaceChildren(...next: Node[]): void {
    for (const c of [...this.children]) c.remove();
    for (const c of next) this.appendChild(c);
  }
  remove(): void {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
    if (page.activeElement === this) page.activeElement = null;
  }
  contains(other: Node | null): boolean {
    return other !== null && (other === this || this.children.some((c) => c.contains(other)));
  }
  querySelectorAll(): Node[] {
    return this.children;
  }
  setAttribute(): void {}
  addEventListener(type: string, fn: (e: unknown) => void): void {
    this.heard.set(type, [...(this.heard.get(type) ?? []), fn]);
  }
  click(): void {
    for (const fn of this.heard.get('click') ?? []) fn({ currentTarget: this });
  }
  focus(): void {
    page.activeElement = this;
  }
}

const body = new Node('body');
const page = {
  hidden: false,
  body,
  activeElement: null as Node | null,
  createElement: (tag: string) => new Node(tag),
  getElementById: () => null,
};
vi.stubGlobal('document', page);
vi.stubGlobal('window', { addEventListener: () => {} });
vi.stubGlobal('HTMLButtonElement', Node);

/** A canvas button: what `collect` reads off the display list. */
const canvasButton = (label: string, press: () => void) => {
  const data = new Map<string, unknown>();
  const object = {
    setData: (k: string, v: unknown) => data.set(k, v),
    getData: (k: string) => data.get(k),
  };
  return speaks(object, () => ({
    label,
    enabled: true,
    press,
    rect: () => ({ x: 0, y: 0, w: 1, h: 1 }),
    id: object,
  }));
};

const screen: unknown[] = [];
const mirror = new Mirror({
  events: { on: () => {} },
  scene: { getScenes: () => [{ children: { list: screen } }] },
  canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) },
} as unknown as Phaser.Game);

const buttons = (node: Node = body): Node[] =>
  node.children.flatMap((c) => (c.tag === 'button' ? [c] : buttons(c)));

describe('a canvas button built again with the same words', () => {
  it('keeps a working button on the page, and the focus on it', () => {
    const first = vi.fn();
    screen.splice(0, screen.length, canvasButton('Let the Bridge choose', first));
    mirror.sync();
    buttons()[0]!.focus();

    const second = vi.fn();
    screen.splice(0, screen.length, canvasButton('Let the Bridge choose', second));
    mirror.sync();
    const now = buttons();
    expect(now.map((b) => b.textContent)).toEqual(['Let the Bridge choose']);
    now[0]!.click();
    expect(second).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(page.activeElement).toBe(now[0]);
  });
});
