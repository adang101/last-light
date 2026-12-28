/**
 * The Ember's hull round the rooms (what she is: ./shipHull.ts, how she is painted: pixel/ember/everyday.ts). She is a few
 * pictures, each painted by itself and put up in pieces: the hull behind the rooms, and before them the gun and the
 * wing's hangars. Two workers paint, one the hull and one the rest, so the ship stays under the hand meanwhile. When
 * something of her changes only that picture is painted again, and what was there stands until the new one is ready. The pieces
 * outlive the scene: coming back costs nothing.
 *
 * Seen whole she is drawn from two small pictures of all the pieces, scaled down once with care: hard pixels shown at a
 * third of their size or less would swim and break up.
 */
import type Phaser from 'phaser';
import type { HullJob, HullPart, SheetId } from '../pixel/ember/everyday';
import { BOX, WOUNDS } from '../pixel/ember/shipPlan';
import { KINDLING_NUMBERS } from '../../data/hangar/balance';
import { zoomLevels, type Rect } from './layout';
import { HULL_X, HULL_Y, hullSheets, nearPart, type HullLook } from './shipHull';

/** Phaser.Textures.FilterMode. */
const LINEAR = 0;
const NEAREST = 1;
/** Putting pieces up may take this much of a frame. */
const UPLOAD_MS = 5;

interface Part {
  kind: HullPart['kind'];
  /** Which wound, or which of the wing's boats. */
  i: number;
  /** Its own number in the sheet. */
  n: number;
  key: string;
  x: number;
  y: number;
  /** Its size in the world, and how many art px one of its own is. */
  w: number;
  h: number;
  step: number;
}
type Painted = Map<SheetId, Part[]>;
/** What each game has painted, by its texture manager. */
const painted = new WeakMap<object, Painted>();
const paintedIn = (textures: object): Painted => {
  const now = painted.get(textures) ?? new Map<SheetId, Part[]>();
  painted.set(textures, now);
  return now;
};
/** Pieces no longer in use, to be dropped once nothing shows them. */
const freed = new WeakMap<object, Part[]>();
let run = 0;
/** The latest painting asked for by the ship's own view and by a battle's: neither calls off the other's. */
const latest = new Map<boolean, number>();

const isHull = (id: SheetId): boolean => id.startsWith('hull.');
/** What lies behind the rooms: the hull, and what a battle does to it. */
const isBack = (id: SheetId): boolean => isHull(id) || id.startsWith('scars.');
/** As much as the widest window on this screen shows of the world while the rooms are worked. */
const screenWide = (): number =>
  Math.max(window.innerWidth, window.screen?.width ?? 0) / zoomLevels()[0]!;

/** The pictures `look` still lacks. Wounds only ever close, so a wound the hull lacks means it is painted again. */
function lacking(now: Painted, look: HullLook): SheetId[] {
  return hullSheets(look).filter((id) => {
    const parts = now.get(id);
    if (!parts) return true;
    return (
      isHull(id) && !look.open.every((i) => parts.some((q) => q.kind === 'wound' && q.i === i))
    );
  });
}

/** Paint in a worker, or here in slices when there is none. `take` may take its time. */
async function paint(j: HullJob, take: (p: HullPart) => Promise<boolean>): Promise<boolean> {
  const got: HullPart[] = [];
  let ended: 'no' | 'yes' | 'failed' = 'no';
  let wake = (): void => undefined;
  let w: Worker | null = null;
  try {
    if (typeof Worker !== 'undefined')
      w = new Worker(new URL('./hullPaint.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    w = null;
  }
  let taken = 0;
  if (w) {
    w.onmessage = (e: MessageEvent<HullPart | null>) => {
      if (e.data) got.push(e.data);
      else ended = 'yes';
      wake();
    };
    // a worker that cannot start leaves the painting to the frames
    w.onerror = () => {
      ended = 'failed';
      wake();
    };
    w.postMessage(j);
    try {
      for (;;) {
        const p = got.shift();
        if (p) {
          taken++;
          if (!(await take(p))) return false;
        } else if (ended !== 'no') break;
        else await new Promise<void>((r) => (wake = r));
      }
    } finally {
      w.terminate();
    }
    if (ended === 'yes') return true;
  }
  const { paintJob } = await import('../pixel/ember/everyday');
  let t0 = performance.now();
  for (const p of paintJob(j)) {
    // what a worker brought before it failed is up already
    if (p && taken-- <= 0 && !(await take(p))) return false;
    if (performance.now() - t0 < 8) continue;
    await new Promise((r) => setTimeout(r, 0));
    t0 = performance.now();
  }
  return true;
}

/** Have the pictures of a look ready (the first time behind the loading line). True when they are. */
export async function prepareHull(
  scene: Phaser.Scene,
  look: HullLook,
  breathe: () => Promise<unknown>,
  live: () => boolean = () => true,
): Promise<boolean> {
  const { textures } = scene;
  const now = paintedIn(textures);
  const sheets = lacking(now, look);
  if (!sheets.length) return true;
  const id = ++run;
  const lane = !!look.scars;
  latest.set(lane, id);
  const fresh: Painted = new Map(sheets.map((s) => [s, []]));
  let t0 = performance.now();
  const take = async (p: HullPart): Promise<boolean> => {
    if (id !== latest.get(lane) || !live()) return false;
    const { step } = p;
    const at = { kind: p.kind, i: p.i, n: p.n, x: p.x, y: p.y, w: p.w * step, h: p.h * step, step };
    if (p.same !== undefined) {
      const { key } = fresh.get(p.sheet)!.find((q) => q.n === p.same)!;
      fresh.get(p.sheet)?.push({ ...at, key });
      return true;
    }
    const k = `colony.hull.${id}.${p.sheet}.${p.n}`;
    const c = document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    c.getContext('2d')?.putImageData(new ImageData(p.px, p.w, p.h), 0, 0);
    textures.addCanvas(k, c)?.setFilter(p.step > 1 ? LINEAR : NEAREST);
    fresh.get(p.sheet)?.push({ ...at, key: k });
    if (performance.now() - t0 > UPLOAD_MS) {
      await breathe();
      t0 = performance.now();
    }
    return true;
  };
  const near = nearPart(screenWide());
  const wounds = WOUNDS.flatMap((w, i) => (look.open.includes(i) ? [{ ...w, i }] : []));
  const jobs = [sheets.filter(isBack), sheets.filter((s) => !isBack(s))].filter((l) => l.length);
  const done = await Promise.all(jobs.map((l) => paint({ sheets: l, near, wounds }, take)));
  if (!done.every(Boolean) || id !== latest.get(lane) || !live()) {
    for (const p of [...fresh.values()].flat()) if (textures.exists(p.key)) textures.remove(p.key);
    return false;
  }
  const old = freed.get(textures) ?? [];
  for (const [s, parts] of fresh) {
    old.push(...(now.get(s) ?? []));
    now.set(s, parts);
  }
  freed.set(textures, old);
  return true;
}

/** Give back a battle's wounds once it is over; the hull stays, for the ship's own view. */
export function dropScars(scene: Phaser.Scene): void {
  const now = paintedIn(scene.textures);
  for (const s of [...now.keys()]) {
    if (!s.startsWith('scars.')) continue;
    for (const p of now.get(s)!) if (scene.textures.exists(p.key)) scene.textures.remove(p.key);
    now.delete(s);
  }
}

const frame = (): Promise<unknown> => new Promise((r) => requestAnimationFrame(r));

/** One side of the rooms: the pieces there, and the small picture of them all for the view of the whole ship. */
interface Side {
  name: 'back' | 'front';
  layer: Phaser.GameObjects.Container;
  far: Phaser.GameObjects.Image;
  farSig: string;
  sheets: SheetId[];
}

export class HullView {
  /** In the world, under the rooms and under whatever stands on her. */
  readonly layer: Phaser.GameObjects.Container;
  /** The gun and the wing's hangars: over the rooms and under the crew. */
  readonly front: Phaser.GameObjects.Container;
  private readonly sides: readonly Side[];
  private readonly shown = new Map<SheetId, { img: Phaser.GameObjects.Image; at: Part }[]>();
  /** The part of the world in sight. */
  private seen = { x: -1e9, y: -1e9, w: 2e9, h: 2e9 };
  private wanted = '';
  private look: HullLook;
  private zoom = 1;
  private whole = 0;
  private dpr = 1;
  private live = true;
  /** Pieces kept out of sight, by `sheet kind number`: a wound not taken yet, a boat that has flown. */
  private readonly off = new Set<string>();
  private readonly id = ++run;

  constructor(
    private readonly scene: Phaser.Scene,
    look: HullLook,
  ) {
    this.sides = (['back', 'front'] as const).map((name) => {
      const layer = scene.add.container(0, 0);
      const far = scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setVisible(false);
      layer.add(far);
      return { name, layer, far, farSig: '', sheets: [] };
    });
    this.layer = this.sides[0]!.layer;
    this.front = this.sides[1]!.layer;
    this.look = look;
    scene.events.once('shutdown', () => {
      this.live = false;
      for (const s of this.sides)
        if (scene.textures.exists(this.farKey(s))) scene.textures.remove(this.farKey(s));
    });
    this.sync(look);
  }

  /** Which pictures of her are up (for checks). */
  get painted(): string {
    return [...this.shown.keys()].join();
  }

  /** The state changed: a wound closed, a section was opened, or the yard's ship was made whole. */
  sync(look: HullLook): void {
    this.look = look;
    // the wrecks are put away, never painted again: at once, whatever is still being painted
    for (const s of look.covers)
      if (s.startsWith('wreck.'))
        for (const no of KINDLING_NUMBERS) this.setPart(s, 'boat', no, look.wrecks.includes(no));
    const now = paintedIn(this.scene.textures);
    const want = hullSheets(look);
    if (!lacking(now, look).length) {
      this.wanted = '';
      if (want.some((s) => !this.isUp(s)) || want.length !== this.shown.size) this.build();
    } else {
      const key = `${want.join()}|${look.open.join()}`;
      if (key !== this.wanted) {
        this.wanted = key;
        void prepareHull(this.scene, look, frame, () => this.live && this.wanted === key).then(
          (ok) => {
            if (!this.live || this.wanted !== key) return;
            this.wanted = '';
            if (ok) this.build();
          },
        );
      }
      // a section's wrecks go the moment it is opened, whatever is still being painted
      if (!look.half) for (const s of [...this.shown.keys()]) if (s.startsWith('wreck.') && !want.includes(s)) this.drop(s); // prettier-ignore
    }
    this.closeWounds();
    this.showFar();
  }

  /** Is this picture up, as it was last painted? */
  private isUp(s: SheetId): boolean {
    const parts = paintedIn(this.scene.textures).get(s);
    return !!parts && this.shown.get(s)?.[0]?.at === parts[0];
  }

  /** What has been made good is not needed again. */
  private closeWounds(): void {
    const parts = paintedIn(this.scene.textures).get('hull.whole');
    const up = this.shown.get('hull.whole');
    if (!parts || !up || !this.isUp('hull.whole')) return;
    for (const n of up.filter((q) => q.at.kind === 'wound' && !this.look.open.includes(q.at.i))) {
      up.splice(up.indexOf(n), 1);
      parts.splice(parts.indexOf(n.at), 1);
      n.img.destroy();
      this.free([n.at]);
    }
  }

  private free(parts: readonly Part[]): void {
    const { textures } = this.scene;
    for (const p of parts) if (textures.exists(p.key)) textures.remove(p.key);
  }

  /** Take a picture down, and its pieces out of memory. */
  private drop(s: SheetId): void {
    const now = paintedIn(this.scene.textures);
    for (const { img } of this.shown.get(s) ?? []) img.destroy();
    this.shown.delete(s);
    this.free(now.get(s) ?? []);
    now.delete(s);
  }

  /** Put up what the look is made of, and take down the rest. */
  private build(): void {
    const { scene } = this;
    const now = paintedIn(scene.textures);
    const want = hullSheets(this.look);
    for (const list of this.shown.values()) for (const { img } of list) img.destroy();
    this.shown.clear();
    // under a battle the ship's own view sleeps, and wakes to the pictures it had
    if (!this.look.scars) for (const s of [...now.keys()]) if (!want.includes(s)) this.drop(s);
    for (const s of want) {
      const { layer } = this.sides[isBack(s) ? 0 : 1]!;
      const up = (now.get(s) ?? []).map((at) => {
        const img = scene.add
          .image(HULL_X + at.x, HULL_Y + at.y, at.key)
          .setOrigin(0, 0)
          .setScale(at.step);
        layer.add(img);
        return { img, at };
      });
      this.shown.set(s, up);
    }
    this.free(freed.get(scene.textures) ?? []);
    freed.delete(scene.textures);
    for (const side of this.sides) side.farSig = '';
    this.closeWounds();
    this.showFar();
  }

  private readonly farKey = (s: Side): string => `colony.hull.far.${this.id}.${s.name}`;
  private isOff(s: SheetId, at: Part): boolean {
    return this.off.size > 0 && this.off.has(`${s} ${at.kind} ${at.i}`);
  }
  /** Show a wound or a boat (a wreck too), or put it away. `setView` draws what has changed. */
  setPart(s: SheetId, kind: 'wound' | 'boat', i: number, on: boolean): void {
    const key = `${s} ${kind} ${i}`;
    if (on) this.off.delete(key);
    else this.off.add(key);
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
    for (const side of this.sides) {
      if (on) this.paintFar(side);
      side.far.setVisible(on);
    }
    // a piece out of sight costs a change of texture all the same
    const { x, y, w, h } = this.seen;
    for (const [s, list] of this.shown)
      for (const { img, at } of list) {
        const [ax, ay] = [HULL_X + at.x, HULL_Y + at.y];
        img.visible =
          !on && !this.isOff(s, at) && ax < x + w && ax + at.w > x && ay < y + h && ay + at.h > y;
      }
  }

  private paintFar(side: Side): void {
    const sheets = [...this.shown].filter(([s]) => isBack(s) === (side.name === 'back'));
    if (!sheets.length) return;
    // whole device px for the picture, so that it is shown as it was scaled
    const all = Math.max(1, Math.round((BOX.w + 70) * this.whole * this.dpr));
    const k = all / (BOX.w + 70);
    // no larger than what is on it, and on the same px as the other side's
    const on = sheets.flatMap(([, list]) => list.map(({ at }) => at));
    const [ax, ay] = [BOX.x - 50, BOX.y - 20];
    const lo = (v: number): number => Math.max(0, Math.floor(v * k) - 1);
    const [left, top] = [lo(Math.min(...on.map((p) => p.x)) - ax), lo(Math.min(...on.map((p) => p.y)) - ay)]; // prettier-ignore
    const [x0, y0] = [ax + left / k, ay + top / k];
    const w = Math.max(1, Math.ceil((Math.max(...on.map((p) => p.x + p.w)) - x0) * k) + 1);
    const h = Math.max(1, Math.ceil((Math.max(...on.map((p) => p.y + p.h)) - y0) * k) + 1);
    const off = [...this.off].filter((q) => sheets.some(([s]) => q.startsWith(`${s} `)));
    const sig = `${sheets.map(([s, l]) => `${s}:${l.length}`).join()}|${off.join()}|${all}`;
    if (sig === side.farSig) return;
    side.farSig = sig;
    const { textures } = this.scene;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    for (const [s, list] of sheets)
      for (const { at: p } of list) {
        if (this.isOff(s, p)) continue;
        const from = textures.get(p.key).getSourceImage() as HTMLCanvasElement;
        // a hair wider than it is, so that no seam opens between two pieces
        g.drawImage(from, (p.x - x0) * k, (p.y - y0) * k, p.w * k + 0.4, p.h * k + 0.4);
      }
    const key = this.farKey(side);
    side.far.setTexture('__DEFAULT');
    if (textures.exists(key)) textures.remove(key);
    textures.addCanvas(key, c)?.setFilter(LINEAR);
    side.far
      .setTexture(key)
      .setPosition(HULL_X + x0, HULL_Y + y0)
      .setScale(1 / k);
  }
}
