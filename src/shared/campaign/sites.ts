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

/** What the site is fought as now: the probe wreck turns into an assault once the race for it is lost. */
export const siteKind = (c: Pick<CampaignState, 'flags'>, def: SiteDef): MissionKind =>
  def.lateKind !== undefined && c.flags.includes('wreck_skiff') ? def.lateKind : def.kind;

const sitePods = (c: Pick<CampaignState, 'flags'>, def: SiteDef): Pod[] =>
  (def.latePods !== undefined && c.flags.includes('wreck_skiff') ? def.latePods : def.pods).map(
    (p) => [...p],
  );

type SiteState = Pick<
  CampaignState,
  'mode' | 'act' | 'phase' | 'chapter' | 'won' | 'sites' | 'flags' | 'done' | 'choices'
>;

/**
 * Has the story opened this site yet (its chapter has begun, or the finale)? Not once it is won, or once the thing it
 * is for is done some other way (its chapter goal is met).
 */
export function siteOpen(c: SiteState, def: SiteDef): boolean {
  if (c.mode !== 'story' || c.won.includes(def.id) || (def.act ?? 1) !== c.act) return false;
  if (def.act === 2) {
    if (def.id === 'plough') return c.phase === 'plough';
    if (c.phase !== 'chapter' || c.chapter !== def.chapter) return false;
    if (def.id === 'dampener_node') return !c.done.includes('dampener');
    if (def.id === 'probe_wreck') return !c.flags.includes('wreck_reached');
    if (def.id === 'uplink_v1') return !c.done.includes('uplink');
    if (def.id === 'cinderfall') return !c.done.includes('cinderfall');
    return true;
  }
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
  return def && siteKind(s.campaign, def) === kind && siteOpen(s.campaign, def) ? def : undefined;
}

/**
 * The garrison a story site puts up for its own mission kind; undefined for everything else. An Act I site holds it
 * until it is won; an Act II site only while the story has it open (the Foundry and the nodes are ordinary targets
 * before their chapter).
 */
export function storyGarrison(
  c: SiteState,
  kind: MissionKind,
  key: string,
): Pod[] | undefined {
  if (c.mode !== 'story') return undefined;
  const def = siteAtHex(c, key);
  if (!def || siteKind(c, def) !== kind || c.won.includes(def.id)) return undefined;
  if (def.act === 2 && !siteOpen(c, def)) return undefined;
  return sitePods(c, def);
}

