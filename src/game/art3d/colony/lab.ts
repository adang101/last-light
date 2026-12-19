/**
 * Dev lab for the colony art (reach it with `art-lab.html?colony=...`):
 *  colony=rooms[&type=..&tiers=1,2&w=..]  every room as a contact sheet
 *  colony=cells                           sealed hull (rock keys), empty bay, hull ring (surface), deck floor (tiled), backdrop, scaffolds, trays
 *  colony=icons                           the four tray icons and the stock icons (bar and inline, M4a)
 *  colony=colonists                       all colonist sheets, enlarged
 *  colony=all                             everything, in one sheet
 *  colony=mock                            a 10 x 4 cutaway composed per the layout contract
 *  colony=incidents                       the same cutaway with the M3e rooms and every incident state (M3e)
 *  colony=fx                              every incident texture over a sample room, frame by frame (M3e)
 *  colony=m4a                             tier 3 rooms with their overlays: the Lab at work (both frames), the
 *                                         Shield Array at 3 charges, the Medbay's beds and pod with badges (M4a)
 * `scale` is the bake scale (default 1.5), `zoom` scales the mock.
 */
import { ROOMS } from '../../../data/colony/rooms';
import { RESOURCE_IDS, type RoomTypeId, type Tier } from '../../../shared/colony/types';
import {
  BACKDROP_H,
  CELL_H,
  CELL_W,
  COLONIST_FRAMES,
  COLONIST_H,
  COLONIST_W,
  GRID_X0,
  LIFT_CAR_H,
  LIFT_CAR_W,
  LIFT_HEAD_H,
  LIFT_W,
  ROOM_PAD_TOP,
  ROOM_PAD_X,
  SIDE_MARGIN_R,
  SLAB_H,
  colonyKeys,
  rockVariant,
  type ColonistPose,
  BREACH_FRAMES,
  FIRE_FRAMES,
  FX_H,
  FX_W,
  ICON_INC,
  INCIDENT_ICONS,
  INJ,
  LANCE_FRAMES,
  LANCE_H,
  LANCE_W,
  RESP_H,
  RESP_W,
  ROOM_H,
  SHIELD_CHARGE_STATES,
  SURGE_FRAMES,
  VIGIL_FRAMES,
  VIGIL_H,
  VIGIL_W,
  WARN_FRAMES,
  WARN_H,
  WARN_W,
  incidentTextures,
  labActiveTextures,
  medbayBeds,
} from '../../colony/art';
import { Foundry } from '../foundry';
import { colonyJobs, type ColonyJob } from './bake';
import { Mats } from './mats';

type Baked = Map<string, HTMLCanvasElement>;

async function bake(
  jobs: ColonyJob[],
  scale: number,
): Promise<{ imgs: Baked; ms: number; perJob: [string, number][] }> {
  const f = new Foundry();
  const M = new Mats();
  const imgs: Baked = new Map();
  const perJob: [string, number][] = [];
  const t0 = performance.now();
  for (const j of jobs) {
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

function sheetOf(
  items: { img: HTMLCanvasElement; label?: string }[],
  maxW: number,
  bg: string,
): HTMLCanvasElement {
  const pad = 8;
  const w = Math.max(...items.map((i) => i.img.width)) + pad;
  const h = Math.max(...items.map((i) => i.img.height)) + pad;
  const cols = Math.max(1, Math.floor(maxW / w));
  const c = document.createElement('canvas');
  c.width = w * cols;
  c.height = h * Math.ceil(items.length / cols);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  items.forEach((it, i) => g.drawImage(it.img, (i % cols) * w, Math.floor(i / cols) * h));
  return c;
}

function stack(parts: HTMLCanvasElement[], bg: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(...parts.map((p) => p.width));
  c.height = parts.reduce((a, p) => a + p.height + 8, 0);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  let y = 0;
  for (const p of parts) {
    g.drawImage(p, 0, y);
    y += p.height + 8;
  }
  return c;
}

/** One frame of a colonist sheet as a canvas. */
function frame(sheet: HTMLCanvasElement, pose: ColonistPose, i: number): HTMLCanvasElement {
  const n = COLONIST_FRAMES.idle + COLONIST_FRAMES.walk + COLONIST_FRAMES.work;
  const fw = sheet.width / n;
  const start =
    pose === 'idle'
      ? 0
      : pose === 'walk'
        ? COLONIST_FRAMES.idle
        : COLONIST_FRAMES.idle + COLONIST_FRAMES.walk;
  const c = document.createElement('canvas');
  c.width = fw;
  c.height = sheet.height;
  (c.getContext('2d') as CanvasRenderingContext2D).drawImage(
    sheet,
    (start + i) * fw,
    0,
    fw,
    sheet.height,
    0,
    0,
    fw,
    sheet.height,
  );
  return c;
}

function mock(imgs: Baked, scale: number, zoom: number, incidents = false): HTMLCanvasElement {
  const cols = 10;
  const layers = 5;
  const W = LIFT_W + cols * CELL_W + SIDE_MARGIN_R;
  const top = (l: number) => BACKDROP_H + l * (CELL_H + SLAB_H);
  const H = top(layers) + SLAB_H + CELL_H / 2;
  const c = document.createElement('canvas');
  c.width = W * zoom;
  c.height = H * zoom;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingQuality = 'high';
  g.scale(zoom, zoom);
  const draw = (key: string, x: number, y: number, w: number, h: number, flip = false) => {
    const im = imgs.get(key) as HTMLCanvasElement;
    if (flip) {
      g.save();
      g.translate(x + w, y);
      g.scale(-1, 1);
      g.drawImage(im, 0, 0, w, h);
      g.restore();
    } else g.drawImage(im, x, y, w, h);
  };
  void scale;
  g.fillStyle = '#1a120e';
  g.fillRect(0, 0, W, H);
  draw(colonyKeys.backdrop, 0, 0, W, BACKDROP_H + CELL_H);
  draw(colonyKeys.liftHead, 0, BACKDROP_H + CELL_H - LIFT_HEAD_H, LIFT_W, LIFT_HEAD_H);
  type Placed = {
    t: RoomTypeId;
    tier: Tier;
    x: number;
    n: number;
    walkers?: [number, ColonistPose, number, boolean][];
  };
  const rooms: Placed[][] = incidents
    ? INCIDENT_ROOMS
    : [
        [
          {
            t: 'command_bunker',
            tier: 2,
            x: 0,
            n: 3,
            walkers: [
              [1, 'idle', 0, false],
              [3, 'work', 1, false],
              [6, 'walk', 2, true],
            ],
          },
        ],
        [
          {
            t: 'quarters',
            tier: 2,
            x: 0,
            n: 2,
            walkers: [
              [2, 'walk', 0, false],
              [4, 'idle', 1, true],
            ],
          },
          { t: 'reactor', tier: 1, x: 2, n: 1, walkers: [[5, 'work', 0, false]] },
          {
            t: 'mess_hall',
            tier: 1,
            x: 3,
            n: 2,
            walkers: [
              [7, 'idle', 1, false],
              [0, 'walk', 0, true],
            ],
          },
          {
            t: 'hydroponics',
            tier: 2,
            x: 5,
            n: 3,
            walkers: [
              [3, 'work', 0, false],
              [2, 'work', 1, false],
              [6, 'walk', 0, true],
            ],
          },
        ],
        [
          {
            t: 'lab',
            tier: 1,
            x: 0,
            n: 2,
            walkers: [
              [1, 'work', 0, false],
              [5, 'idle', 0, true],
            ],
          },
          {
            t: 'mine_shaft',
            tier: 2,
            x: 2,
            n: 2,
            walkers: [
              [4, 'work', 1, false],
              [7, 'walk', 3, false],
            ],
          },
          { t: 'storage_depot', tier: 1, x: 4, n: 1, walkers: [[0, 'walk', 1, true]] },
          {
            t: 'reactor',
            tier: 2,
            x: 7,
            n: 3,
            walkers: [
              [6, 'work', 0, false],
              [2, 'idle', 1, true],
            ],
          },
        ],
        [
          { t: 'quarters', tier: 1, x: 0, n: 1, walkers: [[2, 'idle', 0, false]] },
          { t: 'mess_hall', tier: 2, x: 6, n: 2 },
        ],
        [],
      ];
  const gx = (col: number) => GRID_X0 + col * CELL_W;
  for (let l = 0; l < layers; l++) {
    const y = top(l);
    const taken = new Set<number>();
    for (const r of rooms[l] as Placed[]) for (let i = 0; i < r.n; i++) taken.add(r.x + i);
    if (l > 0) draw(colonyKeys.liftShaft, 0, y - SLAB_H, LIFT_W, CELL_H + SLAB_H);
    for (let x = 0; x < cols; x++) {
      if (taken.has(x)) continue;
      let key: string = colonyKeys.rock(rockVariant(l, x));
      if (l === 0) key = colonyKeys.surface;
      else if (
        (l === 1 && x === 8) ||
        (l === 2 && (x === 5 || x === 6)) ||
        (l === 3 && (x === 3 || x === 4))
      )
        key = colonyKeys.empty;
      draw(key, gx(x), y, CELL_W, CELL_H);
    }
    for (let x = 0; x < cols; x++) draw(colonyKeys.slab, gx(x), y + CELL_H, CELL_W, SLAB_H);
    const rm = imgs.get(colonyKeys.rock(rockVariant(l, 11))) as HTMLCanvasElement;
    if (l > 0)
      g.drawImage(
        rm,
        0,
        0,
        rm.width * (SIDE_MARGIN_R / CELL_W),
        rm.height,
        gx(cols),
        y,
        SIDE_MARGIN_R,
        CELL_H,
      );
    g.drawImage(
      imgs.get(colonyKeys.slab) as HTMLCanvasElement,
      0,
      0,
      (imgs.get(colonyKeys.slab) as HTMLCanvasElement).width * (SIDE_MARGIN_R / CELL_W),
      (imgs.get(colonyKeys.slab) as HTMLCanvasElement).height,
      gx(cols),
      y + CELL_H,
      SIDE_MARGIN_R,
      SLAB_H,
    );
  }
  // The lift machinery bay and a last row of sealed hull below the deepest deck.
  draw(colonyKeys.liftPit, 0, top(layers - 1) + CELL_H, LIFT_W, SLAB_H);
  for (let x = 0; x < cols; x++)
    draw(colonyKeys.rock(rockVariant(layers, x)), gx(x), top(layers), CELL_W, CELL_H / 2, false);
  // The lift car at layer 2 (its floor on the layer's floor).
  draw(
    colonyKeys.liftCar,
    (LIFT_W - LIFT_CAR_W) / 2,
    top(2) + CELL_H - LIFT_CAR_H,
    LIFT_CAR_W,
    LIFT_CAR_H,
  );
  // Scaffold over one empty cell.
  draw(
    colonyKeys.construction(1),
    gx(8) - ROOM_PAD_X,
    top(1) - ROOM_PAD_TOP,
    CELL_W + 2 * ROOM_PAD_X,
    CELL_H + ROOM_PAD_TOP,
  );
  for (let l = 0; l < layers; l++) {
    for (const r of rooms[l] as Placed[]) {
      draw(
        colonyKeys.room(r.t, r.tier, r.n),
        gx(r.x) - ROOM_PAD_X,
        top(l) - ROOM_PAD_TOP,
        r.n * CELL_W + 2 * ROOM_PAD_X,
        CELL_H + ROOM_PAD_TOP,
      );
    }
  }
  if (incidents) incidentOverlays(draw, gx, top);
  // Colonists on the floor of each room, and one riding the lift.
  const person = (
    variant: number,
    pose: ColonistPose,
    fi: number,
    flip: boolean,
    fx: number,
    feetY: number,
  ) => {
    const sheet = imgs.get(colonyKeys.colonist(variant)) as HTMLCanvasElement;
    const fr = frame(sheet, pose, fi);
    g.save();
    g.translate(fx, feetY);
    if (flip) g.scale(-1, 1);
    g.drawImage(fr, -COLONIST_W / 2, -COLONIST_H, COLONIST_W, COLONIST_H);
    g.restore();
  };
  for (let l = 0; l < layers; l++) {
    for (const r of rooms[l] as Placed[]) {
      (r.walkers ?? []).forEach(([variant, pose, fi, flip], k) => {
        const n = (r.walkers ?? []).length + 1;
        const fx = gx(r.x) + (r.n * CELL_W * (k + 1)) / n;
        person(variant, pose, fi, flip, fx, top(l) + CELL_H - 20 - (k % 2) * 6);
      });
    }
  }
  person(3, 'idle', 0, false, LIFT_W / 2, top(2) + CELL_H - 14);
  // Tray icons floating above two rooms.
  const tray = (res: (typeof RESOURCE_IDS)[number], cx: number, y: number) => {
    draw(colonyKeys.tray(res), cx - 20, y, 40, 40);
  };
  if (incidents) incidentMarkers(draw, gx, top);
  else {
    tray('rations', gx(3) + CELL_W, top(1) - 6);
    tray('data', gx(1), top(2) - 6);
    tray('alloys', gx(3), top(2) - 6);
  }
  return c;
}

type Draw = (key: string, x: number, y: number, w: number, h: number, flip?: boolean) => void;
type PlacedRoom = {
  t: RoomTypeId;
  tier: Tier;
  x: number;
  n: number;
  walkers?: [number, ColonistPose, number, boolean][];
};

/** The incident showcase vault (`colony=incidents`): the M3e rooms, and a room in each incident state. */
const INCIDENT_ROOMS: PlacedRoom[][] = [
  [{ t: 'command_bunker', tier: 1, x: 0, n: 3, walkers: [[1, 'work', 0, false]] }],
  [
    { t: 'medbay', tier: 2, x: 0, n: 2, walkers: [[5, 'work', 1, false]] },
    { t: 'shield_array', tier: 2, x: 2, n: 2, walkers: [[3, 'work', 0, true]] },
    { t: 'sensor_suite', tier: 2, x: 4, n: 1, walkers: [[6, 'work', 0, false]] },
    {
      t: 'hydroponics',
      tier: 1,
      x: 5,
      n: 3,
      walkers: [
        [0, 'work', 0, false],
        [2, 'work', 1, true],
        [4, 'walk', 2, false],
      ],
    },
    { t: 'storage_depot', tier: 1, x: 8, n: 1 },
  ],
  [
    { t: 'reactor', tier: 1, x: 0, n: 1, walkers: [[7, 'work', 1, false]] },
    { t: 'lab', tier: 1, x: 1, n: 2, walkers: [[1, 'work', 0, true]] },
    { t: 'quarters', tier: 1, x: 3, n: 2 },
    { t: 'mess_hall', tier: 1, x: 5, n: 2 },
    { t: 'medbay', tier: 1, x: 7, n: 3 },
  ],
  [{ t: 'quarters', tier: 2, x: 0, n: 2 }],
  [],
];

function incidentOverlays(draw: Draw, gx: (c: number) => number, top: (l: number) => number): void {
  const room = (key: string, col: number, l: number, n: number) =>
    draw(key, gx(col) - ROOM_PAD_X, top(l) - ROOM_PAD_TOP, n * CELL_W + 2 * ROOM_PAD_X, ROOM_H);
  // The Vigil overhead, firing.
  draw(colonyKeys.vigil(2), gx(5), 44, VIGIL_W, VIGIL_H);
  room(colonyKeys.shieldCharge(1), 2, 1, 2);
  // Hydroponics on fire across its three cells, each at another frame.
  for (let i = 0; i < 3; i++) room(colonyKeys.fire((i * 2 + 1) % FIRE_FRAMES), 5 + i, 1, 1);
  // The Storage Hold wrecked, the reactor surging, the lab breached, Quarters struck by a lance.
  room(colonyKeys.wrecked(1), 8, 1, 1);
  room(colonyKeys.surge(0), 0, 2, 1);
  for (let i = 0; i < 2; i++) room(colonyKeys.breach(i), 1 + i, 2, 1);
  draw(colonyKeys.lance(1), gx(3) + CELL_W / 2, top(2) + CELL_H - LANCE_H, LANCE_W, LANCE_H);
  // The Mess Hall wrecked and under repair.
  room(colonyKeys.wrecked(2), 5, 2, 2);
  room(colonyKeys.repair(2), 5, 2, 2);
}

function incidentMarkers(draw: Draw, gx: (c: number) => number, top: (l: number) => number): void {
  // Warning over the struck Hydroponics with a countdown plate; the responders badge inside it.
  draw(colonyKeys.warning(0), gx(6) + CELL_W / 2 - WARN_W / 2, top(1) - WARN_H + 8, WARN_W, WARN_H);
  draw(colonyKeys.responders, gx(5) + 18, top(1) + 6, RESP_W, RESP_H);
  draw(colonyKeys.warning(1), gx(3) + CELL_W - WARN_W / 2, top(2) - WARN_H + 8, WARN_W, WARN_H);
  // Injured badges over the Medbay beds.
  for (const b of medbayBeds(2, 2).slice(0, 3))
    draw(
      colonyKeys.injured,
      gx(0) + b.x - INJ / 2,
      top(1) - ROOM_PAD_TOP + b.y - INJ / 2,
      INJ,
      INJ,
    );
  for (const b of medbayBeds(3, 1))
    draw(
      colonyKeys.injured,
      gx(7) + b.x - INJ / 2,
      top(2) - ROOM_PAD_TOP + b.y - INJ / 2,
      INJ,
      INJ,
    );
  // The incident icons in a row on the hull ring.
  INCIDENT_ICONS.forEach((k, i) =>
    draw(colonyKeys.incident(k), gx(4) + i * 40, top(0) + 40, ICON_INC, ICON_INC),
  );
}

/** `colony=fx`: every incident texture over a sample room, frame by frame. */
function fxSheet(imgs: Baked): HTMLCanvasElement {
  const items: { img: HTMLCanvasElement }[] = [];
  const over = (base: string | null, key: string, w: number, h: number, by = 0) => {
    const c = document.createElement('canvas');
    const ov = imgs.get(key) as HTMLCanvasElement;
    const sc = ov.width / w;
    c.width = ov.width;
    c.height = ov.height;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.fillStyle = '#1a1d24';
    g.fillRect(0, 0, c.width, c.height);
    if (base) {
      const b = imgs.get(base) as HTMLCanvasElement;
      g.drawImage(b, 0, by * sc, c.width, (b.height / b.width) * c.width);
    }
    g.drawImage(ov, 0, 0);
    void h;
    items.push({ img: c });
  };
  const lab1 = colonyKeys.room('lab', 1, 1);
  for (let i = 0; i < FIRE_FRAMES; i++) over(lab1, colonyKeys.fire(i), FX_W, FX_H);
  for (let i = 0; i < BREACH_FRAMES; i++) over(lab1, colonyKeys.breach(i), FX_W, FX_H);
  for (let i = 0; i < SURGE_FRAMES; i++) over(lab1, colonyKeys.surge(i), FX_W, FX_H);
  for (let i = 0; i < LANCE_FRAMES; i++)
    over(lab1, colonyKeys.lance(i), LANCE_W, LANCE_H, LANCE_H - CELL_H - ROOM_PAD_TOP);
  for (let n = 1; n <= 3; n++)
    over(colonyKeys.room('quarters', 1, Math.min(n, 2)), colonyKeys.wrecked(n), n * CELL_W, ROOM_H);
  for (let n = 1; n <= 3; n++)
    over(colonyKeys.wrecked(n), colonyKeys.repair(n), n * CELL_W, ROOM_H);
  for (const ch of SHIELD_CHARGE_STATES)
    over(colonyKeys.room('shield_array', 1, 2), colonyKeys.shieldCharge(ch), 2 * CELL_W, ROOM_H);
  for (let i = 0; i < VIGIL_FRAMES; i++) over(null, colonyKeys.vigil(i), VIGIL_W, VIGIL_H);
  for (let i = 0; i < WARN_FRAMES; i++) over(null, colonyKeys.warning(i), WARN_W, WARN_H);
  over(null, colonyKeys.responders, RESP_W, RESP_H);
  over(null, colonyKeys.injured, INJ, INJ);
  for (const k of INCIDENT_ICONS) over(null, colonyKeys.incident(k), ICON_INC, ICON_INC);
  return flow(
    items.map((i) => i.img),
    2400,
    '#2a2420',
  );
}

/** Left-to-right flow layout, wrapping at maxW (mixed sizes). */
function flow(imgs: HTMLCanvasElement[], maxW: number, bg: string): HTMLCanvasElement {
  const pad = 10;
  const pos: [number, number][] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  let w = 0;
  for (const im of imgs) {
    if (x > 0 && x + im.width > maxW) {
      x = 0;
      y += rowH + pad;
      rowH = 0;
    }
    pos.push([x, y]);
    x += im.width + pad;
    w = Math.max(w, x);
    rowH = Math.max(rowH, im.height);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = y + rowH;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  imgs.forEach((im, i) =>
    g.drawImage(im, (pos[i] as [number, number])[0], (pos[i] as [number, number])[1]),
  );
  return c;
}

/** `colony=m4a`: tier 3 rooms composed with their overlays, at the bake's pixels. */
function m4aSheet(imgs: Baked): HTMLCanvasElement {
  const get = (k: string) => imgs.get(k) as HTMLCanvasElement;
  const lab2 = get(colonyKeys.room('lab', 3, 2));
  const k = lab2.width / (2 * CELL_W);
  const tiles: HTMLCanvasElement[] = [];
  const over = (base: string, tops: string[], badges: { x: number; y: number }[] = []) => {
    const b = get(base);
    const c = document.createElement('canvas');
    c.width = b.width;
    c.height = b.height;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(b, 0, 0);
    for (const t of tops) g.drawImage(get(t), 0, 0, b.width, b.height);
    for (const p of badges)
      g.drawImage(
        get(colonyKeys.injured),
        (p.x - INJ / 2) * k,
        (p.y - INJ / 2) * k,
        INJ * k,
        INJ * k,
      );
    tiles.push(c);
  };
  over(colonyKeys.room('lab', 3, 2), []);
  over(colonyKeys.room('lab', 3, 2), [colonyKeys.labActive(2, 0)]);
  over(colonyKeys.room('lab', 3, 1), [colonyKeys.labActive(1, 1)]);
  over(colonyKeys.room('shield_array', 3, 2), [colonyKeys.shieldCharge(3)]);
  over(colonyKeys.room('shield_array', 3, 2), [colonyKeys.shieldCharge(2)]);
  over(colonyKeys.room('shield_array', 2, 2), [colonyKeys.shieldCharge(2)]);
  over(colonyKeys.room('medbay', 3, 2), [], medbayBeds(2, 3));
  return flow(tiles, 1900, '#2a2420');
}

/** `colony=load`: run the real art source on a throw-away Phaser scene and check every key and frame. */
async function loadCheck(out: HTMLElement, params: URLSearchParams): Promise<void> {
  const Phaser = (await import('phaser')).default;
  const { colony3dArt, lastColonyBake } = await import('./index');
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
  await colony3dArt.load(scene, dpr);
  const ms = performance.now() - t0;
  const missing: string[] = [];
  const need: string[] = [];
  for (const j of colonyJobs()) {
    need.push(j.key);
    if (!scene.textures.exists(j.key)) missing.push(j.key);
    else if (j.frames) {
      const tex = scene.textures.get(j.key);
      for (const n of j.frames.names) if (!tex.has(n)) missing.push(`${j.key}#${n}`);
    }
  }
  const w = window as unknown as Record<string, unknown>;
  w.labInfo = {
    ms,
    keys: need.length,
    missing,
    report: (await import('./index')).lastColonyBake ?? lastColonyBake,
  };
  w.labDone = ms;
}

/** `colony=flat[&match=..]`: the placeholder (2D) art for keys containing `match` (default: the M3e pieces). */
async function flatCheck(out: HTMLElement, params: URLSearchParams): Promise<void> {
  const { placeholderSpecs, drawSpec } = await import('../../colony/placeholderArt');
  const match = (
    params.get('match') ?? 'medbay,shield,sensor,fx,wrecked,repair,marker,icon,vigil'
  ).split(',');
  const s = Number(params.get('scale') ?? 2);
  const imgs = placeholderSpecs()
    .filter((sp) => match.some((m) => sp.key.includes(m)))
    .map((sp) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(sp.w * s);
      c.height = Math.ceil(sp.h * s);
      const g = c.getContext('2d') as CanvasRenderingContext2D;
      g.fillStyle = '#1a1d24';
      g.fillRect(0, 0, c.width, c.height);
      g.scale(s, s);
      drawSpec(g, sp);
      return c;
    });
  out.appendChild(flow(imgs, 2400, '#2a2420'));
  (window as unknown as Record<string, unknown>).labDone = 1;
}

export async function colonyLab(out: HTMLElement, params: URLSearchParams): Promise<void> {
  const mode = params.get('colony') ?? 'rooms';
  if (mode === 'load') return loadCheck(out, params);
  if (mode === 'flat') return flatCheck(out, params);
  const scale = Number(params.get('scale') ?? 1.5);
  const all = colonyJobs();
  let jobs: ColonyJob[];
  if (mode === 'rooms') {
    const only = params.get('type');
    const tiers = (params.get('tiers') ?? '1,2').split(',');
    const width = params.get('w');
    jobs = all.filter((j) => {
      if (!j.what.startsWith('room:')) return false;
      const [, type, tier, n] = j.what.split(':');
      return (!only || type === only) && tiers.includes(tier as string) && (!width || n === width);
    });
  } else if (mode === 'cells') {
    jobs = all.filter((j) => !j.what.startsWith('room:') && !j.what.startsWith('colonist:'));
  } else if (mode === 'icons') {
    jobs = all.filter((j) => j.what.startsWith('tray:') || j.what.startsWith('stock:'));
  } else if (mode === 'colonists') {
    jobs = all.filter((j) => j.what.startsWith('colonist:'));
  } else if (mode === 'fx') {
    const need = new Set([
      colonyKeys.room('lab', 1, 1),
      colonyKeys.room('quarters', 1, 1),
      colonyKeys.room('quarters', 1, 2),
      colonyKeys.room('shield_array', 1, 2),
      ...incidentTextures().map((t) => t.key),
    ]);
    jobs = all.filter((j) => need.has(j.key));
  } else if (mode === 'm4a') {
    const need = new Set([
      colonyKeys.room('lab', 3, 2),
      colonyKeys.room('lab', 3, 1),
      colonyKeys.room('shield_array', 3, 2),
      colonyKeys.room('shield_array', 2, 2),
      colonyKeys.room('medbay', 3, 2),
      colonyKeys.injured,
      ...SHIELD_CHARGE_STATES.map((c) => colonyKeys.shieldCharge(c)),
      ...labActiveTextures().map((t) => t.key),
    ]);
    jobs = all.filter((j) => need.has(j.key));
  } else jobs = all;
  const { imgs, ms, perJob } = await bake(jobs, scale);
  const bg = '#2a2420';
  const get = (pred: (j: ColonyJob) => boolean) =>
    jobs.filter(pred).map((j) => ({ img: imgs.get(j.key) as HTMLCanvasElement }));
  let result: HTMLCanvasElement;
  if (mode === 'm4a') {
    result = m4aSheet(imgs);
  } else if (mode === 'mock' || mode === 'incidents') {
    result = mock(imgs, scale, Number(params.get('zoom') ?? 1), mode === 'incidents');
  } else if (mode === 'fx') {
    result = fxSheet(imgs);
  } else if (mode === 'rooms' || mode === 'icons') {
    result = sheetOf(
      get(() => true),
      Number(params.get('width') ?? 1700),
      bg,
    );
  } else if (mode === 'colonists') {
    const rows = jobs.map((j) => imgs.get(j.key) as HTMLCanvasElement);
    result = stack(rows, '#4a5260');
  } else {
    const parts: HTMLCanvasElement[] = [];
    const room = get((j) => j.what.startsWith('room:'));
    if (room.length) parts.push(sheetOf(room, 1700, bg));
    const small = get((j) => /^(rock|empty|surface|tray|scaffold|lift)/.test(j.what));
    if (small.length) parts.push(sheetOf(small, 1700, bg));
    const slab = imgs.get(colonyKeys.slab) as HTMLCanvasElement;
    const tiled = document.createElement('canvas');
    tiled.width = slab.width * 6;
    tiled.height = slab.height;
    const tg = tiled.getContext('2d') as CanvasRenderingContext2D;
    for (let i = 0; i < 6; i++) tg.drawImage(slab, i * slab.width, 0);
    parts.push(tiled);
    const bd = imgs.get(colonyKeys.backdrop) as HTMLCanvasElement;
    if (bd) {
      const sm = document.createElement('canvas');
      sm.width = 1700;
      sm.height = (1700 * bd.height) / bd.width;
      (sm.getContext('2d') as CanvasRenderingContext2D).drawImage(bd, 0, 0, sm.width, sm.height);
      parts.push(sm);
    }
    const cols = get((j) => j.what.startsWith('colonist:')).map((i) => i.img);
    if (cols.length) parts.push(stack(cols, '#4a5260'));
    result = stack(parts, bg);
  }
  void ROOMS;
  out.appendChild(result);
  const w = window as unknown as Record<string, unknown>;
  w.labInfo = { ms, jobs: jobs.length, slowest: perJob.sort((a, b) => b[1] - a[1]).slice(0, 5) };
  w.labDone = ms;
}
