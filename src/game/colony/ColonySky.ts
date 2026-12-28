/**
 * The sky behind the ship: stars and Eden (pixel/ship/sky.ts). They are too far off to move with her, so they stand on
 * the screen: Eden's limb shows over her back while her rooms are worked, and sinks behind her as all of her comes
 * into view. While the opening has a sky of its own (opening/OpeningSky.ts) this one waits.
 */
import type Phaser from 'phaser';
import type { PixelBuffer } from '../pixel/buffer';
import { toCanvas } from '../pixel/canvas';
import { LIMB_TOP, STAR_FIELD, edenCap, starField } from '../pixel/ship/sky';
import { DPR } from '../ui/display';
import { HULL_Y } from './shipHull';
import type { View, Viewport } from './layout';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;
const STARS = 'colony.sky.stars';
const EDEN = 'colony.sky.eden';
/** Eden is painted no wider than this; a larger screen shows it at two px for one. */
const WIDEST = 1600;
/** How much of the view's height the cap covers, and where its limb stands when all of the ship is seen. */
const DEEP = 0.66;
const WHOLE_AT = 0.44;
const SLICE_MS = 8;

/** Art px across, art px down and screen px to one of them, for a view this large. */
export function capSize(
  vp: { w: number; h: number },
  dpr: number,
): { w: number; h: number; k: number } {
  const n = Math.max(1, Math.ceil((vp.w * dpr) / WIDEST));
  const k = n / dpr;
  return { w: Math.ceil(vp.w / k), h: Math.ceil((vp.h * DEEP) / k), k };
}

type Cap = { key: string; paint: (w: number, h: number) => Generator<void, PixelBuffer> };
/** Another sky than Eden's: with stars or without, and what planet stands in it. */
export interface OtherSky {
  stars: boolean;
  cap: Cap | null;
}
const HOME: OtherSky = { stars: true, cap: { key: EDEN, paint: edenCap } };

export class ColonySky {
  readonly layer: Phaser.GameObjects.Container;
  private readonly dark: Phaser.GameObjects.Rectangle;
  private readonly stars: Phaser.GameObjects.TileSprite;
  private readonly planet: Phaser.GameObjects.Image;
  private now: OtherSky = HOME;
  private painting = '';
  private live = true;
  private last: { view: View; vp: Viewport; whole: number; foot: number } | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    if (!scene.textures.exists(STARS))
      scene.textures.addCanvas(STARS, toCanvas(starField(), 1))?.setFilter(NEAREST);
    this.dark = scene.add.rectangle(0, 0, 8, 8, 0x05060c).setOrigin(0, 0);
    this.stars = scene.add.tileSprite(0, 0, STAR_FIELD, STAR_FIELD, STARS).setOrigin(0, 0);
    this.planet = scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setVisible(false);
    this.layer = scene.add.container(0, 0, [this.dark, this.stars, this.planet]);
    scene.events.once('shutdown', () => (this.live = false));
  }

  /** Screen px to one of this sky's. */
  get pixel(): number {
    return this.stars.scaleX;
  }

  /** Another sky (the opening's), or null for Eden's. */
  show(sky: OtherSky | null): void {
    const next = sky ?? HOME;
    if (next.stars === this.now.stars && next.cap?.key === this.now.cap?.key) return;
    this.now = next;
    this.painting = '';
    // its picture may be taken away with it
    this.planet.setTexture('__DEFAULT').setVisible(false);
    if (this.last) this.place(this.last.view, this.last.vp, this.last.whole, this.last.foot);
  }

  /** Put something before the stars and behind the planet. */
  overStars(o: Phaser.GameObjects.GameObject): void {
    this.layer.addAt(o, this.layer.getIndex(this.planet));
  }

  /**
   * The view's size, and where the planet stands in it; `whole` 0 (the rooms) .. 1 (all of her). Under `foot` (screen
   * y) the ship hides everything, and nothing is drawn there: a phone feels each layer it has to fill.
   */
  place(view: View, vp: Viewport, whole: number, foot = vp.y + vp.h): void {
    this.last = { view, vp, whole, foot };
    const deep = Math.max(1, foot - vp.y);
    const { textures } = this.scene;
    const { w, h, k } = capSize(vp, DPR);
    this.dark.setPosition(vp.x, vp.y).setSize(vp.w, vp.h).setVisible(!this.now.stars);
    this.stars
      .setPosition(vp.x, vp.y)
      .setSize(Math.ceil(vp.w / k), Math.ceil(deep / k))
      .setScale(k)
      .setVisible(this.now.stars);
    this.stars.tilePositionX = Math.round((view.scrollX * view.zoom * 0.05) / k);
    this.stars.tilePositionY = Math.round((view.scrollY * view.zoom * 0.05) / k);
    const { cap } = this.now;
    if (!cap) return void this.planet.setVisible(false);
    const had = textures.exists(cap.key) ? textures.get(cap.key).getSourceImage() : null;
    if (!had || had.width !== w || had.height < h * 0.96) void this.paint(cap, w, h);
    this.planet.setVisible(had !== null);
    if (!had) return;
    if (this.planet.texture.key !== cap.key) this.planet.setTexture(cap.key);
    // over the ship's back in the rooms' view, half way down behind her in the other
    const back = vp.y + (HULL_Y - 184 - view.scrollY) * view.zoom;
    const near = vp.y + Math.max(8, (back - vp.y) * 0.3);
    const far = vp.y + vp.h * WHOLE_AT;
    const scale = Math.max(k, vp.w / had.width);
    const y = near + (far - near) * whole - LIMB_TOP * scale;
    const shown = Math.ceil((foot - y) / scale);
    if (shown < 1) return void this.planet.setVisible(false);
    this.planet
      .setScale(scale)
      .setPosition(vp.x, Math.round(y * DPR) / DPR)
      .setCrop(0, 0, had.width, Math.min(had.height, shown));
  }

  /** The planet for a screen this large, a slice at a time; what stands meanwhile is stretched. */
  private async paint(cap: Cap, w: number, h: number): Promise<void> {
    const id = `${cap.key}.${w}.${h}`;
    if (this.painting === id) return;
    this.painting = id;
    const steps = cap.paint(w, h);
    let t0 = performance.now();
    let r = steps.next();
    while (!r.done) {
      if (performance.now() - t0 > SLICE_MS) {
        await new Promise((f) => setTimeout(f, 0));
        if (!this.live || this.painting !== id) return;
        t0 = performance.now();
      }
      r = steps.next();
    }
    const { textures } = this.scene;
    this.planet.setTexture('__DEFAULT');
    if (textures.exists(cap.key)) textures.remove(cap.key);
    textures.addCanvas(cap.key, toCanvas(r.value, 1))?.setFilter(NEAREST);
    if (this.last) this.place(this.last.view, this.last.vp, this.last.whole, this.last.foot);
  }
}
