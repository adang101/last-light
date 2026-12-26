/**
 * The Ember's hull round the rooms (what she is: ./shipHull.ts, how she is painted: pixel/ember/everyday.ts). A worker
 * paints her, so the ship stays under the hand meanwhile, and her pieces go up a few at a time; she is painted again only
 * when the yard's half built ship is made whole, and what was there stands until then. The pieces outlive the scene: coming
 * back costs nothing.
 *
 * Seen whole she is drawn from one small picture of all the pieces, scaled down once with care: hard pixels shown at a third of
 * their size or less would swim and break up.
 */
import type Phaser from 'phaser';
import { zoomLevels, type Rect } from './layout';
import type { HullJob, HullPart } from '../pixel/ember/everyday';
import {
  HULL_IH,
  HULL_IW,
  HULL_Y,
  hullKey,
  nearPart,
  shipShape,
  shipWounds,
  type HullLook,
} from './shipHull';

/** Phaser.Textures.FilterMode. */
const LINEAR = 0;
const NEAREST = 1;
const FAR = 'colony.hull.far';
/** Putting pieces up may take this much of a frame. */
const UPLOAD_MS = 5;

interface Part {
  kind: 'piece' | 'wound';
  /** Which wound. */
  i: number;
  key: string;
  x: number;
  y: number;
  /** Its size in the world, and how many art px one of its own is. */
  w: number;
  h: number;
  step: number;
}
interface Painted {
  key: string;
  parts: Part[];
}
/** What each game has painted, by its texture manager. */
const painted = new WeakMap<object, Painted>();
let run = 0;

/** As much as the widest window on this screen shows of the world while the rooms are worked. */
const screenWide = (): number =>
  Math.max(window.innerWidth, window.screen?.width ?? 0) / zoomLevels()[0]!;
const job = (look: HullLook): HullJob => ({
  iw: HULL_IW,
  ih: HULL_IH,
  half: look.half,
  near: nearPart(screenWide()),
  wounds: shipWounds().flatMap((w, i) => (look.open.includes(i) ? [{ ...w, i }] : [])),
});

/** Has it all that `look` shows? Wounds only ever close, so a wound it lacks means another ship altogether. */
const holds = (p: Painted | undefined, look: HullLook): boolean =>
  p?.key === hullKey(look) &&
  look.open.every((i) => p.parts.some((q) => q.kind === 'wound' && q.i === i));

/** Paint `look` in the worker, or here in slices when there is none. `take` may take its time. */
async function paint(look: HullLook, take: (p: HullPart) => Promise<boolean>): Promise<boolean> {
  const j = job(look);
  const inWorker = await new Promise<HullPart[] | null>((done) => {
    if (typeof Worker === 'undefined') return done(null);
    let w: Worker;
    const got: HullPart[] = [];
    const end = (r: HullPart[] | null) => {
      w.terminate();
      done(r);
    };
    try {
      w = new Worker(new URL('./hullPaint.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      return done(null);
    }
    w.onmessage = (e: MessageEvent<HullPart | null>) => (e.data ? void got.push(e.data) : end(got));
    // a worker that cannot start leaves the painting to the frames
    w.onerror = () => end(null);
    w.postMessage(j);
  });
  if (inWorker) {
    for (const p of inWorker) if (!(await take(p))) return false;
    return true;
  }
  const { paintJob } = await import('../pixel/ember/everyday');
  let t0 = performance.now();
  for (const p of paintJob(j)) {
    if (p && !(await take(p))) return false;
    if (performance.now() - t0 < 8) continue;
    await new Promise((r) => setTimeout(r, 0));
    t0 = performance.now();
  }
  return true;
}

/** Have the hull's pictures ready (the first time behind the loading line). True when they are. */
export async function prepareHull(
  scene: Phaser.Scene,
  look: HullLook,
  breathe: () => Promise<unknown>,
  live: () => boolean = () => true,
): Promise<boolean> {
  const { textures } = scene;
  const key = hullKey(look);
  if (holds(painted.get(textures), look)) return true;
  const id = ++run;
  const parts: Part[] = [];
  const drop = (list: readonly Part[]): void => {
    for (const p of list) if (textures.exists(p.key)) textures.remove(p.key);
  };
  let t0 = performance.now();
  const ok = await paint(look, async (p) => {
    if (id !== run || !live()) return false;
    const k = `colony.hull.${id}.${p.kind}.${p.i}`;
    const c = document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    c.getContext('2d')?.putImageData(new ImageData(p.px, p.w, p.h), 0, 0);
    textures.addCanvas(k, c)?.setFilter(p.step > 1 ? LINEAR : NEAREST);
    const { step } = p;
    parts.push({ kind: p.kind, i: p.i, key: k, x: p.x, y: p.y, w: p.w * step, h: p.h * step, step }); // prettier-ignore
    if (performance.now() - t0 > UPLOAD_MS) {
      await breathe();
      t0 = performance.now();
    }
    return true;
  });
  if (!ok || id !== run || !live()) {
    drop(parts);
    return false;
  }
  const was = painted.get(textures);
  painted.set(textures, { key, parts });
  if (was) freed.set(textures, [...(freed.get(textures) ?? []), ...was.parts]);
  return true;
}
/** Pieces no longer in use, to be dropped once nothing shows them. */
const freed = new WeakMap<object, Part[]>();

const frame = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(r));

export class HullView {
  /** In the world, under the rooms and under whatever stands on her. */
  readonly layer: Phaser.GameObjects.Container;
  private readonly far: Phaser.GameObjects.Image;
  private readonly wounds = new Map<number, Phaser.GameObjects.Image>();
  private near: { img: Phaser.GameObjects.Image; at: Part }[] = [];
  /** The part of the world in sight. */
  private seen = { x: -1e9, y: -1e9, w: 2e9, h: 2e9 };
  private shown = '';
  private wanted = '';
  private look: HullLook;
  private farSig = '';
  private zoom = 1;
  private whole = 0;
  private dpr = 1;
  private live = true;

  constructor(
    private readonly scene: Phaser.Scene,
    look: HullLook,
  ) {
    this.layer = scene.add.container(0, 0);
    this.far = scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setVisible(false);
    this.layer.add(this.far);
    this.look = look;
    scene.events.once('shutdown', () => (this.live = false));
    this.build();
    this.sync(look);
  }

  /** Which picture of her is up (for checks). */
  get painted(): string {
    return this.shown;
  }

  /** The state changed: a wound closed, or the yard's ship was made whole. */
  sync(look: HullLook): void {
    this.look = look;
    const key = hullKey(look);
    const now = painted.get(this.scene.textures);
    if ((key !== this.shown || !holds(now, look)) && key !== this.wanted) {
      this.wanted = key;
      void prepareHull(this.scene, look, frame, () => this.live && this.wanted === key).then(
        (ok) => {
          if (!this.live || this.wanted !== key) return;
          this.wanted = '';
          if (ok) this.build();
        },
      );
    }
    // what has been made good is not needed again
    if (now && key === this.shown)
      for (const [i, img] of this.wounds) {
        if (look.open.includes(i)) continue;
        const at = now.parts.findIndex((p) => p.kind === 'wound' && p.i === i);
        const [p] = at < 0 ? [] : now.parts.splice(at, 1);
        img.destroy();
        this.wounds.delete(i);
        if (p && this.scene.textures.exists(p.key)) this.scene.textures.remove(p.key);
      }
    this.showFar();
  }

  /** Put up what is painted. */
  private build(): void {
    const now = painted.get(this.scene.textures);
    if (!now) return;
    for (const o of [...this.near.map((n) => n.img), ...this.wounds.values()]) o.destroy();
    this.near = [];
    this.wounds.clear();
    for (const p of now.parts) {
      const img = this.scene.add
        .image(p.x, HULL_Y + p.y, p.key)
        .setOrigin(0, 0)
        .setScale(p.step);
      this.layer.add(img);
      if (p.kind === 'piece') this.near.push({ img, at: p });
      else this.wounds.set(p.i, img.setVisible(this.look.open.includes(p.i)));
    }
    this.shown = now.key;
    const old = freed.get(this.scene.textures) ?? [];
    freed.delete(this.scene.textures);
    for (const p of old) if (this.scene.textures.exists(p.key)) this.scene.textures.remove(p.key);
    this.farSig = '';
    this.showFar();
  }

  /** How she is looked at: from `whole` (the zoom that shows all of her) up, and what part of the world is in sight. */
  setView(zoom: number, whole: number, dpr: number, seen: Rect): void {
    this.seen = seen;
    this.zoom = zoom;
    this.whole = whole;
    this.dpr = dpr;
    this.showFar();
  }

  private showFar(): void {
    const on = this.whole > 0 && this.zoom < this.whole * 1.3;
    if (on) this.paintFar();
    this.far.setVisible(on);
    // a piece out of sight costs a change of texture all the same
    const { x, y, w, h } = this.seen;
    for (const { img, at } of this.near)
      img.visible =
        !on && at.x < x + w && at.x + at.w > x && HULL_Y + at.y < y + h && HULL_Y + at.y + at.h > y;
    for (const [i, o] of this.wounds) o.setVisible(!on && this.look.open.includes(i));
  }

  private paintFar(): void {
    const now = painted.get(this.scene.textures);
    if (!now || now.key !== this.shown) return;
    const s = shipShape();
    const [x0, y0] = [s.x0 - 50, s.y0 - 20];
    // whole device px for the picture, so that it is shown as it was scaled
    const w = Math.max(1, Math.round((s.x1 + 20 - x0) * this.whole * this.dpr));
    const k = w / (s.x1 + 20 - x0);
    const h = Math.max(1, Math.round((s.y1 + 20 - y0) * k));
    const sig = `${this.shown}|${this.look.open.join()}|${w}`;
    if (sig === this.farSig) return;
    this.farSig = sig;
    const { textures } = this.scene;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    for (const p of now.parts) {
      if (p.kind === 'wound' && !this.look.open.includes(p.i)) continue;
      const from = textures.get(p.key).getSourceImage() as HTMLCanvasElement;
      // a hair wider than it is, so that no seam opens between two pieces
      g.drawImage(from, (p.x - x0) * k, (p.y - y0) * k, p.w * k + 0.4, p.h * k + 0.4);
    }
    this.far.setTexture('__DEFAULT');
    if (textures.exists(FAR)) textures.remove(FAR);
    textures.addCanvas(FAR, c)?.setFilter(LINEAR);
    this.far
      .setTexture(FAR)
      .setPosition(x0, HULL_Y + y0)
      .setScale(1 / k);
  }
}
