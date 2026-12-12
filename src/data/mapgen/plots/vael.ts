import { Rng } from '../../../shared/rng';
import { PlotCanvas } from '../../../shared/mapgen/plot';
import type { Blueprint, PlotDef, Zone } from '../../../shared/mapgen/types';
import { linkZones } from './cells';

/** Everything on the glass is open ground: a zone opens onto every neighbour (and onto the causeway rings). */
function openAll(c: PlotCanvas): Zone[] {
  const finished = c.finish();
  const linked = linkZones(finished, () => true);
  return finished.map((z, i) => ({
    ...z,
    roadSides: [...new Set([...z.roadSides, ...((linked[i] as Zone).roadSides ?? [])])],
  }));
}

/**
 * Concentric rings round a central Vael node (all squares about the map centre, drawn for a fixed orientation
 * because the ring parcels are baked per side):
 *   - the node (16x16) in the middle;
 *   - the ring wall: eight pieces (four bands with a four-wide gate each, four corner towers);
 *   - a four-wide paved ring causeway;
 *   - the outer ring at the map edge: four outer gates where the radial causeways end, four corner obelisks,
 *     and eight fields, one of which holds the landing pocket and two the human salvage camps.
 * The radial causeways run through the four gates, out to the map edge; the walkable gaps are the gates.
 */
export const GLASS_RINGS: PlotDef = {
  id: 'glass_rings',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp: Blueprint, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng, false);
    c.surface({ x: 0, y: 0, w: 56, h: 56 }, 'x');
    // The ring causeway.
    c.road({ x: 8, y: 8, w: 40, h: 4 }, 'p');
    c.road({ x: 8, y: 44, w: 40, h: 4 }, 'p');
    c.road({ x: 8, y: 12, w: 4, h: 32 }, 'p');
    c.road({ x: 44, y: 12, w: 4, h: 32 }, 'p');
    c.zone('core', { x: 20, y: 20, w: 16, h: 16 }, ['zone:core', 'centre']);
    // The ring wall.
    c.zone('in_n', { x: 20, y: 12, w: 16, h: 8 }, ['zone:in_n']);
    c.zone('in_s', { x: 20, y: 36, w: 16, h: 8 }, ['zone:in_s']);
    c.zone('in_w', { x: 12, y: 20, w: 8, h: 16 }, ['zone:in_w']);
    c.zone('in_e', { x: 36, y: 20, w: 8, h: 16 }, ['zone:in_e']);
    c.zone('inc_nw', { x: 12, y: 12, w: 8, h: 8 }, ['zone:inc_nw']);
    c.zone('inc_ne', { x: 36, y: 12, w: 8, h: 8 }, ['zone:inc_ne']);
    c.zone('inc_se', { x: 36, y: 36, w: 8, h: 8 }, ['zone:inc_se']);
    c.zone('inc_sw', { x: 12, y: 36, w: 8, h: 8 }, ['zone:inc_sw']);
    // Outer ring.
    for (const [id, x, y] of [
      ['nw', 0, 0],
      ['ne', 48, 0],
      ['se', 48, 48],
      ['sw', 0, 48],
    ] as const)
      c.zone(`outc_${id}`, { x, y, w: 8, h: 8 }, ['zone:outc']);
    for (const [id, x, y] of [
      ['n', 24, 0],
      ['e', 48, 24],
      ['s', 24, 48],
      ['w', 0, 24],
    ] as const)
      c.zone(`axo_${id}`, { x, y, w: 8, h: 8 }, [`zone:axo_${id}`]);
    const fields: [number, number, number, number][] = [
      [8, 0, 16, 8],
      [32, 0, 16, 8],
      [8, 48, 16, 8],
      [32, 48, 16, 8],
      [0, 8, 8, 16],
      [0, 32, 8, 16],
      [48, 8, 8, 16],
      [48, 32, 8, 16],
    ];
    const order = rng.shuffle(fields.map((_, i) => i));
    const lz = order[0] as number;
    const camps = new Set<number>([order[1] as number, order[2] as number]);
    fields.forEach(([x, y, w, h], i) => {
      const tags = camps.has(i) ? ['zone:camp'] : ['zone:field'];
      c.zone(`out${i}`, { x, y, w, h }, i === lz ? ['zone:field', 'lz-ok'] : tags);
    });
    return openAll(c);
  },
};

/**
 * A walled causeway between pylon fields: a paved causeway (rails of posts and low walls, a raised dais at its
 * hub, gatehouses at both ends) crosses the middle; pylon fields and plazas lie on both sides; the landing pocket
 * and a salvage camp share one end. The template is drawn for a horizontal causeway and then flipped or
 * transposed at random like every other plot.
 */
export const GLASS_CAUSEWAY: PlotDef = {
  id: 'glass_causeway',
  width: 56,
  height: 56,
  lzSides: ['n', 'e', 's', 'w'],
  layout(bp: Blueprint, seed) {
    const rng = new Rng(seed);
    const c = new PlotCanvas(bp, rng);
    c.surface({ x: 0, y: 0, w: 56, h: 56 }, 'x');
    // The causeway row.
    c.zone('head_w', { x: 0, y: 24, w: 8, h: 8 }, ['zone:cw_head']);
    c.zone('run_w', { x: 8, y: 24, w: 16, h: 8 }, ['zone:cw_run']);
    c.zone('hub', { x: 24, y: 24, w: 8, h: 8 }, ['zone:cw_hub']);
    c.zone('run_e', { x: 32, y: 24, w: 16, h: 8 }, ['zone:cw_run']);
    c.zone('head_e', { x: 48, y: 24, w: 8, h: 8 }, ['zone:cw_head']);
    // The two sides. West end: the landing pocket on one side, a camp on the other. Then three 16-wide columns of pylon fields: three stripes, a
    // stripe next to a plaza, or a plaza next to a stripe.
    const lzNorth = rng.chance(50);
    for (const north of [true, false]) {
      const tag = north ? 'n' : 's';
      // y of the stripes counted from the map edge (0, 8, 16) -> map y.
      const row = (k: number) => (north ? k * 8 : 32 + k * 8);
      const end = north === lzNorth ? 'lz' : 'camp';
      c.zone(`${tag}_w`, { x: 0, y: row(1), w: 8, h: 16 }, [
        `zone:${end === 'lz' ? 'field' : 'camp'}`,
        ...(end === 'lz' ? ['lz-ok'] : []),
      ]);
      c.zone(`${tag}_wc`, { x: 0, y: row(0), w: 8, h: 8 }, ['zone:outc']);
      for (let col = 0; col < 3; col++) {
        const x = 8 + col * 16;
        const mode = rng.int(0, 2);
        if (mode === 0)
          for (let k = 0; k < 3; k++)
            c.zone(`${tag}_f${col}${k}`, { x, y: row(k), w: 16, h: 8 }, ['zone:field']);
        else {
          // Plaza next to the causeway (mode 1) or at the map edge (mode 2).
          const plazaRow = mode === 1 ? 1 : 0;
          const stripeRow = mode === 1 ? 0 : 2;
          c.zone(`${tag}_p${col}`, { x, y: row(plazaRow), w: 16, h: 16 }, [
            col === 2 && north !== lzNorth && rng.chance(60) ? 'zone:camp' : 'zone:plaza',
          ]);
          c.zone(`${tag}_f${col}`, { x, y: row(stripeRow), w: 16, h: 8 }, ['zone:field']);
        }
      }
    }
    return openAll(c);
  },
};
