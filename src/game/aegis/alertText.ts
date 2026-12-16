/**
 * The Aegis Alert on screen (pure): the chip in the top bar (visible from every tab: one dial) and the Alert sheet it
 * opens. The numbers come from the rules' own selectors (`alertSummary`); this only words them.
 */
import {
  FOOTPRINT_DESTROYED_FOUNDRY,
  FOOTPRINT_HELD_HEX,
  FOOTPRINT_SETTLEMENT,
  FOOTPRINT_SOLDIERS_PER_POINT,
} from '../../data/aegis/balance';
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import { alertSummary, attackPods, attackUnits } from '../../shared/aegis';
import type { Row } from '../colony/colonyText';
import { spanText } from '../squads/squadText';

const MS_PER_MINUTE = 60_000;

export interface AlertChipModel {
  /** 1 to 5. */
  tier: number;
  /** "Watchful". */
  name: string;
  /** "34/45" (Footprint and where the next tier starts), or just "34" when no tier is left to reach. */
  value: string;
  /** A strike is inbound, landed or being fought: the chip is drawn red. */
  hot: boolean;
}

/** What the top bar's Alert chip shows. */
export function alertChipModel(state: ColonyState): AlertChipModel {
  const a = alertSummary(state);
  const total = a.footprint.total;
  return {
    tier: a.tier,
    name: t(`aegis.tier.${a.tier}`),
    value:
      a.nextTierAt === null
        ? t('ui.aegis.chip.flat', { footprint: total })
        : t('ui.aegis.chip.next', { footprint: total, next: a.nextTierAt }),
    hot: a.attacks.some((x) => x.status !== 'waiting'),
  };
}

/** Whole minutes from the server clock to a minute mark (never negative). */
const minutesUntil = (minute: number, nowMs: number): number =>
  Math.max(0, Math.ceil((minute * MS_PER_MINUTE - nowMs) / MS_PER_MINUTE));

/** The Alert sheet: tier, the Footprint it comes from, the cap and Pressure, and the counterattack cadence. */
export function alertSheetRows(state: ColonyState, nowMs: number): Row[] {
  const a = alertSummary(state);
  const f = a.footprint;
  const rows: Row[] = [
    { kind: 'title', text: t('ui.aegis.sheet.title', { tier: t(`aegis.tier.${a.tier}`) }) },
    { kind: 'sub', text: t('ui.aegis.sheet.sub', { tier: a.tier, cap: a.cap }) },
    { kind: 'dim', text: t('ui.aegis.sheet.what') },
    { kind: 'head', text: t('ui.aegis.sheet.footprint') },
  ];
  const part = (text: string, points: number): void => {
    rows.push({ kind: 'kv', text, value: t('ui.aegis.sheet.points', { points }) });
  };
  part(
    t('ui.aegis.sheet.settlements', { count: f.counts.settlements, each: FOOTPRINT_SETTLEMENT }),
    f.settlements,
  );
  part(
    t('ui.aegis.sheet.held', { count: f.counts.heldHexes, each: FOOTPRINT_HELD_HEX }),
    f.heldHexes,
  );
  part(t('ui.aegis.sheet.nodes', { count: f.counts.nodes }), f.nodes);
  part(
    t('ui.aegis.sheet.soldiers', { count: f.counts.soldiers, per: FOOTPRINT_SOLDIERS_PER_POINT }),
    f.soldiers,
  );
  if (f.foundries > 0) {
    part(
      t('ui.aegis.sheet.foundries', {
        count: state.aegis.foundriesDestroyed,
        each: FOOTPRINT_DESTROYED_FOUNDRY,
      }),
      f.foundries,
    );
  }
  rows.push({ kind: 'kv', text: t('ui.aegis.sheet.total'), value: String(f.total) });
  if (a.nextTierAt !== null) {
    rows.push({
      kind: 'kv',
      text: t('ui.aegis.sheet.next_tier', { tier: t(`aegis.tier.${a.tier + 1}`) }),
      value: t('ui.aegis.sheet.next_at', { footprint: a.nextTierAt }),
    });
  } else if (a.tier >= a.cap && a.cap < 5) {
    rows.push({ kind: 'dim', text: t('ui.aegis.sheet.capped', { cap: a.cap }) });
  }
  if (a.pressure > 0) {
    rows.push({
      kind: 'kv',
      text: t('ui.aegis.sheet.pressure'),
      value: t('ui.aegis.sheet.pressure_value', { pressure: a.pressure }),
    });
    rows.push({
      kind: 'dim',
      text:
        a.extraPerDay > 0
          ? t('ui.aegis.sheet.pressure_extra', { count: a.extraPerDay })
          : t('ui.aegis.sheet.pressure_none'),
    });
  }

  rows.push({ kind: 'head', text: t('ui.aegis.sheet.strikes') });
  rows.push({
    kind: 'kv',
    text: t('ui.aegis.sheet.cadence'),
    value: t('ui.aegis.sheet.cadence_value', { span: spanText(a.cadence) }),
  });
  rows.push({
    kind: 'kv',
    text: t('ui.aegis.sheet.force'),
    value: t('ui.aegis.sheet.force_value', { units: attackUnits(attackPods(a.tier)) }),
  });
  if (a.nextAt > 0) {
    const left = minutesUntil(a.nextAt, nowMs);
    rows.push({
      kind: 'kv',
      text: t('ui.aegis.sheet.next_strike'),
      value: left > 0 ? t('ui.aegis.sheet.in', { span: spanText(left) }) : t('ui.aegis.sheet.due'),
    });
  }
  rows.push({
    kind: a.online ? 'dim' : 'warn',
    text: t(a.online ? 'ui.aegis.sheet.online' : 'ui.aegis.sheet.offline'),
  });
  const waiting = a.attacks.filter((x) => x.status === 'waiting').length;
  if (waiting > 0)
    rows.push({ kind: 'dim', text: t('ui.aegis.sheet.waiting', { count: waiting }) });
  return rows;
}
