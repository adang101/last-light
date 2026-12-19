/**
 * M4c: the ship defense icons (16 x 16, the P3 style: ink letters, light from the upper left, a 1 px outline), for
 * the Ship status sheet, the room sheet, the shuttle strip and the Memorial Wall. Contract keys:
 * `colony.icon.defense.<id>` (src/game/colony/art.ts, DEFENSE_ICONS). DOM-free.
 */
import type { PixelBuffer } from '../buffer';
import { ACCENT, ALERT, AMBER, GREEN, PEARL, TEAL, VISOR, type Ramp } from '../palette';
import { Sketch, ink, type Rows } from './ink';
import { SYM, WEAPON } from './parts';

interface IconDef {
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

const DEFENSE: Readonly<Record<string, IconDef>> = {
  // Point Defense: a flak turret dome on the hull, twin barrels up to the right, a burst at their ends
  point_defense: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(['m.m', '.M.', 'm.m'], 12, 0);
      sk.line(4, 8, 11, 2, 'w').line(6, 9, 13, 4, 'w');
      sk.put(
        ['...6666...', '..666666..', '.66666666.', '6666aa6666', 'gggggggggg', 'g.g.g.g.g.'],
        1,
        8,
      );
    },
  },
  // the Chapel: an arched window with a holo-star, a candle on the sill
  chapel: {
    ramp: AMBER,
    rows: [
      '...4444...', //
      '..4kkkk4..',
      '.4kkkMkk4.',
      '.4kkmMmk4.',
      '.4kkmMmk4.',
      '.4kkkwkk4.',
      '.4kkkwkk4.',
      '.4kkkkkk4.',
      '.4444f444.',
      '.....w....',
      '.....w....',
      '4444444444',
    ],
  },
  // the Shield Array: the hex shield over the ship's bow
  shield_array: { ramp: VISOR, rows: SYM.shield! },
  // the Sensor Suite: a dish with signal arcs
  sensor_suite: {
    ramp: GREEN,
    rows: [
      '.......a.a', //
      '.ss....a..',
      'sss..a..a.',
      'ssss...a..',
      '.ssss.....',
      '..sssg....',
      '...sgg....',
      '....g.....',
      '...ggg....',
      '.sssssss..',
    ],
  },
  // the Armory: a rifle over a rack bar
  armory: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(WEAPON.cr7!, 1, 4);
      sk.rect(1, 12, 14, 2, 'u');
    },
  },
  // the Bridge: the captain's chair under the command star
  command_bunker: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(SYM.star!, 6, 0);
      sk.put(['.nnnnn.', 'nnnnnnn', 'nnnnnnn', 'snnnnns', 'sssssss', '...g...', '.ggggg.'], 5, 6);
    },
  },
  // the Medbay: the medic-green cross (never red)
  medbay: { ramp: GREEN, rows: SYM.cross! },
  // Pressure doors: a bulkhead door shut, hazard stripes across its seam
  pressure_doors: {
    ramp: AMBER,
    rows: [
      'ssssssssssss', //
      's6666666666s',
      's6666666666s',
      's6666666666s',
      's6666666666s',
      'shhkhhkhhkhs',
      'skhhkhhkhhks',
      's6666666666s',
      's6666666666s',
      's666m666666s',
      's6666666666s',
      'ssssssssssss',
    ],
  },
  // Covering fire: the shuttle diving, tracers streaking past it and a flak burst behind
  covering: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(['m.m', '.M.', 'm.m'], 1, 1);
      sk.put(['m.m', '.M.', 'm.m'], 11, 0);
      for (const [x, y] of [
        [5, 1],
        [6, 3],
        [8, 0],
        [9, 2],
      ] as const)
        sk.set(x, y, 'F');
      sk.put(['....ss....', '...sccs...', '.ssssssss.', 'ssssssssss', '.oooooooo.'], 3, 9);
    },
  },
  // armed crew: a crew figure with a rifle slung across the chest
  armed: {
    ramp: ACCENT,
    paint: (sk) => {
      sk.put(
        [
          '....ff....', //
          '...ffff...',
          '...ffff...',
          '....ff....',
          '..aaaaaa..',
          '.aaaaaaaa.',
          '.aaaaaaaa.',
          '.aaaaaaaa.',
          '..aa..aa..',
          '..aa..aa..',
          '..kk..kk..',
        ],
        3,
        2,
      );
      sk.line(2, 12, 13, 5, 'g').line(3, 12, 14, 5, 'g');
      sk.set(14, 4, 'g');
    },
  },
  // boarders: three construct heads, pearl with teal eyes, on a red warning bar
  boarders: {
    ramp: ALERT,
    rows: [
      '.pp...pp......', //
      'pppp.pppp.....',
      'pTpp.pTpp..pp.',
      'pppp.pppp.pppp',
      '.pp...pp..pTpp',
      '.vv...vv..pppp',
      '...........pp.',
      '..............',
      'aaaaaaaaaaaaaa',
      'aAaAaAaAaAaAaA',
    ],
  },
  // the fallen: a memorial candle before a brass plate
  fallen: {
    ramp: AMBER,
    rows: [
      '.....F.....', //
      '....fFf....',
      '....fFf....',
      '.....w.....',
      '.yyyywyyyy.',
      '.yYYYwYYYy.',
      '.yyyywyyyy.',
      '.yYYYwYYYy.',
      '.yyyywyyyy.',
      '....www....',
      '...wwwww...',
    ],
  },
  // a Vigil pass: the orbital lens with its focus lit, a dashed pass arc under it
  vigil: {
    ramp: TEAL,
    rows: [
      'v..........v', //
      '.vv......vv.',
      '..pppppppp..',
      'pppppppppppp',
      '..ppppPppp..',
      '.....aa.....',
      '.....A......',
      '............',
      'm.m.m.m.m.m.',
    ],
  },
  // a region: a map pin over a hex
  region: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(
        SYM.hex!.map((r) => r.replace(/a/g, 's')),
        3,
        6,
      );
      sk.put(SYM.pin!, 5, 3);
    },
  },
};

export const DEFENSE_ICON_IDS: readonly string[] = Object.keys(DEFENSE);

export function defenseIcon(id: string): PixelBuffer {
  const d = DEFENSE[id] ?? DEFENSE.point_defense!;
  const sk = new Sketch(16, 16);
  if (d.rows) sk.centre(d.rows);
  d.paint?.(sk);
  return ink(sk, { accent: d.ramp, legend: { p: PEARL } });
}
