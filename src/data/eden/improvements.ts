/** Eden improvement catalog (bible: "Eden: the territory board", improvements table; M3b1 subset, crews from M3b3). */
import type { ImprovementDef, ImprovementId } from '../../shared/colony/types';
import { CREW_SIZE } from './balance';
import {
  PYLON_COST_ALLOYS,
  PYLON_COST_SALVAGE,
  PYLON_MINUTES,
  SIGNAL_FROM_ACT,
} from '../signal/balance';
import { TURRET_NEST_GARRISON, WALL_GARRISON } from '../aegis/balance';

export const IMPROVEMENTS: readonly ImprovementDef[] = [
  {
    id: 'farm',
    nameKey: 'eden.improvement.farm',
    descKey: 'eden.improvement.farm.desc',
    cost: 80,
    minutes: 60,
    terrains: ['flats', 'coast'],
    crew: CREW_SIZE,
    yields: { rations: 30 },
  },
  {
    id: 'mine',
    nameKey: 'eden.improvement.mine',
    descKey: 'eden.improvement.mine.desc',
    cost: 120,
    minutes: 90,
    terrains: ['canyon', 'mountains'],
    crew: CREW_SIZE,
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
    interception: -5,
  },
  {
    id: 'sensor_mast',
    nameKey: 'eden.improvement.sensor_mast',
    descKey: 'eden.improvement.sensor_mast.desc',
    cost: 120,
    minutes: 90,
    terrains: ['mountains'],
    reveals: true,
    warning: 20,
  },
  {
    id: 'dig_site',
    nameKey: 'eden.improvement.dig_site',
    descKey: 'eden.improvement.dig_site.desc',
    cost: 100,
    minutes: 60,
    feature: 'ruin',
    crew: CREW_SIZE,
    yields: { data: 15 },
  },
  {
    id: 'turret_nest',
    nameKey: 'eden.improvement.turret_nest',
    descKey: 'eden.improvement.turret_nest.desc',
    cost: 150,
    minutes: 120,
    crew: CREW_SIZE,
    garrison: TURRET_NEST_GARRISON,
  },
  {
    id: 'wall',
    nameKey: 'eden.improvement.wall',
    descKey: 'eden.improvement.wall.desc',
    cost: 60,
    minutes: 45,
    border: true,
    garrison: WALL_GARRISON,
  },
  // M4d: Act II's Dampener Pylon takes 2 off the Signature of its hex and the six around it; no crew.
  {
    id: 'dampener_pylon',
    nameKey: 'eden.improvement.dampener_pylon',
    descKey: 'eden.improvement.dampener_pylon.desc',
    cost: PYLON_COST_ALLOYS,
    salvage: PYLON_COST_SALVAGE,
    minutes: PYLON_MINUTES,
    fromAct: SIGNAL_FROM_ACT,
  },
];

export const IMPROVEMENT_IDS: readonly ImprovementId[] = IMPROVEMENTS.map((i) => i.id);

export function getImprovementDef(id: ImprovementId): ImprovementDef {
  const def = IMPROVEMENTS.find((i) => i.id === id);
  if (!def) throw new Error(`unknown improvement ${id}`);
  return def;
}

/** The improvements that need a crew, in the default auto-crew priority: Farms, then Mines, then Dig Sites. */
export const CREWED_IMPROVEMENTS: readonly ImprovementId[] = IMPROVEMENTS.filter(
  (i) => (i.crew ?? 0) > 0,
).map((i) => i.id);
