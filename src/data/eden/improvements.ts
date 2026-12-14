/** Eden improvement catalog (bible: "Eden: the hex frontier", improvements table; M3b1 subset). */
import type { ImprovementDef, ImprovementId } from '../../shared/colony/types';

export const IMPROVEMENTS: readonly ImprovementDef[] = [
  {
    id: 'farm',
    nameKey: 'eden.improvement.farm',
    descKey: 'eden.improvement.farm.desc',
    cost: 80,
    minutes: 60,
    terrains: ['flats', 'coast'],
    yields: { rations: 30 },
  },
  {
    id: 'mine',
    nameKey: 'eden.improvement.mine',
    descKey: 'eden.improvement.mine.desc',
    cost: 120,
    minutes: 90,
    terrains: ['canyon', 'mountains'],
    yields: { alloys: 30 },
  },
  {
    id: 'habitat',
    nameKey: 'eden.improvement.habitat',
    descKey: 'eden.improvement.habitat.desc',
    cost: 150,
    minutes: 120,
    nextToCentre: true,
    housing: 6,
  },
  {
    id: 'road',
    nameKey: 'eden.improvement.road',
    descKey: 'eden.improvement.road.desc',
    cost: 20,
    minutes: 20,
  },
  {
    id: 'landing_pad',
    nameKey: 'eden.improvement.landing_pad',
    descKey: 'eden.improvement.landing_pad.desc',
    cost: 200,
    minutes: 180,
  },
  {
    id: 'sensor_mast',
    nameKey: 'eden.improvement.sensor_mast',
    descKey: 'eden.improvement.sensor_mast.desc',
    cost: 120,
    minutes: 90,
    terrains: ['mountains'],
    reveals: true,
  },
  {
    id: 'dig_site',
    nameKey: 'eden.improvement.dig_site',
    descKey: 'eden.improvement.dig_site.desc',
    cost: 100,
    minutes: 60,
    feature: 'ruin',
    yields: { data: 15 },
  },
];

export const IMPROVEMENT_IDS: readonly ImprovementId[] = IMPROVEMENTS.map((i) => i.id);

export function getImprovementDef(id: ImprovementId): ImprovementDef {
  const def = IMPROVEMENTS.find((i) => i.id === id);
  if (!def) throw new Error(`unknown improvement ${id}`);
  return def;
}
