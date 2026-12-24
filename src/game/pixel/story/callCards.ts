/**
 * M4k: the calls' card pictures (180 x 60 art px, contract src/game/calls/art.ts), in the manner of the act's cards
 * (./actTwoCards, whose kit they use): a hard-banded sky, rim-lit ridges, and the battle's own figures and pieces at
 * their battle size, so an Aegis carrier on the card is the one on the board. Every archetype is one scene laid over
 * any region at any time of day:
 *
 *   ashfall_canyon   red mesas and boulders; ash coming down at dusk
 *   silverrun_basin  green hills and the river; rain at night
 *   glass_flats      fused ground and shards; glitter on the wind by day
 *
 * The ground and what stands on it are painted once in daylight and shifted down their ramps for dusk and night, like
 * the battle's light moods, so lamps, eyes and seams stay lit. DOM-free and deterministic.
 */
import type { ArchetypeId } from '../../../data/calls';
import type { RegionId } from '../../../shared/colony/types';
import { CALL_CARD, type CallTime } from '../../calls/art';
import { callPropModel, type CallPropKind } from '../boardCall';
import { propPiece } from '../boardProps';
import { warPropModel } from '../boardWar';
import { PixelBuffer, outline } from '../buffer';
import { mm, mv, rotZ } from '../rig';
import {
  ALERT,
  ARMOR,
  FABRIC,
  FLASH,
  GLASS,
  GRASS,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  SCREEN,
  SOIL,
  SPACE,
  STAR,
  TEAL,
  VIOLET,
  WARM,
  type Ramp,
} from '../palette';
import { shiftTable } from '../remap';
import {
  DUSK,
  Sheet,
  base,
  disc,
  ground,
  hash,
  noise,
  prop,
  ridge,
  shard,
  sky,
  stars,
  tn,
  unit,
} from './actTwoCards';

const W = CALL_CARD.w / 2;
const H = CALL_CARD.h / 2;
/** Where the ground begins. */
const HZ = 25;

interface Stage {
  region: RegionId;
  time: CallTime;
  /** Behind the ground: the sky and what is in it. */
  sky: Sheet;
  /** The ground and what lies on it: takes the hour's shade. */
  land: Sheet;
  /** What stands on it: takes less of it. */
  cast: Sheet;
  /** Light, painted last and never shaded. */
  light: Sheet;
  /** The ground's ramp. */
  soil: Ramp;
}

const SOILS: Readonly<Record<RegionId, Ramp>> = {
  ashfall_canyon: SOIL,
  silverrun_basin: GRASS,
  glass_flats: GLASS,
};

/** A shadow on the ground under something standing at (x, y). */
const shade = (s: Stage, x: number, y: number, rx: number, ry = 3): void =>
  disc(s.land, x, y, rx, ry, () => tn(s.soil, 1));

const figure = (
  s: Stage,
  kind: Parameters<typeof unit>[1],
  x: number,
  y: number,
  o: Parameters<typeof unit>[4] = {},
): void => {
  shade(s, x, y, 9);
  unit(s.cast, kind, x, y, o);
};

/** A battle piece at its battle size (or `k` of it, seen from the front), its tile centre on (x, y). */
const piece = (
  s: Stage,
  kind: Parameters<typeof propPiece>[0],
  x: number,
  y: number,
  rot = 0,
): void => {
  const p = propPiece(kind, rot);
  s.cast.blit(p.buf, x - p.ax, y - p.ay);
};
const small = (s: Stage, kind: CallPropKind, x: number, y: number, k: number, turn = 0): void => {
  const r = rotZ(turn);
  const ps = callPropModel(kind).prims.map((p) => ({ ...p, c: mv(r, p.c), rot: mm(r, p.rot) }));
  prop(s.cast, ps, x, y, k);
};

/** A soft pool of lamplight on the ground, in two broken steps. */
const pool = (s: Stage, x: number, y: number, rx: number, ry: number, c: number): void =>
  disc(s.land, x, y, rx, ry, (px, py, k) =>
    k < 0.55 ? ((px + py) % 2 ? c : null) : (px + 2 * (py % 2)) % 4 === 0 ? c : null,
  );

/** Rings of a signal going out from (x, y): broken arcs either side. */
const rings = (s: Stage, x: number, y: number, r: Ramp, n = 3): void => {
  for (let i = 0; i < n; i++)
    for (let a = 0; a < 60; a++) {
      const t = (a / 60) * Math.PI * 2;
      if (Math.abs(Math.sin(t)) > 0.72) continue;
      const q = 6 + i * 5;
      s.light.set(x + Math.cos(t) * q, y + Math.sin(t) * q * 0.8, tn(r, r.length - 1 - i));
    }
};

// --- the places -----------------------------------------------------------------------------------------------------
function backdrop(s: Stage, storm: boolean): void {
  const { region, time } = s;
  if (storm)
    sky(
      s.sky,
      time === 'day'
        ? [tn(GLASS, 3), tn(GLASS, 4), tn(GLASS, 5), tn(STAR, 0)]
        : time === 'dusk'
          ? [tn(GLASS, 2), tn(VIOLET, 1), tn(WARM, 1), tn(WARM, 2)]
          : [tn(SPACE, 0), tn(GLASS, 1), tn(GLASS, 2), tn(GLASS, 3)],
      [0, 0.35, 0.65, 0.88],
      HZ,
    );
  else if (time === 'day')
    sky(
      s.sky,
      region === 'ashfall_canyon'
        ? [tn(WARM, 2), tn(WARM, 3), tn(WARM, 4)]
        : region === 'silverrun_basin'
          ? [tn(SCREEN, 1), tn(SCREEN, 2), tn(SCREEN, 3)]
          : [tn(STAR, 0), tn(GLASS, 5), tn(STAR, 1)],
      [0, 0.42, 0.82],
      HZ,
    );
  else if (time === 'dusk') sky(s.sky, DUSK, [0, 0.1, 0.24, 0.4, 0.56, 0.7, 0.82, 0.92], HZ);
  else {
    sky(s.sky, [tn(SPACE, 0), tn(SPACE, 1), tn(SPACE, 2), tn(SPACE, 3)], [0, 0.3, 0.6, 0.88], HZ);
    stars(s.sky, 46, HZ, region.length);
  }
  const seed = region.length * 7;
  if (region === 'ashfall_canyon') {
    // mesas: a stepped skyline
    for (let x = 0; x < W; x++) {
      const n = noise(x, 21, seed);
      const top = HZ - 2 - (n > 0.62 ? 15 : n > 0.42 ? 8 : 2) - Math.round(noise(x, 4, seed + 1));
      for (let y = top; y < HZ + 2; y++)
        s.land.set(x, y, y === top ? tn(SOIL, 5) : tn(SOIL, (y - top) % 5 === 3 ? 2 : 3));
    }
  } else if (region === 'silverrun_basin') {
    ridge(s.land, {
      y: HZ - 2,
      amp: 14,
      cell: 46,
      s: seed,
      rim: tn(GRASS, 5),
      body: tn(GRASS, 3),
      foot: HZ + 2,
    });
    ridge(s.land, {
      y: HZ + 1,
      amp: 6,
      cell: 23,
      s: seed + 5,
      rim: tn(GRASS, 4),
      body: tn(GRASS, 2),
      foot: HZ + 2,
    });
  } else
    ridge(s.land, {
      y: HZ + 1,
      amp: 17,
      cell: 13,
      s: seed,
      rim: tn(GLASS, 5),
      body: tn(GLASS, 3),
      fleck: tn(GLASS, 4),
      foot: HZ + 2,
    });
  // the ground
  const g = new Sheet(W, H);
  ground(g, HZ + 1, s.soil, 3, seed + 9);
  for (let y = HZ + 1; y < H; y++) for (let x = 0; x < W; x++) s.land.set(x, y, g.get(x, y));
  if (region === 'silverrun_basin')
    // the river, across the middle distance
    for (let x = 0; x < W; x++) {
      const y0 = HZ + 4 + Math.round(Math.sin(x * 0.045) * 2);
      for (let j = 0; j < 4; j++)
        s.land.set(
          x,
          y0 + j,
          hash(x >> 2, y0 + j, 3) < 0.25 ? tn(FABRIC, 4) : tn(FABRIC, j === 0 ? 2 : 3),
        );
    }
  if (region === 'ashfall_canyon')
    for (let i = 0; i < 9; i++) {
      const x = hash(i, 1, seed) * W;
      const y = HZ + 5 + hash(i, 2, seed) * 28;
      const r = 1.5 + ((y - HZ) / 30) * 3;
      disc(s.land, x, y, r * 1.4, r, (px, py) => tn(SOIL, py < y - r * 0.3 || px < x - r ? 5 : 2));
    }
  if (region === 'glass_flats')
    for (const [x, y, h, w, l] of [
      [7, 45, 30, 8, 4],
      [15, 47, 16, 5, -2],
      [173, 44, 34, 9, -5],
      [164, 46, 17, 5, 2],
    ] as const)
      shard(s.land, x, y, h, w, l);
}

/** What is in the air, in front of everything. */
function weather(b: Sheet, s: Stage, storm: boolean): void {
  if (storm)
    for (let i = 0; i < 150; i++) {
      const x = hash(i, 1, 5) * W;
      const y = hash(i, 2, 5) * H;
      const n = 2 + Math.floor(hash(i, 3, 5) * 6);
      for (let k = 0; k < n; k++) b.set(x + k, y + (k >> 1) * 0.6, tn(STAR, i % 9 === 0 ? 1 : 0));
    }
  else if (s.region === 'ashfall_canyon' && s.time === 'dusk')
    for (let i = 0; i < 90; i++)
      b.set(hash(i, 1, 6) * W, hash(i, 2, 6) * H, tn(ROCK, hash(i, 3, 6) < 0.4 ? 5 : 4));
  else if (s.region === 'silverrun_basin' && s.time === 'night')
    for (let i = 0; i < 70; i++) {
      const x = hash(i, 1, 7) * W;
      const y = hash(i, 2, 7) * H;
      for (let k = 0; k < 3; k++) b.set(x - k * 0.5, y + k, tn(STAR, 0));
    }
  else if (s.region === 'glass_flats' && s.time === 'day')
    for (let i = 0; i < 40; i++)
      b.set(hash(i, 1, 8) * W, hash(i, 2, 8) * H, tn(STAR, hash(i, 3, 8) < 0.4 ? 2 : 1));
}

// --- the ten scenes ---------------------------------------------------------------------------------------------------
const CASTS: Readonly<Record<ArchetypeId, (s: Stage) => void>> = {
  // a lifeboat in its scorch, the beacon lit, its people round the open hatch; something small has heard it too
  pod_beacon: (s) => {
    disc(s.land, 104, 50, 40, 8, (x, y, k) =>
      k > 0.8 && hash(x, y, 3) < 0.5 ? null : tn(SOIL, k > 0.66 ? 1 : 0),
    );
    pool(s, 104, 53, 26, 6, tn(LAMP, 0));
    small(s, 'call_pod0', 104, 50, 0.78, 1.2);
    rings(s, 102, 9, ORANGE, 3);
    piece(s, 'survivor_wave', 76, 52);
    piece(s, 'survivor', 132, 53, 1);
    piece(s, 'survivor', 145, 50, 2);
    figure(s, 'mote', 24, 44, { facing: 7 });
  },
  // three carriers nose to tail over open ground, a guard walking beside them
  supply_column: (s) => {
    for (const [x, y] of [
      [150, 39],
      [110, 46],
      [66, 54],
    ] as const) {
      shade(s, x, y + 1, 20, 4);
      piece(s, 'call_carrier', x, y, 1);
    }
    figure(s, 'warden', 26, 55, { facing: 1, pose: 'walk', frame: 1 });
    // the track they have worn
    for (let i = 0; i < 60; i++) {
      const x = 20 + i * 2.7;
      s.land.set(x, 58 - (x - 20) * 0.115, tn(s.soil, 1));
    }
  },
  // the drone in its crater, eye still blinking; a Skitter has found it first
  downed_drone: (s) => {
    disc(s.land, 104, 47, 38, 10, (x, y, k) =>
      k > 0.84 ? (hash(x, y, 4) < 0.6 ? tn(s.soil, 4) : null) : tn(s.soil, k > 0.6 ? 1 : 0),
    );
    // the scar it tore coming in, from the left
    for (let x = 30; x < 80; x++)
      for (let j = 0; j < 3; j++)
        if (hash(x, j, 5) < 0.75) s.land.set(x, 38 + (x - 30) * 0.14 + j, tn(s.soil, 1));
    piece(s, 'call_drone0', 104, 46);
    figure(s, 'skitter', 146, 54, { facing: 2 });
    figure(s, 'mote', 48, 54, { facing: 7, frame: 1 });
  },
  // a store open in the ground, its light going straight up; two of its keepers coming
  precursor_cache: (s) => {
    pool(s, 90, 51, 44, 8, tn(TEAL, 1));
    piece(s, 'call_cache0', 90, 49);
    for (let y = 0; y < 34; y++) {
      const w = 9 + (34 - y) * 0.12;
      for (let x = -w; x <= w; x++)
        if ((x + y * 2 + 200) % 5 < 1 || (Math.abs(x) > w - 1 && y % 2))
          s.land.set(90 + x, y, tn(TEAL, 1));
    }
    figure(s, 'skitter', 34, 50, { facing: 7, pose: 'walk', frame: 1 });
    figure(s, 'skitter', 148, 54, { facing: 1, pose: 'walk', frame: 2 });
  },
  // the new ear going up on a rise, its guard under it
  listening_post: (s) => {
    disc(s.land, 116, 56, 56, 9, (_x, y, k) => tn(s.soil, k > 0.9 || y < 49 ? 4 : 3));
    shade(s, 116, 53, 22, 4);
    small(s, 'listening_core0', 116, 51, 0.62, 0.55);
    rings(s, 125, 9, TEAL, 3);
    figure(s, 'warden', 70, 56, { facing: 1 });
    figure(s, 'skitter', 158, 56, { facing: 7 });
  },
  // three of ours inside a ring of light, and what holds them
  cut_off_crew: (s) => {
    pool(s, 92, 50, 38, 8, tn(TEAL, 1));
    piece(s, 'captive', 84, 46);
    piece(s, 'captive', 100, 48, 1);
    prop(s.cast, warPropModel('holding_pen').prims, 92, 51, 0.92);
    piece(s, 'captive', 92, 54, 0);
    figure(s, 'warden', 40, 57, { facing: 7 });
    figure(s, 'skitter', 144, 55, { facing: 1 });
  },
  // the patrol formed up, and the lit settlement it is looking at
  garrison_relief: (s) => {
    base(s.light, 34, HZ + 6, 0.62, 4);
    figure(s, 'warden', 136, 53, { facing: 1, pose: 'walk', frame: 3 });
    figure(s, 'warden', 164, 57, { facing: 1, pose: 'walk', frame: 1 });
    figure(s, 'skitter', 106, 55, { facing: 1, pose: 'walk', frame: 1 });
    figure(s, 'mote', 86, 48, { facing: 1 });
    // the way they mean to go
    for (let i = 0; i < 3; i++)
      for (let j = -3; j <= 3; j++) {
        s.light.set(62 - i * 8 + Math.abs(j), 47 + j - i, tn(ALERT, 2 - (i >> 1)));
        s.light.set(63 - i * 8 + Math.abs(j), 47 + j - i, tn(ALERT, 1));
      }
  },
  // the courier at a dead run, the ground torn behind it
  courier_hunt: (s) => {
    figure(s, 'stalker', 74, 53, { facing: 2, pose: 'walk', frame: 1 });
    for (const [y, x0, n] of [
      [26, 90, 46],
      [32, 86, 70],
      [38, 92, 34],
      [45, 88, 58],
    ] as const)
      for (let i = 0; i < n; i++)
        if ((i * 7 + y) % 11 < 8 - (i / n) * 5)
          s.light.set(x0 + i, y, tn(TEAL, i < n * 0.3 ? 3 : i < n * 0.65 ? 2 : 1));
    // dust at its heels
    for (let i = 0; i < 60; i++) {
      const u = hash(i, 1, 9);
      s.land.set(84 + u * 62, 54 - hash(i, 2, 9) * (2 + u * 9), tn(s.soil, 5));
    }
    figure(s, 'warden', 166, 57, { facing: 1, pose: 'walk', frame: 0 });
  },
  // old hull ribs the storm has bared, a crate in their lee
  storm_salvage: (s) => {
    // the drift it came out of
    disc(s.land, 84, 52, 50, 9, (_x, y, k) => tn(GLASS, k > 0.92 || y < 46 ? 5 : 4));
    // the keel, and the ribs standing off it, tallest amidships, the lit edge toward the storm
    const hull = new Sheet(W, H);
    for (let i = 0; i < 8; i++) {
      const x = 42 + i * 11;
      const h = 17 + Math.sin(((i + 0.6) / 8) * Math.PI) * 22 - (i === 5 ? 13 : 0);
      for (let k = 0; k <= 40; k++) {
        const u = k / 40;
        const px = x + Math.sin(u * 2.1) * 9;
        const py = 50 - u * h;
        hull.rect(Math.round(px), Math.round(py), 3, 2, tn(RUST, 3));
        hull.set(px, py, tn(RUST, 5));
        hull.set(px + 2, py + 1, tn(RUST, 1));
      }
    }
    // two plates still hanging on them
    for (const [x, y, w, h] of [
      [52, 27, 18, 11],
      [87, 30, 15, 9],
    ] as const)
      for (let j = 0; j < h; j++)
        for (let k = 0; k < w; k++)
          if (hash(k >> 1, j >> 1, x) > 0.12)
            hull.set(x + k + (h - j) * 0.3, y + j, tn(ARMOR, j === 0 ? 4 : k % 8 === 7 ? 1 : 2));
    for (let x = 36; x < 136; x++) for (let j = 0; j < 3; j++) hull.set(x, 48 + j, tn(RUST, 4 - j));
    outline(hull, OUTLINE);
    s.cast.blit(hull, 0, 0);
    // the drift still lies over its foot
    for (let x = 30; x < 142; x++) {
      const top = 49 + Math.round(noise(x, 9, 21) * 4);
      for (let y = top; y < 56; y++) s.cast.set(x, y, tn(GLASS, y === top ? 5 : 4));
    }
    piece(s, 'cargo_crate', 150, 52);
    figure(s, 'skitter', 28, 55, { facing: 7, pose: 'walk', frame: 2 });
    // lightning, far off
    let x = 150;
    for (let y = 0; y < HZ - 3; y++) {
      x += hash(y, 1, 11) < 0.5 ? -1 : 1;
      s.sky.set(x, y, tn(FLASH, 3));
      s.sky.set(x + 1, y, tn(STAR, 1));
      if (y > 9 && y < 16) s.sky.set(x + (y - 9) * 2, y, tn(STAR, 1));
    }
  },
  // a patrol asleep round its console, and the moon up
  quiet_ground: (s) => {
    const [mx, my] = [22, 9];
    disc(s.light, mx, my, 7, 7, (x, y) =>
      (x + 0.5 - mx - 3.5) ** 2 + (y + 0.5 - my + 2) ** 2 < 36
        ? null
        : tn(STAR, s.time === 'day' ? 1 : 2),
    );
    pool(s, 92, 51, 20, 5, tn(VIOLET, 3));
    piece(s, 'call_console0', 92, 48);
    const asleep = new Sheet(W, H);
    // lying down: each body a leg's length lower, its feet under the ground line
    for (const [x, y, facing] of [
      [50, 53, 7],
      [134, 54, 1],
    ] as const) {
      shade(s, x, y, 13);
      unit(asleep, 'skitter', x, y + 8, { facing });
      for (let j = y + 1; j < H; j++) for (let i = x - 24; i < x + 24; i++) asleep.set(i, j, 0);
    }
    shade(s, 164, 50, 8);
    unit(asleep, 'mote', 164, 61, { facing: 1 });
    // eyes shut: every light of theirs out
    for (let i = 0; i < asleep.px.length; i++) {
      const c = asleep.px[i] as number;
      if (c) s.cast.px[i] = TEAL.includes(c) ? tn(VIOLET, 1) : c;
    }
  },
};

const LAND_SHADE: Readonly<Record<CallTime, Uint8Array>> = {
  day: shiftTable(0),
  dusk: shiftTable(1, 1),
  night: shiftTable(2, 1),
};
const CAST_SHADE: Readonly<Record<CallTime, Uint8Array>> = {
  day: shiftTable(0),
  dusk: shiftTable(0),
  night: shiftTable(1, 1),
};

/** A call's picture: the archetype's scene in a region at a time of day. */
export function callPicture(id: ArchetypeId, region: RegionId, time: CallTime): PixelBuffer {
  const make = (): Sheet => new Sheet(W, H);
  const s: Stage = {
    region,
    time,
    sky: make(),
    land: make(),
    cast: make(),
    light: make(),
    soil: SOILS[region] ?? SOIL,
  };
  const storm = id === 'storm_salvage';
  backdrop(s, storm);
  CASTS[id](s);
  const b = make();
  b.blit(s.sky, 0, 0);
  const lay = (from: Sheet, t: Uint8Array): void => {
    for (let i = 0; i < b.px.length; i++) {
      const c = from.px[i] as number;
      if (c) b.px[i] = t[c] as number;
    }
  };
  lay(s.land, LAND_SHADE[time]);
  weather(b, s, storm);
  lay(s.cast, CAST_SHADE[time]);
  lay(s.light, LAND_SHADE.day);
  return b;
}
