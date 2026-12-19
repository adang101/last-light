/**
 * Dev lab for Eden's war-table art (reach it with `art-lab.html?eden=...`):
 *  eden=map[&seed=..&vw=..&vh=..&art=2d&fog=0]  a generated 40-hex map composed per the art contract,
 *                                              fitted to a vw x vh view (default: the window), with a
 *                                              sample mission of each kind (squad, dropship, routes,
 *                                              targets, intel, a battle beacon)
 *  eden=sheet[&only=terrain|model|decal|marker|glyph|card|icon|missions|aegis|story]  every texture as a
 *                                              contact sheet (`missions`: the war-table mission pieces;
 *                                              `aegis`: the M3d pieces). The map also shows the Aegis's
 *                                              answer: Walls, a Turret Nest, a Contested hex, an inbound
 *                                              counterattack and a landed strike force.
 *  eden=load                                   run the real art source on a throw-away Phaser scene
 * `scale` is the bake scale (default edenScale(devicePixelRatio)), `zoom` multiplies the map's fit.
 */
import { generateEden } from '../../../shared/eden/generate';
import { HEX_DIRECTIONS, hexDistance, hexKey } from '../../../shared/eden/hex';
import type {
  EdenHex,
  ImprovementId,
  IntelLevel,
  MissionKind,
  MissionStatus,
} from '../../../shared/colony/types';
import { PALETTE } from '../../ui/theme';
import {
  AEGIS_INK,
  FRAMES,
  HOSTILE_FEATURES,
  edenKeys,
  edenTextures,
  hexToScreen,
  type EdenFrameName,
  type SettlementTier,
} from '../../eden/art';
import { planMap } from '../../eden/mapPlan';
import { drawEdenSpec, placeholderEdenSpecs } from '../../eden/placeholderArt';
import { Foundry } from '../foundry';
import { edenJobs, edenScale } from './bake';
import { EdenMats } from './mats';

type Baked = Map<string, HTMLCanvasElement>;
/** The war-table mission pieces (`only=missions`). */
const MISSION_KEY = /^eden\.(squad|dropship|target|intel|route|beacon|pod)\b/;
/** The Aegis's answer (`only=aegis`). */
const AEGIS_KEY =
  /^eden\.(wall|contested|attack|aegis|intercept|order|upgrade|icon|alert|improvement\.(wall|turret_nest))\b/;
/** Act I's story pieces and the M4a salvage pieces (`only=story`). */
const STORY_KEY = /^eden\.(story|beacon\.story|salvage)\b/;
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
  // The Aegis answers (M3d): a Turret Nest inside, two Walls on the edge of the Landfall's land.
  give((h) => hexDistance(h, { q: 0, r: 0 }) === 1 && h.terrain !== 'ash', 'turret_nest');
  give((h) => hexDistance(h, { q: 0, r: 0 }) === 2 && h.r >= 1 && h.terrain !== 'ash', 'wall');
  give((h) => hexDistance(h, { q: 0, r: 0 }) === 2 && h.r <= -1 && h.terrain !== 'ash', 'wall');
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
  for (const h of eden.hexes) {
    const d = hexDistance(h, { q: 0, r: 0 });
    h.revealed =
      !fogOn || d <= 2 || !!h.feature || owner(h.q, h.r) >= 0 || ((h.q * 7 + h.r * 3) & 3) !== 0;
  }
  return { eden, at, settlements, improvement, road, owner };
}

type Hex = { q: number; r: number };

interface SampleMission {
  kind: MissionKind;
  target: Hex;
  status: MissionStatus;
  intel: IntelLevel;
  /** Hexes from the origin to the target (ground legs). */
  route: Hex[];
  /** On the ground at this hex (en route). */
  squadAt?: Hex;
  /** In the dropship, this fraction of the way from the origin to the target. */
  flying?: number;
  tint?: number;
}

/** A greedy hex path from a to b through the map's hexes. */
function pathTo(at: Map<string, EdenHex>, a: Hex, b: Hex): Hex[] {
  const out: Hex[] = [a];
  let cur = a;
  while (hexDistance(cur, b) > 0 && out.length < 20) {
    const next = HEX_DIRECTIONS.map((d) => ({ q: cur.q + d.q, r: cur.r + d.r }))
      .filter((n) => at.has(hexKey(n.q, n.r)))
      .sort((x, y) => hexDistance(x, b) - hexDistance(y, b))[0];
    if (!next) break;
    cur = next;
    out.push(cur);
  }
  return out;
}

/**
 * The lab's missions, one of each kind: an assault on a hostile site awaiting battle (amber, full intel), a
 * capture en route on foot (blue route, partial intel), a scout by dropship towards the fog, and a gather
 * target not yet launched (white).
 */
function sampleMissions(m: ReturnType<typeof sampleMap>, hexes: EdenHex[]): SampleMission[] {
  const home = { q: 0, r: 0 };
  const taken = new Set(m.settlements.map((s) => hexKey(s.q, s.r)));
  const free = (h: EdenHex) => !taken.has(hexKey(h.q, h.r)) && !m.improvement.has(hexKey(h.q, h.r));
  const out: SampleMission[] = [];
  const hostile = hexes
    .filter((h) => h.feature && HOSTILE_FEATURES.includes(h.feature))
    .sort((a, b) => hexDistance(a, home) - hexDistance(b, home))[0];
  if (hostile)
    out.push({
      kind: 'assault',
      target: hostile,
      status: 'awaiting_battle',
      intel: 'full',
      route: [],
      tint: PALETTE.amber,
    });
  const site =
    hexes
      .filter((h) => h.feature && h.feature !== 'ruin' && !HOSTILE_FEATURES.includes(h.feature))
      .filter((h) => hexDistance(h, home) >= 2)
      .sort((a, b) => hexDistance(b, home) - hexDistance(a, home))[0] ??
    hexes.find((h) => h.revealed && free(h) && hexDistance(h, home) === 3);
  if (site) {
    const route = pathTo(m.at, home, site);
    out.push({
      kind: 'capture',
      target: site,
      status: 'outbound',
      intel: 'partial',
      route,
      squadAt: route[Math.max(1, Math.floor(route.length / 2))],
      tint: PALETTE.squad,
    });
  }
  const far = hexes
    .filter((h) => !h.revealed && free(h))
    .sort((a, b) => hexDistance(b, home) - hexDistance(a, home))[0];
  if (far)
    out.push({
      kind: 'scout',
      target: far,
      status: 'outbound',
      intel: 'none',
      route: [home],
      flying: 0.55,
      tint: PALETTE.squad,
    });
  const field = hexes.find(
    (h) =>
      h.revealed &&
      free(h) &&
      !h.feature &&
      hexDistance(h, home) === 2 &&
      !out.some((o) => o.route.some((x) => x.q === h.q && x.r === h.r)),
  );
  if (field)
    out.push({ kind: 'gather', target: field, status: 'outbound', intel: 'partial', route: [] });
  return out;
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
  const tintCache = new Map<string, HTMLCanvasElement>();
  /** The scene's `setTint`: multiply the white art by a colour, keeping its alpha. */
  const drawTinted = (key: string, x: number, y: number, tint?: number) => {
    const im = imgs.get(key);
    if (!im || tint === undefined) return draw(key, x, y);
    const ck = `${key}|${tint}`;
    let t = tintCache.get(ck);
    if (!t) {
      t = document.createElement('canvas');
      t.width = im.width;
      t.height = im.height;
      const tg = t.getContext('2d') as CanvasRenderingContext2D;
      tg.drawImage(im, 0, 0);
      tg.globalCompositeOperation = 'multiply';
      tg.fillStyle = `#${tint.toString(16).padStart(6, '0')}`;
      tg.fillRect(0, 0, t.width, t.height);
      tg.globalCompositeOperation = 'destination-in';
      tg.drawImage(im, 0, 0);
      tintCache.set(ck, t);
    }
    const fr = FRAMES[frameOf.get(key) ?? 'decal'];
    g.drawImage(t, x - fr.anchor.x, y - fr.anchor.y, fr.w, fr.h);
  };
  // Backdrop, stretched to cover the view.
  const B = FRAMES.backdrop;
  const cover = Math.max(vw / zoom / B.w, vh / zoom / B.h, 1);
  const bd = imgs.get(edenKeys.backdrop);
  if (bd) g.drawImage(bd, cx - (B.w * cover) / 2, cy - (B.h * cover) / 2, B.w * cover, B.h * cover);
  const hexes = [...m.eden.hexes].sort((a, b) => a.r - b.r || a.q - b.q);
  const selected = hexes.find((h) => h.feature === 'relay') ?? hexes[0]!;
  const hover = hexes.find((h) => hexDistance(h, { q: 0, r: 0 }) === 2 && h.revealed && !h.feature);
  // The scene's own composition: the lab only feeds it the sample map.
  const building = new Set<string>();
  const placed = m.eden.hexes.map((h): EdenHex => {
    const imp = m.improvement.get(hexKey(h.q, h.r));
    if (imp === 'construction') building.add(hexKey(h.q, h.r));
    return imp && imp !== 'construction' ? { ...h, improvement: imp } : { ...h };
  });
  // A Contested hex on the Landfall's rim, away from the walls.
  const contested = placed.find(
    (h) =>
      hexDistance(h, { q: 0, r: 0 }) === 2 &&
      !h.improvement &&
      !h.feature &&
      h.revealed &&
      !building.has(hexKey(h.q, h.r)) &&
      m.owner(h.q, h.r) === 0,
  );
  if (contested) contested.contested = { left: 120, force: 6 };
  const plans = planMap({
    hexes: placed,
    settlements: m.settlements.map((s, i) => ({
      q: s.q,
      r: s.r,
      held: m.eden.hexes.filter((h) => m.owner(h.q, h.r) === i).map((h) => hexKey(h.q, h.r)),
    })),
    building,
    roads: m.road,
  });
  // Missions on the table: per hex, intel -> route arms -> target go under the model; markers on top.
  const ms = sampleMissions(m, hexes);
  const over = new Map<string, { key: string; tint?: number }[]>();
  const put = (q: number, r: number, key: string, tint?: number) => {
    const k = hexKey(q, r);
    if (!over.has(k)) over.set(k, []);
    over.get(k)!.push({ key, tint });
  };
  for (const mi of ms)
    if (mi.intel !== 'none') put(mi.target.q, mi.target.r, edenKeys.intel(mi.intel));
  for (const mi of ms)
    for (let i = 0; i + 1 < mi.route.length; i++) {
      const a = mi.route[i]!;
      const b = mi.route[i + 1]!;
      const d = HEX_DIRECTIONS.findIndex((x) => x.q === b.q - a.q && x.r === b.r - a.r);
      put(a.q, a.r, edenKeys.route(d), PALETTE.squad);
      put(b.q, b.r, edenKeys.route((d + 3) % 6), PALETTE.squad);
    }
  for (const mi of ms) put(mi.target.q, mi.target.r, edenKeys.target(mi.kind), mi.tint);
  // Precursor salvage (M4a): every Dig Site and vault hex shows the salvage-site decal; one pops a pickup.
  const salvageHexes = placed.filter(
    (h) => h.revealed && (h.improvement === 'dig_site' || h.feature === 'vault'),
  );
  for (const h of salvageHexes) put(h.q, h.r, edenKeys.salvageSite);
  // The Aegis's answer: a counterattack inbound from the nearest Foundry on the outpost's land, with its
  // strike lane, and a landed force on the Landfall's rim (awaiting battle).
  const foundry = hexes
    .filter((h) => h.feature === 'foundry' && h.revealed)
    .sort((a, b) => hexDistance(a, { q: 0, r: 0 }) - hexDistance(b, { q: 0, r: 0 }))[0];
  const out = m.settlements[1];
  const strikeAt = out
    ? hexes.find((h) => hexDistance(h, out) === 1 && h.revealed && !h.feature)
    : undefined;
  if (foundry && strikeAt) {
    const lane = pathTo(m.at, foundry, strikeAt);
    for (let i = 0; i + 1 < lane.length; i++) {
      const a = lane[i]!;
      const b = lane[i + 1]!;
      const d = HEX_DIRECTIONS.findIndex((x) => x.q === b.q - a.q && x.r === b.r - a.r);
      put(a.q, a.r, edenKeys.route(d), AEGIS_INK.strike);
      put(b.q, b.r, edenKeys.route((d + 3) % 6), AEGIS_INK.strike);
    }
  }
  const landed = placed
    .filter(
      (h) =>
        hexDistance(h, { q: 0, r: 0 }) >= 1 &&
        hexDistance(h, { q: 0, r: 0 }) <= 2 &&
        h !== contested &&
        !h.improvement &&
        !h.feature &&
        h.revealed &&
        !m.road.has(hexKey(h.q, h.r)),
    )
    .sort((a, b) => b.r - a.r || a.q - b.q)[0];
  const isModel = (k: string) =>
    /^eden\.(feature|improvement|settlement|construction|wall)/.test(k);
  for (const plan of plans) {
    const extra = over.get(hexKey(plan.q, plan.r)) ?? [];
    let done = false;
    const flush = () => {
      if (done) return;
      done = true;
      for (const o of extra) drawTinted(o.key, plan.x, plan.y, o.tint);
    };
    for (const layer of plan.layers) {
      if (isModel(layer.key)) flush();
      draw(layer.key, plan.x, plan.y, layer.alpha);
    }
    flush();
    if (plan.q === selected.q && plan.r === selected.r) draw(edenKeys.select, plan.x, plan.y);
    if (plan.q === hover?.q && plan.r === hover?.r) draw(edenKeys.hover, plan.x, plan.y);
  }
  // Marker layer, back to front: battle beacons, squads on the ground, dropships in the air.
  const markers: { key: string; x: number; y: number }[] = [];
  for (const mi of ms) {
    const t = hexToScreen(mi.target.q, mi.target.r);
    if (mi.status === 'awaiting_battle') {
      markers.push({ key: edenKeys.battleBeacon, x: t.x, y: t.y });
      markers.push({ key: edenKeys.squad, x: t.x + 24, y: t.y + 12 });
    } else if (mi.squadAt) {
      const p = hexToScreen(mi.squadAt.q, mi.squadAt.r);
      markers.push({ key: edenKeys.squad, x: p.x, y: p.y });
    } else if (mi.flying) {
      const o = hexToScreen(mi.route[0]!.q, mi.route[0]!.r);
      markers.push({
        key: edenKeys.dropship,
        x: o.x + (t.x - o.x) * mi.flying,
        y: o.y + (t.y - o.y) * mi.flying,
      });
    }
  }
  if (foundry && strikeAt) {
    const fp = hexToScreen(foundry.q, foundry.r);
    markers.push({ key: edenKeys.aegisLaunch, x: fp.x, y: fp.y + 0.01 });
    const t = hexToScreen(strikeAt.q, strikeAt.r);
    markers.push({ key: edenKeys.attackWarning, x: t.x, y: t.y });
    markers.push({ key: edenKeys.aegisInbound, x: t.x, y: t.y + 0.02 });
  }
  if (landed) {
    const t = hexToScreen(landed.q, landed.r);
    markers.push({ key: edenKeys.battleBeacon, x: t.x, y: t.y });
    markers.push({ key: edenKeys.aegisForce, x: t.x - 22, y: t.y + 10 });
  }
  const found = salvageHexes[0];
  if (found) {
    const t = hexToScreen(found.q, found.r);
    markers.push({ key: edenKeys.salvagePickup, x: t.x + 22, y: t.y - 6 });
  }
  markers.sort((a, b) => a.y - b.y);
  for (const mk of markers) draw(mk.key, mk.x, mk.y);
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
  const onlyParam = params.get('only');
  const missions = onlyParam === 'missions';
  const aegis = onlyParam === 'aegis';
  const story = onlyParam === 'story';
  const only = missions || aegis || story ? null : (onlyParam as EdenFrameName | null);
  const want = (fr: EdenFrameName) =>
    mode === 'map' ||
    (missions || aegis || story ? fr !== 'tile' && fr !== 'backdrop' : !only || fr === only) ||
    (only === 'model' && fr === 'shuttle');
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
        .filter(([w]) =>
          /^(terrain|feature|improvement|settlement|construction|shuttle|squad|dropship|wall|aegis|intercept|story)/.test(
            w,
          ),
        )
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
      .filter((t) => !missions || MISSION_KEY.test(t.key))
      .filter((t) => !aegis || AEGIS_KEY.test(t.key))
      .filter((t) => !story || STORY_KEY.test(t.key))
      .map((t) => t.key);
    result = sheet(imgs, keys, Number(params.get('width') ?? 1800));
  }
  out.appendChild(result);
  const w = window as unknown as Record<string, unknown>;
  w.labInfo = info;
  w.labDone = info.ms;
}
