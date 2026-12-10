import Phaser from 'phaser';
import { ctx2d, makeCanvas, lin, tracePath, type Pt } from '../art/draw';
import { DPR } from './display';

/** Look of a holographic panel. */
export type HoloVariant = 'panel' | 'bar' | 'button' | 'active' | 'primary' | 'alert' | 'danger';

const SCHEMES: Record<
  HoloVariant,
  { top: string; bot: string; edge: string; edgeA: number; bracket: string; scan: string }
> = {
  panel: {
    top: 'rgba(10,28,42,0.84)',
    bot: 'rgba(5,14,24,0.9)',
    edge: '111,233,255',
    edgeA: 0.5,
    bracket: 'rgba(160,242,255,0.95)',
    scan: 'rgba(120,225,255,0.045)',
  },
  bar: {
    top: 'rgba(8,22,34,0.9)',
    bot: 'rgba(4,11,19,0.93)',
    edge: '111,233,255',
    edgeA: 0.4,
    bracket: 'rgba(160,242,255,0.8)',
    scan: 'rgba(120,225,255,0.04)',
  },
  button: {
    top: 'rgba(14,36,52,0.9)',
    bot: 'rgba(6,18,30,0.92)',
    edge: '111,233,255',
    edgeA: 0.55,
    bracket: 'rgba(150,236,255,0.85)',
    scan: 'rgba(120,225,255,0.05)',
  },
  active: {
    top: 'rgba(26,96,120,0.95)',
    bot: 'rgba(12,58,78,0.95)',
    edge: '220,250,255',
    edgeA: 0.95,
    bracket: 'rgba(255,255,255,1)',
    scan: 'rgba(255,255,255,0.06)',
  },
  primary: {
    top: 'rgba(255,196,92,1)',
    bot: 'rgba(224,142,34,1)',
    edge: '255,236,190',
    edgeA: 0.95,
    bracket: 'rgba(255,248,224,1)',
    scan: 'rgba(90,40,0,0.08)',
  },
  alert: {
    top: 'rgba(30,20,6,0.9)',
    bot: 'rgba(14,9,3,0.93)',
    edge: '255,178,62',
    edgeA: 0.75,
    bracket: 'rgba(255,200,110,1)',
    scan: 'rgba(255,190,90,0.04)',
  },
  danger: {
    top: 'rgba(40,10,10,0.9)',
    bot: 'rgba(18,5,6,0.93)',
    edge: '255,74,61',
    edgeA: 0.8,
    bracket: 'rgba(255,120,100,1)',
    scan: 'rgba(255,100,80,0.04)',
  },
};

const refs = new Map<string, number>();

function holoKey(scene: Phaser.Scene, w: number, h: number, v: HoloVariant): string {
  w = Math.max(8, Math.round(w));
  h = Math.max(8, Math.round(h));
  const key = `holo_${v}_${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const S = DPR;
  const c = makeCanvas(w * S, h * S);
  const ctx = ctx2d(c);
  ctx.scale(S, S);
  const sc = SCHEMES[v];
  const cut = Math.min(7, h / 4, w / 4);
  const pts: Pt[] = [
    [cut, 0.5],
    [w - 0.5, 0.5],
    [w - 0.5, h - cut],
    [w - cut, h - 0.5],
    [0.5, h - 0.5],
    [0.5, cut],
  ];
  tracePath(ctx, pts);
  ctx.fillStyle = lin(ctx, 0, 0, 0, h, [
    [0, sc.top],
    [1, sc.bot],
  ]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = sc.scan;
  for (let y = 1; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = lin(ctx, 0, 0, 0, Math.min(h, 14), [
    [0, `rgba(${sc.edge},0.2)`],
    [1, `rgba(${sc.edge},0)`],
  ]);
  ctx.fillRect(0, 0, w, Math.min(h, 14));
  ctx.restore();
  tracePath(ctx, pts);
  ctx.lineWidth = v === 'active' ? 2 : 1;
  ctx.strokeStyle = `rgba(${sc.edge},${sc.edgeA})`;
  ctx.stroke();
  // Corner brackets on the two square corners, tick marks on the chamfers.
  const l = Math.min(10, w / 3, h / 2);
  ctx.strokeStyle = sc.bracket;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w - 1, 1 + l);
  ctx.lineTo(w - 1, 1);
  ctx.lineTo(w - 1 - l, 1);
  ctx.moveTo(1, h - 1 - l);
  ctx.lineTo(1, h - 1);
  ctx.lineTo(1 + l, h - 1);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(1, cut + 3);
  ctx.lineTo(1, cut + 7);
  ctx.moveTo(w - 1, h - cut - 3);
  ctx.lineTo(w - 1, h - cut - 7);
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

/** A holographic panel: sized, cached background plus (optionally) an input-swallowing hit area. */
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
    if (swallow)
      this.setInteractive(new Phaser.Geom.Rectangle(0, 0, 10, 10), Phaser.Geom.Rectangle.Contains);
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
    hit?.setTo(0, 0, w, h);
    return this;
  }
}
