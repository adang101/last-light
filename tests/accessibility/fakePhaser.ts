import fontWidths from './fontWidths.json';

/**
 * Just enough of Phaser for the UI classes to lay themselves out under node: objects keep their position, size and
 * visibility, and a text measures itself from its font size with the real faces' advance widths, wrapping on spaces
 * as Phaser does. Nothing is drawn.
 */

/** Each face's advance widths, read from the shipped files (scripts/measure-fonts.mjs), by the first family. */
const ADVANCE: Record<string, Record<string, number>> = fontWidths;
export const LINE_H = 1.3;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type Fn = (...args: unknown[]) => void;

export class Obj {
  x = 0;
  y = 0;
  ox = 0.5;
  oy = 0.5;
  w = 0;
  h = 0;
  scaleX = 1;
  scaleY = 1;
  visible = true;
  depth = 0;
  alpha = 1;
  interactive = false;
  /** A solid rectangle: what lies under it cannot be seen. */
  opaque = false;
  parentContainer: Container | null = null;
  input: { hitArea: { setTo: Fn } } | null = null;
  texture: { key: string } = { key: '__MISSING' };
  scene: unknown;
  private data_ = new Map<string, unknown>();
  private handlers = new Map<string, Fn[]>();

  get width(): number {
    return this.w;
  }
  set width(v: number) {
    this.w = v;
  }
  get height(): number {
    return this.h;
  }
  set height(v: number) {
    this.h = v;
  }
  get originX(): number {
    return this.ox;
  }
  get originY(): number {
    return this.oy;
  }
  get displayWidth(): number {
    return this.width * this.scaleX;
  }
  get displayHeight(): number {
    return this.height * this.scaleY;
  }
  setPosition(x: number, y = x): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setX(x: number): this {
    this.x = x;
    return this;
  }
  setY(y: number): this {
    this.y = y;
    return this;
  }
  setOrigin(x: number, y = x): this {
    this.ox = x;
    this.oy = y;
    return this;
  }
  setSize(w: number, h: number): this {
    this.w = w;
    this.h = h;
    return this;
  }
  setDisplaySize(w: number, h: number): this {
    this.w = w;
    this.h = h;
    this.scaleX = 1;
    this.scaleY = 1;
    return this;
  }
  setScale(x: number, y = x): this {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  setInteractive(): this {
    this.interactive = true;
    this.input ??= { hitArea: { setTo: () => {} } };
    return this;
  }
  disableInteractive(): this {
    this.interactive = false;
    return this;
  }
  setTexture(key: string): this {
    this.texture = { key };
    return this;
  }
  setFrame(): this {
    return this;
  }
  setTint(): this {
    return this;
  }
  clearTint(): this {
    return this;
  }
  setTintFill(): this {
    return this;
  }
  setCrop(): this {
    return this;
  }
  setTileScale(): this {
    return this;
  }
  setFlipX(): this {
    return this;
  }
  setAngle(): this {
    return this;
  }
  setRotation(): this {
    return this;
  }
  setBlendMode(): this {
    return this;
  }
  setScrollFactor(): this {
    return this;
  }
  setStrokeStyle(): this {
    return this;
  }
  setFillStyle(): this {
    return this;
  }
  setData(k: string, v: unknown): this {
    this.data_.set(k, v);
    return this;
  }
  getData(k: string): unknown {
    return this.data_.get(k);
  }
  setName(): this {
    return this;
  }
  setMask(): this {
    return this;
  }
  clearMask(): this {
    return this;
  }
  enableFilters(): this {
    return this;
  }
  on(e: string, fn: Fn): this {
    this.handlers.set(e, [...(this.handlers.get(e) ?? []), fn]);
    return this;
  }
  once(e: string, fn: Fn): this {
    return this.on(e, fn);
  }
  off(): this {
    return this;
  }
  emit(e: string, ...args: unknown[]): this {
    for (const fn of this.handlers.get(e) ?? []) fn(...args);
    return this;
  }
  destroy(): void {
    this.visible = false;
    this.parentContainer?.remove(this);
    const list = (this.scene as { all?: Obj[] } | undefined)?.all;
    const i = list?.indexOf(this) ?? -1;
    if (i >= 0) list!.splice(i, 1);
  }

  /** Where it stands on screen. */
  bounds(): Rect {
    let x = this.x - this.ox * this.displayWidth;
    let y = this.y - this.oy * this.displayHeight;
    for (let p = this.parentContainer; p; p = p.parentContainer) {
      x += p.x;
      y += p.y;
    }
    return { x, y, w: this.displayWidth, h: this.displayHeight };
  }
  getBounds() {
    const r = this.bounds();
    return { ...r, top: r.y, bottom: r.y + r.h, left: r.x, right: r.x + r.w };
  }
  get shown(): boolean {
    return this.visible && this.alpha > 0 && (this.parentContainer?.shown ?? true);
  }
}

export class Container extends Obj {
  list: Obj[] = [];
  constructor(scene: unknown, x = 0, y = 0, children: Obj[] = []) {
    super();
    this.scene = scene;
    this.ox = 0;
    this.oy = 0;
    this.setPosition(x, y);
    this.add(children);
  }
  add(child: Obj | Obj[]): this {
    for (const c of [child].flat()) {
      c.parentContainer = this;
      this.list.push(c);
    }
    return this;
  }
  addAt(child: Obj): this {
    return this.add(child);
  }
  remove(child: Obj): this {
    this.list = this.list.filter((c) => c !== child);
    return this;
  }
  removeAll(): this {
    this.list = [];
    return this;
  }
  bringToTop(): this {
    return this;
  }
  sort(): this {
    return this;
  }
  setInteractive(): this {
    this.interactive = true;
    this.input ??= { hitArea: { setTo: () => {} } };
    return this;
  }
}

export interface TextStyle {
  fontFamily?: string;
  fontSize?: string | number;
  fontStyle?: string;
  letterSpacing?: number;
  stroke?: string;
  strokeThickness?: number;
  align?: string;
  padding?: { x?: number; y?: number };
  wordWrap?: { width?: number };
  lineSpacing?: number;
  backgroundColor?: string;
}

export class Text extends Obj {
  text = '';
  size = 16;
  private family = '';
  private spacing = 0;
  private lineGap = 0;
  private pad = { x: 0, y: 0 };
  private stroke = 0;
  wrap = 0;
  private maxLines = 0;

  constructor(x: number, y: number, text: unknown, style: TextStyle = {}) {
    super();
    this.ox = 0;
    this.oy = 0;
    this.setPosition(x, y);
    this.family = style.fontFamily ?? '';
    if (style.fontSize !== undefined) this.size = parseFloat(String(style.fontSize));
    this.spacing = style.letterSpacing ?? 0;
    this.lineGap = style.lineSpacing ?? 0;
    this.stroke = style.strokeThickness ?? 0;
    this.pad = { x: style.padding?.x ?? 0, y: style.padding?.y ?? 0 };
    this.wrap = style.wordWrap?.width ?? 0;
    this.setText(text);
  }

  private measure(words: string): number {
    const face = ADVANCE[/"([^"]+)"/.exec(this.family)?.[1] ?? ''] ?? {};
    let w = 0;
    for (const ch of words) w += (face[ch] ?? 0.6) * this.size + this.spacing;
    return w;
  }

  /** The lines as drawn. */
  lines(): string[] {
    const max = this.wrap > 0 ? this.wrap : Infinity;
    const out: string[] = [];
    for (const para of this.text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (line && this.measure(next) > max) {
          out.push(line);
          line = word;
        } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  /** Lines a `maxLines` setting cuts off. */
  get cut(): number {
    return this.maxLines > 0 ? Math.max(0, this.lines().length - this.maxLines) : 0;
  }
  private drawn(): string[] {
    const all = this.lines();
    return this.maxLines > 0 ? all.slice(0, this.maxLines) : all;
  }
  override get width(): number {
    if (!this.text) return 0;
    const longest = Math.max(...this.drawn().map((l) => this.measure(l)));
    return Math.ceil(longest) + this.pad.x * 2 + this.stroke;
  }
  override set width(_v: number) {}
  override get height(): number {
    if (!this.text) return Math.ceil(this.size * LINE_H);
    const n = this.drawn().length;
    return Math.ceil(n * (this.size * LINE_H + this.lineGap)) + this.pad.y * 2 + this.stroke;
  }
  override set height(_v: number) {}

  setStyle(style: TextStyle): this {
    if (style.fontFamily) this.family = style.fontFamily;
    if (style.fontSize !== undefined) this.size = parseFloat(String(style.fontSize));
    return this;
  }
  setText(t: unknown): this {
    this.text = Array.isArray(t) ? t.join('\n') : String(t ?? '');
    return this;
  }
  setFontSize(n: number | string): this {
    this.size = parseFloat(String(n));
    return this;
  }
  setFontStyle(): this {
    return this;
  }
  setFontFamily(f: string): this {
    this.family = f;
    return this;
  }
  setWordWrapWidth(w: number | null): this {
    this.wrap = w ?? 0;
    return this;
  }
  setMaxLines(n: number): this {
    this.maxLines = n;
    return this;
  }
  setPadding(x: number, y: number): this {
    this.pad = { x, y };
    return this;
  }
  setStroke(_c: string, n: number): this {
    this.stroke = n;
    return this;
  }
  setLineSpacing(n: number): this {
    this.lineGap = n;
    return this;
  }
  setLetterSpacing(n: number): this {
    this.spacing = n;
    return this;
  }
  setShadow(): this {
    return this;
  }
  setBackgroundColor(): this {
    return this;
  }
  setColor(): this {
    return this;
  }
  setAlign(): this {
    return this;
  }
  setResolution(): this {
    return this;
  }
}

export class Rectangle extends Obj {}

/** Every drawing call is accepted and ignored. */
export class Graphics extends Obj {}
for (const name of [
  'clear',
  'fillStyle',
  'lineStyle',
  'fillRect',
  'strokeRect',
  'fillRoundedRect',
  'strokeRoundedRect',
  'fillCircle',
  'strokeCircle',
  'fillEllipse',
  'strokeEllipse',
  'fillTriangle',
  'strokeTriangle',
  'lineBetween',
  'beginPath',
  'moveTo',
  'lineTo',
  'closePath',
  'strokePath',
  'fillPath',
  'arc',
  'slice',
  'fillPoints',
  'strokePoints',
  'fillGradientStyle',
  'setDefaultStyles',
  'save',
  'restore',
]) {
  (Graphics.prototype as unknown as Record<string, unknown>)[name] = function (this: Graphics) {
    return this;
  };
}

export interface FakeScene {
  all: Obj[];
  [key: string]: unknown;
}

/** A scene of `w` by `h` CSS px. Only the panel textures (never painted here) and `art` keys exist. */
export function fakeScene(w: number, h: number): FakeScene {
  const all: Obj[] = [];
  const scene = { all } as unknown as FakeScene;
  const keep = <T extends Obj>(o: T): T => {
    o.scene = scene;
    all.push(o);
    return o;
  };
  const origin = <T extends Obj>(o: T, x: number, y: number, ow = 0, oh = 0): T => {
    o.setPosition(x, y).setSize(ow, oh);
    return o;
  };
  const events = { on: () => {}, once: () => {}, off: () => {}, emit: () => {} };
  Object.assign(scene, {
    add: {
      existing: (o: Obj) => keep(o),
      text: (x: number, y: number, t: unknown, s?: TextStyle) => keep(new Text(x, y, t, s)),
      circle: (x: number, y: number, r = 0) => keep(origin(new Obj(), x, y, r * 2, r * 2)),
      tileSprite: (x: number, y: number) => keep(origin(new Obj(), x, y)),
      rectangle: (x: number, y: number, rw = 0, rh = 0, _c?: number, a = 1) => {
        const r = keep(origin(new Rectangle(), x, y, rw, rh));
        r.opaque = a >= 0.99;
        return r;
      },
      zone: (x: number, y: number, rw = 0, rh = 0) => keep(origin(new Obj(), x, y, rw, rh)),
      image: (x: number, y: number) => keep(origin(new Obj(), x, y, 16, 16)),
      sprite: (x: number, y: number) => keep(origin(new Obj(), x, y, 16, 16)),
      graphics: () => keep(new Graphics()),
      container: (x = 0, y = 0, c: Obj[] = []) => keep(new Container(scene, x, y, c)),
    },
    make: { graphics: () => new Graphics() },
    textures: {
      // every texture is there: nothing is ever painted
      exists: () => true,
      get: (k: string) => ({ key: k, getSourceImage: () => ({ width: 390, height: 260 }) }),
      remove: () => {},
      addCanvas: () => null,
    },
    input: { ...events, keyboard: events, setDraggable: () => {} },
    events,
    time: { now: 0, delayedCall: () => ({ remove: () => {} }), addEvent: () => ({ remove() {} }) },
    tweens: { add: () => ({ stop() {}, remove() {} }), killTweensOf: () => {} },
    scale: { width: w, height: h, on: () => {}, off: () => {} },
    cameras: {
      main: {
        setBackgroundColor: () => {},
        setOrigin() {
          return this;
        },
        setZoom() {
          return this;
        },
        setScroll() {
          return this;
        },
      },
    },
    sys: { game: { device: { os: { desktop: false } } }, isActive: () => true },
    registry: { get: () => undefined, set: () => {} },
    game: { events },
  });
  return scene;
}

export class Scene {}

export default {
  Scene,
  BlendModes: { ADD: 1, SCREEN: 2, MULTIPLY: 3, NORMAL: 0 },
  GameObjects: { Container, Text, Graphics, Rectangle },
  Math: {
    Clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
    Linear: (a: number, b: number, t: number) => a + (b - a) * t,
  },
  Geom: {
    Rectangle: Object.assign(
      class {
        setTo() {}
      },
      { Contains: () => true },
    ),
  },
  Scenes: { Events: { SHUTDOWN: 'shutdown', UPDATE: 'update', DESTROY: 'destroy' } },
  Input: { Events: {} },
  Display: {},
};
