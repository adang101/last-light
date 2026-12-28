/**
 * The sky of the opening behind the colony's view of the Ember (states: ./skyState.ts, pictures: pixel/shipbattle/slipSky.ts).
 * In the slip Steadfast stands where Eden will, and the dock is round her: its wall and ribs behind, lit and unlit, the
 * arms that hold her in front. Between the stars there is nothing but her own lamps. The hull ring's wall is swapped
 * for one with empty panes, so that the same shows through them. `update` puts everything where the state says; when
 * the state has no more to show, `leave` gives the colony its own sky back and frees the textures. Loaded with a dynamic
 * import, so none of it is in the first download.
 */
import type Phaser from 'phaser';
import type { ColonySky } from '../colony/ColonySky';
import type { View, Viewport } from '../colony/layout';
import { RING_KEY, SPACE_KEY } from '../colony/pixelArt';
import { RING_END, HULL_X, deckY, shipBox } from '../colony/shipHull';
import { loopFrame, reducedMotion } from '../motion';
import type { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { PROW, STERN } from '../pixel/ember/shipPlan';
import { ringWall } from '../pixel/ship/cells';
import { CLAMP, YARD, slipClamp, yardHand } from '../pixel/shipbattle/slip';
import {
  ARM,
  DECK,
  DOCK,
  DOCK_PROPS,
  GLOW,
  LAMP_GAP,
  LAMP_X,
  RING,
  VEIL_EDGE,
  darkWindowTile,
  dockArm,
  dockBand,
  dockDeck,
  dockRibs,
  dockWall,
  hullGlow,
  slipWindowTile,
  starVeil,
  steadfastBand,
  steadfastCap,
} from '../pixel/shipbattle/slipSky';
import { YARD_CELLS, yardCell, yardShaft, yardVariant } from '../pixel/shipbattle/yardDecks';
import { lampsLeft, type SkyState } from './skyState';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;
const LINEAR = 0;
/** Under this zoom the dock is drawn from pictures a quarter the size: its hard px would break up and swim. */
const FAR_ZOOM = 0.45;
const FAR = 4;
const ofDock = (name: string): boolean => /^(dock|ribs|deck|top|prop)\./.test(name);
const SLICE_MS = 8;
const K = (name: string): string => `opening.sky.${name}`;
/** The welders on her back (art px of her plan), and how each takes turns between work and looking at it. */
const WELDERS = [
  { x: 1100, work: 2600, rest: 1500, from: 0 },
  { x: 2200, work: 3400, rest: 1100, from: 900 },
  { x: 3650, work: 2200, rest: 1900, from: 2100 },
  { x: 4510, work: 3000, rest: 1300, from: 1500 },
] as const;
/** They go on a little after the lamps are gone, and then stop. */
const HAMMER_ON_MS = 3200;
const FALL_MS = 9000;
/** The dock: where its far wall's top is, and how far it reaches round her, in repeats. */
const WALL_Y = -62;
const LEFT = -3 * DOCK.w;
const WIDE = 15 * DOCK.w;
const OVER = 2;
/** The arms that hold her (art px of her plan), clear of bays, guns and scaffolds; each has its number. */
const ARMS = [-330, 120, 1848, 2360, 2960, 3990, 4740] as const;
/** In the dark a hand or an arm of the dock is only seen against her. */
const UNLIT = 0x5a6478;
/** No more lamps than this go out one after another: from far off they go in bunches. */
const LAMPS_MOST = 18;

const PICTURES: readonly (readonly [string, () => PixelBuffer])[] = [
  ['frame', () => ringWall(RING_END, true)],
  ['glow', hullGlow],
  ['pane.dark', darkWindowTile],
];
const SLIP: readonly (readonly [string, () => PixelBuffer])[] = [
  ['band', () => steadfastBand(RING_END)],
  ['dock.1', () => dockWall(true)],
  ['dock.0', () => dockWall(false)],
  ['ribs.1', () => dockRibs(true)],
  ['ribs.0', () => dockRibs(false)],
  ['ring.1', () => dockBand(true)],
  ['ring.0', () => dockBand(false)],
  ['pane.1', () => slipWindowTile(true)],
  ['pane.0', () => slipWindowTile(false)],
  ['deck.1', () => dockDeck(true, true)],
  ['deck.0', () => dockDeck(false, true)],
  ['top.1', () => dockDeck(true, false)],
  ['top.0', () => dockDeck(false, false)],
  ...DOCK_PROPS.flatMap((p) =>
    [1, 0].map((k) => [`prop.${p.id}.${k}`, () => p.paint(k === 1)] as const),
  ),
  ['arm', dockArm],
  ...[1, 0].flatMap((k) => [
    ...Array.from({ length: YARD_CELLS }, (_, v) => [`cell.${v}.${k}`, () => yardCell(v, k === 1)] as const), // prettier-ignore
    [`shaft.${k}`, () => yardShaft(k === 1)] as const,
  ]),
  ...ARMS.map((_, i) => [`clamp.${i}`, () => slipClamp(0, i + 1)] as const),
  ...[0, 1, 2, 3, 4].map((f) => [`yard.${f}`, () => yardHand(f)] as const),
];

/** What of the colony's view this sky stands in. */
export interface SkyPlace {
  /** The hull ring's wall. */
  ring: Phaser.GameObjects.Image;
  /** The windows of the rooms (the colony's own sprites). */
  panes: Phaser.GameObjects.Container;
  /** The stars and the planet, on the screen. */
  sky: ColonySky;
  /** The world's lowest layer, and the hull in it. */
  behind: Phaser.GameObjects.Container;
  hull: Phaser.GameObjects.Container;
  /** Ask `deck` and `shaft` again: what her closed decks look like has changed. */
  cells: () => void;
}

export class OpeningSky {
  private objs: Phaser.GameObjects.GameObject[] = [];
  /** What is only in the slip. */
  private slip: (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite)[] = [];
  /** The lit dock, over the unlit: cut back as the lamps go out. */
  private lit: Phaser.GameObjects.TileSprite[] = [];
  /** What stands about in it, the lit picture over the unlit one: gone once its lamps are. */
  private props: Phaser.GameObjects.Image[] = [];
  private yard: Phaser.GameObjects.Image[] = [];
  private arms: (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite)[] = [];
  private glow: Phaser.GameObjects.Image[] = [];
  private veil: Phaser.GameObjects.Image | null = null;
  /** The dock's pictures, which have a small one each for the view of all of her. */
  private dockwork: { o: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite; name: string }[] = []; // prettier-ignore
  private isFar = false;
  private at!: SkyPlace;
  private time = 0;
  /** Ms since the power went; negative while it is on. */
  private outFor = -1;
  private fellFor = -1;
  private cut = Infinity;
  private left = false;
  /** She is in the slip: her closed decks are only unfinished. */
  private building = false;

  private constructor(
    private readonly scene: Phaser.Scene,
    private readonly was: SkyState,
  ) {
    this.building = was.place === 'slip';
    if (!was.lamps) this.cut = -Infinity;
  }

  /** Paint what this state and those after it need, a slice at a time (the colony is still loading). */
  static async open(scene: Phaser.Scene, was: SkyState): Promise<OpeningSky> {
    let t0 = performance.now();
    for (const [name, paint] of was.place === 'slip' ? [...PICTURES, ...SLIP] : PICTURES) {
      if (scene.textures.exists(K(name))) continue;
      const c = toCanvas(paint(), 1);
      scene.textures.addCanvas(K(name), c)?.setFilter(NEAREST);
      if (ofDock(name)) {
        const small = document.createElement('canvas');
        small.width = Math.ceil(c.width / FAR);
        small.height = Math.ceil(c.height / FAR);
        const g = small.getContext('2d');
        if (g) {
          g.imageSmoothingQuality = 'high';
          g.drawImage(c, 0, 0, c.width / FAR, c.height / FAR);
        }
        scene.textures.addCanvas(K(`${name}.far`), small)?.setFilter(LINEAR);
      }
      if (performance.now() - t0 < SLICE_MS) continue;
      await new Promise((r) => setTimeout(r, 0));
      t0 = performance.now();
    }
    return new OpeningSky(scene, was);
  }

  attach(at: SkyPlace): void {
    const { scene, was } = this;
    this.at = at;
    at.ring.setTexture(K('frame'));
    // her lamps all along her back
    const behind: Phaser.GameObjects.GameObject[] = [];
    for (let x = HULL_X + STERN + 110; x < HULL_X + PROW - 100; x += 262) {
      const y = deckY(x) - GLOW.h + 6;
      this.glow.push(scene.add.image(x - (GLOW.w >> 1), y, K('glow')).setOrigin(0, 0));
    }
    behind.push(...this.glow);
    if (was.place === 'slip') {
      behind.push(...this.dock());
      const ring = [
        scene.add.image(0, RING.y, K('band')).setOrigin(0, 0),
        ...this.pair('ring', 0, RING.y, RING_END, RING.h),
      ];
      at.behind.addAt(ring, at.behind.getIndex(at.ring));
      this.slip.push(...ring);
      const front = this.front();
      at.behind.addAt(front, at.behind.getIndex(at.hull) + 1);
      this.slip.push(...front);
      this.objs.push(...ring, ...front);
      at.sky.show({ stars: true, cap: { key: K('steadfast'), paint: steadfastCap } });
    } else at.sky.show({ stars: false, cap: null });
    at.behind.addAt(behind, 0);
    this.objs.push(...behind);
    if (!was.lamps) this.outFor = 60_000;
    if (was.fall) this.fellFor = FALL_MS;
  }

  /** A run of the dock, unlit with the lit one over it. */
  private pair(
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): Phaser.GameObjects.TileSprite[] {
    const two = [0, 1].map((lit) =>
      this.scene.add.tileSprite(x, y, w, h, K(`${name}.${lit}`)).setOrigin(0, 0),
    );
    if (ofDock(`${name}.`)) two.forEach((o, i) => this.dockwork.push({ o, name: `${name}.${i}` }));
    this.lit.push(two[1]!);
    return two;
  }

  /** The dock behind her: the far wall over her back, its ribs over and under it, a floor and a roof. */
  private dock(): (Phaser.GameObjects.TileSprite | Phaser.GameObjects.Image)[] {
    const h = DOCK.h;
    const top = WALL_Y - OVER * h;
    // she rests on the blocks: the floor lies under the lowest of her
    const box = shipBox();
    const foot = box.y + box.h - 6;
    const all = [
      ...this.pair('ribs', LEFT, top, WIDE, OVER * h),
      ...this.pair('ribs', LEFT, WALL_Y + h, WIDE, foot + DECK.floor - WALL_Y - h),
      ...this.pair('deck', LEFT, foot, WIDE, DECK.h),
      ...this.pair('top', LEFT, top - DECK.h, WIDE, DECK.h),
      ...this.pair('dock', LEFT, WALL_Y, WIDE, h),
    ];
    const props = [0, 1].flatMap((lit) =>
      DOCK_PROPS.map((p) =>
        this.scene.add.image(p.x, WALL_Y + p.y, K(`prop.${p.id}.${lit}`)).setOrigin(0, 0),
      ),
    );
    props.forEach((o, i) => {
      const p = DOCK_PROPS[i % DOCK_PROPS.length]!;
      this.dockwork.push({ o, name: `prop.${p.id}.${i < DOCK_PROPS.length ? 0 : 1}` });
    });
    this.props = props.slice(DOCK_PROPS.length);
    this.slip.push(...all, ...props);
    return [...all, ...props];
  }

  /** Before her: the arms with their clamps on her back, and the hands at work. */
  private front(): (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite)[] {
    const { scene } = this;
    const top = WALL_Y - OVER * DOCK.h;
    ARMS.forEach((at, i) => {
      const x = HULL_X + at;
      const jaw = deckY(x) + 12;
      const up = jaw - CLAMP.ay + 8;
      this.arms.push(
        scene.add.tileSprite(x - (ARM.w >> 1), top, ARM.w, up - top, K('arm')).setOrigin(0, 0),
        scene.add.image(x - CLAMP.ax, jaw - CLAMP.ay, K(`clamp.${i}`)).setOrigin(0, 0),
      );
    });
    this.yard = WELDERS.map((w) =>
      scene.add
        .image(HULL_X + w.x - YARD.ax, deckY(HULL_X + w.x) + 1 - YARD.ay, K('yard.4'))
        .setOrigin(0, 0),
    );
    return [...this.arms, ...this.yard];
  }

  /** The picture of a closed cell whose left edge is at `x` in the world, or null where it is the colony's own. */
  deck(layer: number, col: number, x: number): string | null {
    return this.building ? K(`cell.${yardVariant(layer, col)}.${x < this.cut ? 1 : 0}`) : null;
  }
  /** The lift's shaft past the last deck it serves. */
  shaft(x: number): string | null {
    return this.building ? K(`shaft.${x < this.cut ? 1 : 0}`) : null;
  }

  /** Is this still the opening's sky (false once the colony has its own again)? */
  get up(): boolean {
    return !this.left;
  }

  update(dt: number, state: SkyState | null, view: View, vp: Viewport): void {
    if (this.left) return;
    if (!state) return this.leave();
    this.time += dt;
    const slip = state.place === 'slip' && this.slip.length > 0;
    if (slip !== this.building) {
      this.building = slip;
      this.at.cells();
    }
    for (const o of this.slip) if (o.visible !== slip) o.setVisible(slip);
    for (const o of this.glow) if (o.visible === slip) o.setVisible(!slip);
    if (!slip) {
      this.veil?.setVisible(false);
      this.at.sky.show({ stars: false, cap: null });
      return this.setPanes(() => K('pane.dark'));
    }
    this.setFar(view.zoom < FAR_ZOOM);
    const still = reducedMotion();
    const x0 = Math.max(LEFT, view.scrollX);
    const x1 = Math.min(LEFT + WIDE, view.scrollX + vp.w / view.zoom);
    this.outFor = state.lamps ? -1 : this.outFor < 0 ? 0 : this.outFor + dt;
    this.fellFor = !state.fall ? -1 : this.fellFor < 0 ? 0 : this.fellFor + dt;
    this.lamps(x0, x1, still);
    this.takeStars(vp, still);
    this.weld(still);
  }

  private setFar(on: boolean): void {
    if (on === this.isFar) return;
    this.isFar = on;
    for (const { o, name } of this.dockwork) {
      o.setTexture(K(on ? `${name}.far` : name));
      if ('setTileScale' in o) o.setTileScale(on ? FAR : 1);
      else o.setScale(on ? FAR : 1);
    }
  }

  /** The lamps in sight go out one by one, the far end (the right) first, and the dock's light with them. */
  private lamps(from: number, right: number, still: boolean): void {
    const bunch = Math.max(1, Math.ceil((right - from) / LAMP_GAP / LAMPS_MOST));
    const n = Math.ceil(((right - LEFT - LAMP_X) / LAMP_GAP + 0.5) / bunch);
    const on = lampsLeft(n, this.outFor, still) * bunch;
    const to = this.outFor < 0 ? LEFT + WIDE : LEFT + on * LAMP_GAP + (on > 0 ? LAMP_X / 2 : 0);
    if (to !== this.cut) {
      this.cut = to;
      for (const o of this.lit) {
        const w = Math.max(0, Math.min(o.x < 0 ? WIDE : RING_END, to - o.x));
        o.setVisible(w > 0);
        if (w > 0) o.setSize(w, o.height);
      }
      this.at.cells();
    }
    for (const o of this.lit) if (to <= o.x) o.setVisible(false);
    for (const o of this.props) o.setVisible(o.x + o.displayWidth / 2 < to);
    this.setPanes((x) => K(x < to ? 'pane.1' : 'pane.0'));
  }

  /** The Pale: nothing is seen of them but the stars they stand in front of. */
  private takeStars(vp: Viewport, still: boolean): void {
    const k = this.fellFor < 0 ? 0 : still ? 1 : Math.min(1, this.fellFor / FALL_MS);
    if (k <= 0) return void this.veil?.setVisible(false);
    const px = this.at.sky.pixel;
    const h = Math.ceil(vp.h / px);
    const deep = Math.ceil((vp.w * 0.62) / px) + 40;
    const key = K('veil');
    const had = this.veil?.texture.getSourceImage();
    if (!had || had.height !== h || had.width !== deep + VEIL_EDGE) {
      this.veil?.destroy();
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      this.scene.textures
        .addCanvas(key, toCanvas(starVeil(deep + VEIL_EDGE, h), 1))
        ?.setFilter(NEAREST);
      this.veil = this.scene.add.image(0, vp.y, key).setOrigin(0, 0);
      this.at.sky.overStars(this.veil);
      this.objs.push(this.veil);
    }
    const reach = (VEIL_EDGE + deep) * k;
    this.veil!.setVisible(true)
      .setScale(px)
      .setPosition(vp.x + vp.w - Math.round(reach) * px, vp.y);
  }

  private weld(still: boolean): void {
    const stopped = this.outFor > HAMMER_ON_MS || (still && this.outFor >= 0);
    const tint = (o: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite, dark: boolean) => {
      if (dark !== o.isTinted) o[dark ? 'setTint' : 'clearTint'](UNLIT);
    };
    for (const o of this.arms) tint(o, this.outFor > 0 && o.x > this.cut);
    this.yard.forEach((o, i) => {
      const w = WELDERS[i]!;
      const at = (this.time + w.from) % (w.work + w.rest);
      const f = stopped || (!still && at > w.work) ? 4 : loopFrame(this.time, 180, 4, i + 1);
      const key = K(`yard.${f}`);
      if (o.texture.key !== key) o.setTexture(key);
      tint(o, this.outFor > 0 && f === 4);
    });
  }

  /** The rooms' windows look out on the same place. */
  private setPanes(key: (x: number) => string): void {
    for (const o of this.at.panes.list as Phaser.GameObjects.TileSprite[]) {
      if (!o.texture || !(o.texture.key === SPACE_KEY || o.texture.key.startsWith(K('pane'))))
        continue;
      const k = key(o.x + o.width / 2);
      if (o.texture.key !== k) o.setTexture(k);
    }
  }

  /** Give the colony its own sky. */
  private leave(): void {
    this.left = true;
    this.building = false;
    this.at.cells();
    this.setPanes(() => SPACE_KEY);
    this.at.ring.setTexture(RING_KEY);
    this.at.sky.show(null);
    for (const o of this.objs) o.destroy();
    this.objs = [];
    this.slip = this.lit = this.props = this.yard = this.arms = this.glow = [];
    this.dockwork = [];
    for (const name of [...PICTURES, ...SLIP].map((p) => p[0]).concat('veil', 'steadfast'))
      for (const key of [K(name), K(`${name}.far`)])
        if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
  }
}
