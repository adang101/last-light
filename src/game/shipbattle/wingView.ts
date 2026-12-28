/**
 * The Kindlings in the sky of a battle (where each is: src/game/pixel/shipbattle/wing.ts). One picture of a frigate serves all of
 * them, with a number over it where that can be read. It is kept at a half, a quarter and an eighth of its size too: seen
 * from further off she is drawn from the nearest of those, so that her plates do not shimmer.
 */
import type Phaser from 'phaser';
import { shipbattleKeys } from '../pixel/shipbattle';
import {
  ATTACK_BEAT,
  KINDLING,
  LAUNCH_MS,
  WING,
  WING_NUMBER_AT,
  launchDelay,
  FALL_MS,
  wingFall,
  wingPlace,
  wingRun,
  type WingField,
  type WingPlace,
  type WingRun,
} from '../pixel/shipbattle/wing';
import { reducedMotion } from '../motion';
import { DPR } from '../ui/display';
import { ensureBattleTexture } from './battleArt';

/** Phaser.Textures.FilterMode.LINEAR. */
const LINEAR = 0;
/** The number's figures are left off when they would be lower than this on the screen, px. */
const READ = 5;
/** The far ranks lie a little in the dark. */
const DEPTH = [0xa8b0c4, 0xc2c9d8, 0xdfe3ec, 0xffffff] as const;

/** The picture at 1, 1/2, 1/4 or 1/8 of its size: the smallest that is not drawn up. */
function sized(scene: Phaser.Scene, key: string, scale: number): { key: string; of: number } {
  const half = Math.max(0, Math.min(3, Math.floor(-Math.log2(Math.max(0.01, scale)))));
  const of = 1 / (1 << half);
  const name = `${key}@${half}`;
  const { textures } = scene;
  if (textures.exists(name)) return { key: name, of };
  if (!ensureBattleTexture(scene, key)) return { key: '__DEFAULT', of: 1 };
  let from = textures.get(key).getSourceImage() as HTMLCanvasElement;
  for (let n = 0; n <= half; n++) {
    const c = document.createElement('canvas');
    const by = n ? 2 : 1;
    c.width = Math.ceil(from.width / by);
    c.height = Math.ceil(from.height / by);
    const g = c.getContext('2d');
    if (!g) break;
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, from.width / by, from.height / by);
    // a grey ship no larger than this is lost against a planet: a little lighter
    if (n === 2) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(235,238,245,0.16)';
      g.fillRect(0, 0, c.width, c.height);
    }
    from = c;
  }
  textures.addCanvas(name, from)?.setFilter(LINEAR);
  return { key: name, of };
}

type Into = (x: number, y: number) => { x: number; y: number };

export class WingView {
  readonly layer: Phaser.GameObjects.Container;
  private readonly ships: { hull: Phaser.GameObjects.Image; no: Phaser.GameObjects.Image }[] = [];

  /** How many flew when last drawn, where each was, and where and when those since lost were hit. */
  private had = 0;
  private readonly last: ({ x: number; y: number } | null)[] = [];
  private readonly fell = new Map<number, { x: number; y: number; at: number }>();

  /** With only a few drawn: the one that burns, and since when. */
  private burn: { x: number; y: number; at: number } | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.layer = scene.add.container(0, 0);
    const image = (): Phaser.GameObjects.Image => {
      const i = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
      this.layer.add(i);
      return i;
    };
    // the far ranks first, each number right over its ship
    for (let i = 0; i < WING; i++) this.ships.push({ hull: image(), no: image() });
  }

  /**
   * All of them this frame. `craft` of them are left of those that flew; `sinceLaunch` (ms) is the battle's own clock. In the
   * Ember's own picture they fly in `field`, in the window that shows the enemy only `run` is seen of them.
   */
  draw(o: {
    craft: number;
    sinceLaunch: number;
    /** They are flying, and not to be seen: a phone at the rooms. */
    hidden?: boolean;
    /** Screen px to one of a Kindling's own. */
    scale: number;
    /** The numbers on them, when it is not the whole wing from K-01 up. */
    who: readonly number[];
    field?: WingField;
    run?: WingRun;
    into?: Into;
    px?: number;
  }): void {
    const { craft, sinceLaunch: since, field, run } = o;
    const still = reducedMotion();
    const placeOf = (i: number): WingPlace | null => {
      if (since < 0) return null;
      const few = field?.few ? field.n : WING;
      if (field?.few && i === few) return this.burn && !still ? wingFall(this.burn, since - this.burn.at, field) : null; // prettier-ignore
      if (i > few) return null;
      if (i >= craft) {
        const hit = this.fell.get(i);
        return hit && field && !field.few && !still ? wingFall(hit, since - hit.at, field) : null;
      }
      // once all are out, four at a time take a run at her, one after another
      const out = since - launchDelay(WING - 1) - LAUNCH_MS;
      const beat = (out + (1 + (i % 4)) * ATTACK_BEAT) % (ATTACK_BEAT * 4);
      const phase = out < 0 ? 'launch' : beat < ATTACK_BEAT ? 'attack' : 'screen';
      const t = phase === 'attack' ? beat : since;
      if (field) return wingPlace(i, phase, t, field, since - (phase === 'attack' ? beat : 0), still); // prettier-ignore
      return run && phase === 'attack' && !still ? wingRun(i, beat, run) : null;
    };
    if (field?.few) {
      if (since < 0) this.burn = null;
      else if (craft < this.had && !(this.burn && since - this.burn.at < FALL_MS)) {
        // one at a time: her own place if she was among the few, else out from behind what is ahead
        const mine = craft < field.n ? this.last[craft] : null;
        const from = mine ?? { x: field.x1 + field.long * 0.6, y: (field.y0 + field.y1) / 2 };
        this.burn = { ...from, at: since };
      }
    }
    for (let i = 0; i < WING; i++) {
      // one that is lost falls from where she was last seen
      if (i >= craft && i < this.had && this.last[i]) this.fell.set(i, { ...this.last[i]!, at: since }); // prettier-ignore
      if (i < craft) this.fell.delete(i);
      const at = placeOf(i);
      if (i < craft) this.last[i] = at?.shown ? { x: at.x, y: at.y } : null;
      this.put(i, o.hidden ? null : at, o.who[i] ?? i + 1, o.scale, o.into, o.px, !!field?.few);
    }
    this.had = since < 0 ? 0 : craft;
  }

  /**
   * Craft `i` at a place on the screen, `scale` screen px to one of her own, as Kindling `no`; none of her when `at` is null.
   * `into` is where the layer has that place, and how many of the layer's px one of the screen's is.
   */
  private put(
    i: number,
    at: WingPlace | null,
    no: number,
    scale: number,
    into: Into = (x, y) => ({ x, y }),
    px = 1,
    near = false,
  ): void {
    const { hull, no: num } = this.ships[i]!;
    const on = !!at?.shown;
    hull.setVisible(on);
    num.setVisible(false);
    if (!on || !at) return;
    const pose = sized(this.scene, shipbattleKeys.kindling(at.pose), scale * DPR);
    if (hull.texture.key !== pose.key) hull.setTexture(pose.key);
    const p = into(at.x, at.y);
    const size = scale * px;
    hull
      .setOrigin(0, 0)
      .setPosition(p.x - KINDLING.ax * size, p.y - KINDLING.ay * size)
      .setScale(size / pose.of);
    const far = scale * DPR <= 0.25;
    if (far || near) hull.clearTint();
    else hull.setTint(DEPTH[i >> 2]!);
    if (at.pose.startsWith('fall') || scale * 5 * WING_NUMBER_AT.k < READ) return;
    const n = sized(this.scene, shipbattleKeys.kindlingNo(no - 1), scale * DPR);
    if (num.texture.key !== n.key) num.setTexture(n.key);
    num
      .setOrigin(0, 0)
      .setPosition(
        p.x + (WING_NUMBER_AT.x - KINDLING.ax) * size,
        p.y + (WING_NUMBER_AT.y - KINDLING.ay) * size,
      )
      .setScale(size / n.of)
      .setVisible(true);
  }
}
