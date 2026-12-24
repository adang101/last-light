/**
 * P7: the ship engagement's icons (bible: Ship engagements), in the P3 style (ink letters, light from the upper left,
 * a 1 px outline), for the plot strip and its card row:
 *   cards   16 x 16: Fire the Dawnbreaker (the split prow with the beam between its jaws), Brace (a shield arc over
 *           the hull, power bolts), Launch Kindlings (three Kindlings leaving a hazard-banded cradle);
 *   pips    8 x 8: the Dawnbreaker's charge (empty, charging, full), a contact's hull (whole, struck; hostile red or
 *           neutral grey), the jump drive's spool (empty, full) and a Kindling of the wing (flying, lost);
 *   intent  12 x 12: the intent marker over a contact (the red target bracket, as the lance warning).
 * Contract keys: `colony.icon.engagement.<id>` (ENGAGEMENT_ICONS). DOM-free.
 */
import type { PixelBuffer } from '../buffer';
import { ACCENT, ALERT, AMBER, EMBER, ROCK, TEAL, VISOR, type Ramp } from '../palette';
import { Sketch, ink, type Rows } from './ink';

interface IconDef {
  size: number;
  ramp: Ramp;
  rows?: Rows;
  paint?: (sk: Sketch) => void;
}

const CARDS: Readonly<Record<string, IconDef>> = {
  // Fire the Dawnbreaker: the prow's jaws side-on, the spinal beam roaring out between them
  dawnbreaker: {
    size: 16,
    ramp: EMBER,
    rows: [
      '................', //
      'zzzzzzzzz.......',
      'zzzzzzzzzzz.....',
      'zzzzzzzzzzzzz...',
      '#########.......',
      'zzzzaAAAAAAAAFFF',
      'zzzzAFFFFFFFFFFF',
      'zzzzaAAAAAAAAFFF',
      '#########.......',
      'zzzzzzzzzzzz....',
      'zzzzzzzzzz......',
      '................',
    ],
  },
  // Brace: power to the hull, a shield arc over a hull plate, a bolt
  brace: {
    size: 16,
    ramp: VISOR,
    paint: (sk) => {
      sk.ring(8, 12, 8.4, 'a', (a) => Math.sin(a) > -0.15);
      sk.ring(8, 12, 6.2, 'b', (a) => Math.sin(a) > -0.1 || Math.floor(a * 3) % 2 === 0);
      sk.put(['..A', '.A.', 'AAA', '.A.', 'A..'], 7, 5);
      sk.rect(1, 12, 14, 3, 'z');
      sk.rect(1, 12, 14, 1, 'Z');
    },
  },
  // Launch Kindlings: three Kindlings climbing out of a hazard-banded cradle door
  kindlings: {
    size: 16,
    ramp: AMBER,
    paint: (sk) => {
      const k: Rows = ['z...', 'zzzZ', '.zzz'];
      sk.put(k, 10, 1);
      sk.put(k, 5, 4);
      sk.put(k, 11, 6);
      sk.set(9, 2, 'B').set(4, 5, 'B').set(10, 7, 'B');
      sk.rect(0, 11, 16, 1, 'h');
      for (let x = 0; x < 16; x += 2) sk.set(x, 11, '#');
      sk.rect(0, 12, 16, 3, 'z');
      sk.rect(2, 12, 8, 2, '#');
    },
  },
};

const PIPS: Readonly<Record<string, IconDef>> = {
  'charge.empty': { size: 8, ramp: EMBER, rows: ['.zzz.', 'z###z', 'z###z', 'z###z', '.zzz.'] },
  'charge.charging': { size: 8, ramp: EMBER, rows: ['.zzz.', 'z###z', 'zaaaz', 'zAAAz', '.zzz.'] },
  'charge.full': { size: 8, ramp: EMBER, rows: ['.aaa.', 'aAAAa', 'aAAAa', 'aAAAa', '.aaa.'] },
  'hull.hostile': { size: 8, ramp: ALERT, rows: ['aaaa', 'aAAa', 'aAAa', 'aaaa'] },
  'hull.neutral': { size: 8, ramp: ROCK, rows: ['aaaa', 'aAAa', 'aAAa', 'aaaa'] },
  'hull.struck': { size: 8, ramp: ROCK, rows: ['z..z', '.##.', '.##.', 'z..z'] },
  'spool.empty': { size: 8, ramp: ACCENT, rows: ['..z..', '.z#z.', 'z###z', '.z#z.', '..z..'] },
  'spool.full': { size: 8, ramp: ACCENT, rows: ['..a..', '.aAa.', 'aAAAa', '.aAa.', '..a..'] },
  'wing.flying': { size: 8, ramp: TEAL, rows: ['z....', 'zzzzZ', '.zzzz', '..B..'] },
  'wing.lost': { size: 8, ramp: EMBER, rows: ['#....', '####.', '.###a', '..A..'] },
  intent: {
    size: 12,
    ramp: ALERT,
    rows: [
      'aaa....aaa', //
      'a........a',
      'a........a',
      '....AA....',
      '...A..A...',
      '...A..A...',
      '....AA....',
      'a........a',
      'a........a',
      'aaa....aaa',
    ],
  },
};

const ICONS: Readonly<Record<string, IconDef>> = { ...CARDS, ...PIPS };

/** The three order cards' icons, in the scripts' card ids (src/data/engagement/scripts.ts). */
export const ENGAGEMENT_CARD_ICONS = ['dawnbreaker', 'brace', 'kindlings'] as const;
/** Every engagement icon id: the cards, then the pips and the intent marker. */
export const ENGAGEMENT_ICONS: readonly string[] = Object.keys(ICONS);

/** An engagement icon (unknown ids draw the Brace card). */
export function engagementIcon(id: string): PixelBuffer {
  const d = ICONS[id] ?? CARDS.brace!;
  const sk = new Sketch(d.size, d.size);
  if (d.rows) sk.centre(d.rows);
  d.paint?.(sk);
  return ink(sk, { accent: d.ramp });
}

/** The nominal size (CSS px) of an icon: the cards as the defense icons (32), pips 16, the marker 24. */
export const engagementIconNominal = (id: string): number => (ICONS[id]?.size ?? 16) * 2;
