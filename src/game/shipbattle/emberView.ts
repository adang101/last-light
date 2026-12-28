/**
 * The Ember in battle, in her own art px: hull, the player's rooms, the people, and what is happening to them. It draws
 * only from `shipBattleView` and never changes it. Everything is made once and reused.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { mute } from '../access/model';
import { bayFx } from '../ground/roomFx';
import { UNLIT } from '../ground/GroundRoomFx';
import { hangarPicture, hangarPictureKey } from '../ground/hangarPictures';
import { NUMBER, hangarNumber } from '../pixel/ship/tallHangar';
import type { HangarBay } from '../../shared/hangar/rules';
import { isOut } from './bays';
import { roomName } from '../colony/colonyText';
import { getRoomDef } from '../../data/colony/rooms';
import { colonyKeys, rockVariant, roomArtTiers, ROOM_PAD_TOP } from '../colony/art';
import { ensureColonistArt, ensureRoomArt, roomOffKey } from '../colony/pixelArt';
import type { Rect } from '../colony/layout';
import type { CrewArt } from '../colony/feel/crewArt';
import { pickMotion, secondSpell, type Doing } from '../colony/feel/crewMotion';
import { colonistLook, outfitFor, type ColonistLook } from '../pixel/ship/colonist';
import {
  CREW_MOTIONS,
  DANGLE_GRIP,
  MOTION_FOOT,
  MOTION_H,
  MOTION_W,
  motionFrame,
  secondWork,
} from '../pixel/ship/crewMotions';
import { shipbattleKeys } from '../pixel/shipbattle';
import { slideOut } from '../pixel/shipbattle/wing';
import { DECK, DRIVE_R, FLAK_HEIGHT, PLUME, SPOOL, spoolMs } from '../pixel/shipbattle/emberHull';
import { BREECH_WINDOW, chargeCoils } from '../pixel/ember/dawnbreaker';
import { BATTLE_WOUNDS } from '../pixel/ember/shipPlan';
import { HullView } from '../colony/HullView';
import { HULL_X, HULL_Y } from '../colony/shipHull';
import { yardVariant } from '../pixel/shipbattle/yardDecks';
import { SCREEN_GAP, SCREEN_IDLE, SCREEN_W } from '../pixel/shipbattle';
import { reducedMotion, loopFrame, wave } from '../motion';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, fontPx, textScale } from '../ui/theme';
import type { ShipBattleView } from '../../shared/shipbattle';
import type { RoomTypeId, Tier } from '../../shared/colony/types';
import { AFT_COLUMNS, FORWARD_SECTIONS, GUN_BARREL, SHIP_COLUMNS, SHIP_DECKS, isShipCell } from '../../data/colony/shipGrid'; // prettier-ignore
import { LADDER_PX } from '../../shared/shipbattle/ship';
import { cellOpen, decksOf, sectionOpen } from '../../shared/colony/grid';
import { hasSlab } from '../colony/layout';
import {
  cellBox,
  burned,
  columnLeft,
  holed,
  slotOffset,
  spotX,
  spotY,
  type EmberGeometry,
  type EmberState,
} from './geometry';
import { BEAT_MS, HURRY_MS, bearing } from './underFire';
import { BOARDER_FRAMES, BREACH_FRAMES, FIRE_FRAMES, KEY, prepareKey } from './art';
import { ensureBattleTexture } from './battleArt';

export type EmberRoomView = ShipBattleView['ember']['rooms'][number];
export type CrewView = ShipBattleView['ember']['crew'][number];

interface RoomSprites {
  id: string;
  rect: Rect;
  img: Phaser.GameObjects.Image;
  key: string;
  offKey: string;
  /** What stands in a Hangar, and what holds it; `craft` is its id. */
  stands: { img: Phaser.GameObjects.Image; craft?: string }[];
  wrecks: Phaser.GameObjects.Image[];
  fires: Phaser.GameObjects.Image[];
  breach: Phaser.GameObjects.Image;
  boarders: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  alarm: Phaser.GameObjects.Text;
  name_: string;
  alarmFor: number;
  flash: number;
}

interface Body {
  id: string;
  img: Phaser.GameObjects.Image;
  look: () => ColonistLook;
  sheet: string;
  /** Where the rules had them a tick ago, and now. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** The spread inside a room, eased. */
  dx: number;
  dy: number;
  /** Thrown by a hit: an offset and its speed. */
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  stagger: number;
  worked: number;
  seed: number;
  face: 1 | -1;
  /** Where the feet are drawn. */
  x: number;
  y: number;
}

export interface EmberDrawState {
  dt: number;
  time: number;
  frac: number;
  zoom: number;
  /** How long the wing has been out, ms; -1 before. */
  since: number;
  /** The zoom that shows all of her, and the part of her picture in sight. */
  whole: number;
  seen: Rect;
  selectedPerson: string | null;
  selectedRoom: string | null;
  cursorRoom: string | null;
  carried: string | null;
  /** The clock runs: people breathe and work. */
  live: boolean;
  /** Shots are coming, or one has just landed. */
  underFire: boolean;
}

/** The frame of a Hangar's opening, px: she goes out of sight behind it. */
const HANGAR_POST = 9;

const DEPTH = {
  far: -1,
  hull: 0,
  cell: 1,
  room: 2,
  /** In a Hangar, behind the gun and the people. */
  stands: 2.2,
  /** The gun, and the wing's hangars. */
  front: 2.5,
  fire: 2.6,
  over: 3,
  crew: 4,
  marks: 5,
  names: 5.5,
  screen: 6,
  hand: 8,
};

export class EmberView {
  readonly layer: Phaser.GameObjects.Container;
  private readonly hull: HullView;
  private readonly plumes: Phaser.GameObjects.Image[] = [];
  /** The jump drive's spool, 0 to 4. */
  spool = 0;
  private readonly rooms = new Map<string, RoomSprites>();
  private readonly bodies = new Map<string, Body>();
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly crewMarks: Phaser.GameObjects.Graphics;
  /** The Dawnbreaker's charge: its coils' lamps from the breech forward, the fire in the breech, the light in its mouth. */
  private readonly coils: Phaser.GameObjects.Image[];
  private readonly breech: Phaser.GameObjects.Image;
  private readonly mouth: Phaser.GameObjects.Image;
  private readonly screens: Phaser.GameObjects.Image[] = [];
  private stage = -1;
  /** Her closed decks where nothing had hit them yet, each till it burns; and the hull they were last looked at with. */
  private yard: { img: Phaser.GameObjects.Image; layer: number; x: number }[] = [];
  private hullWas = -1;
  private readonly bound = new Map<string, number>();
  private readonly seen = new Map<string, number>();
  private view!: ShipBattleView;
  private cheerFor = 0;
  /** Where each layer of Flak is hung, for the shots that stop there. */
  readonly screenHeight: number;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly geo: EmberGeometry,
    view: ShipBattleView,
    private readonly crewArt: CrewArt,
    named: Readonly<Record<string, string>>,
    /** Those with no post: the ones to send where it burns. They wear hard hats. */
    private readonly party: ReadonlySet<string>,
    /** What of her is open, and how she looks. */
    private readonly her: EmberState,
    /** What her Hangars hold, and the Kindlings that fly when the wing is launched. */
    private readonly bays: readonly HangarBay[] = [],
    private readonly flying: readonly number[] = [],
  ) {
    this.layer = scene.add.container(0, 0);
    const fixed = (key: string, x: number, y: number, depth: number) =>
      this.add(scene.add.image(x, y, key).setOrigin(0, 0), depth);
    this.hull = new HullView(scene, her.look);
    for (const [part, depth] of [
      [this.hull.layer, DEPTH.hull],
      [this.hull.front, DEPTH.front],
    ] as const)
      this.layer.add(part.setPosition(geo.x0 - HULL_X, geo.y0 - HULL_Y).setDepth(depth));
    for (const b of geo.hull.bells) {
      const img = scene.add.image(b.x + 6, b.y, '__DEFAULT').setVisible(false);
      this.plumes.push(this.add(img, DEPTH.far));
    }
    const { y0 } = geo;
    const taken = new Set<string>();
    for (const r of view.ember.rooms)
      for (let d = 0; d < decksOf(r.type as RoomTypeId); d++)
        for (let i = 0; i < r.cells; i++) taken.add(`${r.layer + d}.${r.x + i}`);
    const liftX = columnLeft(geo, AFT_COLUMNS) - DECK.bulkhead + DECK.well;
    const reach = Math.max(
      her.layersOpen,
      ...FORWARD_SECTIONS.map((f) => (sectionOpen(her, f.id) ? f.deck + f.decks - 1 : 0)),
    );
    for (let layer = 0; layer < SHIP_DECKS; layer++) {
      const y = y0 + layer * DECK.pitch;
      const open = layer <= reach;
      const shaft = fixed(open ? KEY.lift : this.sealed(layer, -1), liftX, y, DEPTH.cell);
      if (!open && her.unhurt !== undefined) this.yard.push({ img: shaft, layer, x: -1 });
      // it ends with the last deck it serves
      if (!open || layer === reach) shaft.setCrop(0, 0, DECK.lift, DECK.room);
      if (!open) fixed(KEY.slab, liftX, y - (DECK.pitch - DECK.room), DEPTH.cell).setCrop(0, 0, DECK.lift, DECK.pitch); // prettier-ignore
      for (let x = 0; x < SHIP_COLUMNS; x++) {
        // the gun and the bow's cut corners are the hull's
        if (!isShipCell(layer, x) || taken.has(`${layer}.${x}`)) continue;
        const shut = !cellOpen(her, layer, x);
        const img = fixed(shut ? this.sealed(layer, x) : KEY.cell, columnLeft(geo, x), y, DEPTH.cell); // prettier-ignore
        if (shut && her.unhurt !== undefined) this.yard.push({ img, layer, x });
      }
      // the deck between two rows of rooms; the lift goes through it
      for (let x = 0; x < SHIP_COLUMNS; x++)
        if (hasSlab(layer, x)) fixed(KEY.slab, columnLeft(geo, x), y + DECK.room, DEPTH.cell);
    }
    this.add(this.ladders(), DEPTH.cell);
    for (const r of view.ember.rooms) this.addRoom(r);
    this.screenHeight = FLAK_HEIGHT;
    for (let i = 0; i < 2; i++) {
      const img = scene.add.image(0, 0, '__DEFAULT').setOrigin(48 / SCREEN_W, 0.5);
      this.screens.push(img);
      this.add(img, DEPTH.far);
    }
    const { x0 } = geo;
    this.coils = chargeCoils(her.look.gun).map((c) =>
      this.add(scene.add.image(x0 + c.x, y0 + c.y, '__DEFAULT').setVisible(false), DEPTH.fire),
    );
    this.breech = fixed('__DEFAULT', x0 + BREECH_WINDOW.x, y0 + BREECH_WINDOW.y, DEPTH.fire).setVisible(false); // prettier-ignore
    const { dawnbreaker } = geo.hull;
    this.mouth = this.add(
      scene.add.image(dawnbreaker.x, dawnbreaker.y, '__DEFAULT').setVisible(false),
      DEPTH.fire,
    );
    for (const p of view.ember.crew) {
      const room = view.ember.rooms.find((r) => r.id === p.roomId);
      const outfit = this.party.has(p.id) ? 'hardhat' : outfitFor(room?.type, p.soldier);
      const who = { id: p.id, ...(named[p.id] ? { named: named[p.id] } : {}) };
      const sheet = ensureColonistArt(scene, who, outfit);
      const img = scene.add.image(0, 0, sheet, 'idle0').setOrigin(0.5, 1);
      this.add(img, DEPTH.crew);
      const at = { x: p.x, y: p.y };
      const look = colonistLook(p.id, outfit, named[p.id]);
      this.bodies.set(p.id, {
        id: p.id,
        img,
        look: () => look,
        sheet,
        from: at,
        to: at,
        dx: 0,
        dy: 0,
        tx: 0,
        ty: 0,
        vx: 0,
        vy: 0,
        stagger: -1,
        worked: 0,
        seed: this.bodies.size * 7 + 3,
        face: 1,
        x: 0,
        y: 0,
      });
    }
    this.marks = scene.add.graphics();
    this.add(this.marks, DEPTH.marks);
    this.crewMarks = scene.add.graphics();
    this.add(this.crewMarks, DEPTH.marks);
    this.layer.sort('depth');
    this.tick(view, true);
  }

  private add<
    T extends Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | Phaser.GameObjects.Text,
  >(o: T, depth: number): T {
    o.setDepth(depth);
    this.layer.add(o);
    return o;
  }

  /** The carried person's picture goes over everything. */
  overlay(o: Phaser.GameObjects.Container | Phaser.GameObjects.Image): void {
    this.layer.add(o);
  }

  /** Behind all of her: what flies on her far side. */
  under(o: Phaser.GameObjects.Container): void {
    this.layer.addAt(o, 0);
  }

  /** A closed cell as she comes into the battle; col -1 is the lift's shaft. */
  private sealed(layer: number, col: number): string {
    if (this.her.unhurt === undefined) return KEY.sealed(rockVariant(layer, col));
    return col < 0 ? KEY.yardShaft : KEY.yard(yardVariant(layer, col));
  }

  private label(size: number, color: string): Phaser.GameObjects.Text {
    return mute(
      this.scene.add
        .text(0, 0, '', {
          fontFamily: FONT_DISPLAY,
          fontSize: fontPx(size),
          fontStyle: 'bold',
          color,
          backgroundColor: '#05080ddd',
          padding: { x: 4, y: 1 },
        })
        .setResolution(DPR * 1.5),
    );
  }

  /** What stands in a Hangar, as the colony draws it (../ground/GroundRoomFx.ts); nothing for any other room. */
  private stands(r: EmberRoomView, x: number, y: number): RoomSprites['stands'] {
    const { scene } = this;
    const bay = this.bays.find((b) => b.roomId === r.id);
    if (!bay) return [];
    // the later over the earlier: they share a depth, and the sort keeps their order
    return bayFx(bay, r.tier).map((fx) => {
      if (fx.kind === 'number') {
        const key = colonyKeys.hangarNo(fx.n);
        prepareKey(scene, key, () => hangarNumber(String(fx.n)));
        return { img: this.add(scene.add.image(x + NUMBER.x, y + NUMBER.y, key).setOrigin(0, 0), DEPTH.stands) }; // prettier-ignore
      }
      const pic = hangarPicture(fx);
      pic.register(scene);
      const [dx, dy] = fx.kind === 'craft' ? [fx.x - pic.ax, fx.y - pic.ay] : [0, 0];
      const img = scene.add.image(x + dx, y + dy, hangarPictureKey(fx)).setOrigin(0, 0);
      return { img: this.add(img, DEPTH.stands), ...(fx.kind === 'craft' ? { craft: fx.id } : {}) };
    });
  }

  private addRoom(r: EmberRoomView): void {
    const scene = this.scene;
    const type = r.type as RoomTypeId;
    const decks = decksOf(type);
    const rect = cellBox(this.geo, r.layer, r.x, r.cells, decks);
    // overlays are one deck high: a tall room takes them deck by deck, its floor the lowest
    const top = rect.y - ROOM_PAD_TOP;
    const floor = top + (decks - 1) * DECK.pitch;
    const tiers = roomArtTiers(getRoomDef(type));
    const key = colonyKeys.room(
      type,
      Math.min(r.tier, tiers[tiers.length - 1] as number) as Tier,
      r.cells,
    );
    ensureRoomArt(scene, key);
    const image = (k: string, x: number, y: number, depth: number) =>
      this.add(scene.add.image(x, y, k).setOrigin(0, 0).setVisible(false), depth);
    const img = image(key, rect.x, rect.y - ROOM_PAD_TOP, DEPTH.room).setVisible(true);
    this.rooms.set(r.id, {
      id: r.id,
      rect,
      img,
      key,
      offKey: scene.textures.exists(roomOffKey(key)) ? roomOffKey(key) : key,
      stands: this.stands(r, rect.x, rect.y),
      wrecks: Array.from({ length: decks }, (_, d) =>
        image(KEY.wrecked(r.cells), rect.x, top + d * DECK.pitch, DEPTH.over),
      ),
      fires: Array.from({ length: r.cells * decks }, (_, i) =>
        image(
          KEY.fire(0),
          rect.x + (i % r.cells) * DECK.cell,
          top + Math.floor(i / r.cells) * DECK.pitch,
          DEPTH.over,
        ),
      ),
      breach: image(KEY.breach(0), rect.x + (r.cells - 1) * DECK.cell, floor, DEPTH.over),
      boarders: image(KEY.boarders(0), rect.x, floor, DEPTH.crew),
      name: this.add(this.label(12, '#c9d4e4').setOrigin(0, 0), DEPTH.names),
      alarm: this.add(this.label(15, '#ffffff').setOrigin(0.5, 0.5).setVisible(false), DEPTH.names),
      name_: '',
      alarmFor: -1,
      flash: 0,
    });
  }

  /** A new tick or an order: take in where everybody is. */
  tick(view: ShipBattleView, still = false): void {
    const moved = !this.view || view.tick !== this.view.tick;
    this.view = view;
    for (const p of view.ember.crew) {
      const b = this.bodies.get(p.id);
      if (!b || !moved) continue;
      b.from = still ? { x: p.x, y: p.y } : b.to;
      b.to = { x: p.x, y: p.y };
    }
  }

  roomRect(id: string): Rect | null {
    return this.rooms.get(id)?.rect ?? null;
  }

  roomAt(x: number, y: number): string | null {
    for (const r of this.rooms.values()) {
      const b = r.rect;
      if (x >= b.x && x < b.x + b.w && y >= b.y - ROOM_PAD_TOP && y < b.y + b.h + 20) return r.id;
    }
    return null;
  }

  /** The person drawn at a point; `slack` widens the reach for a finger. */
  personAt(x: number, y: number, slack = 0): string | null {
    let best: string | null = null;
    let score = Infinity;
    for (const b of this.bodies.values()) {
      const dx = Math.abs(x - b.x);
      if (dx > 17 + slack || y < b.y - 68 - slack || y > b.y + 6 + slack) continue;
      const s = dx + Math.abs(y - (b.y - 30)) / 4;
      if (s < score) {
        score = s;
        best = b.id;
      }
    }
    return best;
  }

  feet(id: string): { x: number; y: number } | null {
    const b = this.bodies.get(id);
    return b ? { x: b.x, y: b.y } : null;
  }

  /** Good news: whoever has nothing in their hands raises a fist. */
  cheer(): void {
    this.cheerFor = 1400;
  }

  /** A hit on a room: it is knocked, and whoever is in it is thrown. */
  knock(roomId: string, hard = 1): void {
    const r = this.rooms.get(roomId);
    if (!r) return;
    r.flash = 1;
    for (const p of this.view.ember.crew) {
      const b = this.bodies.get(p.id);
      if (!b || p.walking || p.roomId !== roomId) continue;
      b.stagger = 0;
      if (reducedMotion()) continue;
      const side = b.x < r.rect.x + r.rect.w / 2 ? -1 : 1;
      b.vx = side * (60 + ((b.x * 7) % 60)) * hard;
      b.vy = -(90 + ((b.x * 13) % 70)) * hard;
    }
  }

  draw(s: EmberDrawState): void {
    const view = this.view;
    const e = view.ember;
    const still = reducedMotion();
    if (e.hull !== this.hullWas) {
      this.hullWas = e.hull;
      this.yard = this.yard.filter(({ img, layer, x }) => {
        if (!burned(this.her, e.hull, layer, x)) return true;
        img.setTexture(KEY.sealed(rockVariant(layer, x)));
        if (x < 0) img.setCrop(0, 0, DECK.lift, DECK.room);
        return false;
      });
    }
    const stage = holed(this.her, e.hull, e.hullMax);
    if (stage !== this.stage) {
      this.stage = stage;
      const sheet = this.her.look.half ? 'scars.half' : 'scars.whole';
      BATTLE_WOUNDS.forEach((w, i) => this.hull.setPart(sheet, 'wound', i, stage >= w.stage));
    }
    const { x, y, w, h } = s.seen;
    const { x0, y0 } = this.geo;
    this.hull.setView(s.zoom, s.whole, DPR, { x: x - this.layer.x - x0 + HULL_X, y: y - this.layer.y - y0 + HULL_Y, w, h }); // prettier-ignore
    this.cheerFor = Math.max(0, this.cheerFor - s.dt);
    this.drawRooms(s);
    this.drawCrew(s);
    this.drawScreens(s);
    this.drawDrive(s);
    const dawn = e.weapons.find((w) => w.id === 'dawnbreaker');
    this.drawCharge(dawn?.powered ? dawn.charge : 0, still ? 0 : loopFrame(s.time, 180, 2));
  }

  /** The Dawnbreaker wakes from the breech forward: `charge` 0 to 1. */
  private drawCharge(charge: number, f: number): void {
    const show = (img: Phaser.GameObjects.Image, key: string | null): void => {
      const on = key !== null && ensureBattleTexture(this.scene, key);
      if (on && img.texture.key !== key) img.setTexture(key);
      img.setVisible(on);
    };
    const K = shipbattleKeys.ember;
    const full = charge >= 1;
    const lit = charge < 0.05 ? 0 : Math.max(1, Math.floor(charge * this.coils.length));
    this.coils.forEach((img, i) => show(img, i < lit ? K.coil((f + i) % 2) : null));
    show(this.breech, lit ? K.breech(full ? 3 : charge > 0.5 ? 2 : 1, f) : null);
    show(this.mouth, charge > 0.85 ? K.mouth(full ? 2 : 1, f) : null);
    this.mouth.setOrigin(0.2, 0.5);
  }

  /** A boat stands in her hangar until she is out of it. */
  boat(n: number, aboard: boolean): void {
    this.hull.setPart('hangars', 'boat', n, aboard);
  }

  /** The ladders beside the breech's forward end, where the decks that lead round it are open. */
  private ladders(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const x = spotX(this.geo, LADDER_PX);
    for (const [out, by] of [
      [1, 2],
      [5, 4],
    ] as const) {
      if (!cellOpen(this.her, out, GUN_BARREL.x) || !cellOpen(this.her, by, GUN_BARREL.x)) continue;
      const y0 = spotY(this.geo, Math.min(out, by) * 100) - 60;
      const y1 = spotY(this.geo, Math.max(out, by) * 100);
      g.fillStyle(0x0b0e12, 0.8);
      for (const q of [-11, 7]) g.fillRect(x + q, y0, 4, y1 - y0);
      g.fillStyle(0x8a929a, 1);
      for (const q of [-10, 8]) g.fillRect(x + q, y0, 2, y1 - y0);
      for (let y = y0 + 8; y < y1; y += 14) g.fillRect(x - 8, y, 16, 3);
    }
    return g;
  }

  /** Her bells burn while the engines have Power, and wind up when the drive takes her. */
  private drawDrive(s: EmberDrawState): void {
    const pips = this.view.ember.power.pips.engines;
    const { spool } = this;
    const d = spool > 0 ? { ...SPOOL, ms: spoolMs(spool) } : PLUME;
    const K = shipbattleKeys.ember;
    this.plumes.forEach((img, i) => {
      const on = this.spool > 0 || pips > 0;
      img.setVisible(on);
      if (!on) return;
      const f = reducedMotion() ? d.still : loopFrame(s.time, d.ms, d.frames, i);
      const key = spool > 0 ? K.spool(spool, f) : K.plume(f);
      if (ensureBattleTexture(this.scene, key)) img.setTexture(key);
      const k = this.geo.hull.bells[i]!.r / DRIVE_R;
      img.setOrigin(d.ax / d.w, d.ay / d.h);
      img.setScale(spool > 0 ? k : k * (0.6 + 0.14 * Math.min(3, pips)), k);
    });
  }

  private drawScreens(s: EmberDrawState): void {
    const { layers } = this.view.ember.flak;
    const g = this.geo.hull;
    this.screens.forEach((img, i) => {
      const on = i < layers;
      img.setVisible(on);
      if (!on) return;
      const f = reducedMotion() ? 0 : loopFrame(s.time, 160, SCREEN_IDLE, i);
      const key = shipbattleKeys.screen('flak', this.screenHeight, f, i);
      if (ensureBattleTexture(this.scene, key)) img.setTexture(key);
      // hung behind her, so that it is seen over and under the root of the bow and hides nothing
      const root = g.inner.x + g.inner.w;
      img.setPosition(root + Math.min(170, (g.bow.x - root) * 0.3) + i * SCREEN_GAP, g.centre.y);
    });
  }

  private drawRooms(s: EmberDrawState): void {
    const g = this.marks.clear();
    const e = this.view.ember;
    // labels keep their size on screen when the ship is seen from afar
    const label = Math.max(1, Math.min(1.8, 0.85 / s.zoom));
    const pulse = reducedMotion() ? 1 : 0.65 + 0.35 * Math.abs(wave(s.time, 130));
    for (const room of e.rooms) {
      const v = this.rooms.get(room.id);
      if (!v) continue;
      const b = v.rect;
      const dead = room.wrecked || room.venting;
      const key = dead ? v.offKey : v.key;
      if (v.img.texture.key !== key) v.img.setTexture(key);
      for (const w of v.wrecks) w.setVisible(room.wrecked);
      for (const { img, craft } of v.stands) {
        // as the colony has it: a wrecked Hangar shows nothing standing, a dark one shows it dark
        const out = craft !== undefined && e.wing.launched && isOut(craft, this.flying);
        // she runs out of the opening, and what is past its edge is not seen
        const gone = out && !reducedMotion() ? slideOut(this.flying.findIndex((no) => isOut(craft, [no])), s.since) : out ? 1 : 0; // prettier-ignore
        img.setVisible(!room.wrecked && gone < 1);
        if (craft !== undefined) {
          const at = (img.getData('x') as number | undefined) ?? img.x;
          img.setData('x', at).setX(at + gone * (b.x + b.w - at));
          if (gone > 0) img.setCrop(0, 0, Math.max(0, b.x + b.w - HANGAR_POST - img.x), img.height);
          else if (img.isCropped) img.setCrop();
        }
        if (dead) img.setTint(UNLIT);
        else img.clearTint();
      }
      const frame = loopFrame(s.time, 120, FIRE_FRAMES);
      v.fires.forEach((f, i) => {
        f.setVisible(room.fire > 0);
        if (room.fire <= 0) return;
        f.setTexture(KEY.fire((frame + i) % FIRE_FRAMES));
        f.setAlpha(Math.min(1, 0.45 + room.fire));
      });
      v.breach.setVisible(room.breach > 0);
      if (room.breach > 0) v.breach.setTexture(KEY.breach(loopFrame(s.time, 170, BREACH_FRAMES)));
      v.boarders.setVisible(room.boarders > 0);
      if (room.boarders > 0)
        v.boarders.setTexture(KEY.boarders(loopFrame(s.time, 220, BOARDER_FRAMES)));

      // the name, and what state the room is in, in words
      const state = room.wrecked
        ? 'shipbattle.ui.room.wrecked'
        : room.venting
          ? 'shipbattle.ui.room.venting'
          : room.fire > 0
            ? 'shipbattle.ui.room.fire'
            : room.boarders > 0
              ? 'shipbattle.ui.room.boarders'
              : room.breach > 0
                ? 'shipbattle.ui.room.breach'
                : null;
      // words are put together only when the state they say changes
      const hands = !state && room.crewIds.some((id) => this.party.has(id));
      const says = state ?? (hands ? 'shipbattle.ui.room.party' : '-');
      if (v.name_ !== says) {
        v.name_ = says;
        const own = roomName({ type: room.type as RoomTypeId });
        v.name
          .setText(says === '-' ? own : `${own} · ${t(says)}`)
          .setColor(state ? '#ffd9a0' : '#c9d4e4');
      }
      // a name never runs into the next room's: large words give way, down to their ordinary size
      const fits = Math.min(label, Math.max(label / textScale(), (b.w - 10) / v.name.width));
      v.name.setScale(fits).setPosition(b.x + 6, b.y - 8);
      if (room.integrity < 1) {
        const w = Math.min(b.w - 24, 110);
        const y = b.y - 8 + v.name.height * fits + 2;
        g.fillStyle(0x05080d, 0.9).fillRect(b.x + 6, y, w, 9);
        const c = room.integrity <= 0.5 ? COLORS.danger : COLORS.amber;
        g.fillStyle(c, 1).fillRect(b.x + 8, y + 2, (w - 4) * room.integrity, 5);
        // the half mark: below it the room works at half
        g.fillStyle(0xffffff, 0.8).fillRect(b.x + 8 + (w - 4) / 2, y, 1, 9);
      }
      if (room.venting) {
        g.lineStyle(3, 0xbfe4ff, pulse);
        for (let x = b.x + 30; x < b.x + b.w - 20; x += 44) {
          const y = b.y + 34;
          g.lineBetween(x - 9, y + 10, x, y - 4).lineBetween(x, y - 4, x + 9, y + 10);
        }
      }
      if (v.flash > 0) {
        g.fillStyle(0xffe8c0, v.flash * 0.45).fillRect(b.x, b.y - 8, b.w, b.h + 8);
        v.flash = Math.max(0, v.flash - s.dt / 260);
      }
      const warned = room.warned !== null || room.lance;
      if (warned) this.drawWarning(g, b, pulse, v.name.width * v.name.scaleX + 12);
      const alarm = room.lance ? -2 : (room.warned ?? -1);
      if (v.alarmFor !== alarm) {
        v.alarmFor = alarm;
        const words = room.lance
          ? t('shipbattle.ui.room.lance')
          : room.warned !== null
            ? t('shipbattle.ui.room.incoming', { seconds: (room.warned / 10).toFixed(1) })
            : '';
        v.alarm.setText(words).setVisible(!!words);
        v.alarm.setBackgroundColor('#8c1d12');
      }
      if (alarm !== -1) v.alarm.setScale(label).setPosition(b.x + b.w / 2, b.y + 38);
      if (s.selectedRoom === room.id) {
        g.lineStyle(4, 0xffffff, 0.95).strokeRect(b.x + 2, b.y - 8, b.w - 4, b.h + 6);
      }
      if (s.cursorRoom === room.id) {
        g.lineStyle(3, COLORS.holo, 1).strokeRect(b.x + 6, b.y - 4, b.w - 12, b.h - 2);
      }
    }
  }

  /** Marked for a hit: corner brackets, hazard teeth along the top and foot, and a sight. Shape first. */
  private drawWarning(g: Phaser.GameObjects.Graphics, b: Rect, pulse: number, name: number): void {
    const top = b.y - 8;
    const bottom = b.y + b.h - 2;
    g.fillStyle(COLORS.danger, 0.14 * pulse).fillRect(b.x, top, b.w, bottom - top);
    g.fillStyle(0xffd0c4, pulse);
    for (let x = b.x + 8; x < b.x + b.w - 20; x += 24) {
      // the room's name keeps its place
      if (x > b.x + name) g.fillTriangle(x, top, x + 12, top, x + 6, top + 9);
      g.fillTriangle(x, bottom, x + 12, bottom, x + 6, bottom - 9);
    }
    const L = 22;
    g.lineStyle(6, 0xff5a46, 1);
    for (const [x, sx] of [
      [b.x + 4, 1],
      [b.x + b.w - 4, -1],
    ] as const) {
      g.lineBetween(x, top + 2, x + L * sx, top + 2).lineBetween(
        x,
        top + (sx > 0 ? 24 : 2),
        x,
        top + (sx > 0 ? 24 + L : L),
      );
      g.lineBetween(x, bottom - 2, x + L * sx, bottom - 2).lineBetween(
        x,
        bottom - 2,
        x,
        bottom - L,
      );
    }
    const cx = b.x + b.w / 2;
    const cy = b.y + 78;
    g.lineStyle(2, 0xffd0c4, 0.9 * pulse).strokeCircle(cx, cy, 17);
    g.lineBetween(cx - 26, cy, cx - 9, cy).lineBetween(cx + 9, cy, cx + 26, cy);
    g.lineBetween(cx, cy - 26, cx, cy - 9).lineBetween(cx, cy + 9, cx, cy + 26);
  }

  private drawCrew(s: EmberDrawState): void {
    const view = this.view;
    const g = this.crewMarks.clear();
    const still = reducedMotion();
    // a stopped clock shows everybody in their place at once: nobody stands behind anybody
    const ease = still || s.dt === 0 ? 1 : 1 - Math.exp(-s.dt / 110);
    const bound = this.bound;
    bound.clear();
    for (const p of view.ember.crew) bound.set(p.roomId, (bound.get(p.roomId) ?? 0) + 1);
    const seen = this.seen;
    seen.clear();
    for (const p of view.ember.crew) {
      const b = this.bodies.get(p.id);
      const room = this.rooms.get(p.roomId);
      if (!b || !room) continue;
      const slot = seen.get(p.roomId) ?? 0;
      seen.set(p.roomId, slot + 1);
      const rv = view.ember.rooms.find((r) => r.id === p.roomId) as EmberRoomView;
      const off = slotOffset(slot, bound.get(p.roomId) as number, room.rect.w);
      // the lift takes people one behind another
      const climbing = Math.abs(b.to.y - b.from.y) > 0.001 || (p.walking && p.y % 1 !== 0);
      const spread = climbing ? 0 : off.dx;
      b.dx += (spread - b.dx) * ease;
      b.dy += ((climbing ? 0 : off.dy) - b.dy) * ease;
      const k = still ? 1 : s.frac;
      const px = b.from.x + (b.to.x - b.from.x) * k;
      const py = b.from.y + (b.to.y - b.from.y) * k;
      if (b.vy !== 0 || b.ty !== 0) {
        const dt = s.dt / 1000;
        b.vy += 900 * dt;
        b.tx += b.vx * dt;
        b.ty += b.vy * dt;
        if (b.ty >= 0) {
          b.ty = 0;
          b.vy = 0;
          b.vx = 0;
        }
      } else b.tx += (0 - b.tx) * ease * 0.5;
      const x = spotX(this.geo, px * 100) + b.dx + b.tx;
      const y = spotY(this.geo, py * 100) + b.dy + b.ty;
      const moving = p.walking && Math.abs(b.to.x - b.from.x) > 0.001;
      if (moving) b.face = b.to.x >= b.from.x ? 1 : -1;
      b.x = x;
      b.y = y;
      if (b.stagger >= 0) {
        b.stagger += s.dt;
        if (b.stagger > 330) b.stagger = -1;
      }
      if (s.carried === p.id) {
        b.img.setVisible(false);
        continue;
      }
      const hazard = !p.walking
        ? rv.fire > 0
          ? 'fire'
          : rv.boarders > 0
            ? 'boarding'
            : rv.breach > 0
              ? 'breach'
              : null
        : null;
      const posted = slot < rv.posts;
      const working = !p.walking && !hazard && posted && !rv.wrecked && !rv.venting;
      const calm = p.walking || p.down || hazard;
      const seed = b.seed;
      const act = calm
        ? null
        : bearing({ warned: rv.lance ? 0 : rv.warned, posted: working, underFire: s.underFire, time: s.time, seed }); // prettier-ignore
      // a dash across the room and back, never out of it
      let dash = 0;
      if (act === 'hurry' && !still) {
        const at = ((s.time + seed * 571) % BEAT_MS) / HURRY_MS;
        dash = Math.sin(at * Math.PI) * (seed % 2 ? 26 : -26);
        dash = Phaser.Math.Clamp(x + dash, room.rect.x + 16, room.rect.x + room.rect.w - 16) - x;
      }
      b.x = x + dash;
      if (working && s.live) b.worked += s.dt;
      const doing: Doing = {
        carried: false,
        fall: null,
        climb: null,
        trip: p.walking ? (climbing ? 'ride' : 'walk') : null,
        bearing: false,
        stagger: b.stagger,
        cheer: -1,
        hurt: p.health < 0.4 && !hazard && !p.walking,
        incident: hazard,
        turn: -1,
        strolling: false,
        working,
        second: secondSpell(slot, b.worked) ? secondWork(rv.type) : null,
      };
      const motion = p.down ? { motion: 'down' as const, at: null } : pickMotion(doing);
      let drawn = false;
      if (act === 'brace' || act === 'cover' || (act === 'hurry' && !still)) {
        const name = act === 'hurry' ? 'run' : 'land';
        const key = this.crewArt.motion(p.id, b.look, name, true);
        if (key) {
          // crouched: the landing's deepest frame
          b.img.setTexture(key, String(act === 'hurry' ? motionFrame('run', s.time, false) : 0));
          b.img.setOrigin(MOTION_FOOT.x / MOTION_W, MOTION_FOOT.y / MOTION_H);
          if (act === 'hurry') b.face = (s.time + seed * 571) % BEAT_MS < HURRY_MS / 2 === seed % 2 > 0 ? 1 : -1; // prettier-ignore
          drawn = true;
        }
      } else if (act === 'watch') b.face = 1;
      if (!drawn && this.cheerFor > 0 && !calm && !working) {
        const key = this.crewArt.motion(p.id, b.look, 'cheer', true);
        if (key) {
          b.img.setTexture(key, String(motionFrame('cheer', s.time + seed * 90, still)));
          b.img.setOrigin(MOTION_FOOT.x / MOTION_W, MOTION_FOOT.y / MOTION_H);
          drawn = true;
        }
      }
      if (!drawn && motion && motion.motion !== 'carry') {
        const key = this.crewArt.motion(p.id, b.look, motion.motion, true);
        if (key) {
          const def = CREW_MOTIONS[motion.motion];
          const at = motion.at ?? s.time + slot * 173;
          const frame = motionFrame(motion.motion, at, still);
          b.img.setTexture(key, String(Math.min(def.frames - 1, frame)));
          b.img.setOrigin(MOTION_FOOT.x / MOTION_W, MOTION_FOOT.y / MOTION_H);
          drawn = true;
        }
      }
      if (!drawn) {
        const pose = p.walking ? 'walk' : working ? 'work' : 'idle';
        const frames = pose === 'walk' ? 4 : 2;
        const f = loopFrame(
          s.time,
          pose === 'walk' ? 130 : pose === 'work' ? 320 : 700,
          frames,
          slot,
        );
        b.img.setTexture(b.sheet, `${pose}${s.live || p.walking ? f : 0}`);
        b.img.setOrigin(0.5, 1);
      }
      b.img.setVisible(true).setPosition(Math.round(b.x), Math.round(y));
      b.img.setFlipX(b.face < 0);
      if (s.selectedPerson === p.id) {
        g.lineStyle(3, 0xffffff, 1).strokeEllipse(b.x, y + 1, 34, 11);
        g.fillStyle(0xffffff, 1).fillTriangle(b.x - 7, y - 80, b.x + 7, y - 80, b.x, y - 70);
      }
      const low = act === 'brace' || act === 'cover';
      const top = y - (p.down ? 30 : low ? 56 : 68);
      if (p.health < 0.99) {
        g.fillStyle(0x05080d, 0.95).fillRect(b.x - 13, top, 26, 6);
        const c = p.health < 0.4 ? COLORS.danger : p.health < 0.7 ? COLORS.amber : 0x8fdc84;
        g.fillStyle(c, 1).fillRect(b.x - 12, top + 1, Math.max(1, 24 * p.health), 4);
      }
      if (p.down || p.health < 0.4) {
        // hurt: a cross over them, whatever the colour
        g.fillStyle(0x05080d, 1).fillRect(b.x - 8, top - 17, 16, 16);
        g.fillStyle(0xffffff, 1)
          .fillRect(b.x - 2, top - 15, 4, 12)
          .fillRect(b.x - 6, top - 11, 12, 4);
      }
    }
  }

  /** The carried person, hanging from the pointer (world px), swung by `angle`. */
  hand(
    img: Phaser.GameObjects.Image,
    id: string,
    x: number,
    y: number,
    angle: number,
    time: number,
  ): void {
    const b = this.bodies.get(id);
    if (!b) return;
    const key = this.crewArt.motion(id, b.look, 'dangle', true);
    if (key) {
      img.setTexture(key, String(motionFrame('dangle', time, reducedMotion())));
      img.setOrigin(DANGLE_GRIP.x / MOTION_W, DANGLE_GRIP.y / MOTION_H);
    } else {
      img.setTexture(b.sheet, 'idle0');
      img.setOrigin(0.5, 0.25);
    }
    img.setVisible(true).setPosition(x, y).setRotation(angle);
  }
}
