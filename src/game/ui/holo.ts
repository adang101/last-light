import Phaser from 'phaser';
import { ctx2d, makeCanvas } from '../art/draw';
import { DPR } from './display';
import { panelScheme, type PanelVariant } from './palettes';
import { THEME } from './theme';
import { mute } from '../access/model';

/** Look of a panel (the file keeps its old "holo" name). */
export type HoloVariant = PanelVariant;

const refs = new Map<string, number>();

function holoKey(scene: Phaser.Scene, w: number, h: number, v: HoloVariant): string {
  w = Math.max(8, Math.round(w));
  h = Math.max(8, Math.round(h));
  const key = `holo${THEME.rev}_${v}_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const S = DPR;
  const c = makeCanvas(w * S, h * S);
  const ctx = ctx2d(c);
  ctx.scale(S, S);
  const sc = panelScheme(v, THEME.sem, THEME.highContrast);
  const r = 2;
  const round = (): void => {
    ctx.beginPath();
    ctx.roundRect(sc.line / 2, sc.line / 2, w - sc.line, h - sc.line, r);
  };
  round();
  ctx.fillStyle = sc.fill;
  ctx.fill();
  if (sc.bar) {
    ctx.save();
    round();
    ctx.clip();
    ctx.fillStyle = sc.bar;
    ctx.fillRect(0, 0, sc.barW ?? 3, h);
    ctx.restore();
  }
  round();
  ctx.lineWidth = sc.line;
  ctx.strokeStyle = sc.edge;
  ctx.stroke();
  scene.textures.addCanvas(key, c);
  return key;
}

function trim(scene: Phaser.Scene): void {
  if (refs.size < 90) return;
  for (const [k, n] of [...refs]) {
    if (n <= 0 && scene.textures.exists(k)) {
      scene.textures.remove(k);
      refs.delete(k);
    }
  }
}

/** A flat panel: sized, cached background plus (optionally) an input-swallowing hit area. */
export class HoloRect extends Phaser.GameObjects.Container {
  private readonly img: Phaser.GameObjects.Image;
  private key = '';
  private variant: HoloVariant;

  constructor(scene: Phaser.Scene, variant: HoloVariant, swallow = false) {
    super(scene, 0, 0);
    this.variant = variant;
    this.img = scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0);
    this.add(this.img);
    scene.add.existing(this);
    this.setSize(10, 10);
    if (swallow) {
      // A container's hit area is measured from its centre (its display origin is half its size).
      this.setInteractive(new Phaser.Geom.Rectangle(5, 5, 10, 10), Phaser.Geom.Rectangle.Contains);
      mute(this);
    }
  }

  setVariant(v: HoloVariant): this {
    if (v !== this.variant) {
      this.variant = v;
      this.setSize(this.width, this.height);
    }
    return this;
  }

  override setSize(w: number, h: number): this {
    super.setSize(w, h);
    if (!this.img) return this;
    const next = holoKey(this.scene, w, h, this.variant);
    if (next !== this.key) {
      if (this.key) refs.set(this.key, (refs.get(this.key) ?? 1) - 1);
      this.key = next;
      refs.set(next, (refs.get(next) ?? 0) + 1);
      this.img.setTexture(next);
      trim(this.scene);
    }
    this.img.setDisplaySize(Math.max(8, Math.round(w)), Math.max(8, Math.round(h)));
    const hit = this.input?.hitArea as Phaser.Geom.Rectangle | undefined;
    hit?.setTo(w / 2, h / 2, w, h);
    return this;
  }
}
