/**
 * Paints the research and trust contract (./art) in Canvas 2D: tree emblems and marks, node glyphs (./glyphs),
 * node state frames and the breakthrough overlay, the trust meter, needle and badges, and the briefing card
 * frames. Flat, chamfered dark slate with thin rims, like the war table's panels; no text, no randomness.
 */
import { RESEARCH_NODES, type TreeId } from '../../data/research';
import type { Officer } from '../../data/campaign/trust';
import type { TrustLevel } from '../../shared/campaign/trust';
import {
  BADGE_SLOT,
  BRIEFING_CARD,
  LINE_SLOT,
  NAME_SLOT,
  NODE_FRAME,
  NODE_SLOT,
  PORTRAIT_SLOT,
  PROGRESS_BAR,
  QUEUE_PLATE,
  TREE_COLOR,
  TRUST_COLOR,
  TRUST_METER,
  type NodeFrameState,
  type TrustBadge,
  type TrustMeterSize,
} from './art';
import {
  GLYPH_INK as K,
  burst,
  chevron,
  circle,
  css,
  glyphHex,
  hull,
  line,
  paintNodeGlyph,
  poly,
  shardGlyph,
  solid,
  sprout,
  star,
  waves,
} from './glyphs';

type Ctx = CanvasRenderingContext2D;

/** The tree each briefing officer runs. */
export const OFFICER_TREE: Readonly<Record<Exclude<Officer, 'hale'>, TreeId>> = {
  okafor: 'doctrine',
  takeda: 'life',
  moreau: 'precursor',
  wren: 'signals',
};

const SLATE = 0x141a22;
const SLATE_HI = 0x1f2833;
const WELL = 0x0a0e14;
const RIM = 0x4a5664;

function chamfer(g: Ctx, x: number, y: number, w: number, h: number, c: number): void {
  poly(g, [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ]);
}

function fillGrad(g: Ctx, y0: number, y1: number, top: number, bottom: number): void {
  const gr = g.createLinearGradient(0, y0, 0, y1);
  gr.addColorStop(0, css(top));
  gr.addColorStop(1, css(bottom));
  g.fillStyle = gr;
  g.fill();
}

function stroke(g: Ctx, w: number, col: number, a = 1): void {
  g.lineJoin = 'round';
  g.lineWidth = w;
  g.strokeStyle = css(col, a);
  g.stroke();
}

/** A recessed well (a slot the UI fills). */
function well(g: Ctx, r: { x: number; y: number; w: number; h: number }, c = 3): void {
  chamfer(g, r.x, r.y, r.w, r.h, c);
  g.fillStyle = css(WELL, 0.85);
  g.fill();
  g.beginPath();
  g.moveTo(r.x + c, r.y + r.h - 0.5);
  g.lineTo(r.x + r.w - c, r.y + r.h - 0.5);
  stroke(g, 1, 0x3a4652, 0.8);
  g.beginPath();
  g.moveTo(r.x + c, r.y + 0.5);
  g.lineTo(r.x + r.w - c, r.y + 0.5);
  stroke(g, 1, 0x000000, 0.6);
}

// --- emblems ---------------------------------------------------------------------------------------------------
/** A tree's figure in a 96-unit box centred at (48, 48); `k` scales it about the centre. */
function emblemFigure(g: Ctx, tree: TreeId, k: number): void {
  const acc = TREE_COLOR[tree];
  g.save();
  g.translate(48, 48);
  g.scale(k, k);
  g.translate(-48, -48);
  if (tree === 'doctrine') {
    g.beginPath();
    g.moveTo(48, 20);
    g.lineTo(72, 28);
    g.lineTo(70, 52);
    g.quadraticCurveTo(64, 68, 48, 78);
    g.quadraticCurveTo(32, 68, 26, 52);
    g.lineTo(24, 28);
    g.closePath();
    solid(g, 0x3a424c, 2);
    g.beginPath();
    g.moveTo(48, 20);
    g.lineTo(72, 28);
    g.lineTo(70, 52);
    g.quadraticCurveTo(64, 68, 48, 78);
    g.quadraticCurveTo(32, 68, 26, 52);
    g.lineTo(24, 28);
    g.closePath();
    line(g, 2.4, acc);
    star(g, 48, 34, 7, acc);
    for (let i = 0; i < 3; i++) chevron(g, 48, 48 + i * 8, 12, true, K.ink);
  } else if (tree === 'life') {
    glyphHex(g, 48, 58, 16);
    g.fillStyle = css(acc, 0.16);
    g.fill();
    glyphHex(g, 48, 58, 16);
    line(g, 2, acc);
    // A cell membrane: an open ring of beads round the hex, the gap where the sprout rises.
    g.beginPath();
    g.arc(48, 56, 30, -Math.PI * 0.32, Math.PI * 1.32);
    line(g, 1.6, K.steelLight);
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.32 + (i / 8) * Math.PI * 1.64;
      circle(g, 48 + Math.cos(a) * 30, 56 + Math.sin(a) * 30, 2.4);
      solid(g, i % 2 ? K.steelLight : acc, 1);
    }
    sprout(g, 48, 62, 30, acc);
  } else if (tree === 'precursor') {
    // A cut gear ring round a pearl shard.
    const teeth = 10;
    for (let i = 0; i < teeth; i++) {
      if (i === 2 || i === 7) continue;
      const a0 = (i / teeth) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / teeth - 0.12;
      g.beginPath();
      g.arc(48, 48, 30, a0, a1);
      g.arc(48, 48, 24, a1, a0, true);
      g.closePath();
      solid(g, i % 2 ? K.steel : 0x5a6470, 1.2);
      g.save();
      g.translate(48, 48);
      g.rotate((a0 + a1) / 2 + Math.PI / 2);
      g.beginPath();
      g.rect(-2.5, -35, 5, 6);
      g.fillStyle = css(acc);
      g.fill();
      g.restore();
    }
    shardGlyph(g, 48, 48, 15);
  } else {
    waves(g, 48, 56, 4, 12, acc, true);
    hull(g, 48, 62, 54, K.steel);
    circle(g, 48, 56, 2.6);
    g.fillStyle = css(acc);
    g.fill();
  }
  g.restore();
}

function paintEmblem(g: Ctx, tree: TreeId): void {
  const acc = TREE_COLOR[tree];
  chamfer(g, 4, 4, 88, 88, 14);
  fillGrad(g, 4, 92, SLATE_HI, WELL);
  chamfer(g, 4, 4, 88, 88, 14);
  stroke(g, 2.4, acc);
  chamfer(g, 9, 9, 78, 78, 11);
  stroke(g, 1, acc, 0.45);
  // a faint tree-colour glow behind the figure
  const gr = g.createRadialGradient(48, 48, 2, 48, 48, 38);
  gr.addColorStop(0, css(acc, 0.22));
  gr.addColorStop(1, css(acc, 0));
  g.fillStyle = gr;
  g.fillRect(9, 9, 78, 78);
  emblemFigure(g, tree, 0.92);
}

function paintMark(g: Ctx, tree: TreeId): void {
  g.save();
  g.scale(32 / 96, 32 / 96);
  emblemFigure(g, tree, 1.25);
  g.restore();
}

// --- node frames -----------------------------------------------------------------------------------------------
const FRAME_RIM: Readonly<Record<NodeFrameState, number>> = {
  locked: 0x5a6470,
  available: 0xe6e8ea,
  queued: 0xffb23e,
  running: 0x5cc8ff,
  done: 0x3fe07c,
  excluded: 0x7a4a48,
};

function badge(g: Ctx, x: number, y: number, col: number, draw: () => void): void {
  circle(g, x, y, 7);
  solid(g, col, 1.4);
  draw();
}

function paintFrame(g: Ctx, st: NodeFrameState): void {
  const { w, h } = NODE_FRAME;
  const rim = FRAME_RIM[st];
  const dim = st === 'locked' || st === 'excluded';
  chamfer(g, 2, 2, w - 4, h - 4, 9);
  if (st === 'done') fillGrad(g, 2, h - 2, 0x1e3a2c, 0x0e1a14);
  else if (dim) fillGrad(g, 2, h - 2, 0x10141a, 0x0a0d12);
  else fillGrad(g, 2, h - 2, SLATE_HI, SLATE);
  // bevel highlight
  g.beginPath();
  g.moveTo(11, 3.5);
  g.lineTo(w - 11, 3.5);
  stroke(g, 1, 0xffffff, dim ? 0.05 : 0.12);
  if (st === 'excluded') {
    g.save();
    chamfer(g, 2, 2, w - 4, h - 4, 9);
    g.clip();
    for (let i = -h; i < w; i += 7) {
      g.beginPath();
      g.moveTo(i, h);
      g.lineTo(i + h, 0);
      stroke(g, 1.2, 0x7a4a48, 0.22);
    }
    g.restore();
  }
  chamfer(g, 2, 2, w - 4, h - 4, 9);
  if (st === 'locked') g.setLineDash([4, 3]);
  stroke(g, st === 'available' || st === 'running' ? 2 : 1.8, rim, st === 'available' ? 0.9 : 1);
  g.setLineDash([]);
  if (st === 'available') {
    for (const [x, y, dx, dy] of [
      [2, 16, 0, -1],
      [w - 2, 16, 0, -1],
      [2, h - 16, 0, 1],
      [w - 2, h - 16, 0, 1],
    ] as const) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + dx * 3, y + dy * 3);
      stroke(g, 3, rim);
    }
  }
  if (st === 'running') {
    // corner brackets outside the rim
    for (const [x, y, sx, sy] of [
      [0.5, 0.5, 1, 1],
      [w - 0.5, 0.5, -1, 1],
      [0.5, h - 0.5, 1, -1],
      [w - 0.5, h - 0.5, -1, -1],
    ] as const) {
      g.beginPath();
      g.moveTo(x, y + sy * 12);
      g.lineTo(x, y);
      g.lineTo(x + sx * 12, y);
      stroke(g, 1.6, rim);
    }
    const b = PROGRESS_BAR;
    g.beginPath();
    g.roundRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2, 2);
    g.fillStyle = css(WELL);
    g.fill();
    stroke(g, 1, rim, 0.6);
  }
  if (st === 'queued') {
    const q = QUEUE_PLATE;
    chamfer(g, q.x, q.y, q.w, q.h, 3);
    solid(g, 0x3a2a10, 1);
    chamfer(g, q.x, q.y, q.w, q.h, 3);
    stroke(g, 1.2, rim);
  }
  if (st === 'done')
    badge(g, w - 11, h - 11, K.green, () => {
      poly(
        g,
        [
          [w - 14.5, h - 11],
          [w - 12, h - 8.5],
          [w - 7.5, h - 14],
        ],
        false,
      );
      stroke(g, 2, K.dark);
    });
  if (st === 'locked')
    badge(g, w - 11, h - 11, 0x3a424c, () => {
      g.beginPath();
      g.arc(w - 11, h - 13, 2.4, Math.PI, 0);
      stroke(g, 1.4, K.steelLight);
      g.beginPath();
      g.rect(w - 14, h - 13, 6, 5);
      g.fillStyle = css(K.steelLight);
      g.fill();
    });
  if (st === 'excluded')
    badge(g, w - 11, h - 11, 0x5a2a28, () => {
      for (const d of [-1, 1]) {
        g.beginPath();
        g.moveTo(w - 11 - 3, h - 11 - 3 * d);
        g.lineTo(w - 11 + 3, h - 11 + 3 * d);
        stroke(g, 1.8, 0xee6a5c);
      }
    });
}

function paintBreakthrough(g: Ctx): void {
  const { w, h } = NODE_FRAME;
  // hex badge, upper left, with a spike trace
  glyphHex(g, 11, 11, 8);
  solid(g, 0x2a1a10, 1.2);
  glyphHex(g, 11, 11, 8);
  stroke(g, 1.4, 0xff7a3a);
  poly(
    g,
    [
      [5, 12],
      [8, 12],
      [10, 6],
      [12, 16],
      [14, 10],
      [17, 10],
    ],
    false,
  );
  stroke(g, 1.4, 0xffd08a);
  // teal corner glints on the other three corners
  for (const [x, y] of [
    [w - 6, 6],
    [6, h - 6],
  ] as const) {
    burst(g, x, y, 3.5, K.seam, 4);
  }
  g.beginPath();
  g.moveTo(22, 2.5);
  g.lineTo(w - 12, 2.5);
  stroke(g, 1, K.seam, 0.6);
}

// --- trust -----------------------------------------------------------------------------------------------------
function paintTrustTrack(g: Ctx, size: TrustMeterSize): void {
  const m = TRUST_METER[size];
  const b = m.bar;
  const wide = size === 'wide';
  if (wide) {
    chamfer(g, 0.5, 0.5, m.w - 1, m.h - 1, 4);
    g.fillStyle = css(SLATE, 0.92);
    g.fill();
    stroke(g, 1, RIM, 0.8);
  }
  g.beginPath();
  g.roundRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2, 2);
  g.fillStyle = css(WELL);
  g.fill();
  stroke(g, 1, 0x2a333d);
  const zone = (v0: number, v1: number, col: number, a: number): void => {
    g.beginPath();
    g.rect(b.x + (b.w * v0) / 100, b.y, (b.w * (v1 - v0)) / 100, b.h);
    g.fillStyle = css(col, a);
    g.fill();
  };
  zone(0, 30, TRUST_COLOR.low, 0.16);
  zone(30, 70, TRUST_COLOR.normal, 0.08);
  zone(70, 100, 0xffd27a, 0.14);
  // hatch in Low
  g.save();
  g.beginPath();
  g.rect(b.x, b.y, (b.w * 30) / 100, b.h);
  g.clip();
  for (let x = b.x - b.h; x < b.x + (b.w * 30) / 100; x += 4) {
    g.beginPath();
    g.moveTo(x, b.y + b.h);
    g.lineTo(x + b.h, b.y);
    stroke(g, 0.8, TRUST_COLOR.low, 0.35);
  }
  g.restore();
  // notches at 30 and 70
  for (const v of [30, 70]) {
    const x = Math.round(b.x + (b.w * v) / 100) + 0.5;
    g.beginPath();
    g.moveTo(x, b.y - (wide ? 4 : 2));
    g.lineTo(x, b.y + b.h + (wide ? 4 : 2));
    stroke(g, wide ? 1.4 : 1, K.ink, 0.85);
  }
  if (wide) {
    // quarter ticks under the bar
    for (const v of [0, 10, 20, 40, 50, 60, 80, 90, 100]) {
      const x = Math.round(b.x + (b.w * v) / 100) + 0.5;
      g.beginPath();
      g.moveTo(x, b.y + b.h + 2);
      g.lineTo(x, b.y + b.h + 4);
      stroke(g, 1, 0x93a0aa, 0.6);
    }
  }
}

function paintTrustFill(g: Ctx, level: TrustLevel, size: TrustMeterSize): void {
  const b = TRUST_METER[size].bar;
  const col = TRUST_COLOR[level];
  const gr = g.createLinearGradient(0, 0, 0, b.h);
  gr.addColorStop(0, css(col));
  gr.addColorStop(1, css(col, 0.7));
  g.fillStyle = gr;
  g.fillRect(0, 0, b.w, b.h);
  g.fillStyle = css(0xffffff, 0.3);
  g.fillRect(0, 0, b.w, Math.max(1, b.h * 0.25));
  // the 30 and 70 notches show through the fill (it is drawn over the track)
  for (const v of [30, 70]) {
    g.fillStyle = css(K.dark, 0.55);
    g.fillRect(Math.round((b.w * v) / 100) - 0.5, 0, 1.2, b.h);
  }
}

function paintTrustNeedle(g: Ctx): void {
  poly(g, [
    [1, 1],
    [7, 1],
    [4, 7],
  ]);
  solid(g, K.ink, 0.8);
}

function paintTrustBadge(g: Ctx, b: TrustBadge): void {
  const col = b === 'silent' ? 0x5a6168 : TRUST_COLOR[b];
  circle(g, 16, 16, 14);
  g.fillStyle = css(WELL);
  g.fill();
  circle(g, 16, 16, 14);
  stroke(g, 2, col);
  circle(g, 16, 16, 10.5);
  g.fillStyle = css(col, 0.22);
  g.fill();
  if (b === 'low') {
    chevron(g, 16, 12, 6, false, col);
    chevron(g, 16, 19, 6, false, col);
  } else if (b === 'high') {
    star(g, 16, 9, 4, 0xffd27a);
    chevron(g, 16, 17, 6, true, col);
    chevron(g, 16, 23, 6, true, col);
  } else if (b === 'normal') {
    g.beginPath();
    g.roundRect(8, 14, 16, 4, 1.5);
    solid(g, col, 1);
  } else {
    // a headset struck through
    g.beginPath();
    g.arc(16, 17, 7, Math.PI, 0);
    line(g, 2, 0xa0a8b0);
    for (const x of [9, 23]) {
      g.beginPath();
      g.roundRect(x - 2, 15, 4, 6, 1.5);
      solid(g, 0xa0a8b0, 1);
    }
    g.beginPath();
    g.moveTo(8, 24);
    g.lineTo(24, 8);
    line(g, 2, TRUST_COLOR.low);
  }
}

// --- briefing cards --------------------------------------------------------------------------------------------
function paintBriefing(g: Ctx, officer: Exclude<Officer, 'hale'>): void {
  const tree = OFFICER_TREE[officer];
  const acc = TREE_COLOR[tree];
  const { w, h } = BRIEFING_CARD;
  chamfer(g, 1, 1, w - 2, h - 2, 12);
  fillGrad(g, 0, h, 0x18202a, 0x0d1218);
  // tree emblem watermark behind the text column
  g.save();
  chamfer(g, 1, 1, w - 2, h - 2, 12);
  g.clip();
  g.globalAlpha = 0.07;
  g.translate(w - 110, h - 112);
  g.scale(1.25, 1.25);
  emblemFigure(g, tree, 1);
  g.restore();
  // rims
  chamfer(g, 1, 1, w - 2, h - 2, 12);
  stroke(g, 1.6, acc, 0.9);
  chamfer(g, 5, 5, w - 10, h - 10, 9);
  stroke(g, 0.8, acc, 0.25);
  // a header rule under the name in the officer colour
  g.beginPath();
  g.moveTo(NAME_SLOT.x, NAME_SLOT.y + NAME_SLOT.h + 1.5);
  g.lineTo(NAME_SLOT.x + NAME_SLOT.w, NAME_SLOT.y + NAME_SLOT.h + 1.5);
  stroke(g, 1, acc, 0.6);
  // the portrait well: recessed with an officer-colour frame and corner brackets
  const p = PORTRAIT_SLOT;
  g.beginPath();
  g.rect(p.x - 2, p.y - 2, p.w + 4, p.h + 4);
  g.fillStyle = css(WELL);
  g.fill();
  stroke(g, 1.2, acc, 0.75);
  for (const [x, y, sx, sy] of [
    [p.x - 4, p.y - 4, 1, 1],
    [p.x + p.w + 4, p.y - 4, -1, 1],
    [p.x - 4, p.y + p.h + 4, 1, -1],
    [p.x + p.w + 4, p.y + p.h + 4, -1, -1],
  ] as const) {
    g.beginPath();
    g.moveTo(x, y + sy * 10);
    g.lineTo(x, y);
    g.lineTo(x + sx * 10, y);
    stroke(g, 2, acc);
  }
  well(g, BADGE_SLOT, 3);
  well(g, NODE_SLOT, 5);
  // the line slot is open (text on the slate), marked by a faint left rule
  g.beginPath();
  g.moveTo(LINE_SLOT.x - 4.5, LINE_SLOT.y + 2);
  g.lineTo(LINE_SLOT.x - 4.5, LINE_SLOT.y + LINE_SLOT.h - 2);
  stroke(g, 1.4, acc, 0.5);
  // small status lights in the top right corner
  for (let i = 0; i < 3; i++) {
    circle(g, w - 14 - i * 7, 10, 1.6);
    g.fillStyle = css(i === 0 ? acc : 0x3a4652);
    g.fill();
  }
}

// --- dispatch --------------------------------------------------------------------------------------------------
const TREE_OF = new Map(RESEARCH_NODES.map((n) => [n.id, n.tree]));

/** Paints the texture under `key` at `s` px per nominal px. False if the key is not research art. */
export function paintResearchKey(g: Ctx, s: number, key: string): boolean {
  if (!key.startsWith('research.')) return false;
  const p = key.split('.');
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  let ok = true;
  if (p[1] === 'emblem') paintEmblem(g, p[2] as TreeId);
  else if (p[1] === 'mark') paintMark(g, p[2] as TreeId);
  else if (p[1] === 'node') {
    const tree = TREE_OF.get(p[2]!);
    ok = tree !== undefined && paintNodeGlyph(g, tree, p[2]!);
  } else if (key === 'research.frame.breakthrough') paintBreakthrough(g);
  else if (p[1] === 'frame') paintFrame(g, p[2] as NodeFrameState);
  else if (p[1] === 'trust' && p[2] === 'track') paintTrustTrack(g, p[3] as TrustMeterSize);
  else if (p[1] === 'trust' && p[2] === 'fill')
    paintTrustFill(g, p[3] as TrustLevel, p[4] as TrustMeterSize);
  else if (key === 'research.trust.needle') paintTrustNeedle(g);
  else if (p[1] === 'trust' && p[2] === 'badge') paintTrustBadge(g, p[3] as TrustBadge);
  else if (p[1] === 'briefing') paintBriefing(g, p[2] as Exclude<Officer, 'hale'>);
  else ok = false;
  g.restore();
  return ok;
}
