/**
 * The enemy ship, stacked as its art says, drawn in the screen's own px at a scale that fits its place. Its five rooms
 * are the player's targets: each has its name, its state, and the numbers of the weapons laid on it.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { mute, speaks } from '../access/model';
import type { Rect } from '../colony/layout';
import {
  DEATH_FRAMES,
  DEATH_MS,
  DEATH_PAD,
  LIP,
  FLARE,
  FLARE_FRAMES,
  FLARE_MS,
  MARK_PAD,
  ROOM_FIRE_FRAMES,
  TARGET_FRAMES,
  enemyDesign,
  enemyScreen,
  hullStage,
  roomLook,
  shipbattleKeys,
  SCREEN_BREAK,
  SCREEN_BREAK_MS,
  SCREEN_GAP,
  SCREEN_IDLE,
  SCREEN_W,
} from '../pixel/shipbattle';
import { partFrame } from '../pixel/shipbattle/enemyState';
import { loopFrame, reducedMotion, wave } from '../motion';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, fontPx } from '../ui/theme';
import type { ShipBattleView } from '../../shared/shipbattle';
import { ensureBattleTexture } from './battleArt';
import { WRECK_MENDED_AT } from '../../data/shipbattle/balance';

const WRECK_AT = WRECK_MENDED_AT / 1000;

export interface EnemyDrawState {
  time: number;
  dt: number;
  /** The weapon numbers laid on each room, in room order. */
  aimed: readonly (readonly number[])[];
  /** A weapon is picked: every room that can be aimed at is ringed. */
  aiming: boolean;
  hover: number | null;
}

export class EnemyView {
  readonly design;
  readonly scale: number;
  readonly layer: Phaser.GameObjects.Container;
  /** Top left of the ship, unbobbed, screen px. */
  private ox: number;
  private oy: number;
  private readonly ship: Phaser.GameObjects.Container;
  private readonly hull: Phaser.GameObjects.Image;
  private readonly rooms: Phaser.GameObjects.Image[] = [];
  private readonly fires: Phaser.GameObjects.Image[] = [];
  private readonly targets: Phaser.GameObjects.Image[] = [];
  private readonly parts: { img: Phaser.GameObjects.Image; i: number }[] = [];
  private readonly screens: Phaser.GameObjects.Image[] = [];
  /** Ms since each layer broke; negative while it stands or is long gone. */
  private readonly broke: number[] = [-1, -1, -1];
  private stood = 0;
  /** Where the outermost layer was last struck. */
  private readonly flareImg: Phaser.GameObjects.Image;
  private flareFor = -1;
  private readonly death: Phaser.GameObjects.Image;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly badges: Phaser.GameObjects.Text[] = [];
  private view!: ShipBattleView;
  private shake = 0;
  private knocked = -1;
  private knockFor = 0;
  private dying = -1;
  private readonly spots: { x: number; y: number }[] = [];
  private readonly placed: { x: number; y: number; w: number }[] = [];
  private bob = { dx: 0, dy: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    view: ShipBattleView,
    readonly area: Rect,
    onRoom: (index: number) => void,
    onHover: (index: number | null) => void,
  ) {
    this.design = enemyDesign(view.enemy.id);
    const d = this.design;
    const fit = Math.min(area.w / (d.w + 90), (area.h - 30) / d.h, 1.5);
    // whole device px per art px when that costs little size
    const crisp = Math.floor(fit * DPR * 2) / (DPR * 2);
    this.scale = crisp > fit * 0.86 ? crisp : fit;
    const k = this.scale;
    this.ox = Math.round(area.x + (area.w - d.w * k) / 2 + 18 * k);
    this.oy = Math.round(area.y + (area.h - 30 - d.h * k) / 2 + 8);
    this.layer = scene.add.container(0, 0);
    this.ship = scene.add.container(this.ox, this.oy).setScale(k);
    this.layer.add(this.ship);
    const img = (x: number, y: number) => {
      const i = scene.add.image(x, y, '__DEFAULT').setOrigin(0, 0);
      this.ship.add(i);
      return i;
    };
    d.parts.forEach((p, i) => {
      if (p.behind) this.parts.push({ img: img(p.x, p.y), i });
    });
    this.hull = img(0, 0);
    for (const r of d.rooms) this.rooms.push(img(r.x - LIP, r.y - LIP));
    for (const r of d.rooms) this.fires.push(img(r.x - MARK_PAD, r.y - MARK_PAD).setVisible(false));
    d.parts.forEach((p, i) => {
      if (!p.behind) this.parts.push({ img: img(p.x, p.y), i });
    });
    for (const r of d.rooms)
      this.targets.push(img(r.x - MARK_PAD, r.y - MARK_PAD).setVisible(false));
    this.death = img(-DEATH_PAD, -DEATH_PAD).setVisible(false);
    for (let i = 0; i < 3; i++) {
      const s = scene.add
        .image(0, 0, '__DEFAULT')
        .setOrigin(48 / SCREEN_W, 0.5)
        .setFlipX(true)
        .setScale(k)
        .setVisible(false);
      this.screens.push(s);
      this.layer.add(s);
    }
    this.flareImg = scene.add
      .image(0, 0, '__DEFAULT')
      .setOrigin(FLARE.x / FLARE.w, 0.5)
      .setFlipX(true)
      .setScale(k)
      .setVisible(false);
    this.layer.add(this.flareImg);
    this.g = scene.add.graphics();
    this.layer.add(this.g);
    const text = (size: number) => {
      const o = mute(
        scene.add
          .text(0, 0, '', {
            fontFamily: FONT_DISPLAY,
            fontSize: fontPx(size),
            fontStyle: 'bold',
            color: '#dbe3ee',
            backgroundColor: '#05080ddd',
            padding: { x: 3, y: 1 },
          })
          .setResolution(DPR)
          .setOrigin(0.5, 0),
      );
      this.layer.add(o);
      return o;
    };
    d.rooms.forEach((_, i) => {
      this.labels.push(text(12));
      const badge = text(13);
      badge.setBackgroundColor('#e0a64a').setColor('#14100a').setVisible(false);
      this.badges.push(badge);
      // the target itself: at least a finger wide
      const b = this.roomBox(i);
      const zone = scene.add
        .zone(b.x, b.y, b.w, b.h)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true });
      zone.on('pointerup', (p: Phaser.Input.Pointer) => {
        if (!(p.button > 0)) onRoom(i);
      });
      zone.on('pointerover', (p: Phaser.Input.Pointer) => {
        if (!p.wasTouch) onHover(i);
      });
      zone.on('pointerout', () => onHover(null));
      this.layer.add(zone);
      speaks(zone, () => {
        const room = this.view.enemy.rooms[i] as ShipBattleView['enemy']['rooms'][number];
        return {
          id: zone,
          label: t('shipbattle.ui.enemy_room_spoken', {
            room: t(`shipbattle.enemy_room.${room.kind}`),
            percent: Math.round(room.integrity * 100),
          }),
          enabled: true,
          press: () => onRoom(i),
          rect: () => this.roomBox(i),
        };
      });
    });
    this.tick(view);
  }

  /** A room's opening on the screen, widened to a target. */
  roomBox(i: number): Rect {
    const r = this.design.rooms[i]!;
    const k = this.scale;
    const next = this.design.rooms[i + 1];
    const prev = this.design.rooms[i - 1];
    const cx = this.ox + (r.x + r.w / 2) * k;
    // as wide as a finger where the neighbours leave room
    const gap = Math.min(
      next ? (next.x + next.w / 2 - r.x - r.w / 2) * k : 999,
      prev ? (r.x + r.w / 2 - prev.x - prev.w / 2) * k : 999,
    );
    const w = Math.max(r.w * k, Math.min(48, gap));
    const h = Math.max(r.h * k, 48);
    return { x: cx - w / 2, y: this.oy + (r.y + r.h / 2) * k - h / 2, w, h };
  }

  roomCentre(i: number): { x: number; y: number } {
    const r = this.design.rooms[i] ?? this.design.rooms[0]!;
    const k = this.scale;
    return {
      x: this.ox + (r.x + r.w / 2 + this.bob.dx) * k,
      y: this.oy + (r.y + r.h / 2 + this.bob.dy) * k,
    };
  }

  muzzle(from: string, n: number): { x: number; y: number } {
    const list = this.design.muzzles[from as keyof typeof this.design.muzzles];
    const m = list?.[n % list.length] ?? { x: 20, y: this.design.h / 2 };
    return { x: this.ox + m.x * this.scale, y: this.oy + m.y * this.scale };
  }

  centre(): { x: number; y: number } {
    return {
      x: this.ox + (this.design.w / 2) * this.scale,
      y: this.oy + (this.design.h / 2) * this.scale,
    };
  }

  tick(view: ShipBattleView): void {
    this.view = view;
  }

  knock(room: number, hard = 1): void {
    this.knocked = room;
    this.knockFor = 240;
    if (!reducedMotion()) this.shake = 6 * hard;
  }

  /** A shot aimed at height `y` stops on the outermost layer, which lights there. Returns the place. */
  flare(y: number): { x: number; y: number } {
    const half = 100 * this.scale;
    const cy = this.oy + (this.design.h / 2) * this.scale;
    const at = Phaser.Math.Clamp(y, cy - half * 0.7, cy + half * 0.7);
    // the layers stand in a curve, its middle nearest the Ember
    const bow = 40 * ((at - cy) / half) ** 2 * this.scale;
    const x = this.ox - (6 + Math.max(0, this.stood - 1) * SCREEN_GAP) * this.scale + bow;
    this.flareImg.setPosition(x, at);
    // shots that land together light it once (the flash limit)
    if (this.flareFor < 0 || this.flareFor > FLARE_MS * FLARE_FRAMES) this.flareFor = 0;
    return { x, y: at };
  }

  /** The ship's end. Returns how long it takes to watch. */
  die(): number {
    this.dying = 0;
    return reducedMotion() ? 500 : DEATH_FRAMES * DEATH_MS + 200;
  }

  draw(s: EnemyDrawState): void {
    const d = this.design;
    const id = this.view.enemy.id;
    const e = this.view.enemy;
    const still = reducedMotion();
    const stage = hullStage(e.hull / e.hullMax);
    const set = (img: Phaser.GameObjects.Image, key: string): void => {
      if (img.texture.key !== key && ensureBattleTexture(this.scene, key)) img.setTexture(key);
    };
    this.bob = still ? { dx: 0, dy: 0 } : d.idle(s.time);
    this.shake = Math.max(0, this.shake - s.dt * 0.03);
    const jx = this.shake > 0.2 ? Math.round(wave(s.time, 60) * this.shake) : 0;
    this.ship.setPosition(
      this.ox + this.bob.dx * this.scale + jx,
      this.oy + this.bob.dy * this.scale,
    );
    this.knockFor = Math.max(0, this.knockFor - s.dt);

    if (this.dying >= 0) {
      this.dying += s.dt;
      const f = Math.min(DEATH_FRAMES - 1, Math.floor(this.dying / DEATH_MS));
      for (const c of this.ship.list as Phaser.GameObjects.Image[]) c.setVisible(c === this.death);
      set(this.death, shipbattleKeys.death(id, f));
      for (const o of [...this.labels, ...this.badges, ...this.screens, this.flareImg])
        o.setVisible(false);
      this.g.clear();
      return;
    }
    set(this.hull, shipbattleKeys.hull(id, stage));
    for (const p of this.parts) {
      const part = d.parts[p.i]!;
      set(p.img, shipbattleKeys.part(id, part.name, partFrame(part, s.time, still), stage));
    }
    e.rooms.forEach((room, i) => {
      // wrecked stays wrecked while they mend it, until it works again
      set(this.rooms[i]!, shipbattleKeys.room(id, i, roomLook(room.wrecked ? 0 : room.integrity)));
      this.rooms[i]!.setTint(this.knocked === i && this.knockFor > 0 ? 0xffc890 : 0xffffff);
      const burning = !room.wrecked && room.integrity < 0.45;
      this.fires[i]!.setVisible(burning);
      if (burning)
        set(this.fires[i]!, shipbattleKeys.fire(id, i, loopFrame(s.time, 160, ROOM_FIRE_FRAMES)));
      const marked = s.aimed[i]!.length > 0 || s.hover === i;
      this.targets[i]!.setVisible(marked);
      if (marked)
        set(this.targets[i]!, shipbattleKeys.target(id, i, loopFrame(s.time, 400, TARGET_FRAMES)));
    });
    // the screen's layers, facing the Ember
    const kind = enemyScreen(id);
    const h = 200;
    if (e.screen.layers < this.stood && !still)
      for (let i = e.screen.layers; i < this.stood; i++) this.broke[i] = 0;
    this.stood = e.screen.layers;
    this.screens.forEach((img, i) => {
      const on = i < e.screen.layers;
      const f = Math.floor(this.broke[i]! / SCREEN_BREAK_MS);
      const breaking = !on && this.broke[i]! >= 0 && f < SCREEN_BREAK;
      img.setVisible(on || breaking);
      if (!on && !breaking) return;
      if (breaking) this.broke[i]! += s.dt;
      else this.broke[i] = -1;
      const frame = breaking ? SCREEN_IDLE + f : loopFrame(s.time, 160, SCREEN_IDLE, i);
      set(img, shipbattleKeys.screen(kind, h, frame, i));
      img.setPosition(
        this.ox - (6 + i * SCREEN_GAP) * this.scale,
        this.oy + (d.h / 2) * this.scale,
      );
    });
    const lit = this.flareFor >= 0 && this.flareFor < FLARE_MS * FLARE_FRAMES;
    this.flareImg.setVisible(lit);
    if (lit) {
      // under reduced motion one still frame, which fades with the rest of the blow
      const f = still ? 1 : Math.min(FLARE_FRAMES - 1, Math.floor(this.flareFor / FLARE_MS));
      set(this.flareImg, shipbattleKeys.flare(kind, f));
    }
    if (this.flareFor >= 0) this.flareFor += s.dt;
    this.drawLabels(s);
  }

  private drawLabels(s: EnemyDrawState): void {
    const g = this.g.clear();
    const k = this.scale;
    this.view.enemy.rooms.forEach((room, i) => {
      const r = d_(this.design.rooms, i);
      const label = this.labels[i]!;
      const state = room.wrecked ? 'out' : 'in';
      if (label.getData('s') !== state) {
        label.setData('s', state);
        const name = t(`shipbattle.enemy_room.${room.kind}`);
        label.setText(room.wrecked ? t('shipbattle.ui.enemy_wrecked', { room: name }) : name);
        label.setColor(room.wrecked ? '#7d8798' : '#dbe3ee');
      }
      const spot = this.labelSpot(i, label.width, label.height + 8);
      const cx = spot.x;
      label.setVisible(true).setPosition(cx, spot.y);
      const w = Math.max(30, Math.min(r.w * k, 60));
      const y = spot.y + label.height + 1;
      g.fillStyle(0x05080d, 0.95).fillRect(cx - w / 2, y, w, 6);
      if (room.integrity > 0) {
        g.fillStyle(room.wrecked ? 0x7d8798 : room.integrity <= 0.5 ? COLORS.amber : 0xc4d0e4, 1);
        g.fillRect(cx - w / 2 + 1, y + 1, (w - 2) * room.integrity, 4);
      }
      // a wrecked room works again once its bar has reached this mark
      if (room.wrecked)
        g.fillStyle(0xffffff, 1).fillRect(cx - w / 2 + w * WRECK_AT - 1, y - 2, 2, 10);
      if (room.repairing) {
        // a spanner's two jaws: they are mending this one
        g.lineStyle(3, 0x8fdc84, 1).strokeCircle(cx + w / 2 + 7, y + 3, 4);
        g.lineBetween(cx + w / 2 + 10, y + 6, cx + w / 2 + 15, y + 11);
      }
      const box = this.roomBox(i);
      if (s.aiming && !room.wrecked) {
        g.lineStyle(s.hover === i ? 4 : 2, COLORS.amber, s.hover === i ? 1 : 0.75);
        g.strokeRect(box.x, box.y, box.w, box.h);
      }
      const badge = this.badges[i]!;
      const list = s.aimed[i]!;
      badge.setVisible(list.length > 0);
      if (list.length > 0) {
        const words = list.join(' ');
        if (badge.text !== words) badge.setText(words);
        // the weapons' numbers sit on the opening itself, at its top edge
        badge.setPosition(this.ox + (r.x + r.w / 2) * k, this.oy + r.y * k - badge.height / 2);
      }
    });
  }

  /**
   * Where a room's name hangs: under its opening, else over it, else further down, clear of the names already placed.
   * Worked out once, with the widths the names have then.
   */
  private labelSpot(i: number, w: number, h: number): { x: number; y: number } {
    const found = this.spots[i];
    if (found) return found;
    const r = d_(this.design.rooms, i);
    const k = this.scale;
    const x = this.ox + (r.x + r.w / 2) * k;
    const under = this.oy + (r.y + r.h) * k + 2;
    const over = this.oy + r.y * k - h - 2;
    const a = this.area;
    // the weapons' numbers have their places first, on the openings' top edges
    if (this.placed.length === 0) {
      for (const o of this.design.rooms)
        this.placed.push({ x: this.ox + (o.x + o.w / 2) * k, y: this.oy + o.y * k - h / 2, w: h });
    }
    // under, over, and further off; then the same a little to either side; never off its own ground
    const rows = [under, over, under + h, over - h, under + h * 2, over - h * 2];
    const tries = [0, -w * 0.55, w * 0.55, -w, w, -w * 1.6, w * 1.6].flatMap((dx) =>
      rows.map((y) => ({
        x: Phaser.Math.Clamp(x + dx, a.x + w / 2, a.x + a.w - w / 2),
        y: Phaser.Math.Clamp(y, a.y, a.y + a.h - h),
      })),
    );
    const at =
      tries.find(
        (c) =>
        this.placed.every((p) => Math.abs(p.x - c.x) >= (p.w + w) / 2 + 2 || Math.abs(p.y - c.y) >= h), // prettier-ignore
      ) ?? tries[0]!;
    this.placed.push({ x: at.x, y: at.y, w });
    return (this.spots[i] = at);
  }
}

const d_ = <T>(list: readonly T[], i: number): T => list[i] as T;
