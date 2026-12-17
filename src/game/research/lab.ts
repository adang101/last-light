/**
 * Research art lab (art-lab.html?research=...): the research and trust contract on one sheet.
 *   research=trees | nodes | frames | trust | briefing | all   (scale with &s=, default 2)
 * `nodes` shows every glyph in its tree's row; `frames` one glyph per tree in every state (with the look, the queue
 * plate, a half-filled progress bar and the breakthrough overlay); `briefing` composes each card with its portrait,
 * badge, meter and a recommended node, as the UI would (text stand-ins drawn as bars).
 */
import { RESEARCH_NODES } from '../../data/research';
import { storyKeys, storyTextures } from '../story/art';
import { paintStoryKey } from '../story/paint';
import {
  BADGE_SLOT,
  BRIEFING_EXPRESSION,
  BRIEFING_OFFICERS,
  ICON_SLOT,
  LINE_SLOT,
  NAME_SLOT,
  NODE_ICON_LOOK,
  NODE_SLOT,
  NODE_STATES,
  OFFICER_PORTRAIT,
  PORTRAIT_SLOT,
  PROGRESS_BAR,
  QUEUE_PLATE,
  TREE_COLOR,
  TRUST_BADGES,
  TRUST_LEVELS,
  TRUST_METER,
  TRUST_METER_SIZES,
  TRUST_SLOT,
  researchKeys,
  researchTextures,
  type NodeFrameState,
  type TrustBadge,
} from './art';
import { OFFICER_TREE, paintResearchKey } from './paint';

type G = CanvasRenderingContext2D;
const TREES = ['doctrine', 'life', 'precursor', 'signals'] as const;

function tex(key: string, s: number): HTMLCanvasElement {
  const t =
    researchTextures().find((x) => x.key === key) ?? storyTextures().find((x) => x.key === key)!;
  const c = document.createElement('canvas');
  c.width = Math.round(t.w * s);
  c.height = Math.round(t.h * s);
  const g = c.getContext('2d') as G;
  if (!paintResearchKey(g, s, key)) paintStoryKey(g, s, key);
  return c;
}

/** A node in a state, composed as the UI would: frame, glyph with its look, overlays. */
function nodeTile(id: string, st: NodeFrameState, s: number, progress = 0.45): HTMLCanvasElement {
  const c = tex(researchKeys.frame(st), s);
  const g = c.getContext('2d') as G;
  const look = NODE_ICON_LOOK[st];
  g.globalAlpha = look.alpha;
  if (look.tint !== 0xffffff) g.filter = 'grayscale(1)';
  g.drawImage(tex(researchKeys.node(id), s), ICON_SLOT.x * s, ICON_SLOT.y * s);
  g.filter = 'none';
  g.globalAlpha = 1;
  const def = RESEARCH_NODES.find((n) => n.id === id)!;
  if (def.tree === 'precursor') g.drawImage(tex(researchKeys.breakthrough, s), 0, 0);
  if (st === 'running') {
    g.fillStyle = '#5cc8ff';
    g.fillRect(
      PROGRESS_BAR.x * s,
      PROGRESS_BAR.y * s,
      PROGRESS_BAR.w * progress * s,
      PROGRESS_BAR.h * s,
    );
  }
  if (st === 'queued') {
    g.fillStyle = '#ffb23e';
    g.font = `bold ${11 * s}px sans-serif`;
    g.textAlign = 'center';
    g.fillText('2', (QUEUE_PLATE.x + QUEUE_PLATE.w / 2) * s, (QUEUE_PLATE.y + 12) * s);
  }
  return c;
}

function meter(value: number, s: number): HTMLCanvasElement {
  const m = TRUST_METER.wide;
  const c = tex(researchKeys.trustTrack('wide'), s);
  const g = c.getContext('2d') as G;
  const level = value >= 70 ? 'high' : value < 30 ? 'low' : 'normal';
  const fill = tex(researchKeys.trustFill(level, 'wide'), s);
  const w = (m.bar.w * value) / 100;
  g.drawImage(fill, 0, 0, w * s, m.bar.h * s, m.bar.x * s, m.bar.y * s, w * s, m.bar.h * s);
  g.drawImage(tex(researchKeys.trustNeedle, s), (m.bar.x + w - 4) * s, (m.bar.y - 7) * s);
  return c;
}

function briefing(
  o: (typeof BRIEFING_OFFICERS)[number],
  value: number,
  s: number,
): HTMLCanvasElement {
  const badge: TrustBadge =
    value <= 10 ? 'silent' : value >= 70 ? 'high' : value < 30 ? 'low' : 'normal';
  const c = tex(researchKeys.briefing(o), s);
  const g = c.getContext('2d') as G;
  const col = `#${TREE_COLOR[OFFICER_TREE[o]].toString(16).padStart(6, '0')}`;
  g.drawImage(
    tex(storyKeys.portrait(OFFICER_PORTRAIT[o], BRIEFING_EXPRESSION[badge]), s),
    PORTRAIT_SLOT.x * s,
    PORTRAIT_SLOT.y * s,
  );
  g.drawImage(
    tex(researchKeys.trustBadge(badge), s),
    (BADGE_SLOT.x + 2) * s,
    BADGE_SLOT.y * s,
    24 * s,
    24 * s,
  );
  const bar = (x: number, y: number, w: number, h: number, fill: string): void => {
    g.fillStyle = fill;
    g.fillRect(x * s, y * s, w * s, h * s);
  };
  bar(BADGE_SLOT.x + 32, BADGE_SLOT.y + 9, 50, 6, 'rgba(230,232,234,0.6)');
  bar(NAME_SLOT.x, NAME_SLOT.y + 5, 120, 11, col);
  for (let i = 0; i < 4; i++)
    bar(LINE_SLOT.x, LINE_SLOT.y + 4 + i * 14, i === 3 ? 96 : 172, 6, 'rgba(230,232,234,0.55)');
  const tree = OFFICER_TREE[o];
  const id = RESEARCH_NODES.find((n) => n.tree === tree && n.tier === 2)!.id;
  g.drawImage(
    nodeTile(id, 'available', s),
    (NODE_SLOT.x + 2) * s,
    (NODE_SLOT.y + 2) * s,
    52 * s,
    52 * s,
  );
  bar(NODE_SLOT.x + 62, NODE_SLOT.y + 16, 96, 8, 'rgba(230,232,234,0.8)');
  bar(NODE_SLOT.x + 62, NODE_SLOT.y + 30, 70, 6, 'rgba(147,160,170,0.6)');
  g.drawImage(meter(value, s), TRUST_SLOT.x * s, TRUST_SLOT.y * s);
  return c;
}

export function researchLab(out: HTMLElement, params: URLSearchParams): void {
  const t0 = performance.now();
  const mode = params.get('research') ?? 'all';
  const s = Number(params.get('s') ?? 2);
  const rows: HTMLCanvasElement[][] = [];
  const all = mode === 'all';
  if (mode === 'trees' || all) {
    rows.push(TREES.map((t) => tex(researchKeys.emblem(t), s)));
    rows.push(TREES.map((t) => tex(researchKeys.mark(t), s)));
  }
  if (mode === 'nodes' || all)
    for (const t of TREES)
      rows.push([
        tex(researchKeys.mark(t), s),
        ...RESEARCH_NODES.filter((n) => n.tree === t).map((n) => nodeTile(n.id, 'available', s)),
      ]);
  if (mode === 'glyphs')
    for (const t of TREES)
      rows.push(
        RESEARCH_NODES.filter((n) => n.tree === t).map((n) => tex(researchKeys.node(n.id), s)),
      );
  if (mode === 'frames' || all) {
    rows.push([
      ...NODE_STATES.map((st) => tex(researchKeys.frame(st), s)),
      tex(researchKeys.breakthrough, s),
    ]);
    for (const t of TREES) {
      const id = RESEARCH_NODES.find((n) => n.tree === t && n.tier === 2)!.id;
      rows.push(NODE_STATES.map((st) => nodeTile(id, st, s)));
    }
  }
  if (mode === 'trust' || all) {
    for (const size of TRUST_METER_SIZES)
      rows.push([
        tex(researchKeys.trustTrack(size), s),
        ...TRUST_LEVELS.map((l) => tex(researchKeys.trustFill(l, size), s)),
      ]);
    rows.push([5, 22, 30, 50, 69, 70, 92].map((v) => meter(v, s)));
    rows.push([
      ...TRUST_BADGES.map((b) => tex(researchKeys.trustBadge(b), s)),
      tex(researchKeys.trustNeedle, s),
    ]);
  }
  if (mode === 'briefing' || all) {
    const values = [82, 50, 22, 8];
    rows.push(BRIEFING_OFFICERS.slice(0, 2).map((o, i) => briefing(o, values[i]!, s)));
    rows.push(BRIEFING_OFFICERS.slice(2).map((o, i) => briefing(o, values[i + 2]!, s)));
    if (params.get('frames') === '1')
      rows.push(BRIEFING_OFFICERS.map((o) => tex(researchKeys.briefing(o), s)));
  }
  const pad = 10 * s;
  const W = Math.max(...rows.map((r) => r.reduce((a, c) => a + c.width + pad, pad)));
  const H = rows.reduce((a, r) => a + Math.max(...r.map((c) => c.height)) + pad, pad);
  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = H;
  const g = sheet.getContext('2d') as G;
  g.fillStyle = '#1b2029';
  g.fillRect(0, 0, W, H);
  let y = pad;
  for (const r of rows) {
    let x = pad;
    for (const c of r) {
      g.drawImage(c, x, y);
      x += c.width + pad;
    }
    y += Math.max(...r.map((c) => c.height)) + pad;
  }
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
