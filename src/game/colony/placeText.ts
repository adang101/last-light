/** Places in words (pure): a settlement's name, and where a hex lies by what is on it and the way from a settlement. */
import { getTerrainDef } from '../../data/eden/terrain';
import { t } from '../../i18n';
import type { ColonyState, Settlement } from '../../shared/colony';
import { siteAtHex } from '../../shared/campaign/sites';
import { hexDistance, parseHexKey } from '../../shared/eden/hex';

/** "Landfall Base" for the first settlement, "Settlement 2" and so on after it ("?" when unknown). */
export function settlementName(
  id: string,
  settlements: readonly Pick<Settlement, 'id'>[] | undefined,
): string {
  const i = settlements ? settlements.findIndex((s) => s.id === id) : -1;
  if (i < 0) return '?';
  return i === 0 ? t('eden.settlement.landfall') : t('eden.settlement.n', { n: i + 1 });
}

/** The name of the settlement that was `ordinal`th in founding order (from 1), for one that is gone. */
export const settlementNameAt = (ordinal: number): string =>
  ordinal <= 1 ? t('eden.settlement.landfall') : t('eden.settlement.n', { n: ordinal });

const COMPASS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'] as const;

/** The eight-point compass name of the way from one hex to another, as the war table is drawn (north is up). */
export function compassOf(from: { q: number; r: number }, to: { q: number; r: number }): string {
  const dx = to.q - from.q + (to.r - from.r) / 2;
  const dy = ((to.r - from.r) * Math.sqrt(3)) / 2;
  const angle = Math.atan2(dy, dx); // screen angle: 0 is east, a quarter turn is south
  const sector = Math.round(angle / (Math.PI / 4));
  return COMPASS[((sector % 8) + 8) % 8]!;
}

/**
 * A place by what is on it and where it lies, never by raw coordinates: "Power relay, 3 hexes NE of Landfall Base"
 * (the feature, else the terrain; measured from the nearest settlement, else the landing site). "?" for a bad key.
 */
export function placeLabel(
  state: {
    eden: Pick<ColonyState['eden'], 'hexes' | 'settlements' | 'landing'>;
    campaign?: Pick<ColonyState['campaign'], 'sites'>;
  },
  key: string,
): string {
  const at = parseHexKey(key);
  if (!at) return '?';
  const eden = state.eden;
  const h = eden.hexes.find((x) => x.q === at.q && x.r === at.r);
  // a story site goes by its name ("The canyon mouth"), not by the ground it lies on
  const site = state.campaign ? siteAtHex(state.campaign, key) : undefined;
  const what = site
    ? t(`campaign.site.${site.id}.name`)
    : h?.feature
      ? t(`eden.feature.${h.feature}`)
      : h
        ? t(getTerrainDef(h.terrain).nameKey)
        : t('ui.squads.place.ground');
  let from: { q: number; r: number } | null = null;
  let fromName = t('ui.squads.place.landing');
  let best = Infinity;
  for (const st of eden.settlements) {
    const d = hexDistance(st, at);
    if (d < best) {
      best = d;
      from = st;
      fromName = settlementName(st.id, eden.settlements);
    }
  }
  if (!from) {
    from = parseHexKey(eden.landing) ?? { q: 0, r: 0 };
    best = hexDistance(from, at);
  }
  // A settlement's own centre is the settlement, not "Flats at Landfall Base".
  if (best === 0 && eden.settlements.some((st) => st.q === at.q && st.r === at.r)) return fromName;
  if (best === 0) return t('ui.squads.place.at', { what, from: fromName });
  return t('ui.squads.place.away', {
    what,
    n: best,
    dir: t(`ui.squads.compass.${compassOf(from, at)}`),
    from: fromName,
  });
}
