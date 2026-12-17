/**
 * Story sites: where Act I's story missions are on Eden. Chosen once, when the story begins, from the map's hexes
 * with no feature (seeded by the colony seed, so the same seed has the same sites), and kept in `campaign.sites`.
 */
import { SITES, getSite } from '../../data/campaign/chapters';
import type { SiteDef } from '../../data/campaign/chapters';
import type { Pod } from '../../data/missions/garrison';
import type { CampaignState, ColonyState, EdenState, MissionKind } from '../colony/types';
import { hexDistance, hexKey, parseHexKey } from '../eden/hex';
import { Rng, seedFromString } from '../rng';

/** Pick a hex for every site. Deterministic per seed; sites never share a hex. */
export function pickSites(
  seed: number,
  eden: Pick<EdenState, 'hexes' | 'landing'>,
): Record<string, string> {
  const rng = new Rng(seedFromString(`${seed}:story:sites`));
  const landing = parseHexKey(eden.landing) ?? { q: 0, r: 0 };
  const used = new Set<string>();
  const out: Record<string, string> = {};
  for (const def of SITES) {
    const pool = (ring: number) =>
      eden.hexes.filter((h) => {
        const key = hexKey(h.q, h.r);
        return (
          !used.has(key) &&
          h.feature === undefined &&
          !(h.river && h.terrain === 'flats') &&
          h.terrain !== 'ash' &&
          hexDistance(h, landing) === ring
        );
      });
    // The ring asked for, then the rings around it if the map has nothing free there.
    let candidates = pool(def.ring);
    for (let step = 1; candidates.length === 0 && step <= 3; step++) {
      candidates = [...pool(def.ring - step), ...pool(def.ring + step)];
    }
    if (candidates.length === 0) continue;
    const h = candidates[rng.int(0, candidates.length - 1)]!;
    const key = hexKey(h.q, h.r);
    used.add(key);
    out[def.id] = key;
  }
  return out;
}

/** The site whose hex this is, if the story has put one there. */
export function siteAtHex(c: Pick<CampaignState, 'sites'>, key: string): SiteDef | undefined {
  for (const [id, hexAtSite] of Object.entries(c.sites)) if (hexAtSite === key) return getSite(id);
  return undefined;
}

/** Has the story opened this site yet (its chapter has begun, or the finale for the boss)? Not once it is won. */
export function siteOpen(c: CampaignState, def: SiteDef): boolean {
  if (c.mode !== 'story' || c.won.includes(def.id)) return false;
  if (def.chapter <= 4) return c.phase === 'chapter' && c.chapter >= def.chapter;
  return c.phase === 'boss';
}

/**
 * The open story site a launch of `kind` at `key` fights for. A scout of a site is an ordinary scout (only the
 * site's own kind is the story mission).
 */
export function launchSite(
  s: Pick<ColonyState, 'campaign'>,
  kind: MissionKind,
  key: string,
): SiteDef | undefined {
  const def = siteAtHex(s.campaign, key);
  return def && def.kind === kind && siteOpen(s.campaign, def) ? def : undefined;
}

/** The garrison a story site puts up for its own mission kind; undefined for everything else. */
export function storyGarrison(
  c: Pick<CampaignState, 'sites' | 'mode' | 'won'>,
  kind: MissionKind,
  key: string,
): Pod[] | undefined {
  if (c.mode !== 'story') return undefined;
  const def = siteAtHex(c, key);
  return def && def.kind === kind && !c.won.includes(def.id)
    ? def.pods.map((p) => [...p])
    : undefined;
}
