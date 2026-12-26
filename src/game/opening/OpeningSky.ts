/**
 * The sky of the opening behind the colony's cutaway (states: ./skyState.ts, pictures: pixel/shipbattle/slipSky.ts).
 * While it stands the colony's backdrop is swapped for the same hull with an empty sky and empty panes, and these layers
 * lie behind it: stars, the darkness that takes them, Steadfast, the dock lit and unlit. `update` puts everything where
 * the state says; when the state has no more to show, `leave` gives the colony its own sky back and frees the textures.
 * Loaded with a dynamic import, so none of it is in the first download.
 */
import type Phaser from 'phaser';
import { colonyKeys } from '../colony/art';
import { WORLD_W } from '../colony/layout';
import { SPACE_KEY } from '../colony/pixelArt';
import { loopFrame, reducedMotion } from '../motion';
import type { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { backdrop } from '../pixel/ship/cells';
import { YARD, yardHand } from '../pixel/shipbattle/slip';
import {
  DOCK,
  HULL_EDGE,
  LAMP_GAP,
  LAMP_X,
  RING,
  STAR_TILE,
  VEIL,
  darkWindowTile,
  dockBand,
  dockWall,
  hullGlow,
  slipWindowTile,
  starTile,
  starVeil,
  steadfastArc,
  steadfastBand,
} from '../pixel/shipbattle/slipSky';
import { lampsLeft, type SkyState } from './skyState';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;
const SLICE_MS = 8;
const K = (name: string): string => `opening.sky.${name}`;
/** The welders on the hull's edge (world x), and how each takes turns between work and looking at it. */
const WELDERS = [
  { x: 422, work: 2600, rest: 1500, from: 0 },
  { x: 838, work: 3400, rest: 1100, from: 900 },
  { x: 1262, work: 2200, rest: 1900, from: 2100 },
] as const;
/** They go on a little after the lamps are gone, and then stop. */
const HAMMER_ON_MS = 3200;
const FALL_MS = 9000;

const PICTURES: readonly (readonly [string, () => PixelBuffer])[] = [
  ['frame', () => backdrop(WORLD_W, true)],
  ['glow', () => hullGlow(WORLD_W)],
  ['pane.dark', darkWindowTile],
];
const SLIP: readonly (readonly [string, () => PixelBuffer])[] = [
  ['stars', starTile],
  ['veil', starVeil],
  ['arc', () => steadfastArc(WORLD_W)],
  ['band', () => steadfastBand(WORLD_W)],
  ['dock.1', () => dockWall(true)],
  ['dock.0', () => dockWall(false)],
  ['ring.1', () => dockBand(true)],
  ['ring.0', () => dockBand(false)],
  ['pane.1', () => slipWindowTile(true)],
  ['pane.0', () => slipWindowTile(false)],
  ...[0, 1, 2, 3, 4].map((f) => [`yard.${f}`, () => yardHand(f)] as const),
];

export interface SkyView {
  scrollX: number;
  zoom: number;
  /** The viewport's width in screen px. */
  width: number;
}

export class OpeningSky {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private slip: (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite)[] = [];
  private stars!: Phaser.GameObjects.TileSprite;
  private veil!: Phaser.GameObjects.Image;
  private far: Phaser.GameObjects.Image[] = [];
  /** The lit dock, over the unlit: cut back as the lamps go out. */
  private lit: Phaser.GameObjects.Image[] = [];
  private yard: Phaser.GameObjects.Image[] = [];
  private glow!: Phaser.GameObjects.Image;
  private bg!: Phaser.GameObjects.Image;
  /** The windows of the rooms (the colony's own sprites). */
  private panes!: Phaser.GameObjects.Container;
  private time = 0;
  /** Ms since the power went; negative while it is on. */
  private outFor = -1;
  private fellFor = -1;
  private cut = -1;
  private left = false;

  private constructor(
    private readonly scene: Phaser.Scene,
    private readonly was: SkyState,
  ) {}

  /** Paint what this state and those after it need, a slice at a time (the colony is still loading). */
  static async open(scene: Phaser.Scene, was: SkyState): Promise<OpeningSky> {
    let t0 = performance.now();
    for (const [name, paint] of was.place === 'slip' ? [...PICTURES, ...SLIP] : PICTURES) {
      if (scene.textures.exists(K(name))) continue;
      scene.textures.addCanvas(K(name), toCanvas(paint(), 1))?.setFilter(NEAREST);
      if (performance.now() - t0 < SLICE_MS) continue;
      await new Promise((r) => setTimeout(r, 0));
      t0 = performance.now();
    }
    return new OpeningSky(scene, was);
  }

  /** Stand behind `bg`, the colony's backdrop, which is the first thing in `layer`. */
  attach(
    bg: Phaser.GameObjects.Image,
    layer: Phaser.GameObjects.Container,
    panes: Phaser.GameObjects.Container,
  ): void {
    const { scene, was } = this;
    this.bg = bg;
    this.panes = panes;
    bg.setTexture(K('frame'));
    const back: Phaser.GameObjects.GameObject[] = [];
    const image = (name: string, x: number, y: number) => {
      const o = scene.add.image(x, y, K(name)).setOrigin(0, 0);
      back.push(o);
      return o;
    };
    back.push(scene.add.rectangle(0, 0, WORLD_W, STAR_TILE.h, 0x05060c).setOrigin(0, 0));
    this.glow = image('glow', 0, HULL_EDGE - 34);
    if (was.place === 'slip') {
      this.stars = scene.add.tileSprite(0, 0, WORLD_W, STAR_TILE.h, K('stars')).setOrigin(0, 0);
      back.push(this.stars);
      this.veil = image('veil', WORLD_W, 0);
      this.far = [image('arc', 0, HULL_EDGE - 76), image('band', 0, RING.y)];
      this.slip.push(this.stars, this.veil, ...this.far);
      for (const lit of [0, 1])
        for (let x = 0; x < WORLD_W; x += DOCK.w) {
          const pair = [image(`dock.${lit}`, x, 0), image(`ring.${lit}`, x, RING.y)];
          this.slip.push(...pair);
          if (lit) this.lit.push(...pair);
        }
    }
    layer.addAt(back, 0);
    this.objs.push(...back);
    if (was.place === 'slip') {
      this.yard = WELDERS.map((w) =>
        scene.add.image(w.x - YARD.ax, HULL_EDGE + 1 - YARD.ay, K('yard.4')).setOrigin(0, 0),
      );
      layer.addAt(this.yard, layer.getIndex(bg) + 1);
      this.slip.push(...this.yard);
      this.objs.push(...this.yard);
    }
    if (!was.lamps) this.outFor = 60_000;
    if (was.fall) this.fellFor = FALL_MS;
  }

  /** Is this still the opening's sky (false once the colony has its own again)? */
  get up(): boolean {
    return !this.left;
  }

  update(dt: number, state: SkyState | null, view: SkyView): void {
    if (this.left) return;
    if (!state) return this.leave();
    this.time += dt;
    const slip = state.place === 'slip' && this.slip.length > 0;
    for (const o of this.slip) if (o.visible !== slip) o.setVisible(slip);
    if (this.glow.visible === slip) this.glow.setVisible(!slip);
    if (!slip) return this.setPanes(() => K('pane.dark'));

    const still = reducedMotion();
    const x0 = Math.max(0, view.scrollX);
    const x1 = Math.min(WORLD_W, view.scrollX + view.width / view.zoom);
    // Steadfast and the stars are far off: they keep almost still while the ship is looked over
    const drift = Math.round(((x0 + x1) / 2 - WORLD_W / 2) * 0.1);
    if (this.far[0]!.x !== drift) {
      for (const o of this.far) o.setX(drift);
      this.stars.tilePositionX = -Math.round(drift * 1.4);
    }
    this.outFor = state.lamps ? -1 : this.outFor < 0 ? 0 : this.outFor + dt;
    this.fellFor = !state.fall ? -1 : this.fellFor < 0 ? 0 : this.fellFor + dt;
    this.lamps(x1, still);
    this.takeStars(x0, x1, still);
    this.weld(still);
  }

  /** The lamps in sight go out one by one, the far end (the right) first, and the dock's light with them. */
  private lamps(right: number, still: boolean): void {
    const n = Math.ceil((right - LAMP_X) / LAMP_GAP + 0.5);
    const on = lampsLeft(n, this.outFor, still);
    const to = this.outFor < 0 ? WORLD_W + DOCK.w : on * LAMP_GAP + (on > 0 ? LAMP_X / 2 : 0);
    if (to !== this.cut) {
      this.cut = to;
      for (const o of this.lit) {
        const w = Math.max(0, Math.min(DOCK.w, to - o.x));
        o.setCrop(0, 0, w, o.height);
      }
    }
    this.setPanes((x) => K(x < to ? 'pane.1' : 'pane.0'));
  }

  /** The Pale: nothing is seen of them but the stars they stand in front of. */
  private takeStars(x0: number, x1: number, still: boolean): void {
    const k = this.fellFor < 0 ? 0 : still ? 1 : Math.min(1, this.fellFor / FALL_MS);
    this.veil.setVisible(k > 0);
    const reach = VEIL.edge + (Math.min(VEIL.w - VEIL.edge, (x1 - x0) * 0.62) + 40) * k;
    // whole steps of four px: the dither of the empty sky lies the same on both
    this.veil.setX(Math.round((x1 + VEIL.edge * (1 - k) - reach) / 4) * 4);
  }

  private weld(still: boolean): void {
    const stopped = this.outFor > HAMMER_ON_MS || (still && this.outFor >= 0);
    this.yard.forEach((o, i) => {
      const w = WELDERS[i]!;
      const at = (this.time + w.from) % (w.work + w.rest);
      const f = stopped || (!still && at > w.work) ? 4 : loopFrame(this.time, 180, 4, i + 1);
      const key = K(`yard.${f}`);
      if (o.texture.key !== key) o.setTexture(key);
      const dark = this.outFor > 0 && f === 4;
      if (dark !== o.isTinted) o[dark ? 'setTint' : 'clearTint'](0x5a6478);
    });
  }

  /** The rooms' windows look out on the same place. */
  private setPanes(key: (x: number) => string): void {
    for (const o of this.panes.list as Phaser.GameObjects.TileSprite[]) {
      if (!o.texture || !(o.texture.key === SPACE_KEY || o.texture.key.startsWith(K('pane'))))
        continue;
      const k = key(o.x + o.width / 2);
      if (o.texture.key !== k) o.setTexture(k);
    }
  }

  /** Give the colony its own sky. */
  private leave(): void {
    this.left = true;
    this.setPanes(() => SPACE_KEY);
    this.bg.setTexture(colonyKeys.backdrop);
    for (const o of this.objs) o.destroy();
    this.objs = this.slip = this.far = this.lit = this.yard = [];
    for (const [name] of [...PICTURES, ...SLIP])
      if (this.scene.textures.exists(K(name))) this.scene.textures.remove(K(name));
  }
}
