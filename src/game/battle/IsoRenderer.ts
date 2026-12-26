import Phaser from 'phaser';
import {
  buildingIndexAt,
  getKnownCoverEdges,
  getExploredTiles,
  isOnBoard,
  roofAlphaTarget,
  roofsCutAway,
  stepRoofAlpha,
  type BattleState,
  type BuildingDef,
  type CoverLevel,
  type Direction,
  type Grid,
  type Pos,
  type ReachableTile,
  type TileType,
} from '../../shared/battle';
import { knownLandmarks } from '../../shared/battle/plough';
import { arcPoint } from './landmark';
import { STRIP_HIDE_SHARE, clearShift, coveredShare, pickPlace, type Box } from './stripCover';
import { isConcealed } from '../../shared/battle/visibility';
import { drawFogRange, renderSkyVignette } from '../art/envArt';
import { chunkCentre, type GroundChunkSet } from '../art/chunks';
import { getArt, groundChunks } from '../art/provider';
import { ctx2d, makeCanvas } from '../art/draw';
import { backdropDpr, setBackdropCanvas } from '../ui/backdrop';
import { putCanvas } from '../art/textures';
import { DPR } from '../ui/display';
import { alongOf, variantFor } from '../art3d/shared';
import {
  callSprite,
  crashSiteSprite,
  groundWarSprite,
  type CrashSiteSprite,
} from '../pixel/boardThemes';
import { podStage } from './groundWar';
import type { WarSprite } from './groundWar';
import { FONT_DISPLAY, FONT_MONO, PALETTE, fontPx } from '../ui/theme';
import { t } from '../../i18n';
import {
  boardBounds,
  depthOf,
  zoomScale,
  gridToScreen,
  pickTile,
  screenToGrid,
  tileDiamond,
  TILE_Z,
  type Bounds,
  type GridDims,
  type Rotation,
  type Vec2,
} from './iso';
import { UnitSprite } from './UnitSprite';
import { PLOUGH_CORE, PLOUGH_LEG, coreExposed, hullHides, ploughLinks } from './ploughRig';
import { turnBuffs } from './battleFxModel';
import type { StatusId } from './fxArt';
import { motionStep, motionTween, reducedMotion, wave } from '../motion';

/** Height of each tile's top face, in levels (1 level = one full wall). */
export function tileHeight(type: TileType): number {
  switch (type) {
    case 'high':
      return 0.4;
    case 'half':
      return 0.5;
    case 'full':
      return 1;
    case 'destructible':
      return 0.85;
    default:
      return 0;
  }
}

/** Height a unit stands at on this tile (only high ground is walkable-raised). */
export function standHeight(type: TileType): number {
  return type === 'high' ? tileHeight('high') : 0;
}

export interface OverlayTarget {
  pos: Pos;
  kind: 'attack' | 'heal' | 'revive';
  picked: boolean;
}

export interface OverlayModel {
  reachable: ReachableTile[];
  selected: Pos | null;
  path: Pos[] | null;
  dest: Pos | null;
  targets: OverlayTarget[];
  hover: Pos | null;
  /** Tiles that show their cover as shield icons on the edges. */
  coverTiles: Pos[];
  /** Tiles a tile-aimed ability can be placed on, and the one picked (M4b). */
  abilityTiles?: Pos[];
  abilityPicked?: Pos | null;
}

export const EMPTY_OVERLAY: OverlayModel = {
  reachable: [],
  selected: null,
  path: null,
  dest: null,
  targets: [],
  hover: null,
  coverTiles: [],
};

/** A crash site's objective sprite on the board (the cockpit, the survivors' camp, a survivor), at a grid position. */
export interface SiteSprite {
  id: string;
  sprite: CrashSiteSprite;
  pos: Pos;
  /** M4e: a sprite of the `war` set (a Sabotage core, the Rescue pen, a captive, a drop pod) drawn in place of `sprite`. */
  war?: WarSprite['war'];
  call?: WarSprite['call'];
}

/** A point of interest drawn on the board (the scene decides which are known and in what state). */
export interface PoiMarker {
  id: string;
  /** `light`: the hard light's pylon (M4k), teal, a square head and its name. */
  kind: 'objective' | 'extraction' | 'pod' | 'light';
  pos: Pos;
  area: readonly Pos[];
  /** active: the thing to do now; done: finished; idle: not needed yet. */
  state: 'active' | 'done' | 'idle';
}

export type ZoomLevel = 1 | 2 | 3;
// Zoom is integer only: pixel art is shown at 1x, 2x or 3x its native size (canvas pixels per art pixel,
// see zoomScale in iso.ts). On a DPR 2 phone that is a 32, 64 or 96 CSS px tile.

/** How far a health strip may step sideways to keep off a face, in board px. */
const STRIP_ASIDE = 12;
const DEPTH_GROUND = -1000;
const DEPTH_FOG = -900;
const FOG_BLACK = 0x03050b;
const DEPTH_OVERLAY_LOW = -500;
const DEPTH_OVERLAY = 9000;
const DEPTH_FX = 20000;

/** The light pylon's mark; its square head and label tell it apart without colour. */
const TEAL = 0x3fd9c8;

const lerp = (a: Vec2, b: Vec2, f: number): Vec2 => ({
  x: a.x + (b.x - a.x) * f,
  y: a.y + (b.y - a.y) * f,
});

const key = (x: number, y: number) => `${x},${y}`;

/** What stands round a board that is indoors (the hangar deck): the dark behind it, its walls, its colours on the map. */
export interface BoardRoom {
  /** The static layer behind the board, in place of the sky. */
  dark(w: number, h: number, dpr: number): HTMLCanvasElement;
  /** The room's pictures for a turn of the camera, at world px; they are drawn under the board. */
  walls(
    scene: Phaser.Scene,
    rot: Rotation,
    dims: GridDims,
  ): { key: string; x: number; y: number }[];
  /** Take the walls' textures away again. */
  close(scene: Phaser.Scene): void;
  /** The minimap's colour for each kind of tile. */
  map: Record<TileType, number>;
}

/** Draws the isometric board and owns the camera (rotation, zoom, pan) for the battle scene. */
export class IsoRenderer {
  readonly world: Phaser.GameObjects.Container;
  readonly sprites = new Map<string, UnitSprite>();
  rotation: Rotation = 0;
  dims: GridDims = { w: 10, h: 10 };
  /** 1 overview (native size), 2 standard, 3 close: whole-number multiples of the 64 x 32 art tile. */
  zoomLevel: ZoomLevel = 1;
  get reduceMotion(): boolean {
    return reducedMotion();
  }

  private grid: Grid | null = null;
  private visible: boolean[][] = [];
  /** Tiles the squad has ever seen; everything else is drawn black and its blocks are hidden. */
  private explored: boolean[][] = [];
  private fogGfx: Phaser.GameObjects.Graphics | null = null;
  private exploredSig = '';
  private state: BattleState | null = null;
  private readonly overlay: Phaser.GameObjects.Graphics;
  private readonly overlayLow: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.GameObjects.Graphics;
  private readonly poiLow: Phaser.GameObjects.Graphics;
  private readonly poiTop: Phaser.GameObjects.Graphics;
  private poiMarkers: PoiMarker[] = [];
  private lightLabel: Phaser.GameObjects.Text | null = null;
  private site: SiteSprite[] = [];
  private siteImgs = new Map<string, { img: Phaser.GameObjects.Image; frame: string }>();
  private blocks: { img: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  /** Walk-in building footprints (art only). Set before `build`. */
  buildings: readonly BuildingDef[] = [];
  /** Roof layer sprites of walk-in buildings, one per footprint tile (see `updateRoofs`). */
  private roofs: { img: Phaser.GameObjects.Image; x: number; y: number; b: number }[] = [];
  private roofAlpha: number[] = [];
  private readonly roofTex = new Map<HTMLCanvasElement, string>();
  private roofClock = 0;
  /** Tiles that cut a roof away besides the squad: the hovered and the selected tile. */
  private roofFocus: (Pos | null)[] = [];
  /** Ground chunks (see art/chunks.ts): one image each, with the fog of its own tiles baked in. */
  private groundSet: GroundChunkSet | null = null;
  private groundOff: (() => void) | null = null;
  /** Flat dusty stand-in under the chunks, so tiles whose chunk is not baked yet never show sky. */
  private groundHold: Phaser.GameObjects.Graphics | null = null;
  /** The room the board stands in, if it is indoors. Set before `build`. */
  room: BoardRoom | null = null;
  private roomImgs: Phaser.GameObjects.Image[] = [];
  private readonly groundImgs = new Map<
    string,
    { img: Phaser.GameObjects.Image; key: string; sig: string }
  >();
  private fogSig = '';
  private backdropSize = { w: 0, h: 0 };
  private area = { x: 0, y: 0, w: 100, h: 100 };
  /** World-pixel point shown at the centre of the board area. */
  private view: Vec2 = { x: 0, y: 0 };
  /** True when the whole board is on screen at the current zoom (then there is nothing to pan). */
  wholeBoard = true;
  private pulseTarget: { pos: Pos; z: number; color: number } | null = null;
  private seq = 0;

  constructor(private readonly scene: Phaser.Scene) {
    this.world = scene.add.container(0, 0);
    this.overlayLow = scene.add.graphics().setDepth(DEPTH_OVERLAY_LOW);
    this.overlay = scene.add.graphics().setDepth(DEPTH_OVERLAY);
    this.pulse = scene.add.graphics().setDepth(DEPTH_OVERLAY + 1);
    this.poiLow = scene.add.graphics().setDepth(DEPTH_OVERLAY_LOW + 1);
    this.poiTop = scene.add.graphics().setDepth(DEPTH_OVERLAY - 1);
    this.world.add([this.overlayLow, this.poiLow, this.poiTop, this.overlay, this.pulse]);
  }

  /** The crash site's sprites (the screens draw them on the parcel's sockets); the pixel board only. */
  /** M4k: marks a unit carries for the whole battle (the guest, the courier). */
  unitMarks = new Map<string, StatusId>();

  setSite(sprites: SiteSprite[]): void {
    this.site = sprites;
  }

  private drawSite(timeMs: number): void {
    const provider = getArt();
    const live = new Set<string>();
    if (provider.prop && provider.propKey) {
      for (const sp of this.site) {
        const x = Math.floor(sp.pos.x);
        const y = Math.floor(sp.pos.y);
        let frame: string;
        if (sp.war) {
          const w = sp.war;
          const stage =
            w.introAt === undefined
              ? { s: w.s, frame: motionStep(timeMs, 320) }
              : this.reduceMotion
                ? null
                : podStage(timeMs - w.introAt);
          if (!stage) continue; // a drop pod that has not fallen yet, or has opened and gone
          frame = groundWarSprite(stage.s, this.rotation, {
            ...(w.spent ? { spent: true } : {}),
            frame: stage.frame,
          });
        } else if (sp.call) {
          frame = callSprite(sp.call.s, this.rotation, {
            spent: sp.call.spent,
            frame: motionStep(timeMs, 600),
          });
        } else frame = crashSiteSprite(sp.sprite, this.rotation);
        const tkey = provider.propKey(frame);
        if (!this.scene.textures.exists(tkey)) {
          const art = provider.prop(frame);
          if (!art) continue;
          this.putTexture(tkey, art.canvas);
          IsoRenderer.blockMeta.set(tkey, {
            ox: art.ox,
            oy: art.oy,
            w: art.canvas.width,
            h: art.canvas.height,
            s: art.scale,
          });
        }
        const m = IsoRenderer.blockMeta.get(tkey);
        if (!m) continue;
        live.add(sp.id);
        let got = this.siteImgs.get(sp.id);
        if (!got) {
          const img = this.scene.add.image(0, 0, tkey);
          this.world.add(img);
          got = { img, frame };
          this.siteImgs.set(sp.id, got);
        }
        if (got.frame !== frame || got.img.texture.key !== tkey) {
          got.img.setTexture(tkey);
          got.frame = frame;
        }
        const p = gridToScreen(sp.pos.x + 0.5, sp.pos.y + 0.5, 0, this.rotation, this.dims);
        got.img
          .setPosition(p.x, p.y)
          .setOrigin((m.ox * m.s) / m.w, (m.oy * m.s) / m.h)
          .setScale(1 / m.s)
          .setDepth(depthOf(sp.pos.x + 0.5, sp.pos.y + 0.5, this.rotation, this.dims) + 0.1)
          .setVisible(this.isExp(x, y));
      }
    }
    for (const [id, got] of this.siteImgs) {
      if (live.has(id)) continue;
      got.img.destroy();
      this.siteImgs.delete(id);
    }
  }

  /** Markers for the points of interest the squad knows about; redrawn every frame (they pulse). */
  setPois(markers: PoiMarker[]): void {
    this.poiMarkers = markers;
  }

  private drawPois(timeMs: number): void {
    const low = this.poiLow;
    const top = this.poiTop;
    low.clear();
    top.clear();
    this.lightLabel?.setVisible(false);
    if (this.poiMarkers.length === 0) return;
    const k = 0.5 + 0.5 * wave(timeMs, 320);
    for (const m of this.poiMarkers) {
      if (m.kind === 'pod') {
        // Intel on a pod nobody has seen: a red ring and a hollow diamond over its tile.
        const z = this.tileTopZ(m.pos);
        const c = this.toWorld(m.pos.x + 0.5, m.pos.y + 0.5, z);
        const ring = 30 + k * 6;
        low.lineStyle(3, PALETTE.vael, 0.25).strokeEllipse(c.x, c.y, ring + 6, (ring + 6) / 2);
        low.lineStyle(2, PALETTE.vael, 0.95).strokeEllipse(c.x, c.y, ring, ring / 2);
        const h = 34;
        const dm = [
          { x: c.x, y: c.y - h - 8 },
          { x: c.x + 6, y: c.y - h },
          { x: c.x, y: c.y - h + 8 },
          { x: c.x - 6, y: c.y - h },
        ];
        top.lineStyle(2, PALETTE.vael, 0.95).lineBetween(c.x, c.y, c.x, c.y - h + 8);
        top.lineStyle(2, PALETTE.vael, 1);
        this.strokePoly(top, dm);
        continue;
      }
      if (m.kind === 'light') {
        this.drawLight(m.pos, k);
        continue;
      }
      const color =
        m.state === 'done' ? PALETTE.heal : m.kind === 'extraction' ? PALETTE.heal : PALETTE.amber;
      const alpha = m.state === 'idle' ? 0.35 : 1;
      if (m.kind === 'extraction') {
        const set = new Set(m.area.map((a) => key(a.x, a.y)));
        for (const a of m.area) {
          const d = tileDiamond(a.x, a.y, this.tileTopZ(a), this.rotation, this.dims);
          this.fillPoly(low, d, color, (m.state === 'active' ? 0.12 + 0.12 * k : 0.07) * alpha);
        }
        this.regionOutline(low, set, color, m.state !== 'active');
        continue;
      }
      const z = this.tileTopZ(m.pos);
      const c = this.toWorld(m.pos.x + 0.5, m.pos.y + 0.5, z);
      const ring = 36 + (m.state === 'active' ? k * 10 : 0);
      low.lineStyle(3, color, 0.25 * alpha).strokeEllipse(c.x, c.y, ring + 6, (ring + 6) / 2);
      low.lineStyle(2, color, alpha).strokeEllipse(c.x, c.y, ring, ring / 2);
      // A pylon beam topped with a diamond: reads as "terminal" from any rotation.
      const h = 40 + (m.state === 'active' ? k * 4 : 0);
      top.lineStyle(3, color, 0.9 * alpha).lineBetween(c.x, c.y, c.x, c.y - h);
      const dm = [
        { x: c.x, y: c.y - h - 9 },
        { x: c.x + 7, y: c.y - h },
        { x: c.x, y: c.y - h + 9 },
        { x: c.x - 7, y: c.y - h },
      ];
      this.fillPoly(top, dm, color, alpha);
      top.lineStyle(2, 0x05080d, alpha);
      this.strokePoly(top, dm);
    }
  }

  /** The hard light's pylon: a teal ring, a square head (a shape of its own, not a colour alone) and its name. */
  private drawLight(pos: Pos, k: number): void {
    const c = this.toWorld(pos.x + 0.5, pos.y + 0.5, this.tileTopZ(pos));
    const ring = 36 + k * 10;
    this.poiLow.lineStyle(3, TEAL, 1).strokeEllipse(c.x, c.y, ring, ring / 2);
    const h = 40 + k * 4;
    const top = this.poiTop;
    top.lineStyle(3, TEAL, 0.95).lineBetween(c.x, c.y, c.x, c.y - h);
    top.fillStyle(TEAL, 1).fillRect(c.x - 6, c.y - h - 6, 12, 12);
    top.lineStyle(2, 0x05080d, 1).strokeRect(c.x - 6, c.y - h - 6, 12, 12);
    if (!this.lightLabel) {
      this.lightLabel = this.scene.add
        .text(0, 0, t('call.poi.hard_light'), {
          fontFamily: FONT_MONO,
          fontSize: '11px',
          color: '#bdf4ee',
          backgroundColor: '#07181b',
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5, 1)
        .setDepth(DEPTH_OVERLAY + 1)
        .setResolution(DPR);
      this.world.add(this.lightLabel);
      this.world.sort('depth'); // over walls and fences
    }
    // The same size on the screen at every zoom.
    this.lightLabel
      .setScale(1 / this.world.scaleX)
      .setPosition(c.x, c.y - h - 8)
      .setVisible(true);
  }

  // ---------------------------------------------------------------- backdrop

  /** (Re)build the static sky layer (DOM canvas behind the transparent game canvas) for a viewport. */
  setBackdrop(w: number, h: number): void {
    if (w === this.backdropSize.w && h === this.backdropSize.h) return;
    this.backdropSize = { w, h };
    const dpr = backdropDpr();
    setBackdropCanvas(this.room ? this.room.dark(w, h, dpr) : renderSkyVignette(w, h, dpr));
  }

  // ---------------------------------------------------------------- board

  get scale(): number {
    return this.world.scaleX;
  }

  heightAt(x: number, y: number): number {
    const tile = this.grid?.tiles[y]?.[x];
    if (!tile) return 0;
    // Walk-in building walls are cut low, so a tap just behind one must land on the floor, not the wall.
    if (tile !== 'open' && buildingIndexAt(this.buildings, x, y) >= 0)
      return Math.min(tileHeight(tile), 0.3);
    return tileHeight(tile);
  }

  /** Create sprites and draw the board for a battle state. */
  build(state: BattleState, visible: boolean[][]): void {
    this.grid = state.grid;
    this.state = state;
    this.dims = { w: state.grid.width, h: state.grid.height };
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
    for (const u of state.units) {
      const s = new UnitSprite(this.scene, u);
      s.animate = !this.reduceMotion;
      this.world.add(s);
      this.world.add(s.overlay);
      this.sprites.set(u.id, s);
    }
    this.setVisibility(state, visible);
    this.syncUnits(state, visible);
    this.resetView();
  }

  setVisibility(state: BattleState, visible: boolean[][]): void {
    const rebuild = this.grid !== state.grid || !this.groundSet;
    this.grid = state.grid;
    this.state = state;
    this.visible = visible;
    this.explored = getExploredTiles(state);
    if (rebuild) this.redrawBoard();
    else this.redrawFog();
  }

  /** (Re)draw ground, cover blocks and fog for the current rotation. */
  redrawBoard(): void {
    const grid = this.grid;
    if (!grid) return;
    const rot = this.rotation;
    const dims = this.dims;
    const tiles = grid.tiles as TileType[][];
    this.groundOff?.();
    this.groundSet?.dispose();
    for (const g of this.groundImgs.values()) {
      g.img.destroy();
      this.scene.textures.remove(g.key);
    }
    this.groundImgs.clear();
    this.groundHold?.destroy();
    {
      const P = (x: number, y: number) => gridToScreen(x, y, 0, rot, dims);
      const c = [P(0, 0), P(dims.w, 0), P(dims.w, dims.h), P(0, dims.h)];
      const hold = this.scene.add.graphics().setDepth(DEPTH_GROUND - 1);
      hold.fillStyle(0x14130f, 1);
      hold.fillPoints(
        [c[0], c[1], c[2], c[3]].map((p) => new Phaser.Math.Vector2(p?.x, (p?.y ?? 0) + 26)),
        true,
      );
      hold.fillStyle(0x2d2b28, 1);
      hold.fillPoints(
        c.map((p) => new Phaser.Math.Vector2(p.x, p.y)),
        true,
      );
      this.world.add(hold);
      this.world.sendToBack(hold);
      this.groundHold = hold;
    }
    for (const i of this.roomImgs) i.destroy();
    this.roomImgs = (this.room?.walls(this.scene, rot, dims) ?? []).map((w) => {
      const img = this.scene.add
        .image(w.x, w.y, w.key)
        .setOrigin(0, 0)
        .setDepth(DEPTH_GROUND - 2);
      this.world.add(img);
      return img;
    });
    const set = groundChunks(tiles, rot, dims, tileHeight);
    this.groundSet = set;
    this.groundOff = set.onReady(() => this.redrawFog(true));
    set.want(this.view);
    this.fogSig = '';
    this.exploredSig = '';

    for (const b of this.blocks) b.img.destroy();
    this.blocks = [];
    for (const r of this.roofs) r.img.destroy();
    this.roofs = [];
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const type = (tiles[y] as TileType[])[x] as TileType;
        if (type === 'half' || type === 'full' || type === 'destructible')
          this.addBlock(x, y, type);
      }
    }
    this.addRoofs();
    this.redrawFog();
  }

  private addBlock(x: number, y: number, type: TileType): void {
    const variant = (x * 7 + y * 13 + (x ^ y)) % 3;
    const provider = getArt();
    // Walk-in building pieces (low walls, windows, interior crates) carry an art tag.
    const tag = provider.blockTag?.(type, x, y) ?? '';
    // 3D sprites depend on the camera rotation and on the tile (its long axis); 2D art on neither.
    const tkey =
      provider.blockKey?.(type, x, y, this.rotation) ??
      (provider.mode === '3d'
        ? `blk3_${type}_${variantFor(x, y)}_${alongOf(x, y) ? 1 : 0}_${tag}_${this.rotation}`
        : `blk_${type}_${variant}`);
    if (!this.scene.textures.exists(tkey)) {
      const art = provider.block(
        type,
        provider.mode === '2d' ? variant : variantFor(x, y),
        x,
        y,
        this.rotation,
        tileHeight(type),
      );
      this.putTexture(tkey, art.canvas);
      IsoRenderer.blockMeta.set(tkey, {
        ox: art.ox,
        oy: art.oy,
        w: art.canvas.width,
        h: art.canvas.height,
        s: art.scale,
      });
    }
    const m = IsoRenderer.blockMeta.get(tkey) as {
      ox: number;
      oy: number;
      w: number;
      h: number;
      s: number;
    };
    const p = gridToScreen(x + 0.5, y + 0.5, 0, this.rotation, this.dims);
    const img = this.scene.add
      .image(p.x, p.y, tkey)
      .setOrigin((m.ox * m.s) / m.w, (m.oy * m.s) / m.h)
      .setScale(1 / m.s)
      .setDepth(depthOf(x + 0.5, y + 0.5, this.rotation, this.dims));
    this.world.add(img);
    this.blocks.push({ img, x, y });
  }

  /** A canvas as a texture; pixel art is drawn NEAREST-filtered (native size at an integer zoom). */
  private putTexture(key: string, canvas: HTMLCanvasElement): void {
    const tex = putCanvas(this.scene, key, canvas);
    if (getArt().mode === 'pixel') tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  }

  /** One roof sprite per building tile, above the units; faded by `updateRoofs`. Not in the 2D art. */
  private addRoofs(): void {
    const provider = getArt();
    if (!provider.roof) return;
    while (this.roofAlpha.length < this.buildings.length) this.roofAlpha.push(1);
    this.buildings.forEach((bd, b) => {
      for (let y = bd.y; y < bd.y + bd.h; y++) {
        for (let x = bd.x; x < bd.x + bd.w; x++) {
          const art = provider.roof?.(x, y, this.rotation);
          if (!art) continue;
          // The provider hands out one canvas per distinct piece, so the canvas names its texture.
          let tkey = this.roofTex.get(art.canvas);
          if (!tkey) {
            tkey = `roof3_${this.roofTex.size}_${this.rotation}_${art.canvas.width}`;
            this.putTexture(tkey, art.canvas);
            this.roofTex.set(art.canvas, tkey);
          }
          const s = art.scale;
          const p = gridToScreen(x + 0.5, y + 0.5, 0, this.rotation, this.dims);
          const img = this.scene.add
            .image(p.x, p.y, tkey)
            .setOrigin((art.ox * s) / art.canvas.width, (art.oy * s) / art.canvas.height)
            .setScale(1 / s)
            // Above every unit standing inside or behind, below anything nearer the camera.
            .setDepth(depthOf(x + 0.5, y + 0.5, this.rotation, this.dims) + 0.45)
            .setAlpha(this.roofAlpha[b] ?? 1);
          this.world.add(img);
          this.roofs.push({ img, x, y, b });
        }
      }
    });
  }

  /** Tiles other than the squad that cut a roof away: the hovered and selected tile (explored ones only). */
  setRoofFocus(tiles: (Pos | null)[]): void {
    this.roofFocus = tiles;
  }

  /** Fade each roof toward faint while a squad unit (or a seen enemy) is inside, or the cursor/selection is. */
  private updateRoofs(timeMs: number): void {
    if (this.roofs.length === 0) return;
    const dt = this.roofClock ? Math.min(120, timeMs - this.roofClock) : 1000;
    this.roofClock = timeMs;
    const at: (Pos | null)[] = this.roofFocus.filter((p) => !p || this.isExp(p.x, p.y));
    for (const s of this.sprites.values())
      if (s.visible && !s.silhouette) at.push({ x: Math.floor(s.gx), y: Math.floor(s.gy) });
    const cut = roofsCutAway(this.buildings, at);
    cut.forEach((c, b) => {
      const cur = this.roofAlpha[b] ?? 1;
      const next = stepRoofAlpha(cur, roofAlphaTarget(c), dt, this.reduceMotion);
      if (next === cur) return;
      this.roofAlpha[b] = next;
      for (const r of this.roofs) if (r.b === b) r.img.setAlpha(next);
    });
  }

  /** Shared across renderers: block textures outlive a scene restart, so their anchors must too. */
  private static readonly blockMeta = new Map<
    string,
    { ox: number; oy: number; w: number; h: number; s: number }
  >();

  private isExp(x: number, y: number): boolean {
    return this.explored[y]?.[x] ?? true;
  }

  /** Black over every tile the squad has not explored (high ground drawn as a black prism, so no relief leaks). */
  private redrawUnexplored(): void {
    if (!this.grid) return;
    const sig = `${this.rotation}|${this.explored.map((r) => r.map((v) => (v ? 1 : 0)).join('')).join('/')}`;
    if (sig === this.exploredSig && this.fogGfx) return;
    this.exploredSig = sig;
    if (!this.fogGfx) {
      this.fogGfx = this.scene.add.graphics().setDepth(DEPTH_FOG);
      this.world.add(this.fogGfx);
      this.world.sendToBack(this.fogGfx);
    }
    const g = this.fogGfx;
    g.clear();
    g.fillStyle(FOG_BLACK, 1);
    const rot = this.rotation;
    const dims = this.dims;
    for (let y = 0; y < dims.h; y++) {
      for (let x = 0; x < dims.w; x++) {
        if (this.isExp(x, y)) continue;
        const raised = this.grid.tiles[y]?.[x] === 'high' ? tileHeight('high') : 0;
        g.fillPoints(
          tileDiamond(x, y, raised, rot, dims).map((q) => new Phaser.Math.Vector2(q.x, q.y)),
          true,
        );
        if (raised > 0) {
          // Side walls of the prism: the strip between the base and the top diamond.
          const base = tileDiamond(x, y, 0, rot, dims);
          const top = tileDiamond(x, y, raised, rot, dims);
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            g.fillPoints(
              [base[i], base[j], top[j], top[i]].map(
                (q) => new Phaser.Math.Vector2((q as Vec2).x, (q as Vec2).y),
              ),
              true,
            );
          }
        }
      }
    }
  }

  private redrawFog(chunkLanded = false): void {
    if (!this.grid) return;
    this.redrawUnexplored();
    for (const b of this.blocks) {
      const vis = this.visible[b.y]?.[b.x] ?? true;
      if (vis) b.img.clearTint();
      else b.img.setTint(0x7a82a8);
    }
    this.cull();
    // Fog is baked into each ground chunk's texture (no extra full-board quad per frame); a chunk is
    // recomposed only when the visibility of its own tiles (or the rotation) changed, or it just landed.
    const set = this.groundSet;
    if (!set) return;
    const sig = `${this.rotation}|${this.visible.map((r) => r.map((v) => (v ? 1 : 0)).join('')).join('/')}`;
    if (sig === this.fogSig && !chunkLanded) return;
    this.fogSig = sig;
    const anyHidden = this.visible.some((row) => row.some((v) => !v));
    for (const c of set.chunks) {
      const art = c.art;
      if (!art) continue;
      let bits = '';
      if (anyHidden)
        for (let y = c.y0; y < c.y1; y++)
          for (let x = c.x0; x < c.x1; x++) bits += (this.visible[y]?.[x] ?? true) ? '1' : '0';
      const csig = `${this.rotation}|${bits}`;
      const have = this.groundImgs.get(c.id);
      if (have && have.sig === csig) continue;
      let canvas = art.canvas;
      const provider = getArt();
      if (bits.includes('0') && provider.fogChunk)
        canvas = provider.fogChunk(this.grid.tiles, this.rotation, this.dims, c, this.visible);
      else if (bits.includes('0')) {
        canvas = makeCanvas(art.canvas.width, art.canvas.height);
        const ctx = ctx2d(canvas);
        ctx.drawImage(art.canvas, 0, 0);
        ctx.scale(art.scale, art.scale);
        ctx.translate(-art.x, -art.y);
        drawFogRange(ctx, this.visible, this.rotation, this.dims, c, (x, y) =>
          this.heightAt(x, y) > 0 && this.grid?.tiles[y]?.[x] === 'high' ? this.heightAt(x, y) : 0,
        );
      }
      const gkey = `ground_${++this.seq}`;
      this.putTexture(gkey, canvas);
      // Far chunks draw first so a near chunk's raised clutter is never covered by a far one's ground.
      const order = chunkCentre(this.rotation, this.dims, c).y * 1e-4;
      if (have) {
        have.img
          .setTexture(gkey)
          .setScale(1 / art.scale)
          .setPosition(art.x, art.y);
        this.scene.textures.remove(have.key);
        have.key = gkey;
        have.sig = csig;
      } else {
        const img = this.scene.add
          .image(art.x, art.y, gkey)
          .setOrigin(0, 0)
          .setScale(1 / art.scale)
          .setDepth(DEPTH_GROUND + order);
        this.world.add(img);
        this.world.sendToBack(img);
        this.groundImgs.set(c.id, { img, key: gkey, sig: csig });
      }
    }
  }

  // ---------------------------------------------------------------- units

  /** Move sprites to their engine positions, refresh stats, and apply fog to enemies. */
  /** Sprites for units that joined mid-battle (Kel-Vas's Motes), so the next sync finds them. */
  addMissingSprites(state: BattleState): void {
    for (const u of state.units) {
      if (this.sprites.has(u.id)) continue;
      const s = new UnitSprite(this.scene, u);
      s.animate = !this.reduceMotion;
      this.world.add(s);
      this.world.add(s.overlay);
      this.sprites.set(u.id, s);
    }
  }

  syncUnits(state: BattleState, visible: boolean[][]): void {
    this.addMissingSprites(state);
    const buffs = turnBuffs(state);
    this.unitMarks?.forEach((mark, id) => buffs.set(id, [mark, ...(buffs.get(id) ?? [])]));
    const exposed = coreExposed(state);
    const known = new Set(knownLandmarks(state).map((l) => l.unitId));
    for (const u of state.units) {
      const s = this.sprites.get(u.id);
      if (!s) continue;
      s.gx = u.pos.x + 0.5;
      s.gy = u.pos.y + 0.5;
      s.gz = standHeight(state.grid.tiles[u.pos.y]?.[u.pos.x] ?? 'open');
      s.syncFrom(u, buffs.get(u.id) ?? [], exposed);
      // a cloaked boss is hidden beyond the cloak's sight range, and shimmers faintly teal inside it
      const hidden = isConcealed(state, u);
      const seen = (visible[u.pos.y]?.[u.pos.x] ?? false) && !hidden;
      // the Plough's fallen parts lie where they fell; its core is known even out of sight, and shows as a shape
      const landmark = !seen && known.has(u.id);
      s.setSilhouette(landmark);
      s.setVisible((isOnBoard(u) || s.wrecked) && (u.team === 'player' || seen || landmark));
      s.setAlpha(1);
      s.setCloaked(u.cloaked === true && !hidden);
    }
    this.placeAll();
  }

  private covered: readonly { x: number; y: number; w: number; h: number }[] = [];

  /**
   * Screen rectangles of controls over the board: a strip mostly under one is put away, and the strips of the
   * units in hand (selected, hovered, targeted) are moved clear of them.
   */
  setCovered(rects: readonly { x: number; y: number; w: number; h: number }[]): void {
    this.covered = rects;
  }

  private emphasis = new Set<string>();

  /** Units whose overlay is always shown in full (selected, hovered, targeted). */
  setEmphasis(ids: (string | null)[]): void {
    this.emphasis = new Set(ids.filter((i): i is string => !!i));
  }

  /**
   * Keep the health strips readable when units are close, and off their neighbours' faces. Emphasised units
   * (selected, hovered, targeted) are placed first at full size with their class letter; every other unit, front-most
   * first, tries the normal strip over its head, then a shrunken one, then a little higher, then under its feet
   * (`pickPlace`). Overlays live inside their unit's container, so they share its depth and its visibility.
   */
  private declutter(): void {
    const live: UnitSprite[] = [];
    for (const s of this.sprites.values())
      if (s.visible && !s.silhouette && s.status === 'active') live.push(s);
    live.sort(
      (a, b) =>
        Number(this.emphasis.has(b.unitId)) - Number(this.emphasis.has(a.unitId)) ||
        b.depth - a.depth,
    );
    // Keep strips readable when zoomed out: grow them as the board shrinks on screen.
    const base = Math.min(1.7, Math.max(1, 1 / this.scale));
    const placed: Box[] = [];
    const faces = new Map<UnitSprite, Box>();
    for (const s of live) {
      const face = s.faceBox?.();
      if (face) faces.set(s, face);
    }
    for (const s of live) {
      const label = this.emphasis.has(s.unitId);
      const under = s.underDy;
      // [size, lift, step aside]
      const tries: readonly (readonly [number, number, number])[] = [
        ...(label ? [] : [[1, 0, 0] as const]),
        ...[0, 7, 14].map((dy) => [label ? 1 : 0.7, dy, 0] as const),
        ...[-STRIP_ASIDE, STRIP_ASIDE].map((dx) => [label ? 1 : 0.7, 0, dx] as const),
        [label ? 1 : 0.7, under, 0],
      ];
      const others = [...faces].filter(([o]) => o !== s).map(([, face]) => face);
      const boxes = tries.map(([f, dy, dx]) => s.overlayRect(label, base * f, dy, dx));
      const choice = tries[pickPlace(boxes, placed, others)]!;
      const box = s.overlayRect(label, base * choice[0], choice[1], choice[2]);
      placed.push(box);
      s.setOverlayLayout(label, base * choice[0], choice[1], choice[2]);
      const screen = this.toScreenBox(box);
      if (label) {
        const by = clearShift(screen, this.covered, this.area);
        s.setOverlayShift(by.x / this.scale, by.y / this.scale);
        s.setOverlayCovered(false);
      } else {
        s.setOverlayShift(0, 0);
        s.setOverlayCovered(coveredShare(screen, this.covered) >= STRIP_HIDE_SHARE);
      }
    }
  }

  private toScreenBox(q: Box): Box {
    const k = this.scale;
    return {
      l: this.world.x + q.l * k,
      r: this.world.x + q.r * k,
      t: this.world.y + q.t * k,
      b: this.world.y + q.b * k,
    };
  }

  /**
   * Hold the Plough together: every leg turns to the core, a leg further out than its thigh reaches is linked to the
   * hull, and the hull goes see-through while a soldier stands behind it.
   */
  private rigPlough(): void {
    this.links?.clear();
    let core: UnitSprite | undefined;
    for (const s of this.sprites.values()) if (s.defId === PLOUGH_CORE) core = s;
    if (!core) return;
    let hidden = false;
    for (const s of this.sprites.values()) {
      if (s.defId === PLOUGH_LEG) {
        s.faceToward(core.gx, core.gy);
        const tiles = Math.max(Math.abs(s.gx - core.gx), Math.abs(s.gy - core.gy));
        if (tiles > 1.5 && s.visible && core.visible && !s.wrecked && !core.wrecked) {
          const k = 0.7 / tiles;
          const hip = { x: s.x + (core.x - s.x) * k, y: s.y + (core.y - s.y) * k - 84 };
          this.links ??= this.newLinks();
          for (const [col, r] of [
            [0x0b0d16, 5],
            [0x6a6189, 4],
            [0xcdcadf, 2],
          ] as const) {
            this.links.fillStyle(col, 1);
            for (const p of ploughLinks(hip, { x: core.x, y: core.y - 88 }, tiles))
              this.links.fillRect(p.x - r, p.y - r, r * 2, r * 2);
          }
          this.links.setDepth(core.depth - 0.01);
        }
      } else if (s.team === 'player' && s.visible && s.status !== 'dead')
        hidden ||= hullHides(core, s);
    }
    core.setVeil(hidden && !core.wrecked ? 0.4 : 1);
  }

  private links: Phaser.GameObjects.Graphics | null = null;
  private newLinks(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    this.world.add(g);
    return g;
  }

  placeAll(): void {
    this.rigPlough();
    for (const s of this.sprites.values()) s.place(this.rotation, this.dims);
  }

  /** Sprite of the living unit standing on a tile, if any. */
  spriteAt(p: Pos): UnitSprite | undefined {
    for (const s of this.sprites.values()) {
      if (
        s.status !== 'dead' &&
        s.status !== 'evacuated' &&
        Math.floor(s.gx) === p.x &&
        Math.floor(s.gy) === p.y
      )
        return s;
    }
    return undefined;
  }

  tileTopZ(p: Pos): number {
    return standHeight(this.grid?.tiles[p.y]?.[p.x] ?? 'open');
  }

  /** World-container point for a grid position (continuous) at a height. */
  toWorld(gx: number, gy: number, z: number): Vec2 {
    return gridToScreen(gx, gy, z, this.rotation, this.dims);
  }

  /** Screen (canvas) point of a unit's chest, for HUD anchoring. */
  toCanvas(gx: number, gy: number, z: number): Vec2 {
    const p = this.toWorld(gx, gy, z);
    return { x: this.world.x + p.x * this.scale, y: this.world.y + p.y * this.scale };
  }

  // ---------------------------------------------------------------- camera

  setArea(x: number, y: number, w: number, h: number): void {
    this.area = { x, y, w, h };
    this.applyView();
  }

  private bounds(): Bounds {
    return boardBounds(this.rotation, this.dims, 1, 66);
  }

  resetView(): void {
    const b = this.bounds();
    this.view = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    this.applyView();
  }

  setRotation(rot: Rotation, state: BattleState, visible: boolean[][]): void {
    // Keep looking at the same ground tile across the turn.
    const focus = screenToGrid(this.view.x, this.view.y, 0, this.rotation, this.dims);
    this.rotation = rot;
    this.visible = visible;
    this.grid = state.grid;
    this.state = state;
    this.explored = getExploredTiles(state);
    this.view = gridToScreen(focus.x, focus.y, 0, rot, this.dims);
    this.redrawBoard();
    this.placeAll();
    this.applyView();
  }

  /** World point of the middle of a tile (or a continuous grid point). */
  worldOfTile(gx: number, gy: number): Vec2 {
    return this.toWorld(gx, gy, 0);
  }

  /** The grid point under the middle of the board area. */
  focusTile(): Vec2 {
    return screenToGrid(this.view.x, this.view.y, 0, this.rotation, this.dims);
  }

  /** World-pixel corners of the visible board area, as grid points (for the minimap). */
  viewCornersGrid(): Vec2[] {
    const s = this.scale;
    const pts: Vec2[] = [];
    for (const [cx, cy] of [
      [this.area.x, this.area.y],
      [this.area.x + this.area.w, this.area.y],
      [this.area.x + this.area.w, this.area.y + this.area.h],
      [this.area.x, this.area.y + this.area.h],
    ] as const) {
      pts.push(
        screenToGrid((cx - this.world.x) / s, (cy - this.world.y) / s, 0, this.rotation, this.dims),
      );
    }
    return pts;
  }

  setZoom(level: ZoomLevel, focus?: Vec2): void {
    this.zoomLevel = level;
    if (focus) this.view = { ...focus };
    else if (level === 1 && this.wholeBoard) this.resetView();
    this.applyView();
  }

  panBy(dxScreen: number, dyScreen: number): void {
    this.view = { x: this.view.x - dxScreen / this.scale, y: this.view.y - dyScreen / this.scale };
    this.applyView();
  }

  panTo(world: Vec2): void {
    this.view = { ...world };
    this.applyView();
  }

  /** True when a world point is inside the board area on screen, `margin` px from its edges. */
  isInView(p: Vec2, margin = 0): boolean {
    const x = this.world.x + p.x * this.world.scaleX;
    const y = this.world.y + p.y * this.world.scaleY;
    return (
      x >= this.area.x + margin &&
      x <= this.area.x + this.area.w - margin &&
      y >= this.area.y + margin &&
      y <= this.area.y + this.area.h - margin
    );
  }

  getView(): Vec2 {
    return { ...this.view };
  }

  applyView(): void {
    const b = this.bounds();
    const s = zoomScale(this.zoomLevel, DPR);
    this.wholeBoard = (b.maxX - b.minX) * s <= this.area.w && (b.maxY - b.minY) * s <= this.area.h;
    // Keep the board on screen: the view centre may not leave the board bounds.
    this.view.x = Phaser.Math.Clamp(this.view.x, b.minX, b.maxX);
    this.view.y = Phaser.Math.Clamp(this.view.y, b.minY, b.maxY);
    if (this.wholeBoard) {
      this.view = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    }
    this.groundSet?.want(this.view);
    this.world.setScale(s);
    // Whole canvas pixels, so every sprite lands on the pixel grid.
    const snap = (v: number): number => Math.round(v * DPR) / DPR;
    this.world.setPosition(
      snap(this.area.x + this.area.w / 2 - this.view.x * s),
      snap(this.area.y + this.area.h / 2 - this.view.y * s),
    );
    this.cull();
  }

  /** Hide blocks and unit sprites that are off screen (large boards). */
  cull(): void {
    const s = this.world.scaleX;
    const m = 90;
    const x0 = (this.area.x - m - this.world.x) / s;
    const x1 = (this.area.x + this.area.w + m - this.world.x) / s;
    const y0 = (this.area.y - m - this.world.y) / s;
    const y1 = (this.area.y + this.area.h + m * 1.6 - this.world.y) / s;
    for (const b of this.blocks) {
      const w = b.img;
      const on = this.isExp(b.x, b.y) && w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1 + 60;
      if (w.visible !== on) w.setVisible(on);
    }
    for (const r of this.roofs) {
      const w = r.img;
      const on = this.isExp(r.x, r.y) && w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1 + 60;
      if (w.visible !== on) w.setVisible(on);
    }
  }

  /** Canvas point to tile, honouring raised tiles. Null if off the board. */
  tileAtCanvas(px: number, py: number): Pos | null {
    const wx = (px - this.world.x) / this.scale;
    const wy = (py - this.world.y) / this.scale;
    const p = pickTile(wx, wy, this.rotation, this.dims, (x, y) => this.heightAt(x, y));
    return p;
  }

  /** The unit sprite whose body is under the canvas point (nearest first), among visible sprites. */
  unitAtCanvas(px: number, py: number): UnitSprite | null {
    const wx = (px - this.world.x) / this.scale;
    const wy = (py - this.world.y) / this.scale;
    let best: UnitSprite | null = null;
    let bestD = Infinity;
    for (const s of this.sprites.values()) {
      if (!s.visible || s.silhouette || s.status === 'dead' || s.status === 'evacuated') continue;
      const dx = wx - s.x;
      const dy = wy - s.y;
      const box = s.hitBox;
      if (Math.abs(dx) > box.half || dy < -box.top || dy > -box.bottom) continue;
      const mid = dy + (s.machine ? (box.top + box.bottom) / 2 : s.headTop * 0.45);
      const d = dx * dx + mid * mid;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- overlays

  drawOverlay(m: OverlayModel): void {
    const g = this.overlay;
    const low = this.overlayLow;
    g.clear();
    low.clear();
    const rot = this.rotation;
    const dims = this.dims;
    const diamondAt = (p: Pos, inset = 0) => {
      const z = this.tileTopZ(p);
      const d = tileDiamond(p.x, p.y, z, rot, dims);
      if (inset === 0) return d;
      const c = lerp(
        lerp(d[0] as Vec2, d[2] as Vec2, 0.5),
        lerp(d[1] as Vec2, d[3] as Vec2, 0.5),
        0.5,
      );
      return d.map((q) => lerp(q, c, inset));
    };

    // Movement range: filled tiles, then a glowing outline around the whole region (XCOM style).
    const move = new Set<string>();
    const dash = new Set<string>();
    for (const r of m.reachable) (r.apCost === 1 ? move : dash).add(key(r.x, r.y));
    const either = new Set([...move, ...dash]);
    for (const r of m.reachable) {
      const d = diamondAt(r, 0.04);
      if (r.apCost === 1) this.fillPoly(low, d, PALETTE.squad, 0.2);
      else {
        this.fillPoly(low, d, PALETTE.dash, 0.11);
        // Fine hatch so dash tiles differ from move tiles by more than colour.
        low.lineStyle(1, PALETTE.dash, 0.3);
        for (const f of [0.34, 0.67]) {
          const a = lerp(d[0] as Vec2, d[3] as Vec2, f);
          const b = lerp(d[1] as Vec2, d[2] as Vec2, f);
          low.lineBetween(a.x, a.y, b.x, b.y);
        }
      }
    }
    if (dash.size > 0) this.regionOutline(low, either, PALETTE.dash, false);
    if (move.size > 0) this.regionOutline(low, move, PALETTE.squad, false);

    if (m.abilityTiles && m.abilityTiles.length > 0) {
      const set = new Set(m.abilityTiles.map((p) => key(p.x, p.y)));
      for (const p of m.abilityTiles) this.fillPoly(low, diamondAt(p, 0.06), PALETTE.amber, 0.16);
      this.regionOutline(low, set, PALETTE.amber, false);
    }
    if (m.abilityPicked) {
      const d = diamondAt(m.abilityPicked, 0.02);
      this.fillPoly(g, d, PALETTE.amber, 0.3);
      g.lineStyle(3, PALETTE.amber, 1);
      this.strokePoly(g, d);
      this.marker(g, d);
    }
    if (m.path && m.path.length > 0) this.drawPath(g, m.path);
    if (m.dest) {
      const d = diamondAt(m.dest, 0.02);
      this.fillPoly(g, d, 0xffffff, 0.16);
      g.lineStyle(3, 0xffffff, 1);
      this.strokePoly(g, d);
      this.marker(g, d);
    }
    if (m.hover) {
      g.lineStyle(2, 0xffffff, 0.8);
      this.strokePoly(g, diamondAt(m.hover, 0.02));
    }
    if (m.selected) {
      const d = diamondAt(m.selected, 0.0);
      g.lineStyle(5, PALETTE.amber, 0.22);
      this.strokePoly(g, d);
      g.lineStyle(2, PALETTE.amber, 1);
      this.strokePoly(g, d);
      this.corners(g, d, PALETTE.amber);
    }
    for (const t of m.targets) this.drawTarget(g, t);
    for (const p of m.coverTiles) this.drawCover(g, p);
  }

  /** Edges of a tile set that border tiles outside the set, stroked with a soft glow. */
  private isCoverTile(x: number, y: number): boolean {
    const t = this.grid?.tiles[y]?.[x];
    return t === 'half' || t === 'full' || t === 'destructible';
  }

  private regionOutline(
    g: Phaser.GameObjects.Graphics,
    set: Set<string>,
    color: number,
    dashed: boolean,
  ): void {
    const segs: [Vec2, Vec2][] = [];
    for (const k of set) {
      const [xs, ys] = k.split(',');
      const x = Number(xs);
      const y = Number(ys);
      const z = this.tileTopZ({ x, y });
      const P = (gx: number, gy: number) => this.toWorld(gx, gy, z);
      // Range boundary only: an edge against a cover block is not a boundary (no outline round every crate).
      const edge = (nx: number, ny: number) =>
        !set.has(key(nx, ny)) && !this.isCoverTile(nx, ny) && this.isExp(nx, ny);
      if (edge(x, y - 1)) segs.push([P(x, y), P(x + 1, y)]);
      if (edge(x + 1, y)) segs.push([P(x + 1, y), P(x + 1, y + 1)]);
      if (edge(x, y + 1)) segs.push([P(x, y + 1), P(x + 1, y + 1)]);
      if (edge(x - 1, y)) segs.push([P(x, y), P(x, y + 1)]);
    }
    const stroke = (w: number, a: number, c: number) => {
      g.lineStyle(w, c, a);
      for (const [p, q] of segs) {
        if (dashed) this.dashedLine(g, p, q, 7, 4);
        else g.lineBetween(p.x, p.y, q.x, q.y);
      }
    };
    stroke(6, 0.12, color);
    stroke(2.8, 0.34, color);
    stroke(1.2, 1, color === PALETTE.squad ? PALETTE.squadLight : 0xfff0a8);
  }

  private drawPath(g: Phaser.GameObjects.Graphics, path: Pos[]): void {
    const pts = path.map((p) => this.toWorld(p.x + 0.5, p.y + 0.5, this.tileTopZ(p)));
    g.lineStyle(9, PALETTE.squad, 0.2);
    g.beginPath();
    pts.forEach((q, i) => (i === 0 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y)));
    g.strokePath();
    g.lineStyle(3.2, 0xffffff, 0.95);
    g.beginPath();
    pts.forEach((q, i) => (i === 0 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y)));
    g.strokePath();
    // Direction chevrons at the middle of every step.
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1] as Vec2;
      const b = pts[i] as Vec2;
      const m = lerp(a, b, 0.5);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      g.fillStyle(0xffffff, 1).fillTriangle(
        m.x + c * 4.5,
        m.y + s * 4.5,
        m.x - c * 3 - s * 3.6,
        m.y - s * 3 + c * 3.6,
        m.x - c * 3 + s * 3.6,
        m.y - s * 3 - c * 3.6,
      );
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const q = pts[i] as Vec2;
      g.fillStyle(0x0a1a28, 1).fillCircle(q.x, q.y, 3);
      g.lineStyle(1.5, 0xffffff, 1).strokeCircle(q.x, q.y, 3);
    }
    const e = pts[pts.length - 1] as Vec2;
    g.fillStyle(0xffffff, 1).fillCircle(e.x, e.y, 4);
    g.lineStyle(2, PALETTE.squad, 1).strokeCircle(e.x, e.y, 7.5);
  }

  /** Destination marker: tick marks pushed out from each corner of the tile diamond. */
  private marker(g: Phaser.GameObjects.Graphics, d: Vec2[]): void {
    const c = lerp(
      lerp(d[0] as Vec2, d[2] as Vec2, 0.5),
      lerp(d[1] as Vec2, d[3] as Vec2, 0.5),
      0.5,
    );
    g.lineStyle(3, 0xffffff, 1);
    for (const p of d) {
      const vx = p.x - c.x;
      const vy = p.y - c.y;
      const len = Math.hypot(vx, vy);
      g.lineBetween(p.x, p.y, p.x + (vx / len) * 6, p.y + (vy / len) * 6);
    }
  }

  private drawTarget(g: Phaser.GameObjects.Graphics, t: OverlayTarget): void {
    const z = this.tileTopZ(t.pos);
    const c = this.toWorld(t.pos.x + 0.5, t.pos.y + 0.5, z);
    const sprite = this.spriteAt(t.pos);
    // the Plough: the brackets hold a leg's shin or the hull, not the whole machine
    const box = sprite?.machine ? sprite.hitBox : null;
    const top = box ? box.top : sprite ? sprite.headTop + 5 : 50;
    const color = t.kind === 'attack' ? PALETTE.vael : PALETTE.heal;
    const w = t.picked ? 3 : 2;
    // Ground ring.
    g.lineStyle(w + 3, color, 0.18).strokeEllipse(c.x, c.y, 46, 23);
    g.lineStyle(w, color, 1).strokeEllipse(c.x, c.y, 46, 23);
    // Bracket box around the whole body.
    const hw = box ? Math.max(21, box.half) : 21;
    const y0 = c.y - top;
    const y1 = c.y - Math.max(-4, box?.bottom ?? -4);
    const l = t.picked ? 10 : 8;
    g.lineStyle(w + 3, color, 0.2);
    this.bracketBox(g, c.x - hw, y0, c.x + hw, y1, l);
    g.lineStyle(w, color, 1);
    this.bracketBox(g, c.x - hw, y0, c.x + hw, y1, l);
    // Mark above the brackets: crosshair (attack), plus (heal), plus in a ring (revive).
    const my = y0 - 9;
    if (t.kind === 'attack') {
      g.fillStyle(color, 1).fillTriangle(c.x - 6, my - 4, c.x + 6, my - 4, c.x, my + 4);
      g.lineStyle(2, color, 1).lineBetween(c.x - 6, my - 7, c.x + 6, my - 7);
    } else {
      g.lineStyle(4, color, 1)
        .lineBetween(c.x - 6, my, c.x + 6, my)
        .lineBetween(c.x, my - 6, c.x, my + 6);
      if (t.kind === 'revive') g.lineStyle(2, color, 1).strokeCircle(c.x, my, 10);
    }
  }

  private bracketBox(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    l: number,
  ): void {
    for (const [px, py, sx, sy] of [
      [x0, y0, 1, 1],
      [x1, y0, -1, 1],
      [x1, y1, -1, -1],
      [x0, y1, 1, -1],
    ] as const) {
      g.beginPath()
        .moveTo(px, py + sy * l)
        .lineTo(px, py)
        .lineTo(px + sx * l, py)
        .strokePath();
    }
  }

  private corners(g: Phaser.GameObjects.Graphics, d: Vec2[], color: number): void {
    for (const p of d) g.fillStyle(color, 1).fillCircle(p.x, p.y, 3);
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    a: Vec2,
    b: Vec2,
    dash: number,
    gap: number,
  ): void {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    for (let s = 0; s < len; s += dash + gap) {
      const e = Math.min(s + dash, len);
      g.lineBetween(a.x + ux * s, a.y + uy * s, a.x + ux * e, a.y + uy * e);
    }
  }

  /** Shield icons on the tile edges that have cover. Full = solid shield with a bar; half = hollow, lower half filled. */
  private drawCover(g: Phaser.GameObjects.Graphics, p: Pos): void {
    if (!this.grid) return;
    if (!this.state) return;
    const edges = getKnownCoverEdges(this.state, p);
    const vec: Record<Direction, Vec2> = {
      n: { x: 0, y: -1 },
      e: { x: 1, y: 0 },
      s: { x: 0, y: 1 },
      w: { x: -1, y: 0 },
    };
    const z = this.tileTopZ(p);
    for (const dir of ['n', 'e', 's', 'w'] as Direction[]) {
      const level: CoverLevel = edges[dir];
      if (level === 'none') continue;
      const v = vec[dir];
      const c = this.toWorld(p.x + 0.5 + v.x * 0.42, p.y + 0.5 + v.y * 0.42, z);
      this.shield(g, c.x, c.y - 9, level);
    }
  }

  private shield(g: Phaser.GameObjects.Graphics, x: number, y: number, level: CoverLevel): void {
    // 1.5x the old size so it reads on a phone: 24 wide, 28 tall.
    const hw = 12;
    const pts: Vec2[] = [
      { x: x - hw, y: y - 13 },
      { x: x + hw, y: y - 13 },
      { x: x + hw, y: y + 2 },
      { x: x, y: y + 15 },
      { x: x - hw, y: y + 2 },
    ];
    const ink = PALETTE.backing;
    // Dark halo so it separates from any terrain.
    g.lineStyle(6, ink, 0.75);
    this.strokePoly(g, pts);
    this.fillPoly(g, pts, ink, 0.92);
    if (level === 'full') {
      this.fillPoly(g, pts, PALETTE.coverFull, 1);
      g.lineStyle(3, ink, 1)
        .lineBetween(x, y - 8, x, y + 7)
        .lineBetween(x - 6, y - 3, x + 6, y - 3);
      g.lineStyle(1.5, ink, 1);
      this.strokePoly(g, pts);
    } else {
      // Half: hollow shield, only the part below the midline is filled, in the dimmer colour.
      this.fillPoly(
        g,
        [
          { x: x - hw, y: y + 0 },
          { x: x + hw, y: y + 0 },
          { x: x + hw, y: y + 2 },
          { x: x, y: y + 15 },
          { x: x - hw, y: y + 2 },
        ],
        PALETTE.coverHalf,
        1,
      );
      g.lineStyle(3, PALETTE.coverHalf, 1);
      this.strokePoly(g, pts);
    }
  }

  private fillPoly(
    g: Phaser.GameObjects.Graphics,
    pts: Vec2[],
    color: number,
    alpha: number,
  ): void {
    g.fillStyle(color, alpha);
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.fillPath();
  }

  private strokePoly(g: Phaser.GameObjects.Graphics, pts: Vec2[]): void {
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.strokePath();
  }

  /** Animated ring (selected soldier / picked target). Redrawn every frame by the scene. */
  setPulse(target: { pos: Pos; z: number; color: number } | null): void {
    this.pulseTarget = target;
    if (!target) this.pulse.clear();
  }

  update(timeMs: number): void {
    this.updateRoofs(timeMs);
    this.rigPlough();
    for (const s of this.sprites.values()) {
      s.animate = !this.reduceMotion;
      s.tick(timeMs, this.reduceMotion);
      if (s.visible) s.place(this.rotation, this.dims);
    }
    const pt = this.pulseTarget;
    this.pulse.clear();
    if (pt) {
      const c = this.toWorld(pt.pos.x + 0.5, pt.pos.y + 0.5, pt.z);
      const k = 0.5 + 0.5 * wave(timeMs, 260);
      this.pulse
        .lineStyle(3, pt.color, 0.4 + 0.6 * k)
        .strokeEllipse(c.x, c.y, 40 + k * 8, 20 + k * 4);
    }
    this.drawSite(timeMs);
    this.drawPois(timeMs);
    this.declutter();
    this.world.sort('depth');
  }

  // ---------------------------------------------------------------- fx

  /** Floating text rising from a grid position. Resolves when it has faded. */
  floatText(
    gx: number,
    gy: number,
    z: number,
    text: string,
    color: string,
    opts: { size?: number; rise?: number; ms?: number } = {},
  ): Promise<void> {
    const p = this.toWorld(gx, gy, z);
    const label = this.scene.add
      .text(p.x, p.y - 76, text, {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(opts.size ?? 18),
        color,
        stroke: '#05070c',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setResolution(Math.max(2, DPR * 1.5))
      .setDepth(DEPTH_FX);
    this.world.add(label);
    return new Promise((resolve) => {
      if (this.reduceMotion) {
        this.scene.time.delayedCall(opts.ms ?? 700, () => {
          label.destroy();
          resolve();
        });
        return;
      }
      motionTween(this.scene, {
        targets: label,
        y: label.y - (opts.rise ?? 26),
        alpha: { from: 1, to: 0 },
        duration: opts.ms ?? 900,
        ease: 'Cubic.easeOut',
        onComplete: () => {
          label.destroy();
          resolve();
        },
      });
    });
  }

  /**
   * The path of a shot from something out of sight (M4g): a dashed arc from where it was fired to where it falls, with
   * rings at both ends, left up for `ms` whatever the battle speed.
   */
  trace(from: Vec2, to: Vec2, lift: number, ms: number): void {
    const g = this.scene.add.graphics().setDepth(DEPTH_FX - 1);
    const steps = 28;
    for (const [width, color, alpha] of [
      [6, 0x05101a, 0.8],
      [3, 0x7ff0e2, 1],
    ] as const) {
      g.lineStyle(width, color, alpha);
      for (let i = 0; i < steps; i += 2) {
        const a = arcPoint(from, to, i / steps, lift);
        const b = arcPoint(from, to, (i + 1.3) / steps, lift);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
      g.strokeCircle(from.x, from.y, 10).strokeEllipse(to.x, to.y + 12, 44, 22);
    }
    this.world.add(g);
    this.scene.time.delayedCall(ms, () => g.destroy());
  }

  /** A short bright glowing line between two world points, with a muzzle flash and a hit flash. */
  tracer(from: Vec2, to: Vec2, color: number, ms: number): Promise<void> {
    const g = this.scene.add.graphics().setDepth(DEPTH_FX - 1);
    g.lineStyle(9, color, 0.22).lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(4, color, 0.6).lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(1.6, 0xffffff, 1).lineBetween(from.x, from.y, to.x, to.y);
    g.setBlendMode(Phaser.BlendModes.ADD);
    this.world.add(g);
    void this.flash(from, color, 34, ms);
    return new Promise((resolve) => {
      motionTween(this.scene, {
        targets: g,
        alpha: { from: 1, to: 0 },
        duration: ms,
        onComplete: () => {
          g.destroy();
          resolve();
        },
      });
    });
  }

  /** Additive soft flash (muzzle flash, impact glow). */
  flash(at: Vec2, color: number, radius: number, ms: number): Promise<void> {
    const img = this.scene.add
      .image(at.x, at.y, 'fx_glow')
      .setTint(color)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(DEPTH_FX - 3)
      .setDisplaySize(radius * 2, radius * 2);
    this.world.add(img);
    return new Promise((resolve) => {
      if (this.reduceMotion) {
        this.scene.time.delayedCall(ms / 2, () => {
          img.destroy();
          resolve();
        });
        return;
      }
      motionTween(this.scene, {
        targets: img,
        alpha: { from: 1, to: 0 },
        scale: img.scale * 1.6,
        duration: ms,
        onComplete: () => {
          img.destroy();
          resolve();
        },
      });
    });
  }

  /** Expanding ring at a world point (hit, pod flash). */
  burst(at: Vec2, color: number, radius: number, ms: number): Promise<void> {
    const g = this.scene.add.graphics().setDepth(DEPTH_FX - 2);
    g.lineStyle(3, color, 1).strokeCircle(0, 0, 8);
    g.setPosition(at.x, at.y).setBlendMode(Phaser.BlendModes.ADD);
    this.world.add(g);
    void this.flash(at, color, radius * 0.7, ms);
    return new Promise((resolve) => {
      if (this.reduceMotion) {
        g.setScale(radius / 8);
        this.scene.time.delayedCall(ms / 2, () => {
          g.destroy();
          resolve();
        });
        return;
      }
      motionTween(this.scene, {
        targets: g,
        scale: radius / 8,
        alpha: { from: 1, to: 0 },
        duration: ms,
        onComplete: () => {
          g.destroy();
          resolve();
        },
      });
    });
  }

  /** TILE_Z passthrough so callers can estimate screen heights. */
  static readonly levelPx = TILE_Z;
}
