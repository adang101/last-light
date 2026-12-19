/** Developer lab (art-lab.html): renders model turntables and contact sheets for visual review. */
import { Foundry } from './foundry';
import { MaterialLib } from './materials';
import { buildShieldShell } from './hero/shield';
import { makeUnit } from './units';
import { renderUnitFrame, UNIT_FRAME } from './stage';
import { yawForGroundAngle } from './camera';
import type { ArtKind } from '../art/unitArt';

const out = document.getElementById('out') as HTMLElement;
const params = new URLSearchParams(location.search);

function facings(n: number): number[] {
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    ys.push(yawForGroundAngle(Math.PI / 2 + (i / n) * Math.PI * 2)); // 0 = toward the camera
  }
  return ys;
}

type Posable = { root: import('three').Group; pose(p: 'idle' | 'aim' | 'downed'): void };
function makeModel(k: string, lib: MaterialLib): Posable {
  if (k === 'shield') {
    const g = buildShieldShell('tall');
    return { root: g, pose: () => undefined };
  }
  void lib;
  return makeUnit(k as ArtKind);
}

async function board(): Promise<void> {
  const { M1_SKIRMISH } = await import('../../data/maps/m1_skirmish');
  const { bakeGround, bakeObject, alongOf, variantFor } = await import('./board');
  // `&mood=night&grade=1` previews Hold the Landfall's night look (the foundry's night rig plus the grade).
  const mood = params.get('mood');
  if (mood === 'day' || mood === 'dusk' || mood === 'night')
    (await import('../art/lightMood')).setLightMood(mood);
  const f = new Foundry();
  const lib = new MaterialLib();
  const scale = Number(params.get('scale') ?? 1.5);
  const rots = (params.get('rots') ?? '0').split(',').map(Number) as (0 | 1 | 2 | 3)[];
  const tiles = M1_SKIRMISH.rows.map((r) =>
    [...r].map(
      (c) =>
        ({ '.': 'open', h: 'half', F: 'full', '^': 'high', '~': 'hazard', D: 'destructible' })[
          c
        ] as never,
    ),
  );
  const dims = { w: 10, h: 10 };
  const t0 = performance.now();
  const sheet = document.createElement('canvas');
  const imgs = rots.map((r) => bakeGround(f, lib, tiles, r, dims, scale));
  const objs: HTMLCanvasElement[] = [];
  for (const r of rots) {
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 10; x++) {
        const t = tiles[y]![x] as string;
        if (t === 'half' || t === 'full' || t === 'destructible')
          objs.push(
            bakeObject(f, lib, t as never, variantFor(x, y), alongOf(x, y), r, scale).canvas,
          );
      }
  }
  sheet.width = imgs.reduce((a, i) => a + i.canvas.width, 0);
  sheet.height = imgs[0]!.canvas.height + (params.get('objs') === '1' ? 300 : 0);
  const g = sheet.getContext('2d') as CanvasRenderingContext2D;
  let x = 0;
  for (const i of imgs) {
    g.drawImage(i.canvas, x, 0);
    x += i.canvas.width;
  }
  if (params.get('objs') === '1')
    objs
      .slice(0, 12)
      .forEach((o, i) => g.drawImage(o, (i * 130 * scale) / 1.5, imgs[0]!.canvas.height));
  if (params.get('grade') === '1') await landfallGrade(g, sheet.width, imgs[0]!.canvas.height);
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}

/** Lays Hold the Landfall's night grade, two flares and a searchlight over a w x h board render. */
async function landfallGrade(g: CanvasRenderingContext2D, w: number, h: number): Promise<void> {
  const { storyKeys, storyTextures, LANDFALL_NIGHT, NIGHT_BEAM } = await import('../story/art');
  const { paintStoryKey } = await import('../story/paint');
  const tex = (key: string, s: number) => {
    const t = storyTextures().find((x) => x.key === key)!;
    const c = document.createElement('canvas');
    c.width = Math.round(t.w * s);
    c.height = Math.round(t.h * s);
    paintStoryKey(c.getContext('2d') as CanvasRenderingContext2D, s, key);
    return c;
  };
  g.save();
  g.globalAlpha = LANDFALL_NIGHT.gradeAlpha;
  g.drawImage(tex(storyKeys.nightGrade, 1), 0, 0, w, h);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'lighter';
  const flare = tex(storyKeys.nightFlare, 2);
  for (const [fx, fy] of [
    [0.3, 0.45],
    [0.68, 0.62],
  ])
    g.drawImage(flare, fx * w - flare.width / 2, fy * h - flare.height / 2);
  const beam = tex(storyKeys.nightBeam, 2);
  g.translate(w * 0.5, h * 0.95);
  g.rotate(-0.5);
  g.globalAlpha = 0.7;
  g.drawImage(beam, -NIGHT_BEAM.origin.x * 2, -NIGHT_BEAM.origin.y * 2);
  g.restore();
}

async function props(): Promise<void> {
  const { bakeObject } = await import('./board');
  const f = new Foundry();
  const lib = new MaterialLib();
  const scale = Number(params.get('scale') ?? 2.5);
  const t0 = performance.now();
  const items: [string, number, boolean][] = [];
  for (const road of [false, true])
    for (const t of ['half', 'full']) for (const v of [0, 1, 2]) items.push([t, v, road]);
  items.push(['destructible', 0, false], ['destructible', 1, false]);
  const rot = Number(params.get('rot') ?? 0) as 0 | 1 | 2 | 3;
  const imgs = items.map(
    ([t, v, road]) => bakeObject(f, lib, t as never, v, v === 1, rot, scale, road).canvas,
  );
  const cols = 6;
  const cw = Math.max(...imgs.map((i) => i.width));
  const ch = Math.max(...imgs.map((i) => i.height));
  const sheet = document.createElement('canvas');
  sheet.width = cw * cols;
  sheet.height = ch * Math.ceil(imgs.length / cols);
  const g = sheet.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#7a5a48';
  g.fillRect(0, 0, sheet.width, sheet.height);
  imgs.forEach((im, i) => g.drawImage(im, (i % cols) * cw, Math.floor(i / cols) * ch));
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}

/** Cover sprites of one biome as a contact sheet: full and half cover over a few run shapes and variants. */
async function biomeProps(): Promise<void> {
  const { bakeObject } = await import('./board');
  const { toArtBiome } = await import('./shared');
  const f = new Foundry();
  const lib = new MaterialLib();
  const biome = toArtBiome(params.get('biomeprops'));
  const scale = Number(params.get('scale') ?? 2);
  const rot = Number(params.get('rot') ?? 0) as 0 | 1 | 2 | 3;
  const t0 = performance.now();
  // mask: lone, end, straight (x and z), corner, T, cross.
  const shapes: [string, string][] = [
    ['0', 'a'],
    ['0', 'b'],
    ['0', 'c'],
    ['2', 'a'],
    ['a', 'a'],
    ['5', 'b'],
    ['6', 'a'],
    ['e', 'c'],
    ['f', 'a'],
  ];
  const tags: string[] = [];
  for (const kind of ['F', 'H'])
    for (const [mask, style] of shapes)
      for (const v of [0, 1, 2]) {
        if (mask !== '0' && v === 2) continue;
        tags.push(`${kind}${mask}${style}${v}`);
      }
  const imgs = tags.map(
    (tag) =>
      bakeObject(
        f,
        lib,
        tag.startsWith('F') ? 'full' : 'half',
        0,
        false,
        rot,
        scale,
        false,
        tag,
        biome,
      ).canvas,
  );
  const cols = 8;
  const cw = Math.max(...imgs.map((i) => i.width));
  const ch = Math.max(...imgs.map((i) => i.height));
  const sheet = document.createElement('canvas');
  sheet.width = cw * cols;
  sheet.height = ch * Math.ceil(imgs.length / cols);
  const g = sheet.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#6b6254';
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.fillStyle = '#fff';
  g.font = '14px monospace';
  imgs.forEach((im, i) => {
    const x = (i % cols) * cw;
    const y = Math.floor(i / cols) * ch;
    g.drawImage(im, x, y);
    g.fillText(tags[i] as string, x + 4, y + 14);
  });
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}

/** A small hand-drawn board in one biome: every surface letter, cover runs, a high-ground shelf, a hazard pool. */
async function biomeGround(): Promise<void> {
  const { bakeGround, bakeObject } = await import('./board');
  const { buildingTag, resolveSurfaces, toArtBiome, variantFor, alongOf } =
    await import('./shared');
  const f = new Foundry();
  const lib = new MaterialLib();
  const biome = toArtBiome(params.get('biomeground'));
  const scale = Number(params.get('scale') ?? 1.6);
  const rows = [
    '......hh........',
    '.FFFF..h..^^^^..',
    '.F..F.....^^^^..',
    '.F..F..h..^^^^..',
    '.FFFF.....^^^^..',
    '...........h....',
    '....~~..F.......',
    '....~~..F...h...',
    '........F.......',
    '.h..............',
    '................',
    '.....F..........',
    '..hh............',
    '................',
    '.......hhh......',
    '................',
  ];
  const over = [
    'rrrrrrrrdddddddd',
    'rrrrrrrrdddddddd',
    'rrrrrrrrdddddddd',
    'rrrrrrrrdddddddd',
    'rrrrrrrrdddddddd',
    'ffffffffgggggggg',
    'ffffffffgggggggg',
    'ffffffffgggggggg',
    'ffffffffgggggggg',
    'xxxxxxxx========',
    'xxxxxxxx========',
    'xxxxxxxxpppppppp',
    'xxxxxxxxpppppppp',
    'xxxxxxxx........',
    'xxxxxxxx........',
    'xxxxxxxx........',
  ];
  const map: Record<string, string> = {
    '.': 'open',
    h: 'half',
    F: 'full',
    '^': 'high',
    '~': 'hazard',
    D: 'destructible',
  };
  const tiles = rows.map((r) => [...r].map((c) => map[c] as never));
  const dims = { w: 16, h: 16 };
  const surf = resolveSurfaces(tiles, over, null, biome);
  const t0 = performance.now();
  const img = bakeGround(f, lib, tiles, 0, dims, scale, surf, biome);
  // The cover sprites are drawn over the ground at their tile centres, nearest the camera last.
  const sheet = document.createElement('canvas');
  sheet.width = img.canvas.width;
  sheet.height = img.canvas.height;
  const g = sheet.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(img.canvas, 0, 0);
  const { gridToScreen } = await import('../battle/iso');
  const order: [number, number][] = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) order.push([x, y]);
  order.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  for (const [x, y] of order) {
    const type = tiles[y]?.[x] as string;
    if (type !== 'full' && type !== 'half') continue;
    const tag = buildingTag(surf, type as never, x, y, tiles as never, biome);
    const o = bakeObject(
      f,
      lib,
      type as never,
      variantFor(x, y),
      alongOf(x, y),
      0,
      scale,
      surf[y]?.[x] === 'road',
      tag,
      biome,
    );
    const p = gridToScreen(x + 0.5, y + 0.5, 0, 0, dims);
    g.drawImage(o.canvas, (p.x - img.x) * img.scale - o.ox, (p.y - img.y) * img.scale - o.oy);
  }
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}

async function title(): Promise<void> {
  const { bakeTitle } = await import('./title3d');
  const f = new Foundry();
  const lib = new MaterialLib();
  const t0 = performance.now();
  const c = bakeTitle(f, lib, params.get('cls') ?? 'landscape-M');
  out.appendChild(c);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}

async function main(): Promise<void> {
  if (params.get('units')) return (await import('./units/squad/lab')).squadLab(out, params);
  if (params.get('vael')) return (await import('./units/vael/lab')).vaelLab(out, params);
  if (params.get('colony')) return (await import('./colony/lab')).colonyLab(out, params);
  if (params.get('eden')) return (await import('./eden/lab')).edenLab(out, params);
  if (params.get('chibi')) return (await import('../art2d/chibi/lab')).chibiLab(out, params);
  if (params.get('story')) return (await import('../story/lab')).storyLab(out, params);
  if (params.get('research')) return (await import('../research/lab')).researchLab(out, params);
  if (params.get('soldiers')) return (await import('../soldiers/lab')).soldiersLab(out, params);
  if (params.get('board')) return board();
  if (params.get('title')) return title();
  if (params.get('props')) return props();
  if (params.get('biomeground')) return biomeGround();
  if (params.get('biomeprops')) return biomeProps();
  const f = new Foundry();
  const lib = new MaterialLib();
  const scale = Number(params.get('scale') ?? 3);
  const kinds = (params.get('kinds') ?? 'rifleman,marksman,heavy,medic').split(',') as string[];
  const poses = (params.get('poses') ?? 'idle,aim,downed').split(',') as (
    'idle' | 'aim' | 'downed'
  )[];
  const nf = Number(params.get('facings') ?? 4);
  const t0 = performance.now();
  const tight = params.get('tight') === '1';
  const fp = params.get('frame')?.split(',').map(Number);
  const frame = fp
    ? { x: fp[0] as number, y: fp[1] as number, w: fp[2] as number, h: fp[3] as number }
    : tight
      ? { x: -32, y: -78, w: 80, h: 100 }
      : UNIT_FRAME;
  const sheet = document.createElement('canvas');
  const fw = Math.ceil(frame.w * scale);
  const fh = Math.ceil(frame.h * scale);
  sheet.width = fw * nf;
  sheet.height = fh * kinds.length * poses.length;
  const g = sheet.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = params.get('bg') ?? '#5a4a58';
  g.fillRect(0, 0, sheet.width, sheet.height);
  let row = 0;
  for (const k of kinds) {
    const model = makeModel(k, lib);
    for (const p of poses) {
      model.pose(p);
      const ys = facings(nf);
      for (let i = 0; i < nf; i++) {
        const c = renderUnitFrame(f, model.root, { scale, yaw: ys[i] as number, frame });
        g.drawImage(c, i * fw, row * fh);
      }
      row++;
    }
  }
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}

void main();
