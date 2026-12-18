/** Names and costs of gear for the screens (pure). */
import { getGear, craftCost } from '../../data/gear/items';
import { t } from '../../i18n';
import { jobCost } from '../../shared/soldiers';
import type { ColonyState } from '../../shared/colony';
import { soldierKeys } from './art';
import { spanText } from '../squads/squadText';

const ROMAN = ['', 'I', 'II', 'III'] as const;

/** The name of an item without its mark. */
export const gearBaseName = (id: string): string => {
  const def = getGear(id);
  return t(def?.nameKey ?? `gear.${id}.name`);
};

/** "BR-9 Burst Rifle Mk II"; items with one mark carry none. */
export function gearName(id: string, mark = 1): string {
  const def = getGear(id);
  const base = gearBaseName(id);
  return def && def.marks > 1 ? t('ui.gear.named', { name: base, mark: ROMAN[mark] ?? '' }) : base;
}

/** The icon texture key of an item at a mark. */
export const gearIcon = (id: string, mark = 1): string => soldierKeys.gear(id, mark);

/** "300 Alloys, 10 salvage, 2 h": what a job costs (with Moreau's discount). */
export function costText(state: Pick<ColonyState, 'campaign'>, id: string, mark: number): string {
  const cost = jobCost(state, id, mark) ?? craftCost(id, mark);
  if (!cost) return '';
  const parts = [t('ui.gear.cost_alloys', { n: cost.alloys })];
  if (cost.salvage > 0) parts.push(t('ui.gear.cost_salvage', { n: cost.salvage }));
  parts.push(spanText(cost.minutes));
  return parts.join(', ');
}

/** "500 Alloys" or "1,500 Alloys, 20 salvage": what a fixed-room upgrade costs. */
export function upgradeCost(cost: { alloys: number; salvage: number }): string {
  const parts = [t('ui.gear.cost_alloys', { n: cost.alloys.toLocaleString('en-US') })];
  if (cost.salvage > 0) parts.push(t('ui.gear.cost_salvage', { n: cost.salvage }));
  return parts.join(', ');
}
