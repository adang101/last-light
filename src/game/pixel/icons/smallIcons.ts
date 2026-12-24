/**
 * P3: the small icons in pixel art: battle status markers (9 x 9 on a dark disc, shown 2x over a unit), the colony's
 * stock icons (14 x 14 for the top bar, 8 x 8 inline), tray icons over rooms (18 x 18) and incident icons (16 x 16).
 * Contracts: src/game/battle/fxArt.ts, src/game/colony/art.ts (keys stay). DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { AMBER, ALERT, BILE, EMBER, GOLD, GREEN, SUIT, TEAL, VISOR, type Ramp } from '../palette';
import { Sketch, ink, type Rows } from './ink';
import { SYM } from './parts';

// --- battle status markers ------------------------------------------------------------------------------------
const STATUS: Readonly<Record<string, { ramp: Ramp; rows: Rows }>> = {
  suppressed: { ramp: AMBER, rows: ['a.a.a', '.....', 'A...A', 'AA.AA', '.AAA.'] },
  marked: { ramp: ALERT, rows: ['..A..', '.A.A.', 'A.A.A', '.A.A.', '..A..'] },
  revealed: { ramp: TEAL, rows: ['A...A', '.www.', 'wwAww', '.www.', 'A...A'] },
  cloaked: { ramp: TEAL, rows: ['.A.A.', '.....', 'A.A.A', '.....', '.A.A.'] },
  stim: { ramp: GREEN, rows: ['..A..', '.AAA.', '..A..', 'www..', 'w....'] },
  enraged: { ramp: EMBER, rows: ['A...A', 'AA.AA', '.....', 'A...A', 'AA.AA'] },
  legs_down: { ramp: AMBER, rows: ['.w...', '.w...', '..w.A', '.A.w.', 'A..ww'] },
  hacking: { ramp: VISOR, rows: ['wwwww', 'wAAAw', 'wA.Aw', 'wAAAw', 'wwwww'] },
  kill_zone: { ramp: AMBER, rows: ['A....', 'AAA..', 'A.AAA', 'AAA..', 'A....'] },
  rallied: { ramp: AMBER, rows: ['wAAAA', 'wAAA.', 'wAAAA', 'w....', 'w....'] },
  covering: { ramp: VISOR, rows: ['www..', 'wAw.A', 'wAwAA', 'wAw.A', '.w...'] },
  shield_broken: { ramp: TEAL, rows: ['.AAA.', 'A.A.A', 'A..AA', 'AA..A', '.AAA.'] },
  guest: { ramp: GREEN, rows: ['.WW.A', '.WW.A', 'AAAAA', 'AAAA.', '.AA..'] },
  courier: { ramp: GOLD, rows: ['A.A..', '.A.A.', '..AAA', '.A.A.', 'A.A..'] },
};

export function statusIcon(id: string): PixelBuffer {
  const s = STATUS[id] ?? STATUS.marked!;
  const sk = new Sketch(9, 9);
  sk.disc(4, 4, 4.3, '5');
  sk.put(s.rows, 2, 2);
  return ink(sk, { accent: s.ramp, outline: false, legend: { '5': SUIT[1] as number } });
}

// --- stock and tray icons -------------------------------------------------------------------------------------
/** The resources' objects: a ration pack, alloy ingots, a data chip, a cryo vial, a Precursor salvage shard. */
const STOCK: Readonly<Record<string, Rows>> = {
  rations: [
    '..........', //
    '.iiiiiiii.',
    'iiiiiiiiii',
    'iihhhhhhii',
    'iihiiiihii',
    'iihhhhhhii',
    'iiiiiiiiii',
    'iiiiiiiiii',
    '.iiiiiiii.',
  ],
  alloys: [
    '....ssssss', //
    '...ssssss.',
    '..ssssss..',
    'ssssssss..',
    'sssssss...',
    'ssssss....',
    'gggggg....',
  ],
  data: [
    '.c.c.c.c.', //
    'ggggggggg',
    'gcccccccg',
    'gcCCCCccg',
    'gccccccc.',
    'gcCCccccg',
    'gcccccccg',
    'ggggggggg',
    '.c.c.c.c.',
  ],
  cryo: [
    '...ss...', //
    '..ssss..',
    '..wwww..',
    '.wccccw.',
    '.wcCccw.',
    '.wcCccw.',
    '.wccccw.',
    '.wccccw.',
    '..wwww..',
  ],
  salvage: [
    '.....pp...', //
    '....pppp..',
    '...ppptp..',
    '..ppptpp..',
    '.pppTppp..',
    '.pptpppp..',
    'ppTpppp...',
    'ptpppp....',
    '.ppp......',
  ],
};

/** Inline stock icons at 8 x 8: the same objects, simplified. */
const STOCK_SMALL: Readonly<Record<string, Rows>> = {
  rations: ['iiiiii', 'ihhhhi', 'ihiihi', 'iiiiii'],
  alloys: ['..ssss', '.ssss.', 'ssss..', 'ggg...'],
  data: ['gggggg', 'gcCccg', 'gccccg', 'gggggg'],
  cryo: ['.ss.', 'wwww', 'wccw', 'wCcw', 'wccw', '.ww.'],
  salvage: ['...pp', '..ptp', '.pTp.', 'ptp..', 'pp...'],
};

export function stockIcon(id: string, size: 'bar' | 'inline'): PixelBuffer {
  if (size === 'inline') {
    const sk = new Sketch(8, 8).centre(STOCK_SMALL[id] ?? STOCK_SMALL.data!);
    return ink(sk, {});
  }
  const sk = new Sketch(14, 14).centre(STOCK[id] ?? STOCK.data!);
  return ink(sk, {});
}

/** A tray icon over a room: the stock object on a small plinth with a lit rim, 18 x 18. */
export function trayIcon(id: string): PixelBuffer {
  const sk = new Sketch(18, 18);
  sk.centre(STOCK[id] ?? STOCK.data!, 0, -2);
  sk.rect(3, 14, 12, 2, 's');
  return ink(sk, {});
}

// --- incident icons --------------------------------------------------------------------------------------------
const INCIDENT: Readonly<Record<string, { ramp: Ramp; rows: Rows }>> = {
  fire: {
    ramp: EMBER,
    rows: [
      '.....a......',
      '....aa...a..',
      '...aAa..aa..',
      '..aaAAa.aa..',
      '.aaAAAaaaa..',
      '.aAAffAAaa..',
      'aaAfffAAaaa.',
      'aaAffffAAaa.',
      '.aaAfffAaa..',
      '..aaaaaaa...',
    ],
  },
  breach: {
    ramp: VISOR,
    rows: [
      'ssssssssssss',
      'sss.ssss.sss',
      'ss..A.....ss',
      's..A.A.A..ss',
      'ss..AA.A...s',
      'sss...A..sss',
      'ss..A.A...ss',
      'sss.ssss.sss',
      'ssssssssssss',
    ],
  },
  surge: {
    ramp: AMBER,
    rows: SYM.bolt!.map((r) => r.replace(/a/g, 'A')).concat(['.....', 'ss.ss']),
  },
  lance: {
    ramp: ALERT,
    rows: [
      '....AA....',
      '....AA....',
      '....AA....',
      '....AA....',
      '....AA....',
      '..a.AA.a..',
      '.a.aAAa.a.',
      'aaaAAAAaaa',
      '.aaaaaaaa.',
      'ssssssssss',
    ],
  },
  boarding: {
    ramp: ALERT,
    rows: [
      '..pppppp..',
      '.pppppppp.',
      'ppaapppaap',
      'pppppppppp',
      '.pp.pp.pp.',
      '.p..pp..p.',
      'p...pp...p',
      'sssssssss.',
    ],
  },
  lamprey: {
    ramp: BILE,
    rows: [
      '....2222....',
      '..22222222..',
      '.222.aa.222.',
      '22.aaaaaa.22',
      '2.aa.aa.aa.2',
      '22.aaaaaa.22',
      '.222.aa.222.',
      '..22222222..',
      '....2222....',
    ],
  },
  probe: {
    ramp: TEAL,
    rows: [
      '....pp....',
      '...pppp...',
      '..pptApp..',
      '.pppAApp..',
      '..pppppp..',
      '...pppp...',
      '....pp....',
      '..a.aa.a..',
      '.a..aa..a.',
    ],
  },
};

export function incidentIcon(kind: string): PixelBuffer {
  const s = INCIDENT[kind] ?? INCIDENT.fire!;
  return ink(new Sketch(16, 16).centre(s.rows), { accent: s.ramp });
}
