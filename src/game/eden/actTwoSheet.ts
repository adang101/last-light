/**
 * What Act II adds to the Eden sheets (M4f, pure): Restore on an ash hex, the Uplink and the other Precursor works,
 * a Road beside an improvement, and a settlement's road link with its shared stockpile. Every function returns
 * nothing in Act I.
 */
import { t } from '../../i18n';
import type { ColonyAction, ColonyState, EdenHex, Settlement } from '../../shared/colony';
import { STOCKPILE_CAP } from '../../data/eden/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { regionName } from '../../data/eden/regions';
import { groupOf } from '../../shared/eden/roads';
import { foundCost, heldKeys, improveTerms, settlementCap } from '../../shared/eden/rules';
import { linkView, restoreView } from '../../shared/eden/views';
import { actOfState } from '../../shared/signal/state';
import { colonyKeys } from '../colony/art';
import type { RegionIcon } from '../colony/art';
import { resourceName } from '../colony/colonyText';
import type { Row } from '../colony/colonyText';
import { settlementName } from '../colony/reportText';
import { spanText } from '../squads/squadText';
import { availability } from './sheetModel';
import type { SheetAction } from './sheetModel';

export const actTwoOn = (s: ColonyState): boolean => actOfState(s) >= 2;

const art = (id: RegionIcon): NonNullable<Row['art']> => ({ key: colonyKeys.regionIcon(id) });

/** Restore on an ash hex, and what a restoration under way or done looks like. */
export function restoreRows(s: ColonyState, h: EdenHex, key: string): Row[] {
  if (!actTwoOn(s) || !h.revealed) return [];
  if (h.restored) return [{ kind: 'text', text: t('ui.eden.restore.done'), art: art('restored') }];
  const view = restoreView(s, key);
  if (!view || h.feature !== undefined) return [];
  if (view.remaining !== null) {
    const done = Math.min(1, Math.max(0, 1 - view.remaining / view.minutes));
    return [
      { kind: 'head', text: t('ui.eden.restore.head'), art: art('restore') },
      { kind: 'bar', text: '', frac: done, tone: 'good' },
      {
        kind: 'text',
        text: t('ui.eden.restore.progress', {
          percent: Math.floor(done * 100),
          time: spanText(view.remaining),
        }),
      },
    ];
  }
  return [
    { kind: 'head', text: t('ui.eden.restore.head'), art: art('restore') },
    {
      kind: 'dim',
      text: t('ui.eden.restore.terms', { cost: view.cost, time: spanText(view.minutes) }),
    },
  ];
}

export function restoreAction(s: ColonyState, h: EdenHex, key: string): SheetAction | null {
  if (!actTwoOn(s) || !h.revealed || h.feature !== undefined) return null;
  const view = restoreView(s, key);
  if (!view || view.remaining !== null) return null;
  const have = Math.floor(s.resources.alloys);
  return {
    id: 'restore',
    labelKey: 'ui.eden.action.restore',
    vars: { cost: view.cost, time: spanText(view.minutes) },
    enabled: view.refusal === null,
    primary: view.refusal === null,
    ...(view.refusal === null
      ? {}
      : view.refusal === 'colony.error.cannot_afford'
        ? { reasonKey: 'ui.eden.bay.rebuild_short', reasonVars: { alloys: view.cost, have } }
        : { reasonKey: view.refusal }),
    command: { kind: 'dispatch', action: { type: 'restore', hex: key } },
  };
}

/** A Road laid beside what already stands on the hex (the improvement picker is only for empty hexes). */
export function roadAction(
  s: ColonyState,
  h: EdenHex,
  key: string,
  builder: Settlement,
  minute: number,
): SheetAction | null {
  if (!actTwoOn(s) || !h.revealed || h.road) return null;
  if (h.improvement === undefined || h.improvement === 'road') return null;
  if (s.eden.settlements.some((x) => x.job?.hex === key)) return null;
  const action: ColonyAction = {
    type: 'improve',
    settlementId: builder.id,
    hex: key,
    improvement: 'road',
  };
  return {
    id: 'road_beside',
    labelKey: 'ui.eden.action.road_beside',
    vars: { cost: improveTerms(s, key, getImprovementDef('road')).cost },
    ...availability(s, action, minute),
    command: { kind: 'dispatch', action },
  };
}

/** The Uplink, the probe wreck and the Precursor works: what each is, and what holding it does. */
export function siteRows(s: ColonyState, h: EdenHex, key: string): Row[] {
  if (!actTwoOn(s) || !h.revealed) return [];
  const rows: Row[] = [];
  if (h.road) rows.push({ kind: 'dim', text: t('ui.eden.hex.road_beside'), art: art('link') });
  const region = t(regionName(h.region));
  switch (h.feature) {
    case 'uplink': {
      const vigil = s.vault.vigils.find((v) => v.region === h.region);
      if (heldKeys(s.eden).has(key)) {
        rows.push({
          kind: 'text',
          text: t('ui.eden.site.uplink_held', { region }),
          art: art('uplink_silent'),
        });
      } else if (vigil && !vigil.active) {
        rows.push({
          kind: 'text',
          text: t('ui.eden.site.uplink_quiet', { region }),
          art: art('uplink_silent'),
        });
      } else {
        rows.push({ kind: 'text', text: t('ui.eden.site.uplink', { region }), art: art('uplink') });
        rows.push({ kind: 'dim', text: t('ui.eden.site.uplink_effect') });
      }
      break;
    }
    case 'probe':
      rows.push({ kind: 'text', text: t('ui.eden.site.probe'), art: art('probe') });
      break;
    case 'pylon':
      rows.push({ kind: 'text', text: t('ui.eden.site.pylon'), art: art('pylon') });
      break;
    case 'dampener':
    case 'relay':
    case 'vault':
    case 'ruin':
      rows.push({ kind: 'text', text: t(`ui.eden.site.${h.feature}`) });
      break;
    default:
      break;
  }
  return rows;
}

/** How many settlements stand, how many the act allows and what the next one costs. */
export function foundingRows(s: ColonyState): Row[] {
  if (!actTwoOn(s) || s.eden.settlements.length === 0) return [];
  const n = s.eden.settlements.length;
  const cap = settlementCap(s);
  const rows: Row[] = [
    {
      kind: 'kv',
      text: t('ui.eden.settlement.count'),
      value: t('ui.eden.settlement.count_value', { n, cap }),
    },
  ];
  rows.push({
    kind: 'dim',
    text:
      n < cap
        ? t('ui.eden.settlement.next_cost', { cost: foundCost(s) })
        : t('ui.eden.settlement.at_cap'),
  });
  return rows;
}

/** The groups as they would be if no hex were Contested: what a Contested hex has cut. */
function cutOff(s: ColonyState, settlement: Settlement): Settlement[] {
  const eden = s.eden;
  if (!eden.hexes.some((h) => h.contested !== undefined)) return [];
  const calm = eden.hexes.map((h) => (h.contested ? { ...h, contested: undefined } : h));
  const now = new Set(groupOf(eden, settlement.id).map((x) => x.id));
  return groupOf({ hexes: calm, settlements: eden.settlements }, settlement.id).filter(
    (x) => !now.has(x.id),
  );
}

export interface LinkSection {
  rows: Row[];
  /** The shared stockpile's rows, in place of the settlement's own; null when it stands alone. */
  stockpile: Row[] | null;
}

/** A settlement sheet's road link: whether it has one, to whom, what is shared and what a Contested hex cuts. */
export function linkSection(s: ColonyState, settlement: Settlement): LinkSection {
  const none: LinkSection = { rows: [], stockpile: null };
  if (!actTwoOn(s)) return none;
  const view = linkView(s, settlement.id);
  if (!view) return none;
  const name = (id: string) => settlementName(id, s.eden.settlements);
  const linked = view.linkedTo.length > 0;
  const rows: Row[] = [
    { kind: 'head', text: t('ui.eden.link.head'), art: art(linked ? 'link' : 'unlinked') },
  ];
  if (linked) {
    rows.push({
      kind: 'text',
      text: t('ui.eden.link.to', { names: view.linkedTo.map(name).join(', ') }),
    });
  } else {
    rows.push({ kind: 'dim', text: t('ui.eden.link.none') });
  }
  const cut = cutOff(s, settlement);
  if (cut.length > 0) {
    rows.push({
      kind: 'warn',
      text: t('ui.eden.link.contested', { names: cut.map((x) => name(x.id)).join(', ') }),
      art: art('unlinked'),
    });
  }
  if (!linked) return { rows, stockpile: null };
  const group = groupOf(s.eden, settlement.id);
  if (group.some((x) => x.hungry)) {
    rows.push({ kind: 'warn', text: t('ui.eden.link.hungry', { n: group.length }) });
  }
  const stockpile: Row[] = [
    { kind: 'head', text: t('ui.eden.link.stock') },
    ...(['rations', 'alloys', 'data'] as const).map((id): Row => ({
      kind: 'kv',
      text: resourceName(id),
      value: t('ui.eden.settlement.stock_value', {
        amount: Math.floor(view.stockpile[id] + 1e-9),
        cap: view.cap,
      }),
    })),
    {
      kind: 'dim',
      text: t('ui.eden.link.stock_note', { per: STOCKPILE_CAP, people: view.people }),
    },
  ];
  return { rows, stockpile };
}
