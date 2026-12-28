/**
 * The vault incidents on the cutaway (M3e part 4): fire, breach and surge frames over a struck room (one per cell, each
 * at its own frame), the Wrecked overlay and the repair scaffolding, the Shield Array's charge lights, the warning
 * marker with its countdown plate, the responders badge, the injured badges (Medbay beds and hurt colonists), the Vigil
 * overhead and the lance that comes down through the deck. The contract is `colonyKeys` in ./art (handoff: placement
 * rules). The plan of what to draw (`planFx`) is pure; this class turns it into pooled images and animates them.
 */
import { t } from '../../i18n';
import Phaser from 'phaser';
import { MIN_CHANGE_MS, blinkLit, loopFrame, reducedMotion, wave } from '../motion';
import type { ColonyEvent, ColonyState, Room } from '../../shared/colony';
import { isWrecked } from '../../shared/colony';
import { DPR } from '../ui/display';
import { COLORS, FONT_MONO } from '../ui/theme';
import {
  BOARDERS_ATTACK,
  BOARDERS_IDLE,
  BREACH_FRAMES,
  CELL_H,
  CELL_W,
  ROOM_H,
  FIRE_FRAMES,
  FX_H,
  FLAK_FRAMES,
  FLAK_H,
  FLAK_W,
  FX_W,
  CRYO_THAW_FRAMES,
  INJ,
  KILL_FRAMES,
  KILL_H,
  KILL_W,
  LANCE_FRAMES,
  LANCE_H,
  LANCE_W,
  RESP_H,
  RESP_PLATE,
  RESP_W,
  SKIFF_ANCHOR,
  SKIFF_FRAMES,
  SKIFF_H,
  SKIFF_W,
  SURGE_FRAMES,
  VAULT_SURGE_FRAMES,
  VIGIL_H,
  VIGIL_W,
  WARN_FRAMES,
  WARN_H,
  WARN_PLATE,
  WARN_W,
  colonyKeys,
  medbayBeds,
  memorialStep,
} from './art';
import { toCanvas } from '../pixel/canvas';
import { MOUNT, mountPicture } from '../pixel/ember/mount';
import { hullBayRect, type HullBayId } from './hullBays';
import { LAYER_PITCH, roomArtRect, roomRect } from './layout';
import { decksOf } from '../../shared/colony/grid';
import { deckY, HULL_IW, mountX } from './shipHull';
import { boardersInRoom, hasChapel } from '../../shared/vault';
import {
  medbayBedAssignments,
  shieldLights,
  vigilFrame,
  vigilOverhead,
  warningMarkers,
  incidentRoomIds,
} from './incidentModel';
import type { WarningMarker } from './incidentModel';

/** Loop speeds (ms per frame) from the handoff. */
const FIRE_MS = 120;
const BREACH_MS = 160;
const SURGE_MS = 120;
const LANCE_MS = 90;
const WARN_BLINK_MS = 500;
/** Warning markers are drawn at least this large on screen (a zoomed-out phone view would shrink them to nothing). */
const WARN_MIN_PX = 1.15;
const WARN_MAX_SCALE = 2.4;
/** Over the whole ship they are small signs that keep their size. */
const WARN_FAR_PX = 0.5;

/** One thing the plan puts in the cutaway. */
export interface FxItem {
  id: string;
  /** `hull` is the backdrop band behind everything `sky` holds (the hull bays, M4f). */
  layer: 'under' | 'over' | 'sky' | 'hull';
  /** Mirror the image (boarders face the Bridge). */
  flip?: boolean;
  /** World px: the top-left of the image. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** One texture key per animation frame (a single one is still). */
  keys: readonly string[];
  /** Milliseconds per frame (0: still). */
  ms: number;
  /** The frame the loop starts at (so a wide room never pulses in step). */
  phase: number;
}

const roomX = (room: Room, cell: number): number => roomRect(room).x + cell * CELL_W;

/** Loop speeds of the ship defense frames (ms per frame). */
const BOARDERS_IDLE_MS = 400;
const BOARDERS_ATTACK_MS = 180;
const SKIFF_MS = 140;
const VAULT_SURGE_MS = 130;
const FLAK_MS = 90;
const KILL_MS = 110;
/** How long the flak loops after a craft is engaged, and how long a shot-down Skiff's wreck lingers. */
const FLAK_PLAY_MS = 1600;
const KILL_LINGER_MS = 600;

const roomCentre = (room: Room): number => roomRect(room).x + roomRect(room).w / 2;

const pointDefense = (state: ColonyState): Room[] =>
  state.rooms.filter((r) => r.type === 'point_defense' && !r.construction && !r.down);
/** The turret's picture (pixel/ember/mount.ts). */
export const MOUNT_KEY = 'colony.hull.mount';

/** Is somebody fighting the party: crew stand in the room (at their posts or sent) to answer it. */
const fighting = (state: ColonyState, roomId: string): boolean =>
  boardersInRoom(state, roomId).some((p) => p.armed.length + p.unarmed.length > 0);

/** The boarding parties, their clamped Skiffs and the Memorial Wall (M4c). Pure: `planFx` adds these to its list. */
export function planDefenseFx(state: ColonyState): FxItem[] {
  const items: FxItem[] = [];
  const bridge = state.rooms.find((r) => r.type === 'command_bunker');
  const seen = new Set<string>();
  for (const inc of state.vault.incidents) {
    if (inc.kind !== 'boarding') continue;
    const room = state.rooms.find((r) => r.id === inc.roomId);
    if (!room || seen.has(room.id)) continue;
    seen.add(room.id);
    const art = roomArtRect(room);
    const attack = fighting(state, room.id);
    const frames = attack ? BOARDERS_ATTACK : BOARDERS_IDLE;
    items.push({
      id: `${room.id}:boarders`,
      layer: 'under',
      flip: bridge !== undefined && roomCentre(bridge) < roomCentre(room),
      x: roomX(room, Math.floor(room.cells / 2)),
      y: art.y + art.h - FX_H, // on the room's floor
      w: FX_W,
      h: FX_H,
      keys: frames.map((f) => colonyKeys.boarders(f)),
      ms: attack ? BOARDERS_ATTACK_MS : BOARDERS_IDLE_MS,
      phase: 0,
    });
    if (room.layer === 0) {
      items.push({
        id: `${room.id}:skiff`,
        layer: 'sky',
        x: roomCentre(room) - SKIFF_ANCHOR.x,
        y: deckY(roomCentre(room)) - SKIFF_ANCHOR.y,
        w: SKIFF_W,
        h: SKIFF_H,
        keys: Array.from({ length: SKIFF_FRAMES }, (_, i) => colonyKeys.skiff(i)),
        ms: SKIFF_MS,
        phase: 0,
      });
    }
  }
  // the Memorial Wall's names over a standing Chapel, one step for the fallen so far
  if (hasChapel(state)) {
    const step = memorialStep(state.vault.fallen.length);
    for (const room of state.rooms) {
      if (room.type !== 'chapel' || room.construction || room.down) continue;
      const art = roomArtRect(room);
      items.push({
        id: `${room.id}:memorial`,
        layer: 'under',
        x: art.x,
        y: art.y,
        w: art.w,
        h: art.h,
        keys: [colonyKeys.memorial(step)],
        ms: 0,
        phase: 0,
      });
    }
  }
  return items;
}

const CRYO_THAW_MS = 420;

/**
 * The two hull bays on the outer hull (M4f), behind any clamped Skiff: the Cryo Bay at its tier, warm while a wake is
 * thawing, and the Shuttle Bay, its open door bare while the shuttle is lost.
 */
export function planHullFx(state: ColonyState): FxItem[] {
  const { cryo_bay: cryo, shuttle_bay: bay } = state.military.hull;
  const place = (id: HullBayId) => ({
    layer: 'hull' as const,
    ...hullBayRect(id),
    phase: 0,
  });
  return [
    // a turret over every standing Point Defense room: this is what the flak climbs from
    ...pointDefense(state).map((r) => {
      const x = mountX(roomCentre(r));
      return {
        id: `${r.id}:mount`,
        layer: 'hull' as const,
        x: x - MOUNT.ax,
        y: deckY(x) - MOUNT.ay,
        w: MOUNT.w,
        h: MOUNT.h,
        keys: [MOUNT_KEY],
        ms: 0,
        phase: 0,
      };
    }),
    {
      id: 'hull:cryo',
      ...place('cryo'),
      keys: cryo.thawing
        ? Array.from({ length: CRYO_THAW_FRAMES }, (_, i) =>
            colonyKeys.cryoBay(cryo.tier, 'thaw', i),
          )
        : [colonyKeys.cryoBay(cryo.tier, 'idle', 0)],
      ms: cryo.thawing ? CRYO_THAW_MS : 0,
    },
    {
      id: 'hull:shuttle',
      ...place('shuttle'),
      keys: [colonyKeys.shuttleBay(bay.tier, state.eden.shuttle.destroyed ? 'lost' : 'home')],
      ms: 0,
    },
  ];
}

/** The images that belong over the rooms for this state: fire, breach, surge, Wrecked, repair, shield, badges. */
export function planFx(state: ColonyState): FxItem[] {
  const items: FxItem[] = [];
  for (const room of state.rooms) {
    const art = roomArtRect(room);
    const wrecked = isWrecked(room);
    if (wrecked) {
      // one overlay a deck: a tall room is wrecked top to bottom
      for (let d = 0; d < decksOf(room.type); d++) {
        const over = {
          layer: 'under' as const,
          x: art.x,
          y: art.y + d * LAYER_PITCH,
          w: art.w,
          h: ROOM_H,
          ms: 0,
          phase: 0,
        };
        const tag = d === 0 ? '' : `:${d}`;
        items.push({
          ...over,
          id: `${room.id}:wrecked${tag}`,
          keys: [colonyKeys.wrecked(room.cells)],
        });
        if (room.construction?.kind === 'repair')
          items.push({
            ...over,
            id: `${room.id}:repair${tag}`,
            keys: [colonyKeys.repair(room.cells)],
          });
      }
    }
    if (room.type === 'shield_array' && !room.construction && !wrecked && room.cells === 2) {
      const charge = shieldLights(state);
      if (charge > 0) {
        items.push({
          id: `${room.id}:shield`,
          layer: 'under',
          x: art.x,
          y: art.y,
          w: art.w,
          h: art.h,
          keys: [colonyKeys.shieldCharge(charge)],
          ms: 0,
          phase: 0,
        });
      }
    }
  }
  // fire, breach and surge: one frame per cell of the struck room (a Precursor Vault surges as one: its relic wakes)
  const seen = new Set<string>();
  for (const inc of state.vault.incidents) {
    const room = state.rooms.find((r) => r.id === inc.roomId);
    if (!room) continue;
    const tag = `${room.id}:${inc.kind}`;
    if (seen.has(tag)) continue;
    seen.add(tag);
    const frames =
      inc.kind === 'fire'
        ? { n: FIRE_FRAMES, ms: FIRE_MS, key: colonyKeys.fire }
        : inc.kind === 'breach'
          ? { n: BREACH_FRAMES, ms: BREACH_MS, key: colonyKeys.breach }
          : inc.kind === 'surge'
            ? { n: SURGE_FRAMES, ms: SURGE_MS, key: colonyKeys.surge }
            : null;
    if (!frames) continue;
    const art = roomArtRect(room);
    if (inc.kind === 'surge' && room.type === 'precursor_vault' && !isWrecked(room)) {
      items.push({
        id: `${tag}:vault`,
        layer: 'under',
        x: art.x,
        y: art.y,
        w: art.w,
        h: art.h,
        keys: Array.from({ length: VAULT_SURGE_FRAMES }, (_, i) => colonyKeys.vaultSurge(i)),
        ms: VAULT_SURGE_MS,
        phase: 0,
      });
      continue;
    }
    for (let d = 0; d < decksOf(room.type); d++) {
      for (let c = 0; c < room.cells; c++) {
        items.push({
          id: d === 0 ? `${tag}:${c}` : `${tag}:${c}:${d}`,
          layer: 'under',
          x: roomX(room, c),
          y: art.y + d * LAYER_PITCH,
          w: FX_W,
          h: FX_H,
          keys: Array.from({ length: frames.n }, (_, i) => frames.key(i)),
          ms: frames.ms,
          phase: (c * 2 + d + 1) % frames.n,
        });
      }
    }
  }
  // Medbay beds: the patients the staffed Medbay treats
  for (const a of medbayBedAssignments(state)) {
    const room = state.rooms.find((r) => r.id === a.roomId);
    if (!room) continue;
    const art = roomArtRect(room);
    const spot = medbayBeds(room.cells, room.tier)[a.bed];
    if (!spot) continue;
    items.push({
      id: `${a.roomId}:bed:${a.bed}`,
      layer: 'over',
      x: art.x + spot.x - INJ / 2,
      y: art.y + spot.y - INJ / 2,
      w: INJ,
      h: INJ,
      keys: [colonyKeys.injured],
      ms: 0,
      phase: 0,
    });
  }
  items.push(...planHullFx(state), ...planDefenseFx(state));
  return items;
}

interface FxSprite {
  img: Phaser.GameObjects.Image;
  item: FxItem;
  frame: number;
}

interface MarkerSprite {
  box: Phaser.GameObjects.Container;
  img: Phaser.GameObjects.Image;
  plate: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Image;
  roomId: string;
  text: string;
}

interface BadgeSprite {
  box: Phaser.GameObjects.Container;
  img: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  roomId: string;
  n: number;
}

/** Flak and a Skiff going down: played for a moment when Point Defense fires (M4c). */
interface Burst {
  img: Phaser.GameObjects.Image;
  keys: readonly string[];
  ms: number;
  at: number;
  until: number;
  once: boolean;
}

interface LanceShot {
  img: Phaser.GameObjects.Image;
  at: number;
  blocked: boolean;
}

export interface IncidentFxHost {
  /** The cutaway's colonist actors, for the badges over the hurt: world x and the y of their feet. */
  actorAt(id: string): { x: number; y: number } | null;
}

export class IncidentFx {
  private readonly sprites = new Map<string, FxSprite>();
  private readonly markers = new Map<string, MarkerSprite>();
  private readonly badges = new Map<string, BadgeSprite>();
  private readonly hurt = new Map<string, Phaser.GameObjects.Image>();
  private readonly lances: LanceShot[] = [];
  private readonly bursts: Burst[] = [];
  private readonly vigil: Phaser.GameObjects.Image;
  private readonly flash: Phaser.GameObjects.Graphics;
  private zoom = 1;
  private far = false;
  private readonly notes: Phaser.GameObjects.Container;
  private vigilState: 0 | 1 | 2 = 0;
  private vigilFireUntil = 0;
  private prologueRooms: string[] = [];
  private hurtIds: string[] = [];
  private lastTime = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly under: Phaser.GameObjects.Container,
    private readonly over: Phaser.GameObjects.Container,
    private readonly sky: Phaser.GameObjects.Container,
    private readonly host: IncidentFxHost,
  ) {
    this.vigil = scene.add
      .image(0, 0, colonyKeys.vigil(0))
      .setOrigin(0.5, 0)
      .setDisplaySize(VIGIL_W, VIGIL_H)
      .setVisible(false);
    this.sky.add(this.vigil);
    this.flash = scene.add.graphics();
    this.notes = scene.add.container(0, 0);
    this.over.add([this.flash, this.notes]);
    if (!scene.textures.exists(MOUNT_KEY)) {
      // Phaser.Textures.FilterMode.NEAREST
      scene.textures.addCanvas(MOUNT_KEY, toCanvas(mountPicture(), 1))?.setFilter(1);
    }
  }

  /** Badges on rooms and people are put away when all of the ship is seen; the warnings stay. */
  setWords(on: boolean): void {
    this.notes.setVisible(on);
    this.far = !on;
    for (const m of this.markers.values()) this.scaleMarker(m);
  }

  /** The cutaway's zoom changed: warning markers keep a readable size. */
  setZoom(zoom: number): void {
    if (Math.abs(zoom / this.zoom - 1) < 0.01) return;
    this.zoom = zoom;
    for (const m of this.markers.values()) this.scaleMarker(m);
  }

  private scaleMarker(m: MarkerSprite): void {
    const k = this.far
      ? WARN_FAR_PX / this.zoom
      : Math.min(WARN_MAX_SCALE, Math.max(1, WARN_MIN_PX / this.zoom));
    m.box.setScale(k);
  }

  // --- state to sprites ---------------------------------------------------------------------------------------
  /** Redraw what differs after the state changed. `minute` is the clock's minute (the markers' countdowns). */
  sync(state: ColonyState, minute: number): void {
    this.rooms = state.rooms;
    this.incidentRooms = incidentRoomIds(state);
    this.syncSprites(state);
    this.syncMarkers(state, minute);
    this.syncBadges(state);
    this.syncHurt(state);
    this.prologueRooms =
      state.vault.prologue && state.vault.prologue.saved === null
        ? [...state.vault.prologue.roomIds]
        : [];
    const frame = vigilOverhead(state) ? vigilFrame(state) : -1;
    this.vigil.setVisible(frame >= 0);
    this.vigilState = frame < 0 ? 0 : (frame as 0 | 1);
    // in the open sky over her forward guns: neither the citadel nor a bay stands before it
    this.vigil.setPosition(HULL_IW - 50, 26);
    this.paintVigil(0);
  }

  private paintVigil(time: number): void {
    const firing = time < this.vigilFireUntil;
    const frame = firing ? 2 : this.vigilState;
    const key = colonyKeys.vigil(frame);
    if (this.vigil.texture.key !== key) this.vigil.setTexture(key).setDisplaySize(VIGIL_W, VIGIL_H);
  }

  private syncSprites(state: ColonyState): void {
    const plan = planFx(state);
    const live = new Set<string>();
    for (const item of plan) {
      live.add(item.id);
      let s = this.sprites.get(item.id);
      if (!s) {
        const img = this.scene.add.image(item.x, item.y, item.keys[item.phase] ?? item.keys[0]!);
        img
          .setOrigin(0, 0)
          .setDisplaySize(item.w, item.h)
          .setFlipX(item.flip === true);
        if (item.layer === 'hull') this.sky.addAt(img, 0);
        else
          (item.layer === 'under' ? this.under : item.layer === 'sky' ? this.sky : this.over).add(
            img,
          );
        s = { img, item, frame: item.phase };
        this.sprites.set(item.id, s);
      } else {
        s.item = item;
        s.img
          .setPosition(item.x, item.y)
          .setDisplaySize(item.w, item.h)
          .setFlipX(item.flip === true);
        // the item may have changed its look (a bay's tier, a thaw begun): show it now, not at the next frame step
        s.frame = item.ms === 0 ? 0 : s.frame % item.keys.length;
        const key = item.keys[s.frame]!;
        if (s.img.texture.key !== key) s.img.setTexture(key).setDisplaySize(item.w, item.h);
      }
    }
    for (const [id, s] of this.sprites) {
      if (live.has(id)) continue;
      s.img.destroy();
      this.sprites.delete(id);
    }
  }

  private syncMarkers(state: ColonyState, minute: number): void {
    const wanted = warningMarkers(state, minute);
    const live = new Set<string>();
    for (const w of wanted) {
      const room = state.rooms.find((r) => r.id === w.roomId);
      if (!room) continue;
      live.add(w.roomId);
      let m = this.markers.get(w.roomId);
      if (!m) {
        m = this.makeMarker(w);
        this.markers.set(w.roomId, m);
      }
      const r = roomRect(room);
      m.box.setPosition(r.x + r.w / 2, r.y + 10);
      m.icon.setTexture(colonyKeys.incident(w.icon));
      if (m.text !== w.text) {
        m.text = w.text;
        m.plate.setText(w.text);
        m.icon.setVisible(w.text === '');
        m.plate.setVisible(w.text !== '');
        this.fitPlate(m.plate);
      }
      this.scaleMarker(m);
    }
    for (const [id, m] of this.markers) {
      if (live.has(id)) continue;
      m.box.destroy();
      this.markers.delete(id);
    }
  }

  private makeMarker(w: WarningMarker): MarkerSprite {
    const img = this.scene.add
      .image(0, 0, colonyKeys.warning(0))
      .setOrigin(0.5, 1)
      .setDisplaySize(WARN_W, WARN_H);
    const px = WARN_PLATE.x + WARN_PLATE.w / 2 - WARN_W / 2;
    const py = WARN_PLATE.y + WARN_PLATE.h / 2 - WARN_H;
    const plate = this.scene.add
      .text(px, py, w.text, {
        fontFamily: FONT_MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe6b0',
      })
      .setOrigin(0.5)
      .setResolution(DPR * 2);
    // a marker with no countdown shows the incident's icon on the plate instead
    const icon = this.scene.add
      .image(px, py, colonyKeys.incident(w.icon))
      .setDisplaySize(16, 16) // the 16 px pixel icon at 1x, on the plate
      .setVisible(w.text === '');
    const box = this.scene.add.container(0, 0, [img, plate, icon]);
    this.over.add(box);
    const m: MarkerSprite = { box, img, plate, icon, roomId: w.roomId, text: '\u0000' };
    return m;
  }

  /** A countdown that is longer than the plate takes a smaller type. */
  private fitPlate(plate: Phaser.GameObjects.Text): void {
    plate.setFontSize(13);
    const max = WARN_PLATE.w - 6;
    if (plate.width > max) plate.setFontSize(Math.max(8, Math.floor((13 * max) / plate.width)));
  }

  private syncBadges(state: ColonyState): void {
    const per = new Map<string, number>();
    for (const r of state.vault.responders) per.set(r.roomId, (per.get(r.roomId) ?? 0) + 1);
    const live = new Set<string>();
    for (const [roomId, n] of per) {
      const room = state.rooms.find((r) => r.id === roomId);
      if (!room) continue;
      live.add(roomId);
      let b = this.badges.get(roomId);
      if (!b) {
        const img = this.scene.add
          .image(0, 0, colonyKeys.responders)
          .setOrigin(0, 0)
          .setDisplaySize(RESP_W, RESP_H);
        const label = this.scene.add
          .text(RESP_PLATE.x + RESP_PLATE.w / 2, RESP_PLATE.y + RESP_PLATE.h / 2, '', {
            fontFamily: FONT_MONO,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#cfeaff',
          })
          .setOrigin(0.5)
          .setResolution(DPR * 2);
        const box = this.scene.add.container(0, 0, [img, label]);
        this.notes.add(box);
        b = { box, img, label, roomId, n: -1 };
        this.badges.set(roomId, b);
      }
      const r = roomRect(room);
      b.box.setPosition(r.x + 18, r.y + 6);
      if (b.n !== n) {
        b.n = n;
        b.label.setText(t('ui.colony.incident.badge', { n }));
      }
    }
    for (const [id, b] of this.badges) {
      if (live.has(id)) continue;
      b.box.destroy();
      this.badges.delete(id);
    }
  }

  /** Hurt colonists who are not on a Medbay bed carry the injured badge where they stand. */
  private syncHurt(state: ColonyState): void {
    const onBed = new Set(medbayBedAssignments(state).map((a) => a.colonistId));
    this.hurtIds = state.colonists
      .filter(
        (c) => c.settlementId === null && (c.injuredUntil ?? 0) > state.minute && !onBed.has(c.id),
      )
      .map((c) => c.id);
    const live = new Set(this.hurtIds);
    for (const id of this.hurtIds) {
      if (this.hurt.has(id)) continue;
      const img = this.scene.add
        .image(0, 0, colonyKeys.injured)
        .setOrigin(0.5, 1)
        .setDisplaySize(INJ, INJ);
      this.notes.add(img);
      this.hurt.set(id, img);
    }
    for (const [id, img] of this.hurt) {
      if (live.has(id)) continue;
      img.destroy();
      this.hurt.delete(id);
    }
  }

  // --- the lance ----------------------------------------------------------------------------------------------------
  /** A lance came down on a room (or was taken by a shield charge): play its four frames once on the centre cell. */
  playLance(state: ColonyState, roomId: string, blocked: boolean, time: number): void {
    const room = state.rooms.find((r) => r.id === roomId);
    if (!room) return;
    const cell = Math.floor(room.cells / 2);
    const x = roomX(room, cell);
    const y = roomRect(room).y + CELL_H - LANCE_H;
    const img = this.scene.add
      .image(x, y, colonyKeys.lance(0))
      .setOrigin(0, 0)
      .setDisplaySize(LANCE_W, LANCE_H);
    if (blocked) img.setTint(0x9ff3e8).setAlpha(0.7);
    this.over.add(img);
    this.lances.push({ img, at: time, blocked });
    this.vigilFireUntil = time + LANCE_FRAMES * LANCE_MS + 600;
  }

  /** Play the fx the events call for (lance hits, Point Defense firing at a craft, Covering fire). */
  onEvents(events: readonly ColonyEvent[], state: ColonyState, time: number): void {
    for (const e of events) {
      if (e.type === 'lance_hit') this.playLance(state, e.roomId, e.blocked, time);
      // the craft on watch are not Point Defense: no flak climbs for theirs
      else if (e.type === 'boarding_launched' && !e.by) this.playFlak(state, time, e.stopped);
      else if (e.type === 'covering_fire') this.playFlak(state, time, false);
    }
  }

  /** Flak climbs from every standing Point Defense room; a craft it stopped breaks up over the first one. */
  playFlak(state: ColonyState, time: number, stopped: boolean): void {
    const guns = pointDefense(state);
    const at = (r: Room): { x: number; y: number } => {
      const x = mountX(roomCentre(r));
      return { x: x + 10, y: deckY(x) - 10 };
    };
    if (guns.length === 0) return;
    const add = (
      x: number,
      y: number,
      w: number,
      h: number,
      keys: readonly string[],
      ms: number,
      origin: [number, number],
      lasts: number,
      once: boolean,
    ): void => {
      const img = this.scene.add
        .image(x, y, keys[0]!)
        .setOrigin(origin[0], origin[1])
        .setDisplaySize(w, h);
      this.sky.add(img);
      this.bursts.push({ img, keys, ms, at: time, until: time + lasts, once });
    };
    const flak = Array.from({ length: FLAK_FRAMES }, (_, i) => colonyKeys.flak(i));
    for (const g of guns) {
      add(at(g).x, at(g).y, FLAK_W, FLAK_H, flak, FLAK_MS, [0.5, 1], FLAK_PLAY_MS, false);
    }
    if (stopped) {
      const kill = Array.from({ length: KILL_FRAMES }, (_, i) => colonyKeys.skiffDown(i));
      add(
        at(guns[0]!).x + 36,
        at(guns[0]!).y - 110,
        KILL_W,
        KILL_H,
        kill,
        KILL_MS,
        [0.5, 0.5],
        KILL_FRAMES * KILL_MS + KILL_LINGER_MS,
        true,
      );
    }
  }

  // --- per frame ----------------------------------------------------------------------------------------------------
  update(time: number): void {
    this.lastTime = time;
    const still = reducedMotion();
    for (const s of this.sprites.values()) {
      const n = s.item.keys.length;
      if (n <= 1 || s.item.ms === 0) continue;
      const frame = loopFrame(time, s.item.ms, n, s.item.phase);
      if (frame === s.frame) continue;
      s.frame = frame;
      s.img.setTexture(s.item.keys[frame]!).setDisplaySize(s.item.w, s.item.h);
    }
    const lit = blinkLit(time, WARN_BLINK_MS);
    for (const m of this.markers.values()) {
      const key = colonyKeys.warning(lit ? 0 : WARN_FRAMES - 1);
      if (m.img.texture.key !== key) m.img.setTexture(key).setDisplaySize(WARN_W, WARN_H);
    }
    for (let i = this.lances.length - 1; i >= 0; i--) {
      const l = this.lances[i]!;
      // a strike plays once; under reduced motion it stands as its scorch
      const played = Math.floor((time - l.at) / LANCE_MS);
      const frame = still ? Math.max(played, LANCE_FRAMES - 1) : played;
      if (frame >= LANCE_FRAMES + 3) {
        // the scorch holds a moment, then fades
        l.img.destroy();
        this.lances.splice(i, 1);
        continue;
      }
      const f = Math.min(LANCE_FRAMES - 1, Math.max(0, frame));
      const key = colonyKeys.lance(f);
      if (l.img.texture.key !== key) l.img.setTexture(key).setDisplaySize(LANCE_W, LANCE_H);
      if (frame >= LANCE_FRAMES)
        l.img.setAlpha((l.blocked ? 0.7 : 1) * (1 - (frame - LANCE_FRAMES + 1) / 4));
    }
    this.paintVigil(time);
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      if (time >= b.until) {
        b.img.destroy();
        this.bursts.splice(i, 1);
        continue;
      }
      const n = b.keys.length;
      const frameMs = b.once ? b.ms : Math.max(MIN_CHANGE_MS, b.ms);
      const step = still ? 0 : Math.floor((time - b.at) / frameMs);
      const key = b.keys[b.once ? Math.min(n - 1, step) : step % n]!;
      if (b.img.texture.key !== key) b.img.setTexture(key);
    }
    // hurt colonists: the badge rides over their head
    for (const [id, img] of this.hurt) {
      const at = this.host.actorAt(id);
      img.setVisible(at !== null);
      if (at) img.setPosition(at.x, at.y - 76 + wave(time, 380) * 2);
    }
    this.drawFlash(time);
    if (still) this.outlineIncidents();
  }

  /** The prologue's struck rooms pulse red until the crew choose one. */
  private drawFlash(time: number): void {
    const g = this.flash;
    g.clear();
    if (this.prologueRooms.length === 0) return;
    const k = 0.5 + 0.5 * wave(time, 260, 0, 0.2);
    for (const id of this.prologueRooms) {
      const room = this.roomById(id);
      if (!room) continue;
      const r = roomRect(room);
      g.fillStyle(COLORS.danger, 0.08 + 0.12 * k).fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(5, COLORS.danger, 0.5 + 0.5 * k).strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    }
  }

  /** Reduced motion (M4h): the frames hold still, so each room with an incident wears a steady red outline. */
  private outlineIncidents(): void {
    for (const id of this.incidentRooms) {
      const room = this.roomById(id);
      if (!room) continue;
      const r = roomRect(room);
      this.flash.lineStyle(5, COLORS.danger, 1).strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
    }
  }

  private incidentRooms: string[] = [];
  private rooms: readonly Room[] = [];
  private roomById(id: string): Room | undefined {
    return this.rooms.find((r) => r.id === id);
  }

  /** What is on screen (dev hook and tests). */
  debug() {
    return {
      sprites: [...this.sprites.keys()],
      markers: [...this.markers.values()].map((m) => ({ roomId: m.roomId, text: m.text })),
      badges: [...this.badges.values()].map((b) => ({ roomId: b.roomId, n: b.n })),
      hurt: this.hurtIds,
      outlined: reducedMotion() ? [...this.incidentRooms] : [],
      lances: this.lances.length,
      bursts: this.bursts.length,
      vigil: this.vigil.visible ? this.vigil.texture.key : null,
      time: this.lastTime,
    };
  }

  destroy(): void {
    for (const s of this.sprites.values()) s.img.destroy();
    for (const m of this.markers.values()) m.box.destroy();
    for (const b of this.badges.values()) b.box.destroy();
    for (const h of this.hurt.values()) h.destroy();
    for (const l of this.lances) l.img.destroy();
    for (const b of this.bursts) b.img.destroy();
    this.bursts.length = 0;
    this.sprites.clear();
    this.markers.clear();
    this.badges.clear();
    this.hurt.clear();
    this.lances.length = 0;
    this.flash.destroy();
    this.vigil.destroy();
  }
}
