/** Words for an ability (pure): its name, kind and the numbers that go with it. */
import { getAbility } from '../../data/abilities';
import { t } from '../../i18n';
import { soldierKeys } from './art';

export const abilityName = (id: string): string =>
  t(getAbility(id)?.nameKey ?? `ability.${id}.name`);
export const abilityDesc = (id: string): string =>
  t(getAbility(id)?.descKey ?? `ability.${id}.desc`);
export const abilityIcon = (id: string): string => soldierKeys.ability(id);

/** "Active, 1 AP, cooldown 3, 1 per battle": what an ability costs and how often it can be used. */
export function abilityStats(id: string): string {
  const a = getAbility(id);
  if (!a) return '';
  const parts = [t(`ui.ability.kind.${a.kind}`)];
  if (a.kind === 'active') {
    parts.push(t('ui.ability.ap', { n: a.ap }));
    if (a.cooldown > 0) parts.push(t('ui.ability.cooldown', { n: a.cooldown }));
    if (a.perBattle !== undefined) parts.push(t('ui.ability.uses', { n: a.perBattle }));
  }
  if (a.range !== undefined) parts.push(t('ui.ability.range', { n: a.range }));
  return parts.join(', ');
}
