/**
 * The ground war's rooms drawn in the cutaway (M4e): the Drop Bay's tubes, the Weapons Deck's capacitor columns and the
 * craft and units in each Hangar, over their rooms, from the colony's state (`roomFx.ts`). A drop plays the tube's launch frames
 * once and an orbital strike the gun's fire frames once; a reduced-motion player gets the still frames. The scene owns
 * the layer and calls `sync` when the colony changes and `update` each frame.
 */
import Phaser from 'phaser';
import type { ColonyEvent, ColonyState } from '../../shared/colony';
import {
  colonyKeys,
  DROP_TUBE_FRAMES,
  DROP_TUBE_W,
  CHARGE_FRAMES,
  WEAPONS_FIRE_FRAMES,
} from '../colony/art';
import { ROOM_PAD_TOP } from '../colony/art';
import { roomArtRect } from '../colony/layout';
import { DROP_BAY } from '../pixel/ship/groundRooms';
import { NUMBER } from '../pixel/ship/tallHangar';
import { hangarPicture, hangarPictureKey } from './hangarPictures';
import { dropsInDay } from '../../shared/ground/rules';
import { fxId, groundRoomFx } from './roomFx';
import type { GroundRoomFx } from './roomFx';
import { loopFrame } from '../motion';

const LAUNCH_MS = 120;
const FIRE_MS = 100;
/** What the things in a Hangar without Power are dimmed by. */
export const UNLIT = 0x5c626b;

interface Entry {
  img: Phaser.GameObjects.Image;
  fx: GroundRoomFx;
}

export class GroundRoomFxLayer {
  private entries = new Map<string, Entry>();
  private fires = new Map<string, Phaser.GameObjects.Image>();
  /** Plays under way: a launch (tube id) or a shot (room id), the time it began. */
  private launches = new Map<string, number>();
  private shots = new Map<string, number>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: () => Phaser.GameObjects.Container | undefined,
  ) {}

  /** The scene's display list is gone: forget the images. */
  reset(): void {
    this.entries.clear();
    this.fires.clear();
    this.launches.clear();
    this.shots.clear();
  }

  /** A drop was made or a strike called: play it once. */
  onEvents(events: readonly ColonyEvent[], state: ColonyState, now: number, timeMs: number): void {
    for (const e of events) {
      const drop =
        (e.type === 'support_called' && e.option === 'reinforce') ||
        e.type === 'cinder_defense' ||
        (e.type === 'mission_launched' &&
          state.missions.some((m) => m.id === e.missionId && m.drop === true));
      if (drop) {
        const used = dropsInDay(state, now);
        for (const room of state.rooms) {
          if (room.type !== 'drop_bay') continue;
          const idx = Math.min(Math.max(0, used - 1), DROP_BAY.tubes.length - 1);
          this.launches.set(`${room.id}:tube:${idx}`, timeMs);
        }
      }
      if (e.type === 'support_called' && e.option === 'orbital') {
        for (const room of state.rooms)
          if (room.type === 'weapons_deck') this.shots.set(room.id, timeMs);
      }
    }
  }

  /** Make the images match the state. */
  sync(state: ColonyState, now: number): void {
    const layer = this.layer();
    if (!layer) return;
    const want = new Map(groundRoomFx(state, now).map((f) => [fxId(f), f]));
    for (const [id, e] of this.entries) {
      if (e.img.scene && want.has(id)) continue;
      e.img.destroy();
      this.entries.delete(id);
    }
    for (const [id, fx] of want) {
      const room = state.rooms.find((r) => r.id === fx.roomId);
      if (!room) continue;
      const art = roomArtRect(room);
      const key = this.keyOf(fx, 0);
      const pic = fx.kind === 'craft' || fx.kind === 'fitting' ? hangarPicture(fx) : null;
      if (pic) pic.register(this.scene);
      if (!this.scene.textures.exists(key)) continue;
      let e = this.entries.get(id);
      if (!e) {
        const img = this.scene.add.image(0, 0, key).setOrigin(0, 0);
        layer.add(img);
        e = { img, fx };
        this.entries.set(id, e);
      }
      e.fx = fx;
      if (fx.kind === 'tube') {
        const t = DROP_BAY.tubes[fx.index];
        if (!t) continue;
        e.img.setPosition(art.x + t.cx - DROP_TUBE_W / 2, art.y).setDisplaySize(DROP_TUBE_W, art.h);
      } else if (fx.kind === 'charge') {
        e.img.setPosition(art.x, art.y).setDisplaySize(art.w, art.h);
      } else if (fx.kind === 'number') {
        e.img
          .setPosition(art.x + NUMBER.x, art.y + ROOM_PAD_TOP + NUMBER.y)
          .setDisplaySize(NUMBER.w, NUMBER.h);
      } else if (pic) {
        const [x, y] = fx.kind === 'craft' ? [fx.x, fx.y] : [0, 0];
        e.img
          .setTexture(key)
          .setPosition(art.x + x - pic.ax, art.y + ROOM_PAD_TOP + y - pic.ay)
          .setDisplaySize(pic.w, pic.h);
      }
      // a Hangar without Power is dark, and so is what stands in it
      if (room.type === 'hangar') {
        if (room.powered) e.img.clearTint();
        else e.img.setTint(UNLIT);
      }
      e.img.setVisible(true);
      // what holds the craft first, then the number, then the craft
      layer.bringToTop(e.img);
    }
    // a shot's image lives with its room
    for (const [id, img] of this.fires) {
      if (state.rooms.some((r) => r.id === id)) continue;
      img.destroy();
      this.fires.delete(id);
    }
    // a play whose room is gone ends
    for (const id of [...this.launches.keys()]) if (!want.has(id)) this.launches.delete(id);
  }

  private keyOf(fx: GroundRoomFx, frame: number): string {
    return fx.kind === 'tube'
      ? colonyKeys.dropTube(fx.state, frame)
      : fx.kind === 'charge'
        ? colonyKeys.weaponsCharge(fx.level, frame)
        : fx.kind === 'number'
          ? colonyKeys.hangarNo(fx.n)
          : hangarPictureKey(fx);
  }

  /** Loop the working frames, play the launches and the shots; frame 0 and no plays under reduced motion. */
  update(timeMs: number, still: boolean, state: ColonyState): void {
    for (const [id, e] of this.entries) {
      if (!e.img.visible) continue;
      let frame = 0;
      let fx = e.fx;
      if (fx.kind === 'tube') {
        const began = this.launches.get(id);
        if (began !== undefined) {
          const f = Math.floor((timeMs - began) / LAUNCH_MS);
          if (still || f >= DROP_TUBE_FRAMES.launch) this.launches.delete(id);
          else {
            fx = { ...fx, state: 'launch' };
            frame = f;
          }
        }
        if (fx.kind === 'tube' && fx.state !== 'launch') {
          frame = loopFrame(timeMs, fx.state === 'arming' ? 160 : 420, DROP_TUBE_FRAMES[fx.state]);
        }
      } else if (fx.kind === 'charge') {
        frame = loopFrame(timeMs, 200, CHARGE_FRAMES);
      }
      const key = this.keyOf(fx, frame);
      if (e.img.texture.key !== key && this.scene.textures.exists(key)) e.img.setTexture(key);
    }
    // the gun's shot, over its room
    for (const [roomId, began] of this.shots) {
      const f = Math.floor((timeMs - began) / FIRE_MS);
      let img = this.fires.get(roomId);
      if (still || f >= WEAPONS_FIRE_FRAMES) {
        this.shots.delete(roomId);
        img?.setVisible(false);
        continue;
      }
      const room = state.rooms.find((r) => r.id === roomId);
      const layer = this.layer();
      const key = colonyKeys.weaponsFire(f);
      if (!room || !layer || !this.scene.textures.exists(key)) continue;
      const art = roomArtRect(room);
      if (!img) {
        img = this.scene.add.image(0, 0, key).setOrigin(0, 0);
        layer.add(img);
        this.fires.set(roomId, img);
      }
      img.setTexture(key).setPosition(art.x, art.y).setDisplaySize(art.w, art.h).setVisible(true);
      layer.bringToTop(img);
    }
  }

  /** What is drawn (dev hook and tests). */
  debug() {
    return [...this.entries.entries()].map(([id, e]) => ({
      id,
      key: e.img.texture.key,
      visible: e.img.visible,
      x: e.img.x,
      y: e.img.y,
    }));
  }
}
