import Phaser from 'phaser';
import {
  getExploredTiles,
  isExplored,
  objectivePhase,
  type BattleState,
  type TileType,
} from '../../shared/battle';
import { knownLandmarks } from '../../shared/battle/plough';
import { t } from '../../i18n';
import { COLORS, FONT_MONO, PALETTE, fontPx } from '../ui/theme';
import { DPR, pointerXY } from '../ui/display';
import { rotatePoint, unrotatePoint, type GridDims, type Rotation, type Vec2 } from './iso';
import { mute } from '../access/model';

const TILE_COLOR: Record<TileType, number> = {
  open: 0x6b5a4a,
  half: 0x8a7a66,
  full: 0x2b2f3a,
  high: 0x9c8a70,
  hazard: 0xb4472f,
  destructible: 0x5a4a58,
};
const UNEXPLORED = 0x05070d;
const LANDMARK_COLOR = 0x7ff0e2;
const DEPTH = 900;

export interface MinimapHooks {
  /** Jump the camera to a (continuous) grid point. */
  onJump: (gx: number, gy: number) => void;
}

/**
 * Top-down overview of the board: explored terrain, soldiers, enemies the squad can see right now and
 * the camera rectangle. Unexplored tiles and unseen enemies never appear (no information leaks).
 * Tap or drag to move the camera.
 */
export class Minimap {
  private readonly base: Phaser.GameObjects.Graphics;
  private readonly dyn: Phaser.GameObjects.Graphics;
  /** The map's north, shown while a bearing is being given (M4g). */
  private readonly north: Phaser.GameObjects.Text;
  private readonly zone: Phaser.GameObjects.Zone;
  private x = 0;
  private y = 0;
  private size = 96;
  private shown = true;
  private baseSig = '';
  /** The tiles' colours; a board that is not open ground has its own. */
  colours: Record<TileType, number> = TILE_COLOR;
  private lastState: BattleState | null = null;
  private lastExplored: boolean[][] = [];
  private lastRot = -1;
  private dims: GridDims = { w: 1, h: 1 };
  private rot: Rotation = 0;
  private cell = 1;
  private ox = 0;
  private oy = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly hooks: MinimapHooks,
  ) {
    this.base = scene.add.graphics().setDepth(DEPTH);
    this.dyn = scene.add.graphics().setDepth(DEPTH + 1);
    this.north = scene.add
      .text(0, 0, t('battle.dir.n_mark'), {
        fontFamily: FONT_MONO,
        fontSize: fontPx(11),
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setResolution(Math.max(2, DPR * 1.5))
      .setStroke('#05101a', 3)
      .setDepth(DEPTH + 1)
      .setVisible(false);
    this.zone = scene.add
      .zone(0, 0, 10, 10)
      .setOrigin(0, 0)
      .setDepth(DEPTH + 2)
      .setInteractive();
    mute(this.zone);
    const jump = (p: Phaser.Input.Pointer) => {
      const q = pointerXY(p);
      const g = this.toGrid(q.x, q.y);
      this.hooks.onJump(g.x, g.y);
    };
    this.zone.on('pointerdown', jump);
    this.zone.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.isDown) jump(p);
    });
  }

  get isShown(): boolean {
    return this.shown;
  }

  setShown(on: boolean): void {
    this.shown = on;
    this.base.setVisible(on);
    this.dyn.setVisible(on);
    if (!on) this.north.setVisible(false);
    if (on) this.zone.setInteractive();
    else this.zone.disableInteractive();
    this.baseSig = '';
  }

  /** Screen rectangle taken by the minimap (view units), or null when hidden. */
  rect(): { x: number; y: number; w: number; h: number } | null {
    return this.shown ? { x: this.x, y: this.y, w: this.size, h: this.size } : null;
  }

  layout(x: number, y: number, size: number): void {
    if (x === this.x && y === this.y && size === this.size) return;
    this.x = x;
    this.y = y;
    this.size = size;
    this.zone.setPosition(x, y).setSize(size, size);
    this.zone.input?.hitArea.setTo(0, 0, size, size);
    this.baseSig = '';
  }

  private frame(dims: GridDims, rot: Rotation): void {
    this.dims = dims;
    this.rot = rot;
    const rw = rot % 2 === 0 ? dims.w : dims.h;
    const rh = rot % 2 === 0 ? dims.h : dims.w;
    this.cell = Math.max(1, Math.floor((this.size - 6) / Math.max(rw, rh)));
    this.ox = this.x + (this.size - rw * this.cell) / 2;
    this.oy = this.y + (this.size - rh * this.cell) / 2;
  }

  private toMini(gx: number, gy: number): Vec2 {
    const r = rotatePoint({ x: gx, y: gy }, this.rot, this.dims);
    return { x: this.ox + r.x * this.cell, y: this.oy + r.y * this.cell };
  }

  private toGrid(px: number, py: number): Vec2 {
    const r = { x: (px - this.ox) / this.cell, y: (py - this.oy) / this.cell };
    const g = unrotatePoint(r, this.rot, this.dims);
    return {
      x: Phaser.Math.Clamp(g.x, 0, this.dims.w),
      y: Phaser.Math.Clamp(g.y, 0, this.dims.h),
    };
  }

  /** What intel marks on the map before the squad has seen it: the objective's tile and the pods' tiles. */
  private intel: { objective: Vec2 | null; pods: Vec2[] } = { objective: null, pods: [] };

  setIntel(objective: Vec2 | null, pods: Vec2[]): void {
    this.intel = { objective, pods };
  }

  /** Redraw. `corners` are the camera's four screen corners as grid points; `visibleEnemies` is fog-safe. */
  update(
    state: BattleState,
    rot: Rotation,
    corners: Vec2[],
    visible: boolean[][],
    selectedId: string | null,
  ): void {
    if (!this.shown) return;
    const dims = { w: state.grid.width, h: state.grid.height };
    this.frame(dims, rot);
    if (state !== this.lastState) {
      this.lastState = state;
      this.lastExplored = getExploredTiles(state);
      this.baseSig = '';
    }
    const explored = this.lastExplored;
    const sig = `${rot}|${this.x}|${this.y}|${this.size}`;
    if (sig !== this.baseSig || rot !== this.lastRot) {
      this.baseSig = sig;
      this.lastRot = rot;
      const g = this.base;
      g.clear();
      g.fillStyle(0x0e1217, 0.9);
      g.fillRect(this.x, this.y, this.size, this.size);
      for (let y = 0; y < dims.h; y++) {
        for (let x = 0; x < dims.w; x++) {
          const known = explored[y]?.[x] ?? false;
          const p = this.toMini(x, y);
          const q = this.toMini(x + 1, y + 1);
          g.fillStyle(known ? this.colours[state.grid.tiles[y]?.[x] ?? 'open'] : UNEXPLORED, 1);
          g.fillRect(Math.min(p.x, q.x), Math.min(p.y, q.y), this.cell, this.cell);
        }
      }
      g.lineStyle(1, 0x96a2ac, 0.55);
      g.strokeRect(this.x + 0.5, this.y + 0.5, this.size - 1, this.size - 1);
    }
    const d = this.dyn;
    d.clear();
    const dot = Math.max(3, this.cell);
    for (const u of state.units) {
      if (u.status === 'dead' || u.status === 'evacuated') continue;
      if (u.team === 'enemy' && !(visible[u.pos.y]?.[u.pos.x] ?? false)) continue;
      const c = this.toMini(u.pos.x + 0.5, u.pos.y + 0.5);
      const col =
        u.team === 'player' ? (u.id === selectedId ? PALETTE.squad : 0x6a8aa0) : COLORS.danger;
      // the squad's soldiers are squares, their enemies diamonds, as on the health strips
      if (u.team === 'enemy') {
        const r = dot * 0.75;
        const diamond = (k: number) =>
          d
            .fillTriangle(c.x - k, c.y, c.x, c.y - k, c.x + k, c.y)
            .fillTriangle(c.x - k, c.y, c.x, c.y + k, c.x + k, c.y);
        d.fillStyle(0x000000, 0.7);
        diamond(r + 1.5);
        d.fillStyle(col, 1);
        diamond(r);
        continue;
      }
      d.fillStyle(0x000000, 0.7);
      d.fillRect(c.x - dot / 2 - 1, c.y - dot / 2 - 1, dot + 2, dot + 2);
      d.fillStyle(col, 1);
      d.fillRect(c.x - dot / 2, c.y - dot / 2, dot, dot);
    }
    // Landmarks (M4g: the Plough): always marked, seen or not, in a shape of their own, with the map's north.
    const marks = knownLandmarks(state);
    for (const mark of marks) {
      const c = this.toMini(mark.pos.x + 0.5, mark.pos.y + 0.5);
      const r = Math.max(6, this.cell * 2.5);
      d.lineStyle(4, 0x000000, 0.8).strokeCircle(c.x, c.y, r);
      d.lineStyle(2, LANDMARK_COLOR, 1).strokeCircle(c.x, c.y, r);
      d.lineBetween(c.x - r - 3, c.y, c.x - r + 3, c.y);
      d.lineBetween(c.x + r - 3, c.y, c.x + r + 3, c.y);
      d.lineBetween(c.x, c.y - r - 3, c.x, c.y - r + 3);
      d.lineBetween(c.x, c.y + r - 3, c.x, c.y + r + 3);
      d.fillStyle(LANDMARK_COLOR, 1).fillRect(c.x - 2, c.y - 2, 4, 4);
    }
    const north = this.toMini(dims.w / 2, 0);
    this.north.setVisible(this.shown && marks.length > 0);
    this.north.setPosition(
      Phaser.Math.Clamp(north.x, this.x + 7, this.x + this.size - 7),
      Phaser.Math.Clamp(north.y, this.y + 7, this.y + this.size - 7),
    );
    // Points of interest the squad has seen: the extraction zone outlined, the objective as a diamond.
    const phase = objectivePhase(state);
    for (const pod of this.intel.pods) {
      const c = this.toMini(pod.x + 0.5, pod.y + 0.5);
      const r = Math.max(3, this.cell * 1.4);
      d.lineStyle(2, PALETTE.vael, 0.95);
      d.strokeRect(c.x - r, c.y - r, r * 2, r * 2);
    }
    for (const poi of state.pois ?? []) {
      const marked = this.intel.objective?.x === poi.pos.x && this.intel.objective?.y === poi.pos.y;
      if (!marked && !isExplored(state, poi.pos.x, poi.pos.y)) continue;
      const extraction = poi.tag === 'extraction';
      const hot = extraction ? phase === 'extract' : phase === 'interact';
      const color = extraction || state.objectiveDone ? PALETTE.heal : PALETTE.amber;
      if (extraction) {
        const xs = poi.area.map((a) => a.x);
        const ys = poi.area.map((a) => a.y);
        const a = this.toMini(Math.min(...xs), Math.min(...ys));
        const b = this.toMini(Math.max(...xs) + 1, Math.max(...ys) + 1);
        d.lineStyle(hot ? 2 : 1, color, hot ? 1 : 0.6);
        d.strokeRect(
          Math.min(a.x, b.x),
          Math.min(a.y, b.y),
          Math.abs(b.x - a.x),
          Math.abs(b.y - a.y),
        );
        continue;
      }
      const c = this.toMini(poi.pos.x + 0.5, poi.pos.y + 0.5);
      const r = Math.max(4, this.cell * 1.2);
      d.fillStyle(0x000000, 0.8);
      d.fillTriangle(c.x, c.y - r - 1, c.x + r + 1, c.y, c.x - r - 1, c.y);
      d.fillTriangle(c.x, c.y + r + 1, c.x + r + 1, c.y, c.x - r - 1, c.y);
      d.fillStyle(color, 1);
      d.fillTriangle(c.x, c.y - r, c.x + r, c.y, c.x - r, c.y);
      d.fillTriangle(c.x, c.y + r, c.x + r, c.y, c.x - r, c.y);
    }
    // Camera polygon, clipped by the minimap frame via clamped points.
    const pts = corners.map((c) => {
      const m = this.toMini(c.x, c.y);
      return {
        x: Phaser.Math.Clamp(m.x, this.x, this.x + this.size),
        y: Phaser.Math.Clamp(m.y, this.y, this.y + this.size),
      };
    });
    d.lineStyle(2, 0xffffff, 0.9);
    d.strokePoints(
      [...pts, pts[0] as Vec2].map((p) => new Phaser.Math.Vector2(p.x, p.y)),
      false,
    );
  }

  destroy(): void {
    this.base.destroy();
    this.dyn.destroy();
    this.north.destroy();
    this.zone.destroy();
  }
}
