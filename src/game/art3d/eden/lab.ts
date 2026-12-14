/**
 * Dev lab for Eden's war-table art (reach it with `art-lab.html?eden=...`):
 *  eden=map[&seed=..&vw=..&vh=..&art=2d&fog=0]  a generated 40-hex map composed per the art contract,
 *                                              fitted to a vw x vh view (default: the window)
 *  eden=sheet[&only=terrain|model|decal]       every texture as a contact sheet
 *  eden=load                                   run the real art source on a throw-away Phaser scene
 * `scale` is the bake scale (default edenScale(devicePixelRatio)), `zoom` multiplies the map's fit.
 */
import { generateEden } from '../../../shared/eden/generate';
import { HEX_DIRECTIONS, hexDistance, hexKey, range } from '../../../shared/eden/hex';
import type { EdenHex, FeatureId, ImprovementId } from '../../../shared/colony/types';
import {
  FRAMES,
  HEX_DIRS,
  HOSTILE_FEATURES,
  edenKeys,
  edenTextures,
  hexToScreen,
  terrainVariant,
  type EdenFrameName,
  type SettlementTier,
} from '../../eden/art';
import { drawEdenSpec, placeholderEdenSpecs } from '../../eden/placeholderArt';
import { Foundry } from '../foundry';
import { edenJobs, edenScale } from './bake';
import { EdenMats } from './mats';

type Baked = Map<string, HTMLCanvasElement>;
const frameOf = new Map(edenTextures().map((t) => [t.key, t.frame]));

async function bake3d(
  scale: number,
  filter: (frame: EdenFrameName) => boolean,
): Promise<{ imgs: Baked; ms: number; perJob: [string, number][] }> {
  const f = new Foundry();
  const M = new EdenMats();
  const imgs: Baked = new Map();
  const perJob: [string, number][] = [];
  const t0 = performance.now();
  for (const j of edenJobs()) {
    if (!filter(j.frame)) continue;
    const t = performance.now();
    imgs.set(j.key, j.run(f, M, scale));
    perJob.push([j.what, performance.now() - t]);
    await new Promise((r) => setTimeout(r, 0));
  }
  const ms = performance.now() - t0;
  M.dispose();
  f.dispose();
  return { imgs, ms, perJob };
}

function bake2d(scale: number): Baked {
  const imgs: Baked = new Map();
  for (const spec of placeholderEdenSpecs()) {
    const c = document.createElement('canvas');
    c.width = Math.round(spec.w * scale);
    c.height = Math.round(spec.h * scale);
    drawEdenSpec(
      c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D,
      scale,
      spec,
    );
    imgs.set(spec.key, c);
  }
  return imgs;
}

interface Placed {
  q: number;
  r: number;
  tier: SettlementTier;
  radius: number;
}

/** A sample map: the generator's region, a settlement at landing and an outpost, improvements and roads. */
function sampleMap(seed: number, fogOn: boolean) {
  const eden = generateEden(seed, 0);
  const at = new Map(eden.hexes.map((h) => [hexKey(h.q, h.r), h]));
  const settlements: Placed[] = [{ q: 0, r: 0, tier: 2, radius: 2 }];
  // An outpost three hexes out, on a plain hex away from the hostile features.
  const hostile = eden.hexes.filter((h) => h.feature && HOSTILE_FEATURES.includes(h.feature));
  const outpost = eden.hexes
    .filter(
      (h) => hexDistance(h, { q: 0, r: 0 }) === 3 && !h.feature && !h.river && h.terrain !== 'ash',
    )
    .sort(
      (a, b) =>
        Math.min(...hostile.map((x) => hexDistance(b, x))) -
        Math.min(...hostile.map((x) => hexDistance(a, x))),
    )[0];
  if (outpost) settlements.push({ q: outpost.q, r: outpost.r, tier: 1, radius: 1 });
  const improvement = new Map<string, ImprovementId | 'construction'>();
  const give = (pred: (h: EdenHex) => boolean, what: ImprovementId | 'construction') => {
    const h = eden.hexes.find(
      (x) =>
        pred(x) &&
        !x.feature &&
        !improvement.has(hexKey(x.q, x.r)) &&
        !settlements.some((s) => s.q === x.q && s.r === x.r) &&
        hexDistance(x, { q: 0, r: 0 }) <= 2,
    );
    if (h) improvement.set(hexKey(h.q, h.r), what);
  };
  give((h) => h.terrain === 'flats' && h.river, 'farm');
  give((h) => h.terrain === 'flats' && h.river, 'farm');
  give((h) => h.terrain === 'canyon' || h.terrain === 'mountains', 'mine');
  give((h) => hexDistance(h, { q: 0, r: 0 }) === 1 && h.terrain !== 'ash', 'habitat');
  give((h) => h.terrain === 'mountains', 'sensor_mast');
  give((h) => h.terrain !== 'mountains' && h.terrain !== 'ash', 'landing_pad');
  give((h) => h.terrain === 'canyon', 'construction');
  const ruin = eden.hexes.find((h) => h.feature === 'ruin');
  if (ruin) improvement.set(hexKey(ruin.q, ruin.r), 'dig_site');
  // A road from landing towards the outpost.
  const road = new Set<string>();
  if (outpost) {
    let cur = { q: outpost.q, r: outpost.r };
    road.add(hexKey(cur.q, cur.r));
    while (hexDistance(cur, { q: 0, r: 0 }) > 0) {
      const next = HEX_DIRECTIONS.map((d) => ({ q: cur.q + d.q, r: cur.r + d.r }))
        .filter((n) => at.has(hexKey(n.q, n.r)))
        .sort((a, b) => hexDistance(a, { q: 0, r: 0 }) - hexDistance(b, { q: 0, r: 0 }))[0]!;
      cur = next;
      road.add(hexKey(cur.q, cur.r));
    }
  }
  const owner = (q: number, r: number): number => {
    let best = -1;
    let bd = Infinity;
    settlements.forEach((s, i) => {
      const d = hexDistance(s, { q, r });
      if (d <= s.radius && d < bd) {
        best = i;
        bd = d;
      }
    });
    return best;
  };
  const foundry = eden.hexes.find((h) => h.feature === 'foundry');
  const zone = new Set<string>();
  if (foundry)
    for (const c of range(foundry, 2)) if (at.has(hexKey(c.q, c.r))) zone.add(hexKey(c.q, c.r));
  for (const h of eden.hexes) {
    const d = hexDistance(h, { q: 0, r: 0 });
    h.revealed =
      !fogOn || d <= 2 || !!h.feature || owner(h.q, h.r) >= 0 || ((h.q * 7 + h.r * 3) & 3) !== 0;
  }
  return { eden, at, settlements, improvement, road, owner, zone };
}

function drawMap(
  imgs: Baked,
  vw: number,
  vh: number,
  dpr: number,
  seed: number,
  fogOn: boolean,
  zoomMul: number,
): HTMLCanvasElement {
  const m = sampleMap(seed, fogOn);
  const pts = m.eden.hexes.map((h) => hexToScreen(h.q, h.r));
  const T = FRAMES.tile;
  const x0 = Math.min(...pts.map((p) => p.x)) - T.anchor.x;
  const x1 = Math.max(...pts.map((p) => p.x)) + (T.w - T.anchor.x);
  const y0 = Math.min(...pts.map((p) => p.y)) - T.anchor.y;
  const y1 = Math.max(...pts.map((p) => p.y)) + (T.h - T.anchor.y);
  const zoom = Math.min((vw - 16) / (x1 - x0), (vh - 16) / (y1 - y0)) * zoomMul;
  const c = document.createElement('canvas');
  c.width = Math.round(vw * dpr);
  c.height = Math.round(vh * dpr);
  c.style.width = `${vw}px`;
  c.style.height = `${vh}px`;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingQuality = 'high';
  g.scale(dpr, dpr);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  g.translate(vw / 2, vh / 2);
  g.scale(zoom, zoom);
  g.translate(-cx, -cy);
  const draw = (key: string, x: number, y: number, alpha = 1) => {
    const im = imgs.get(key);
    const fr = FRAMES[frameOf.get(key) ?? 'decal'];
    if (!im) return;
    g.globalAlpha = alpha;
    g.drawImage(im, x - fr.anchor.x, y - fr.anchor.y, fr.w, fr.h);
    g.globalAlpha = 1;
  };
  // Backdrop, stretched to cover the view.
  const B = FRAMES.backdrop;
  const cover = Math.max(vw / zoom / B.w, vh / zoom / B.h, 1);
  const bd = imgs.get(edenKeys.backdrop);
  if (bd) g.drawImage(bd, cx - (B.w * cover) / 2, cy - (B.h * cover) / 2, B.w * cover, B.h * cover);
  const hexes = [...m.eden.hexes].sort((a, b) => a.r - b.r || a.q - b.q);
  const selected = hexes.find((h) => h.feature === 'relay') ?? hexes[0]!;
  const hover = hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 2 && h.revealed && !h.feature);
  const isRiver = (q: number, r: number) => m.at.get(hexKey(q, r))?.river === true;
  for (const h of hexes) {
    const { x, y } = hexToScreen(h.q, h.r);
    const key = hexKey(h.q, h.r);
    if (!h.revealed) {
      draw(edenKeys.fog((h.q + h.r) & 1), x, y);
      continue;
    }
    const sIdx = m.settlements.findIndex((s) => s.q === h.q && s.r === h.r);
    const imp = m.improvement.get(key);
    const carries = sIdx >= 0 || !!h.feature || (imp !== undefined && imp !== 'dig_site');
    const site = carries || (h.river && h.terrain !== 'flats');
    draw(
      site ? edenKeys.site(h.terrain) : edenKeys.terrain(h.terrain, terrainVariant(h.q, h.r)),
      x,
      y,
    );
    const own = m.owner(h.q, h.r);
    if (own >= 0) draw(edenKeys.borderFill, x, y);
    if (m.zone.has(key)) draw(edenKeys.zoneFill, x, y);
    if (h.river) {
      const arms: number[] = [];
      for (let d = 0; d < HEX_DIRS; d++) {
        const n = HEX_DIRECTIONS[d]!;
        if (isRiver(h.q + n.q, h.r + n.r)) arms.push(d);
      }
      if (arms.length === 1) arms.push((arms[0]! + 3) % 6);
      for (const d of arms) draw(edenKeys.river(d), x, y);
    }
    if (m.road.has(key)) {
      draw(edenKeys.roadHub, x, y);
      for (let d = 0; d < HEX_DIRS; d++) {
        const n = HEX_DIRECTIONS[d]!;
        const nk = hexKey(h.q + n.q, h.r + n.r);
        if (m.road.has(nk)) draw(edenKeys.road(d), x, y);
      }
    }
    for (let d = 0; d < HEX_DIRS; d++) {
      const n = HEX_DIRECTIONS[d]!;
      const nq = h.q + n.q;
      const nr = h.r + n.r;
      if (own >= 0 && m.owner(nq, nr) !== own) draw(edenKeys.border(d), x, y);
      if (m.zone.has(key) && !m.zone.has(hexKey(nq, nr))) draw(edenKeys.zone(d), x, y);
    }
    if (imp === 'mine' || h.feature === 'foundry') draw(edenKeys.pulse, x, y, 0.45);
    if (sIdx >= 0) draw(edenKeys.settlement(m.settlements[sIdx]!.tier), x, y);
    else if (h.feature && imp !== 'dig_site') draw(edenKeys.feature(h.feature as FeatureId), x, y);
    else if (imp === 'construction') draw(edenKeys.construction, x, y);
    else if (imp) draw(edenKeys.improvement(imp), x, y);
    if (h === selected) draw(edenKeys.select, x, y);
    if (h === hover) draw(edenKeys.hover, x, y);
  }
  // The shuttle, inbound over the landing pad (or the landing hex).
  const padKey = [...m.improvement].find(([, v]) => v === 'landing_pad')?.[0];
  const pad = padKey ? m.at.get(padKey) : undefined;
  const sp = hexToScreen(pad?.q ?? 0, pad?.r ?? 0);
  draw(edenKeys.shuttle, sp.x + 18, sp.y + 10);
  return c;
}

function sheet(imgs: Baked, keys: string[], maxW: number): HTMLCanvasElement {
  const pad = 6;
  const items = keys.map((k) => imgs.get(k)).filter((x): x is HTMLCanvasElement => !!x);
  const w = Math.max(...items.map((i) => i.width)) + pad;
  const h = Math.max(...items.map((i) => i.height)) + pad;
  const cols = Math.max(1, Math.floor(maxW / w));
  const c = document.createElement('canvas');
  c.width = w * cols;
  c.height = h * Math.ceil(items.length / cols);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#0d141b';
  g.fillRect(0, 0, c.width, c.height);
  items.forEach((it, i) => g.drawImage(it, (i % cols) * w, Math.floor(i / cols) * h));
  return c;
}

/** `eden=load`: run the real art source on a throw-away Phaser scene and check every key. */
async function loadCheck(out: HTMLElement, params: URLSearchParams): Promise<void> {
  const Phaser = (await import('phaser')).default;
  const mod = await import('./index');
  const dpr = Number(params.get('dpr') ?? 1);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    width: 64,
    height: 64,
    parent: out,
    banner: false,
  });
  await new Promise<void>((r) => game.events.once('ready', () => r()));
  const scene = game.scene.add('probe', new Phaser.Scene('probe'), true) as Phaser.Scene;
  const t0 = performance.now();
  await mod.eden3dArt.load(scene, dpr);
  const ms = performance.now() - t0;
  const missing = edenTextures()
    .map((t) => t.key)
    .filter((k) => !scene.textures.exists(k));
  const w = window as unknown as Record<string, unknown>;
  w.labInfo = { ms, keys: edenTextures().length, missing, report: mod.lastEdenBake };
  w.labDone = ms;
}

export async function edenLab(out: HTMLElement, params: URLSearchParams): Promise<void> {
  const mode = params.get('eden') ?? 'map';
  if (mode === 'load') return loadCheck(out, params);
  const dpr = window.devicePixelRatio || 1;
  const scale = Number(params.get('scale') ?? edenScale(dpr));
  const flat = params.get('art') === '2d';
  const only = params.get('only') as EdenFrameName | null;
  const want = (fr: EdenFrameName) =>
    mode === 'map' || !only || fr === only || (only === 'model' && fr === 'shuttle');
  let imgs: Baked;
  let info: Record<string, unknown>;
  if (flat) {
    const t0 = performance.now();
    imgs = bake2d(scale);
    info = { ms: performance.now() - t0, jobs: imgs.size };
  } else {
    const r = await bake3d(scale, want);
    imgs = r.imgs;
    info = {
      ms: r.ms,
      jobs: r.perJob.length,
      gpuMs: r.perJob
        .filter(([w]) => /^(terrain|feature|improvement|settlement|construction|shuttle)/.test(w))
        .reduce((a, [, t]) => a + t, 0),
      slowest: r.perJob.sort((a, b) => b[1] - a[1]).slice(0, 6),
    };
  }
  document.body.style.margin = '0';
  let result: HTMLCanvasElement;
  if (mode === 'map') {
    const vw = Number(params.get('vw') ?? window.innerWidth);
    const vh = Number(params.get('vh') ?? window.innerHeight);
    result = drawMap(
      imgs,
      vw,
      vh,
      dpr,
      Number(params.get('seed') ?? 7),
      params.get('fog') !== '0',
      Number(params.get('zoom') ?? 1),
    );
  } else {
    const keys = edenTextures()
      .filter((t) => !only || t.frame === only || (only === 'model' && t.frame === 'shuttle'))
      .filter((t) => t.frame !== 'backdrop' || only === 'backdrop')
      .map((t) => t.key);
    result = sheet(imgs, keys, Number(params.get('width') ?? 1800));
  }
  out.appendChild(result);
  const w = window as unknown as Record<string, unknown>;
  w.labInfo = info;
  w.labDone = info.ms;
}
