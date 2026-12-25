/**
 * The region names over the war table (M4f): on the continent view each region's crest, name and a short note, placed
 * so none overlaps (`placeLabels`); on a region view a single chip naming the region in sight. Screen space, so the
 * words keep their size at every zoom. The words and the placing come from `regionMap.ts`.
 */
import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx } from '../ui/theme';
import { HUD_DEPTH } from '../colony/ColonyHud';
import { placeLabels } from './regionMap';
import type { RegionLabel } from './regionMap';
import type { Rect } from './mapView';
import type { RegionId } from '../../shared/colony';

const PAD = 6;
const CREST = 28;

interface Node {
  bg: Phaser.GameObjects.Rectangle;
  crest: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
  w: number;
  h: number;
}

export class RegionLayer {
  private readonly nodes = new Map<RegionId, Node>();
  private labels: RegionLabel[] = [];
  private sig = '';
  private rects = new Map<RegionId, Rect>();

  constructor(private readonly scene: Phaser.Scene) {}

  private node(id: RegionId): Node {
    let n = this.nodes.get(id);
    if (n) return n;
    const depth = HUD_DEPTH - 2;
    const text = (font: string, size: number, color: string, bold: boolean) =>
      this.scene.add
        .text(0, 0, '', {
          fontFamily: font,
          fontSize: fontPx(size),
          color,
          ...(bold ? { fontStyle: 'bold' } : {}),
        })
        .setResolution(DPR)
        .setDepth(depth + 1);
    n = {
      bg: this.scene.add
        .rectangle(0, 0, 10, 10, COLORS.background, 0.82)
        .setOrigin(0, 0)
        .setStrokeStyle(1, COLORS.holo, 0.6)
        .setDepth(depth),
      crest: this.scene.add
        .image(0, 0, '__MISSING')
        .setOrigin(0, 0)
        .setDepth(depth + 1),
      name: text(FONT_DISPLAY, 14, COLORS.text, true),
      note: text(FONT_MONO, 10, COLORS.textDim, false),
      w: 0,
      h: 0,
    };
    this.nodes.set(id, n);
    return n;
  }

  /** New words (only when they changed). */
  update(labels: RegionLabel[]): void {
    const sig = JSON.stringify(labels);
    if (sig === this.sig) return;
    this.sig = sig;
    this.labels = labels;
    for (const l of labels) {
      const n = this.node(l.id);
      n.name.setText(l.name);
      n.note.setText(l.note);
      if (this.scene.textures.exists(l.icon)) {
        n.crest.setTexture(l.icon).setDisplaySize(CREST, CREST);
      }
      n.w = Math.ceil(CREST + PAD * 3 + Math.max(n.name.width, n.note.width));
      n.h = Math.ceil(Math.max(CREST, n.name.height + n.note.height) + PAD * 2);
      n.bg.setSize(n.w, n.h);
    }
  }

  private put(id: RegionId, r: Rect | null): void {
    const n = this.nodes.get(id);
    if (!n) return;
    for (const o of [n.bg, n.crest, n.name, n.note]) o.setVisible(r !== null);
    if (!r) {
      this.rects.delete(id);
      return;
    }
    const x = Math.round(r.x);
    const y = Math.round(r.y);
    n.bg.setPosition(x, y);
    n.crest.setPosition(x + PAD, y + Math.round((n.h - CREST) / 2));
    const top = y + Math.round((n.h - n.name.height - n.note.height) / 2);
    n.name.setPosition(x + CREST + PAD * 2, top);
    n.note.setPosition(x + CREST + PAD * 2, top + n.name.height);
    this.rects.set(id, r);
  }

  /** The continent view: every region's label near its own middle, inside `vp`. */
  showAll(vp: Rect, at: (id: RegionId) => { x: number; y: number }): void {
    const shown = this.labels.filter((l) => this.nodes.has(l.id));
    const boxes = shown.map((l) => {
      const n = this.nodes.get(l.id)!;
      return { ...at(l.id), w: n.w, h: n.h };
    });
    placeLabels(boxes, vp).forEach((r, i) => this.put(shown[i]!.id, r));
  }

  /** A region view: the one region in sight, as a chip with its foot at (x, bottom). */
  showOne(id: RegionId, x: number, bottom: number): void {
    for (const l of this.labels) {
      const n = this.nodes.get(l.id);
      if (n) this.put(l.id, l.id === id ? { x, y: bottom - n.h, w: n.w, h: n.h } : null);
    }
  }

  hide(): void {
    for (const id of this.nodes.keys()) this.put(id, null);
  }

  /** The label under a screen point (the continent view's tap). */
  at(sx: number, sy: number): RegionId | null {
    for (const [id, r] of this.rects) {
      if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) return id;
    }
    return null;
  }

  /** The labels as they stand (dev hook). */
  snapshot(): { id: RegionId; rect: Rect }[] {
    return [...this.rects].map(([id, rect]) => ({ id, rect: { ...rect } }));
  }
}
