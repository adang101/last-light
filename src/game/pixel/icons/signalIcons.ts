/**
 * M4d: the Signal's icons (16 x 16, the P3 style: ink letters, light from the upper left, a 1 px outline) for the top
 * bar's meter, the Signal sheet, the briefing's doctrines, the room sheet and the Kindling log. Contract keys:
 * `colony.icon.signal.<id>` (src/game/colony/art.ts, SIGNAL_ICONS), the sources as `source.<id>` after the rules'
 * Signature lines (`signal.source.<id>` labels). Colour language: what makes noise in the Pale's bile, what quiets it
 * in deep UTSC blue, the Precursor nodes pearl and teal. DOM-free.
 */
import type { PixelBuffer } from '../buffer';
import { ACCENT, ALERT, AMBER, BILE, GREEN, PEARL, TEAL, type Ramp } from '../palette';
import { CRAWLER } from './actTwoIcons';
import { beacon } from './callIcons';
import { Sketch, ink, type Rows } from './ink';
import { SYM, WEAPON } from './parts';

interface IconDef {
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

/** Arcs of radius r round (cx, cy), kept to the angles in [a0, a1] (radians, screen y down). */
function arcs(
  sk: Sketch,
  cx: number,
  cy: number,
  rs: readonly number[],
  a0: number,
  a1: number,
  ch: string,
): void {
  for (const r of rs) sk.ring(cx, cy, r, ch, (a) => a < a0 || a > a1);
}

const UP_RIGHT: [number, number] = [-Math.PI / 2 - 0.15, 0.15];

/** The Dampener Pylon's figure (the board's model): a tapered UTSC mast, three baffle fins, a blue lamp. */
const PYLON: Rows = [
  '......cc......', //
  '......bb......',
  '...ssssssss...',
  '......ss......',
  '....ssssss....',
  '......ss......',
  '.....ssss.....',
  '.....ssss.....',
  '...ssssssss...',
  '.....ssss.....',
  '.....ssss.....',
  '....ssssss....',
  '..hhhhhhhhhh..',
  '.gggggggggggg.',
];

const SOURCES: Readonly<Record<string, IconDef>> = {
  // the Ember in orbit: the ship side-on, its drive lit
  ember: {
    ramp: AMBER,
    rows: [
      '....sss.......', //
      'fsssssssssss..',
      'Ffssssssssssss',
      'fssssbbbbbssbb',
      'Ffssssssssssss',
      'fsssssssssss..',
      '....ssssss....',
    ],
  },
  // the Long Convoy on the move: a crawler under its tarp
  convoy: { ramp: AMBER, rows: CRAWLER },
  // what the calls from Eden left behind (M4k): the calls chip's beacon
  calls: { ramp: BILE, paint: beacon },
  // a Reactor cell: a glass column with banded glow in a steel cage
  reactor: {
    ramp: AMBER,
    rows: [
      '.ssssssss.', //
      '.s.cCCc.s.',
      '.ssssssss.',
      '.s.cCCc.s.',
      '.s.cCCc.s.',
      '.ssssssss.',
      '.s.cCCc.s.',
      '.s.cCCc.s.',
      '.ssssssss.',
      'gggggggggg',
    ],
  },
  // the Comms Array on broadcast: a dish throwing wide arcs
  comms: {
    ramp: BILE,
    paint: (sk) => {
      sk.put(
        ['w.....', 'ww....', '.ww...', '..wwg.', '...www', '...ww.', '..gg..', '.gggg.'],
        1,
        7,
      );
      arcs(sk, 5, 10, [3.5, 6, 8.5], ...UP_RIGHT, 'a');
    },
  },
  // a shuttle run: the shuttle climbing with its burn
  shuttle: {
    ramp: AMBER,
    rows: [
      '..........ss.', //
      '........ssss.',
      '......sssssbs',
      '....ssssssss.',
      '..ooossssss..',
      '.ff.oosss....',
      'fF...........',
    ],
  },
  // the Dampener Core: the baffle column round its quiet blue heart
  core: { ramp: ACCENT, rows: SYM_CORE() },
  // a settlement: two prefabs and a dome under a blue beacon
  settlement: {
    ramp: ACCENT,
    rows: [
      '..........B..', //
      '..........s..',
      '...www....s..',
      '..wwwww...s..',
      '.wwwwwww.....',
      'ssssssss6666.',
      'smmssmms6mm6.',
      'ssssssss6666.',
      'zzzzzzzzzzzzz',
    ],
  },
  // a Mine: the headframe and its wheel over the shaft
  mine: {
    ramp: AMBER,
    rows: [
      '....ggg....', //
      '...g.g.g...',
      '....ggg....',
      '...uuuuu...',
      '...u...u...',
      '..u.....u..',
      '..u.....u..',
      '.u.......u.',
      'zzzz...zzzz',
      'zzzzzzzzzzz',
    ],
  },
  // a Habitat: the dome with its warm windows
  habitat: {
    ramp: AMBER,
    rows: [
      '....wwwww....', //
      '..wwwwwwwww..',
      '.wwwwwwwwwww.',
      'wwmmwwmmwwmww',
      'wwwwwwwwwwwww',
      'wwwwwmmmwwwww',
      'zzzzzzzzzzzzz',
    ],
  },
  // a Landing Pad: the slab with its painted H
  landing_pad: {
    ramp: AMBER,
    rows: [
      '...zzzzzzz...', //
      '.zzzhzzzhzzz.',
      'zzzzhzzzhzzzz',
      'zzzzhhhhhzzzz',
      'zzzzhzzzhzzzz',
      '.zzzhzzzhzzz.',
      '...zzzzzzz...',
    ],
  },
  // a Turret Nest: the gun behind sandbags
  turret_nest: { ramp: AMBER, rows: SYM.turret! },
  // a Sensor Mast: the lattice and its red light
  sensor_mast: {
    ramp: ALERT,
    rows: [
      '...R...', //
      '...s...',
      '..sss..',
      '..s.s..',
      '.wws.s.',
      '.wwsss.',
      '..s.s..',
      '.s...s.',
      '.sssss.',
      's.....s',
      'zzzzzzz',
    ],
  },
  // the power relay node: a pearl spire with its teal orb and rings
  node_relay: {
    ramp: TEAL,
    rows: [
      '.....T.....', //
      '....tTt....',
      '.....p.....',
      '...ttttt...',
      '.....p.....',
      '....ppp....',
      '..ttttttt..',
      '....ppp....',
      '...ppppp...',
      'vvppppppppvv',
    ],
  },
  // the Fabrication vault node: the pearl block with its teal-seamed door
  node_vault: {
    ramp: TEAL,
    rows: [
      '...ppppppp...', //
      '.ppppppppppp.',
      '.ppptttttppp.',
      '.pppvvTvvppp.',
      '.pppvvTvvppp.',
      '.pppvvTvvppp.',
      'vvvvvvvvvvvvv',
    ],
  },
  // a located Kindling wreck: the frigate broken in two, with her amber beacon
  wreck: {
    ramp: AMBER,
    paint: (sk) => {
      sk.put(['M', 'm'], 11, 1);
      sk.line(11, 3, 11, 7, 's');
      sk.put(
        ['..ss.........', '.ssss.....ss.', 'ssssss..sssss', 'ssssss.ssss..', '.ssss...sssss'],
        1,
        7,
      );
      sk.put(['zzzzzzzzzzzzzz'], 1, 12);
    },
  },
  // a Dampener Pylon
  pylon: { ramp: ACCENT, rows: PYLON.map((r) => r.replace(/c/g, 'B')) },
  // the sensor-dampener node: the pearl dome under its teal ring and violet cap
  dampener_node: {
    ramp: TEAL,
    rows: [
      '......T......', //
      '.....vvv.....',
      '.tttttttttttt',
      '...ppppppp...',
      '..ppppppppp..',
      '.ppppppppppp.',
      'vpppppppppppv',
      'ppppppppppppp',
    ],
  },
};

/** The Dampener Core's column (also the Quiet priority's base). */
function SYM_CORE(): Rows {
  return [
    '...gggggg...', //
    '...ssssss...',
    'ssssssssssss',
    '....bbbb....',
    'ssssssssssss',
    '....bBBb....',
    'ssssssssssss',
    '....bbbb....',
    'ssssssssssss',
    '...ssssss...',
    'gggggggggggg',
  ];
}

const SIGNAL: Readonly<Record<string, IconDef>> = {
  // Signature: how loud the colony is: a source with its noise spreading
  signature: {
    ramp: BILE,
    paint: (sk) => {
      sk.disc(3, 12, 1.2, 'A');
      arcs(sk, 3, 12, [3.5, 6.5, 9.5], ...UP_RIGHT, 'a');
    },
  },
  // Detection: how close the Pale are to finding Eden: a bone eye opening on a bile iris
  detection: {
    ramp: BILE,
    rows: [
      '....222222....', //
      '..22......22..',
      '.2..aaaaa...2.',
      '2..aaqqqaa...2',
      '2..aaqQqaa...2',
      '.2..aaaaa...2.',
      '..22......22..',
      '....222222....',
    ],
  },
  // a spike: one jagged peak above the baseline
  spike: {
    ramp: BILE,
    rows: [
      '........A.....', //
      '........a.....',
      '.......aa.....',
      '.......a.a....',
      '......a..a....',
      '......a..a....',
      '.....a....a...',
      'aaaaaa....aaaa',
      '..........a...',
    ],
  },
  // Silent: boot prints stepping away under a crescent moon (a night move)
  silent: {
    ramp: ACCENT,
    rows: [
      '...........ww.', //
      '..........w...',
      '..........w...',
      '.......bb..ww.',
      '......bbbb....',
      '......bbbb....',
      '......bbb.....',
      '.......b......',
      '..bb..........',
      '.bbbb.........',
      '.bbbb.........',
      '.bbb..........',
      '..b...........',
    ],
  },
  // Overwhelming force: three red chevrons driving into a burst
  overwhelming: {
    ramp: ALERT,
    paint: (sk) => {
      for (const x of [1, 5, 9]) sk.put(['aa..', '.aa.', '..aa', '.aa.', 'aa..'], x, 5);
      sk.put(['f.f', '.F.', 'f.f'], 12, 6);
    },
  },
  // the Suppressor: a rifle with a fat can on its muzzle
  suppressor: {
    ramp: ACCENT,
    paint: (sk) => {
      sk.put(
        WEAPON.cr7!.map((r) => r.slice(0, 10)),
        1,
        5,
      );
      sk.rect(11, 6, 4, 3, 'k');
      sk.rect(11, 6, 4, 1, 's');
    },
  },
  // the Quiet priority: a loud wave drawn into the column and let out as a flat line
  quiet: {
    ramp: ACCENT,
    paint: (sk) => {
      sk.put(['.q.....', 'q.q...q', '...q.q.', '....q..'], 1, 5);
      sk.put(['.q', 'q.'], 6, 3);
      sk.put(['sss', 'bbb', 'sss', 'bBb', 'sss', 'bbb', 'sss', 'bbb', 'sss'], 8, 3);
      sk.line(11, 7, 14, 7, 'A');
      sk.put(['gggggggg'], 6, 12);
    },
  },
  // Go quiet: a beacon mast with its calls struck through
  go_quiet: {
    ramp: ALERT,
    paint: (sk) => {
      sk.put(['..m..', '..s..', '.s.s.', '.sss.', 's...s', 'zzzzz'], 2, 8);
      arcs(sk, 4, 8, [3.5, 6.5], ...UP_RIGHT, 'q');
      sk.line(1, 14, 14, 1, 'a');
      sk.line(2, 14, 14, 2, 'a');
    },
  },
  // tight-beam: the dish sending one narrow green beam
  tight_beam: {
    ramp: GREEN,
    paint: (sk) => {
      sk.put(
        ['w.....', 'ww....', '.ww...', '..wwg.', '...www', '...ww.', '..gg..', '.gggg.'],
        1,
        7,
      );
      sk.line(6, 9, 14, 1, 'A');
      sk.line(7, 9, 14, 2, 'a');
    },
  },
};

export const SIGNAL_SOURCE_ICON_IDS: readonly string[] = Object.keys(SOURCES);
export const SIGNAL_ICON_IDS: readonly string[] = [
  ...Object.keys(SIGNAL),
  ...SIGNAL_SOURCE_ICON_IDS.map((id) => `source.${id}`),
];

/** A Signal icon by id (`signature`, ..., or `source.<id>`); an unknown id draws the Signature. */
export function signalIcon(id: string): PixelBuffer {
  const d = (id.startsWith('source.') ? SOURCES[id.slice(7)] : SIGNAL[id]) ?? SIGNAL.signature!;
  const sk = new Sketch(16, 16);
  if (d.rows) sk.centre(d.rows);
  d.paint?.(sk);
  return ink(sk, { accent: d.ramp, legend: { p: PEARL } });
}
