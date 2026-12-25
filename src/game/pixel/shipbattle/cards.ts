/**
 * K3: the pictures on the opening's story cards (docs/prologue-script.md), 320 x 180, each put together from the same parts
 * the scenes use, so a card never shows a place the player cannot also see. `cardArt(id)` paints one. DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { emberSide } from '../ember/side';
import {
  ALERT,
  EMBER,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OUTLINE,
  ROCK,
  SPACE,
  STAR,
  TEAL,
  type Ramp,
} from '../palette';
import { colonistFrame, colonistLook } from '../ship/colonist';
import { hash } from '../tiles';
import { emberBattleHull, emberBattleLayout } from './emberHull';
import { slipLamp, slipTower, slipTruss, TRUSS, yardHand } from './slip';
import { tn, vnoise } from './sculpt';
import { kindlingSprite } from './wing';
import { AEGIS_VIGIL } from './vigil';
import { enemyWhole } from './enemyState';
import { edenReveal, steadfastBelow } from './worlds';

export const CARD_SIZE = { w: 320, h: 180 } as const;
/** last_burn (step 1), pale (step 2), jump (end of it), eden (step 3), hangar (step 4), lances (step 5). */
export const CARD_IDS = ['last_burn', 'pale', 'jump', 'eden', 'hangar', 'lances'] as const;
export type CardId = (typeof CARD_IDS)[number];

/** Any picture as a dark shape against the light, with a thin lit edge on the side the light is. */
function shape(src: PixelBuffer, body: number, rim: number, from: 1 | -1): PixelBuffer {
  const b = new PixelBuffer(src.w, src.h);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      if (!src.get(x, y)) continue;
      const open = !src.get(x + from, y) || !src.get(x + from * 2, y);
      b.set(x, y, open ? rim : body);
    }
  return b;
}

/** Turn a picture's tones down `by` steps, keeping what glows. */
function dim(src: PixelBuffer, by: number, glow: readonly Ramp[]): PixelBuffer {
  const b = new PixelBuffer(src.w, src.h);
  for (let i = 0; i < src.px.length; i++) {
    const c = src.px[i] as number;
    if (!c) continue;
    let out = c;
    if (!glow.some((r) => r.indexOf(c) > 0)) {
      const at = ROCK.indexOf(c);
      out = at >= 0 ? (at - by < 0 ? OUTLINE : tn(HULL, at - by)) : OUTLINE;
    }
    b.px[i] = out;
  }
  return b;
}

function lastBurn(): PixelBuffer {
  const { w, h } = CARD_SIZE;
  const b = steadfastBelow({ w, h, stations: 14 });
  const tower = slipTower();
  b.blit(tower, 214, -28);
  // the bow, close: plated decks, then bare ribs where the nose should be
  const g = { cells: 2, layers: 1 };
  const L = emberBattleLayout(g);
  const hull = emberBattleHull(g);
  const { x, y, w: iw, h: ih } = L.inner;
  for (let j = y - 12; j < y + ih; j++)
    for (let i = x; i < x + iw; i++) {
      if (hull.get(i, j)) continue;
      const seam = (j - y) % 34 === 0 || (i + (((j - y) / 34) | 0) * 23) % 58 === 0;
      const port =
        (j - y) % 34 > 12 &&
        (j - y) % 34 < 18 &&
        (i - x) % 14 < 4 &&
        hash(((i - x) / 14) | 0, ((j - y) / 34) | 0, 900) < 0.5;
      hull.set(
        i,
        j,
        port
          ? tn(LAMP, 2)
          : seam
            ? tn(ROCK, 1)
            : tn(ROCK, (j - y) % 34 < 3 ? 4 : (j - y) % 34 > 28 ? 2 : 3),
      );
    }
  b.blit(hull, 250 - L.w, -14);
  b.blit(yardHand(2), 176, 42);
  b.blit(yardHand(0), 40, 108 - 61);
  const t = slipTruss();
  for (const i of [-60, 116, 292]) b.blit(t, i, -18);
  for (const i of [-60, 116]) for (const l of TRUSS.lamps) b.blit(slipLamp(0), i + l - 36, 20);
  return b;
}

function pale(): PixelBuffer {
  const { w, h } = CARD_SIZE;
  const b = steadfastBelow({ w, h, stage: 1, stations: 5, pale: 0.62 });
  const dark = tn(HULL, 0);
  const rim = tn(ROCK, 4);
  // the slip in the foreground, dead, and somebody at the rail
  b.blit(shape(slipTruss(), dark, tn(HULL, 3), 1), 0, -24);
  b.blit(shape(slipTruss(), dark, tn(HULL, 3), 1), 176, -24);
  for (const x of [28, 116]) b.blit(shape(slipLamp(2), dark, tn(HULL, 3), 1), x - 20, 14);
  b.rect(0, 158, 150, 22, dark);
  b.hline(0, 149, 158, rim);
  b.vline(149, 158, 179, rim);
  for (let x = 6; x < 150; x += 28) {
    b.vline(x, 126, 158, dark);
    b.vline(x + 1, 126, 158, tn(ROCK, 3));
  }
  b.hline(0, 149, 126, rim);
  b.hline(0, 149, 127, dark);
  b.hline(0, 149, 142, tn(ROCK, 2));
  b.blit(shape(colonistFrame(colonistLook('c1', 'officer'), 'idle', 0), dark, rim, 1), 84, 88);
  b.blit(shape(colonistFrame(colonistLook('c6', 'hardhat'), 'idle', 1), dark, rim, 1), 52, 88);
  return b;
}

function jump(): PixelBuffer {
  const { w, h } = CARD_SIZE;
  const b = new PixelBuffer(w, h);
  b.px.fill(tn(SPACE, 0));
  for (let i = 0; i < 26; i++)
    b.set(Math.floor(hash(i, 1, 910) * w), Math.floor(hash(i, 2, 910) * h), tn(STAR, 0));
  const e = emberSide(208, { charge: 0, docked: 0, plume: false });
  const ship = dim(e.buf, 3, [LAMP]);
  b.blit(ship, 60, 66);
  // the lamps throw a little light on nothing
  for (let y = 0; y < ship.h; y++)
    for (let x = 0; x < ship.w; x++)
      if (LAMP.indexOf(ship.get(x, y)) > 1)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const c = b.get(60 + x + dx, 66 + y + dy);
          if (HULL.includes(c) || c === OUTLINE) b.set(60 + x + dx, 66 + y + dy, tn(LAMP, 0));
        }
  return b;
}

function hangar(): PixelBuffer {
  const { w, h } = CARD_SIZE;
  const b = new PixelBuffer(w, h);
  // the end wall, the deck running to it, the ribs of the roof
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const floor = y > 116;
      const rib = !floor && (x < 46 || x > 274) && (x + (y >> 1)) % 22 < 5;
      b.set(
        x,
        y,
        floor
          ? tn(HULL, (y - 116) % 13 < 1 + ((y - 116) >> 5) ? 0 : y > 140 ? 2 : 1)
          : rib
            ? tn(HULL, 3)
            : tn(HULL, y < 14 ? 0 : 1),
      );
    }
  for (let i = -6; i <= 6; i++)
    for (let y = 117; y < h; y++)
      b.set(Math.round(160 + i * (20 + (y - 117) * 0.7)), y, tn(HULL, 0));
  // the outer door, two leaves in a hazard frame
  b.rect(56, 14, 208, 103, OUTLINE);
  for (let y = 16; y < 116; y++)
    for (let x = 58; x < 262; x++) {
      const edge = x < 64 || x > 255 || y < 22;
      b.set(
        x,
        y,
        edge
          ? ((x + y) >> 3) % 2
            ? tn(HAZARD, 1)
            : OUTLINE
          : (y - 22) % 24 === 0
            ? tn(HULL, 1)
            : (y - 22) % 24 === 1
              ? tn(HULL, 5)
              : x === 159 || x === 160
                ? OUTLINE
                : tn(HULL, 3),
      );
    }
  // the circle: too round, nearly closed, white where the cutter is now
  const cx = 160;
  const cy = 72;
  const at = 4.6;
  for (let y = -44; y <= 44; y++)
    for (let x = -44; x <= 44; x++) {
      const d = Math.hypot(x, y);
      const a = (Math.atan2(y, x) + Math.PI * 2.5) % (Math.PI * 2);
      const age = at - a;
      if (d < 37 && a < at && d > 31) continue;
      if (d >= 36 && d < 40 && age > 0)
        b.set(
          cx + x,
          cy + y,
          age < 0.25
            ? tn(IVORY, 5)
            : age < 1.1
              ? tn(TEAL, 4)
              : age < 2.4
                ? tn(TEAL, 3)
                : tn(TEAL, 2),
        );
      else if (d >= 33 && d < 43 && age > 0 && (x + y) % 2 === 0)
        b.set(cx + x, cy + y, tn(TEAL, 1));
    }
  const tx = Math.round(cx + Math.cos(at - Math.PI / 2) * 38);
  const ty = Math.round(cy + Math.sin(at - Math.PI / 2) * 38);
  for (let i = 0; i < 34; i++) {
    const a = 0.4 + hash(i, 1, 920) * 2.4;
    const L = 5 + hash(i, 2, 920) * 26;
    for (let j = 3; j < L; j++)
      if (hash(i, j, 921) < 0.6)
        b.set(
          Math.round(tx + Math.cos(a) * j),
          Math.round(ty + Math.sin(a) * j + j * j * 0.02),
          j < 9 ? tn(IVORY, 5) : tn(TEAL, 3),
        );
  }
  b.rect(tx - 2, ty - 2, 5, 5, tn(IVORY, 5));
  // two boats that will not fly
  for (const [i, x, y] of [
    [0, 14, 106],
    [1, 248, 112],
  ] as const) {
    const k = kindlingSprite(i, i ? 'dive' : 'climb');
    for (let v = 0; v < k.h; v++)
      for (let u = 0; u < k.w; u++) {
        const c = k.get(u, v);
        if (!c || (u < 6 && v > 10 && v < 20)) continue;
        const burnt = vnoise(u + i * 60, v, 7, 922) > 0.52;
        const at2 = IVORY.indexOf(c);
        b.set(x + u, y + v, burnt ? tn(HULL, 0) : at2 > 1 ? tn(IVORY, at2 - 2) : c);
      }
    for (let j = 0; j < 9; j++) b.set(x + 14 + j * 4, y + 3 - (j % 3), tn(EMBER, 2 + (j % 2)));
  }
  // three Marines, who will need telling
  for (const [i, x, y] of [
    [0, 70, 100],
    [1, 122, 106],
    [2, 196, 102],
  ] as const)
    b.blit(
      colonistFrame(
        colonistLook(`m${i}`, 'fatigues', undefined, true),
        i === 1 ? 'idle' : 'work',
        i,
      ),
      x,
      y,
      i === 2,
    );
  b.rect(150, 4, 20, 6, OUTLINE);
  b.rect(152, 5, 16, 4, tn(ALERT, 1));
  b.rect(156, 5, 8, 2, tn(ALERT, 2));
  return b;
}

function lances(): PixelBuffer {
  const { w, h } = CARD_SIZE;
  const b = new PixelBuffer(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) b.set(x, y, hash(x, y, 930) < 0.005 ? tn(STAR, 1) : tn(SPACE, 0));
  const eden = edenReveal({ w: 480, h: 270, stage: 2 });
  for (let y = 112; y < h; y++)
    for (let x = 0; x < w; x++)
      if (eden.get(x + 60, y - 50) && y - 50 > 62) b.set(x, y, eden.get(x + 60, y - 50));
  // the ring, close: it does not fit in the hole
  const v = enemyWhole(AEGIS_VIGIL, { stage: 0, rooms: [], ms: 0 });
  b.blit(v, 92, -84);
  const from = { x: 96, y: 91 };
  // three threads of light, all at once, each to its own room
  const to = [
    [-4, 22],
    [-4, 104],
    [-4, 176],
  ] as const;
  for (const [x1, y1] of to)
    for (let k = 0; k <= 1; k += 0.004) {
      const x = Math.round(from.x + (x1 - from.x) * k);
      const y = Math.round(from.y + (y1 - from.y) * k);
      b.set(x, y, tn(TEAL, 4));
      b.set(x, y + 1, tn(TEAL, 2));
    }
  for (let y = -13; y <= 13; y++)
    for (let x = -13; x <= 13; x++) {
      const d = Math.hypot(x, y) + vnoise(x + 30, y + 30, 5, 931) * 3;
      if (d < 13)
        b.set(from.x + x, from.y + y, d < 6 ? tn(IVORY, 5) : d < 9.5 ? tn(TEAL, 4) : tn(TEAL, 3));
    }
  // the breach we look through: torn plate, lit cold along the lip
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const e =
        Math.hypot((x - 160) / 168, (y - 90) / 92) +
        (vnoise(x, y, 26, 932) - 0.5) * 0.34 +
        (vnoise(x, y, 8, 933) - 0.5) * 0.12;
      if (e < 0.93) continue;
      b.set(
        x,
        y,
        e < 0.95
          ? tn(TEAL, 2)
          : e < 0.975
            ? tn(ROCK, 4)
            : e < 1
              ? OUTLINE
              : (x + y) % 37 < 2
                ? tn(HULL, 0)
                : tn(HULL, 1),
      );
    }
  return b;
}

/** A card's picture, 320 x 180. */
export function cardArt(id: CardId): PixelBuffer {
  switch (id) {
    case 'last_burn':
      return lastBurn();
    case 'pale':
      return pale();
    case 'jump':
      return jump();
    case 'eden':
      return edenReveal({ w: CARD_SIZE.w, h: CARD_SIZE.h, stage: 2 });
    case 'hangar':
      return hangar();
    case 'lances':
      return lances();
  }
}
