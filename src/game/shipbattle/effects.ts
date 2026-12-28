/**
 * What crosses between the ships and what bursts where it lands: shots, the Dawnbreaker's beam, hits, debris, the
 * Kindlings and the words that rise from a stopped shot. Screen px. Every sprite comes from a pool.
 */
import Phaser from 'phaser';
import { mute } from '../access/model';
import { FX, SHOT_ART, shipbattleKeys, shotArt, type FxName } from '../pixel/shipbattle';
import {
  ATTACK_BEAT,
  LAUNCH_MS,
  WING,
  launchDelay,
  wingPlace,
  wingRun,
  type WingField,
  type WingPlace,
  type WingRun,
} from '../pixel/shipbattle/wing';
import { loopFrame, reducedMotion } from '../motion';
import { DPR } from '../ui/display';
import { FONT_DISPLAY, fontPx } from '../ui/theme';
import { ensureBattleTexture } from './battleArt';
import { DAWN, type Leg, type Point, type ShotKind } from './crossing';

export type { Point };

/** A place on the screen, or how to find it while the view moves. */
export type Where = Point | (() => Point);
const spot = (w: Where): Point => (typeof w === 'function' ? w() : w);

/** A shot to draw this frame, in one of the two pictures (./crossing.ts). */
export interface ShotDraw extends Leg {
  weapon: string;
  kind: ShotKind;
  /** The rules' progress of it, 0 to 1. */
  p: number;
  /** How far it is along this leg, 0 to 1; the Dawnbreaker's beam reaches that far. */
  k: number;
  /** How far it swings up on the way, px. */
  rise: number;
  scale: number;
}

interface Burst {
  img: Phaser.GameObjects.Image;
  name: FxName;
  t: number;
  angle: number;
  on: boolean;
  at: Where;
}

interface Chip extends Burst {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface Word {
  text: Phaser.GameObjects.Text;
  t: number;
}

const BURSTS = 48;
const CHIPS = 60;
const WORDS = 10;
const SHOTS = 16;
const WORD_MS = 1100;

export class Effects {
  readonly layer: Phaser.GameObjects.Container;
  private readonly shots: Phaser.GameObjects.Image[] = [];
  private readonly beams: Phaser.GameObjects.Image[] = [];
  private readonly craft: Phaser.GameObjects.Image[] = [];
  private readonly bursts: Burst[] = [];
  private readonly chips: Chip[] = [];
  private readonly words: Word[] = [];
  private readonly wash: Phaser.GameObjects.Rectangle;
  private nextBurst = 0;
  private nextChip = 0;
  private nextWord = 0;
  private washed = 0;
  private lingering: { from: Where; to: Where; scale: number; t: number; name: FxName }[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    this.layer = scene.add.container(0, 0);
    const image = (): Phaser.GameObjects.Image => {
      const i = scene.add.image(0, 0, '__DEFAULT').setVisible(false);
      this.layer.add(i);
      return i;
    };
    this.wash = scene.add.rectangle(0, 0, 4, 4, 0xfff0d0, 0).setOrigin(0, 0);
    this.layer.add(this.wash);
    for (let i = 0; i < WING; i++) this.craft.push(image());
    for (let i = 0; i < 6; i++) this.beams.push(image());
    for (let i = 0; i < SHOTS; i++) this.shots.push(image());
    for (let i = 0; i < BURSTS; i++)
      this.bursts.push({
        img: image(),
        name: 'sparks',
        t: 0,
        angle: 0,
        on: false,
        at: { x: 0, y: 0 },
      });
    for (let i = 0; i < CHIPS; i++)
      this.chips.push({ img: image(), name: 'sparks', t: 0, angle: 0, on: false, at: { x: 0, y: 0 }, x: 0, y: 0, vx: 0, vy: 0, life: 0 }); // prettier-ignore
    for (let i = 0; i < WORDS; i++) {
      const text = mute(
        scene.add
          .text(0, 0, '', {
            fontFamily: FONT_DISPLAY,
            fontSize: fontPx(18),
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#05080d',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setResolution(DPR)
          .setVisible(false),
      );
      this.layer.add(text);
      this.words.push({ text, t: 0 });
    }
  }

  private frame(img: Phaser.GameObjects.Image, name: FxName, frame: number): void {
    const key = shipbattleKeys.fx(name, frame);
    if (img.texture.key !== key && ensureBattleTexture(this.scene, key)) img.setTexture(key);
    const d = FX[name];
    img.setOrigin(d.ax / d.w, d.ay / d.h);
  }

  /** A one-off effect at a point, pointing along `angle`. */
  burst(name: FxName, at: Where, scale: number, angle = 0, delay = 0): void {
    const b = this.bursts[this.nextBurst]!;
    this.nextBurst = (this.nextBurst + 1) % this.bursts.length;
    b.name = name;
    b.t = -delay;
    b.on = true;
    b.angle = angle;
    b.at = at;
    const p = spot(at);
    b.img.setPosition(p.x, p.y).setScale(scale).setRotation(angle).setVisible(false);
  }

  /** Pieces thrown off a struck ship. */
  debris(name: FxName, at: Point, n: number, scale: number): void {
    if (reducedMotion()) return;
    for (let i = 0; i < n; i++) {
      const c = this.chips[this.nextChip]!;
      this.nextChip = (this.nextChip + 1) % this.chips.length;
      const a = (i / n) * Math.PI * 2 + i * 1.7;
      const v = 40 + ((i * 47) % 130);
      Object.assign(c, {
        name,
        t: 0,
        on: true,
        x: at.x,
        y: at.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: 500 + ((i * 131) % 500),
      });
      c.img.setScale(Math.max(1, scale)).setVisible(true);
    }
  }

  word(text: string, at: Point, color = '#ffffff'): void {
    const { x } = at;
    let { y } = at;
    // the same word just said here is not said again
    for (const o of this.words) {
      if (o.text.visible && o.t < 500 && o.text.text === text && Math.abs(o.text.x - x) < 40 && Math.abs(o.text.y - y) < 40) return; // prettier-ignore
    }
    const w = this.words[this.nextWord]!;
    this.nextWord = (this.nextWord + 1) % this.words.length;
    w.text.setText(text).setColor(color).setVisible(false);
    // and one that would lie on another stands below it
    for (let tries = 0; tries < 5; tries++) {
      const hit = this.words.find(
        (o) =>
          o !== w &&
          o.text.visible &&
          Math.abs(o.text.x - x) < (o.text.width + w.text.width) / 2 &&
          Math.abs(o.text.y - y) < (o.text.height + w.text.height) / 2,
      );
      if (!hit) break;
      y = hit.text.y + Math.ceil((hit.text.height + w.text.height) / 2) + 1;
    }
    w.t = 0;
    w.text.setPosition(x, y).setVisible(true).setAlpha(1);
  }

  /** The Dawnbreaker's light on the whole screen: one wash, never a flicker. */
  flash(): void {
    this.washed = reducedMotion() ? 0 : 1;
  }

  /** A beam that stays a moment after its shot has landed. */
  linger(from: Where, to: Where, scale: number, name: FxName): void {
    this.lingering.push({ from, to, scale, t: 700, name });
  }

  private beam(
    img: Phaser.GameObjects.Image,
    name: FxName,
    from: Point,
    to: Point,
    scale: number,
    time: number,
    alpha: number,
  ): void {
    const d = FX[name];
    // the Dawnbreaker's stands at its full width, without the frames it is lit and dies in
    const f = name === 'dawn.beam' ? 1 + loopFrame(time, d.ms, d.frames - 2, 1) : loopFrame(time, d.ms, d.frames, d.still); // prettier-ignore
    this.frame(img, name, f);
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    img
      .setPosition(from.x, from.y)
      .setRotation(Math.atan2(to.y - from.y, to.x - from.x))
      .setScale(len / d.w, scale)
      .setAlpha(alpha)
      .setVisible(true);
  }

  draw(dt: number, time: number, shots: readonly ShotDraw[], w: number, h: number): void {
    const still = reducedMotion();
    let n = 0;
    let beams = 0;
    for (const s of shots) {
      const dx = s.to.x - s.from.x;
      const dy = s.to.y - s.from.y;
      if (s.kind === 'dawnbreaker') {
        const beam = this.beams[beams];
        if (s.k > 0 && beam) {
          const tip = { x: s.from.x + dx * s.k, y: s.from.y + dy * s.k };
          this.beam(beam, 'dawn.beam', s.from, tip, s.scale * 2.2, time, 1);
          beams++;
        } else if (s.p < DAWN.fire && this.shots[n]) {
          const d = FX['dawn.gather'];
          const img = this.shots[n++]!;
          this.frame(img, 'dawn.gather', loopFrame(time, d.ms, d.frames, d.still));
          img
            .setPosition(s.from.x, s.from.y)
            .setScale(s.scale * (0.7 + s.p))
            .setRotation(0)
            .setAlpha(1)
            .setVisible(true);
        }
        continue;
      }
      const img = this.shots[n];
      const art = shotArt(s.weapon === 'pod' ? 'boarding_pod' : s.weapon, s.p, time, still);
      if (!img || !art) continue;
      n++;
      this.frame(img, art.name, art.frame);
      const at = (k: number) => ({
        x: s.from.x + dx * k,
        y: s.from.y + dy * k - Math.sin(k * Math.PI) * s.rise,
      });
      const here = at(s.k);
      const ahead = at(s.k + 0.02);
      img
        .setPosition(here.x, here.y)
        .setScale(s.scale)
        .setRotation(Math.atan2(ahead.y - here.y, ahead.x - here.x))
        .setAlpha(1)
        .setVisible(true);
    }
    for (; n < this.shots.length; n++) this.shots[n]!.setVisible(false);
    this.lingering = this.lingering.filter((l) => (l.t -= dt) > 0);
    for (const l of this.lingering) {
      const beam = this.beams[beams];
      if (!beam) break;
      const wide = l.scale * 1.4 * Math.min(1, l.t / 350);
      this.beam(beam, l.name, spot(l.from), spot(l.to), wide, time, Math.min(1, l.t / 300));
      beams++;
    }
    for (; beams < this.beams.length; beams++) this.beams[beams]!.setVisible(false);

    for (const b of this.bursts) {
      if (!b.on) continue;
      b.t += dt;
      if (b.t < 0) continue;
      const d = FX[b.name];
      const f = still ? d.still : Math.floor(b.t / d.ms);
      if (f >= d.frames || (still && b.t > d.ms * d.frames)) {
        b.on = false;
        b.img.setVisible(false);
        continue;
      }
      this.frame(b.img, b.name, f % d.frames);
      const at = spot(b.at);
      b.img.setPosition(at.x, at.y).setVisible(true);
    }
    for (const c of this.chips) {
      if (!c.on) continue;
      c.t += dt;
      if (c.t > c.life) {
        c.on = false;
        c.img.setVisible(false);
        continue;
      }
      c.x += (c.vx * dt) / 1000;
      c.y += (c.vy * dt) / 1000;
      c.vy += (120 * dt) / 1000;
      const d = FX[c.name];
      this.frame(c.img, c.name, loopFrame(c.t, d.ms, d.frames));
      c.img.setPosition(c.x, c.y).setAlpha(Math.min(1, (c.life - c.t) / 200));
    }
    for (const word of this.words) {
      if (!word.text.visible) continue;
      word.t += dt;
      if (word.t > WORD_MS) word.text.setVisible(false);
      else {
        if (!still) word.text.y -= dt * 0.022;
        word.text.setAlpha(Math.min(1, (WORD_MS - word.t) / 300));
      }
    }
    this.washed = Math.max(0, this.washed - dt / 450);
    this.wash
      .setSize(w, h)
      .setAlpha(this.washed * 0.4)
      .setVisible(this.washed > 0);
  }

  /** The Kindlings: out of her doors, on station, and on a run at the enemy now and then. */
  wing(
    craft: number,
    sinceLaunch: number,
    field: WingField,
    scale: number,
    who: readonly number[] = [],
  ): void {
    this.fly(craft, sinceLaunch, scale, field, undefined, who);
  }
  /** The same craft while they are in the enemy's window. */
  runs(
    craft: number,
    sinceLaunch: number,
    run: WingRun,
    scale: number,
    who: readonly number[] = [],
  ): void {
    this.fly(reducedMotion() ? 0 : craft, sinceLaunch, scale, null, run, who);
  }
  private fly(
    craft: number,
    sinceLaunch: number,
    scale: number,
    field: WingField | null,
    run?: WingRun,
    /** The numbers on them, when it is not the whole wing from K-01 up. */
    who: readonly number[] = [],
  ): void {
    const still = reducedMotion();
    for (let i = 0; i < WING; i++) {
      const img = this.craft[i]!;
      if (i >= craft || sinceLaunch < 0) {
        img.setVisible(false);
        continue;
      }
      // once all are out, four at a time take a run at her, one after another
      const out = sinceLaunch - launchDelay(WING - 1) - LAUNCH_MS;
      const launching = out < 0;
      const beat = (out + (1 + (i % 4)) * ATTACK_BEAT) % (ATTACK_BEAT * 4);
      const phase = launching ? 'launch' : beat < ATTACK_BEAT ? 'attack' : 'screen';
      let at: WingPlace | null = null;
      if (field)
        at = wingPlace(i, phase, phase === 'attack' ? beat : sinceLaunch, field, sinceLaunch - (phase === 'attack' ? beat : 0), still); // prettier-ignore
      else if (run && phase === 'attack') at = wingRun(i, beat, run);
      if (!at?.shown) {
        img.setVisible(false);
        continue;
      }
      const key = shipbattleKeys.kindling((who[i] ?? i + 1) - 1, at.pose, at.facing);
      if (img.texture.key !== key && ensureBattleTexture(this.scene, key)) img.setTexture(key);
      img
        .setOrigin(32 / 58, 0.5)
        .setScale(scale)
        .setPosition(at.x, at.y)
        .setVisible(true);
    }
  }

  /** What flies for a weapon, for the hit it makes. */
  hitOf(weapon: string): FxName {
    return SHOT_ART[weapon]?.hit ?? 'sparks';
  }
}
