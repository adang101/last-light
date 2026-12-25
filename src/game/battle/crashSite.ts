/**
 * A Kindling recovery's board (M4j, pure): the crash-site theme (P7), built on the parcel's `wreck` socket so the hull,
 * the furrow and the cover round it are drawn where the map put the cockpit.
 */
import { parseMap } from '../../shared/battle';
import type { MapDef } from '../../shared/battle';
import { crashSiteTheme } from '../pixel/boardThemes';
import type { BoardThemeId } from '../pixel/tileAtlas';
import type { BoardTheme } from '../pixel/boardThemes';

/** The theme option for `prepareBattleArt`: the crash site on a map with a wreck socket, nothing otherwise. */
export function crashTheme(map: MapDef): { theme?: { id: BoardThemeId; def: BoardTheme } } {
  const wreck = map.pois?.find((p) => p.tag === 'wreck');
  if (!wreck) return {};
  const tiles = parseMap(map).tiles;
  return {
    theme: { id: 'crash_site', def: crashSiteTheme(tiles, wreck.pos, map.surfaces ?? null) },
  };
}
