import Phaser from 'phaser';
import {
  getCoverEdges,
  type BattleState,
  type CoverLevel,
  type Direction,
  type Grid,
  type Pos,
  type ReachableTile,
  type TileType,
} from '../../shared/battle';
import { FONT_FAMILY } from '../ui/theme';
import {
  boardBounds,
  depthOf,
  fitScale,
  gridToScreen,
  pickTile,
  tileDiamond,
  TILE_Z,
  type Bounds,
  type GridDims,
  type Rotation,
  type Vec2,
} from './iso';
import { UnitSprite } from './UnitSprite';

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

const GROUND_A = 0x2d3646;
const GROUND_B = 0x333d50;
const HAZARD = 0x7a3a8a;
const FOG_FACTOR = 0.42;
const DEPTH_GROUND = -1000;
const DEPTH_OVERLAY_LOW = -500;
const DEPTH_OVERLAY = 9000;
const DEPTH_FX = 20000;

function shade(color: number, f: number): number {
  const r = Math.round(((color >> 16) & 0xff) * f);
  const g = Math.round(((color >> 8) & 0xff) * f);
  const b = Math.round((color & 0xff) * f);
  return (r << 16) | (g << 8) | b;
}

const lerp = (a: Vec2, b: Vec2, f: number): Vec2 => ({
  x: a.x + (b.x - a.x) * f,
  y: a.y + (b.y - a.y) * f,
});

/** Draws the isometric board and owns the camera (rotation, zoom, pan) for the battle scene. */
export class IsoRenderer {
  readonly world: Phaser.GameObjects.Container;
  readonly sprites = new Map<string, UnitSprite>();
  rotation: Rotation = 0;
  dims: GridDims = { w: 10, h: 10 };
  zoomLevel: 1 | 2 = 1;
  reduceMotion = false;

  private grid: Grid | null = null;
  private visible: boolean[][] = [];
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly overlay: Phaser.GameObjects.Graphics;
  private readonly overlayLow: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.GameObjects.Graphics;
  private blocks: Phaser.GameObjects.Graphics[] = [];
  private area = { x: 0, y: 0, w: 100, h: 100 };
  /** World-pixel point shown at the centre of the board area. */
  private view: Vec2 = { x: 0, y: 0 };
  private baseScale = 1;
  private pulseTarget: { pos: Pos; z: number; color: number } | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    this.world = scene.add.container(0, 0);
    this.ground = scene.add.graphics().setDepth(DEPTH_GROUND);
    this.overlayLow = scene.add.graphics().setDepth(DEPTH_OVERLAY_LOW);
    this.overlay = scene.add.graphics().setDepth(DEPTH_OVERLAY);
    this.pulse = scene.add.graphics().setDepth(DEPTH_OVERLAY + 1);
    this.world.add([this.ground, this.overlayLow, this.overlay, this.pulse]);
  }

  // ---------------------------------------------------------------- board

  get scale(): number {
    return this.world.scaleX;
  }

  heightAt(x: number, y: number): number {
    const tile = this.grid?.tiles[y]?.[x];
    return tile ? tileHeight(tile) : 0;
  }

  /** Create sprites and draw the board for a battle state. */
  build(state: BattleState, visible: boolean[][]): void {
    this.grid = state.grid;
    this.dims = { w: state.grid.width, h: state.grid.height };
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
    for (const u of state.units) {
      const s = new UnitSprite(this.scene, u);
      this.world.add(s);
      this.sprites.set(u.id, s);
    }
    this.setVisibility(state, visible);
    this.syncUnits(state, visible);
    this.resetView();
  }

  setVisibility(state: BattleState, visible: boolean[][]): void {
    this.grid = state.grid;
    this.visible = visible;
    this.redrawBoard();
  }

  /** (Re)draw ground and cover blocks for the current rotation and fog. */
  redrawBoard(): void {
    const grid = this.grid;
    if (!grid) return;
    const rot = this.rotation;
    const dims = this.dims;
    const g = this.ground;
    g.clear();
    for (const b of this.blocks) b.destroy();
    this.blocks = [];
    const highTiles: { x: number; y: number; vis: boolean }[] = [];
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const type = (grid.tiles[y] as TileType[])[x] as TileType;
        const vis = this.visible[y]?.[x] ?? true;
        const f = vis ? 1 : FOG_FACTOR;
        const base = (x + y) % 2 === 0 ? GROUND_A : GROUND_B;
        const diamond = tileDiamond(x, y, 0, rot, dims);
        const color = type === 'hazard' ? shade(HAZARD, 0.8) : base;
        this.fillPoly(g, diamond, shade(color, f), 1);
        g.lineStyle(1, 0x0b0f1a, 0.5);
        this.strokePoly(g, diamond);
        if (type === 'hazard') this.hatch(g, diamond, shade(0xd7a2ee, f));
        if (!vis) this.hatchDots(g, diamond);
        if (type === 'high') highTiles.push({ x, y, vis });
        else if (tileHeight(type) > 0) this.addBlock(x, y, type, vis);
      }
    }
    // High ground is part of the ground layer (so the move/target highlights sit on top of it).
    highTiles.sort(
      (a, b) => depthOf(a.x + 0.5, a.y + 0.5, rot, dims) - depthOf(b.x + 0.5, b.y + 0.5, rot, dims),
    );
    for (const h of highTiles) this.addBlock(h.x, h.y, 'high', h.vis, g);
  }

  /** Fog marker: small dots on tiles the squad cannot see, so fog is not conveyed by brightness alone. */
  private hatchDots(g: Phaser.GameObjects.Graphics, d: Vec2[]): void {
    const c = lerp(
      lerp(d[0] as Vec2, d[2] as Vec2, 0.5),
      lerp(d[1] as Vec2, d[3] as Vec2, 0.5),
      0.5,
    );
    g.fillStyle(0x000000, 0.35).fillCircle(c.x, c.y, 2);
  }

  private hatch(g: Phaser.GameObjects.Graphics, d: Vec2[], color: number): void {
    g.lineStyle(2, color, 0.8);
    for (const f of [0.25, 0.5, 0.75]) {
      const a = lerp(d[0] as Vec2, d[3] as Vec2, f);
      const b = lerp(d[1] as Vec2, d[2] as Vec2, f);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  private addBlock(
    x: number,
    y: number,
    type: TileType,
    vis: boolean,
    into?: Phaser.GameObjects.Graphics,
  ): void {
    const rot = this.rotation;
    const dims = this.dims;
    const h = tileHeight(type);
    const top = tileDiamond(x, y, h, rot, dims);
    const bot = tileDiamond(x, y, 0, rot, dims);
    const f = vis ? 1 : FOG_FACTOR;
    const palette: Record<string, [number, number, number]> = {
      high: [0x6a7a5c, 0x4c5942, 0x3a4533],
      half: [0x8a7a5a, 0x6a5c42, 0x514533],
      full: [0x9a9ea8, 0x6f7480, 0x535862],
      destructible: [0xa07a52, 0x7a5a3a, 0x5c432a],
    };
    const [tc, lc, rc] = palette[type] as [number, number, number];
    const g = into ?? this.scene.add.graphics();
    // Left face then right face (the two faces that look toward the camera), then the top.
    this.fillPoly(
      g,
      [top[3] as Vec2, top[2] as Vec2, bot[2] as Vec2, bot[3] as Vec2],
      shade(lc, f),
      1,
    );
    this.fillPoly(
      g,
      [top[2] as Vec2, top[1] as Vec2, bot[1] as Vec2, bot[2] as Vec2],
      shade(rc, f),
      1,
    );
    this.fillPoly(g, top, shade(tc, f), 1);
    g.lineStyle(1, 0x0b0f1a, 0.7);
    this.strokePoly(g, top);
    // Pattern per kind (so types differ by more than colour).
    const mid = (a: Vec2, b: Vec2) => lerp(a, b, 0.5);
    if (type === 'half') {
      // Sandbag stripe across the sides.
      g.lineStyle(2, 0x0b0f1a, 0.55);
      const a = mid(top[3] as Vec2, bot[3] as Vec2);
      const b = mid(top[2] as Vec2, bot[2] as Vec2);
      const c = mid(top[1] as Vec2, bot[1] as Vec2);
      g.lineBetween(a.x, a.y, b.x, b.y).lineBetween(b.x, b.y, c.x, c.y);
    } else if (type === 'full') {
      // Vertical ribs plus a top plate.
      g.lineStyle(2, 0x0b0f1a, 0.5);
      for (const ff of [0.33, 0.66]) {
        const a = lerp(top[3] as Vec2, top[2] as Vec2, ff);
        const a2 = lerp(bot[3] as Vec2, bot[2] as Vec2, ff);
        g.lineBetween(a.x, a.y, a2.x, a2.y);
        const b = lerp(top[2] as Vec2, top[1] as Vec2, ff);
        const b2 = lerp(bot[2] as Vec2, bot[1] as Vec2, ff);
        g.lineBetween(b.x, b.y, b2.x, b2.y);
      }
      const t1 = lerp(top[0] as Vec2, top[2] as Vec2, 0.25);
      const t2 = lerp(top[0] as Vec2, top[2] as Vec2, 0.75);
      const t3 = lerp(top[3] as Vec2, top[1] as Vec2, 0.25);
      const t4 = lerp(top[3] as Vec2, top[1] as Vec2, 0.75);
      g.lineStyle(1, 0x0b0f1a, 0.5);
      g.lineBetween(t1.x, t1.y, t3.x, t3.y).lineBetween(t2.x, t2.y, t4.x, t4.y);
    } else if (type === 'destructible') {
      // Crate with an X on top and a crack.
      g.lineStyle(2, 0x2a1c0e, 0.8);
      g.lineBetween((top[0] as Vec2).x, (top[0] as Vec2).y, (top[2] as Vec2).x, (top[2] as Vec2).y);
      g.lineBetween((top[1] as Vec2).x, (top[1] as Vec2).y, (top[3] as Vec2).x, (top[3] as Vec2).y);
    } else if (type === 'high') {
      // Chevron on the top face marks "raised".
      const c = lerp(
        lerp(top[0] as Vec2, top[2] as Vec2, 0.5),
        lerp(top[1] as Vec2, top[3] as Vec2, 0.5),
        0.5,
      );
      g.lineStyle(2, 0xdfe8c9, vis ? 0.8 : 0.3);
      g.beginPath()
        .moveTo(c.x - 9, c.y + 2)
        .lineTo(c.x, c.y - 4)
        .lineTo(c.x + 9, c.y + 2)
        .strokePath();
    }
    if (into) return;
    g.setDepth(depthOf(x + 0.5, y + 0.5, rot, dims));
    this.world.add(g);
    this.blocks.push(g);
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

  // ---------------------------------------------------------------- units

  /** Move sprites to their engine positions, refresh stats, and apply fog to enemies. */
  syncUnits(state: BattleState, visible: boolean[][]): void {
    for (const u of state.units) {
      const s = this.sprites.get(u.id);
      if (!s) continue;
      s.gx = u.pos.x + 0.5;
      s.gy = u.pos.y + 0.5;
      s.gz = standHeight(state.grid.tiles[u.pos.y]?.[u.pos.x] ?? 'open');
      s.syncFrom(u);
      const seen = visible[u.pos.y]?.[u.pos.x] ?? false;
      s.setVisible(u.status !== 'dead' && (u.team === 'player' || seen));
      s.setAlpha(1);
    }
    this.placeAll();
  }

  placeAll(): void {
    for (const s of this.sprites.values()) s.place(this.rotation, this.dims);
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
    return boardBounds(this.rotation, this.dims, 1, 46);
  }

  resetView(): void {
    const b = this.bounds();
    this.view = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    this.applyView();
  }

  setRotation(rot: Rotation, state: BattleState, visible: boolean[][]): void {
    this.rotation = rot;
    this.visible = visible;
    this.grid = state.grid;
    this.redrawBoard();
    this.placeAll();
    this.resetView();
  }

  setZoom(level: 1 | 2, focus?: Vec2): void {
    this.zoomLevel = level;
    if (focus) this.view = { ...focus };
    else if (level === 1) this.resetView();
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
    this.baseScale = fitScale(b, this.area.w, this.area.h);
    const s = this.baseScale * (this.zoomLevel === 2 ? 1.9 : 1);
    // Keep the board on screen: the view centre may not leave the board bounds.
    this.view.x = Phaser.Math.Clamp(this.view.x, b.minX, b.maxX);
    this.view.y = Phaser.Math.Clamp(this.view.y, b.minY, b.maxY);
    if (this.zoomLevel === 1) {
      this.view = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    }
    this.world.setScale(s);
    this.world.setPosition(
      this.area.x + this.area.w / 2 - this.view.x * s,
      this.area.y + this.area.h / 2 - this.view.y * s,
    );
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
      if (!s.visible || s.status === 'dead') continue;
      const dx = wx - s.x;
      const dy = wy - (s.y - 18);
      if (Math.abs(dx) > 17 || dy < -24 || dy > 26) continue;
      const d = dx * dx + dy * dy;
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
    for (const r of m.reachable) {
      const p = { x: r.x, y: r.y };
      if (r.apCost === 1) {
        // Move range: solid blue tile with a solid outline.
        const d = diamondAt(p, 0.06);
        this.fillPoly(low, d, 0x3aa0ff, 0.32);
        low.lineStyle(2, 0x7cc4ff, 0.95);
        this.strokePoly(low, d);
      } else {
        // Dash range: amber, dashed outline and diagonal hatching.
        const d = diamondAt(p, 0.06);
        this.fillPoly(low, d, 0xf2b84b, 0.12);
        low.lineStyle(2, 0xf2b84b, 0.9);
        for (let i = 0; i < 4; i++)
          this.dashedLine(low, d[i] as Vec2, d[(i + 1) % 4] as Vec2, 6, 4);
      }
    }
    if (m.path && m.path.length > 0) {
      g.lineStyle(4, 0xffffff, 0.9);
      g.beginPath();
      m.path.forEach((p, i) => {
        const q = this.toWorld(p.x + 0.5, p.y + 0.5, this.tileTopZ(p));
        if (i === 0) g.moveTo(q.x, q.y);
        else g.lineTo(q.x, q.y);
      });
      g.strokePath();
      for (const p of m.path) {
        const q = this.toWorld(p.x + 0.5, p.y + 0.5, this.tileTopZ(p));
        g.fillStyle(0xffffff, 1).fillCircle(q.x, q.y, 3);
      }
    }
    if (m.dest) {
      const d = diamondAt(m.dest, 0.02);
      this.fillPoly(g, d, 0xffffff, 0.22);
      g.lineStyle(3, 0xffffff, 1);
      this.strokePoly(g, d);
    }
    if (m.hover) {
      g.lineStyle(2, 0xffffff, 0.8);
      this.strokePoly(g, diamondAt(m.hover, 0.02));
    }
    if (m.selected) {
      const d = diamondAt(m.selected, 0.0);
      g.lineStyle(3, 0xf2b84b, 1);
      this.strokePoly(g, d);
      this.corners(g, d, 0xf2b84b);
    }
    for (const t of m.targets) {
      const z = this.tileTopZ(t.pos);
      const c = this.toWorld(t.pos.x + 0.5, t.pos.y + 0.5, z);
      const color = t.kind === 'attack' ? 0xff5a4a : 0x4ade80;
      const w = t.picked ? 4 : 2;
      g.lineStyle(w, color, 1).strokeEllipse(c.x, c.y, 44, 22);
      // Brackets above the unit (crosshair for attack, plus for heal, plus+dash for revive).
      const cy = c.y - 20;
      const r = 20;
      g.lineStyle(w, color, 1);
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ] as const) {
        g.beginPath()
          .moveTo(c.x + sx * r, cy + sy * (r - 7))
          .lineTo(c.x + sx * r, cy + sy * r)
          .lineTo(c.x + sx * (r - 7), cy + sy * r)
          .strokePath();
      }
      if (t.kind === 'attack') {
        g.lineBetween(c.x - 5, cy, c.x + 5, cy).lineBetween(c.x, cy - 5, c.x, cy + 5);
      } else {
        g.lineStyle(4, color, 1)
          .lineBetween(c.x - 6, cy, c.x + 6, cy)
          .lineBetween(c.x, cy - 6, c.x, cy + 6);
        if (t.kind === 'revive') g.lineStyle(2, color, 1).strokeCircle(c.x, cy, 9);
      }
    }
    for (const p of m.coverTiles) this.drawCover(g, p);
  }

  private corners(g: Phaser.GameObjects.Graphics, d: Vec2[], color: number): void {
    g.lineStyle(4, color, 1);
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
    const edges = getCoverEdges(this.grid, p);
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
      this.shield(g, c.x, c.y - 6, level);
    }
  }

  private shield(g: Phaser.GameObjects.Graphics, x: number, y: number, level: CoverLevel): void {
    const pts: Vec2[] = [
      { x: x - 8, y: y - 9 },
      { x: x + 8, y: y - 9 },
      { x: x + 8, y: y + 1 },
      { x: x, y: y + 10 },
      { x: x - 8, y: y + 1 },
    ];
    this.fillPoly(g, pts, 0x0b0f1a, 0.85);
    if (level === 'full') {
      this.fillPoly(g, pts, 0xf2f6ff, 1);
      g.lineStyle(2, 0x0b0f1a, 1)
        .lineBetween(x, y - 6, x, y + 5)
        .lineBetween(x - 4, y - 2, x + 4, y - 2);
    } else {
      // Half: hollow outline with only the lower half filled.
      this.fillPoly(
        g,
        [
          { x: x - 8, y: y - 1 },
          { x: x + 8, y: y - 1 },
          { x: x + 8, y: y + 1 },
          { x, y: y + 10 },
          { x: x - 8, y: y + 1 },
        ],
        0xf2f6ff,
        1,
      );
      g.lineStyle(2, 0xf2f6ff, 1);
      this.strokePoly(g, pts);
    }
    g.lineStyle(1, 0x0b0f1a, 1);
    this.strokePoly(g, pts);
  }

  /** Animated ring (selected soldier / picked target). Redrawn every frame by the scene. */
  setPulse(target: { pos: Pos; z: number; color: number } | null): void {
    this.pulseTarget = target;
    if (!target) this.pulse.clear();
  }

  update(timeMs: number): void {
    for (const s of this.sprites.values()) {
      s.tick(timeMs, this.reduceMotion);
      if (s.visible) s.place(this.rotation, this.dims);
    }
    const pt = this.pulseTarget;
    this.pulse.clear();
    if (pt) {
      const c = this.toWorld(pt.pos.x + 0.5, pt.pos.y + 0.5, pt.z);
      const k = this.reduceMotion ? 0.5 : 0.5 + 0.5 * Math.sin(timeMs / 260);
      this.pulse
        .lineStyle(3, pt.color, 0.4 + 0.6 * k)
        .strokeEllipse(c.x, c.y, 40 + k * 8, 20 + k * 4);
    }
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
      .text(p.x, p.y - 52, text, {
        fontFamily: FONT_FAMILY,
        fontSize: `${opts.size ?? 18}px`,
        fontStyle: 'bold',
        color,
        stroke: '#05070c',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setResolution(Math.max(2, window.devicePixelRatio * 1.5))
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
      this.scene.tweens.add({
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

  /** A short bright line between two world points. */
  tracer(from: Vec2, to: Vec2, color: number, ms: number): Promise<void> {
    const g = this.scene.add.graphics().setDepth(DEPTH_FX - 1);
    g.lineStyle(3, color, 1).lineBetween(from.x, from.y, to.x, to.y);
    g.lineStyle(1, 0xffffff, 1).lineBetween(from.x, from.y, to.x, to.y);
    this.world.add(g);
    return new Promise((resolve) => {
      this.scene.tweens.add({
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

  /** Expanding ring at a world point (hit, pod flash). */
  burst(at: Vec2, color: number, radius: number, ms: number): Promise<void> {
    const g = this.scene.add.graphics().setDepth(DEPTH_FX - 2);
    g.lineStyle(3, color, 1).strokeCircle(0, 0, 8);
    g.setPosition(at.x, at.y);
    this.world.add(g);
    return new Promise((resolve) => {
      if (this.reduceMotion) {
        g.setScale(radius / 8);
        this.scene.time.delayedCall(ms / 2, () => {
          g.destroy();
          resolve();
        });
        return;
      }
      this.scene.tweens.add({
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
