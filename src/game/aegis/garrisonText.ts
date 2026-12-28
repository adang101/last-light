/**
 * Garrisons on screen (pure): what holds a hex (the settlement's own people, stationed soldiers, a Wall, a crewed
 * Turret Nest), what a Contested hex is counting down to, the strike inbound on it, and the soldiers the Garrison
 * picker offers. The strengths come from the rules (`hexGarrison`, `localPressure`, `weakestHexes`).
 */
import {
  CONTESTED_HOLD_FACTOR,
  STATION_FULL_RADIUS,
  STATION_HALF_RADIUS,
} from '../../data/aegis/balance';
import { getImprovementDef } from '../../data/eden/improvements';
import { t } from '../../i18n';
import type { ColonyState, Colonist, Settlement } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import { fighting, isWounded, soldierStrength } from '../../shared/colony';
import {
  attackStrength,
  hexGarrison,
  localPressure,
  stationedAt,
  weakestHexes,
} from '../../shared/aegis';
import { hexDistance, parseHexKey } from '../../shared/eden/hex';
import { crewOf, edenIndex, ownerOf, settlementKey } from '../../shared/eden/rules';
import type { Row } from '../colony/colonyText';
import { settlementName } from '../colony/placeText';
import { timeLeft } from '../squads/missionSheet';
import { spanText } from '../squads/squadText';

/** "x1.3" for a local pressure. */
const timesText = (n: number): string => `×${Math.round(n * 10) / 10}`;

/** The garrison of a held hex by source, its pressure and where the Aegis would rank it. Empty for land nobody holds. */
export function garrisonRows(state: ColonyState, key: string, minute: number): Row[] {
  const at = parseHexKey(key);
  const owner = at ? ownerOf(state.eden, at.q, at.r) : undefined;
  if (!at || !owner) return [];
  const g = hexGarrison(state, key, minute);
  const rows: Row[] = [{ kind: 'head', text: t('ui.aegis.garrison.head') }];
  rows.push({ kind: 'kv', text: t('ui.aegis.garrison.total'), value: String(g.total) });
  const pop = state.colonists.filter((c) => c.settlementId === owner.id).length;
  rows.push({
    kind: 'kv',
    text: t('ui.aegis.garrison.militia', { count: pop }),
    value: String(g.militia),
  });
  const stationed = stationedAt(state, owner.id);
  rows.push({
    kind: 'kv',
    text: t('ui.aegis.garrison.soldiers', { count: stationed.length }),
    value: String(g.soldiers),
  });
  const away = hexDistance(owner, at);
  if (stationed.length > 0 && away > STATION_FULL_RADIUS) {
    rows.push({
      kind: 'dim',
      text:
        away <= STATION_HALF_RADIUS
          ? t('ui.aegis.garrison.far', { radius: STATION_FULL_RADIUS })
          : t('ui.aegis.garrison.beyond', { radius: STATION_HALF_RADIUS }),
    });
  }
  const h = edenIndex(state.eden).get(key);
  if (h?.improvement !== undefined) {
    const def = getImprovementDef(h.improvement);
    if (def.garrison !== undefined) {
      if (def.crew === undefined) {
        rows.push({ kind: 'kv', text: t(def.nameKey), value: String(g.wall) });
      } else {
        const crewed = crewOf(state, owner).has(key);
        rows.push({
          kind: 'kv',
          text: t(def.nameKey),
          value: crewed
            ? String(g.turret)
            : t('ui.aegis.garrison.idle', { need: def.crew, points: def.garrison }),
        });
      }
    }
  }
  const pressure = localPressure(state, key);
  if (pressure > 1) {
    rows.push({
      kind: 'kv',
      text: t('ui.aegis.garrison.pressure'),
      value: timesText(pressure),
    });
  }
  const order = weakestHexes(state);
  const rank = order.findIndex((w) => w.hex === key);
  if (rank >= 0) {
    rows.push({
      kind: rank === 0 ? 'warn' : 'dim',
      text: t(rank === 0 ? 'ui.aegis.garrison.weakest' : 'ui.aegis.garrison.rank', {
        rank: rank + 1,
        count: order.length,
      }),
    });
  }
  return rows;
}

/** A Contested hex: the countdown (online minutes), the garrison against the force that took it, and what it costs. */
export function contestedRows(state: ColonyState, key: string, minute: number): Row[] {
  const h = edenIndex(state.eden).get(key);
  const c = h?.contested;
  if (!h || !c) return [];
  const at = parseHexKey(key);
  const owner = at ? ownerOf(state.eden, at.q, at.r) : undefined;
  const garrison = hexGarrison(state, key, minute).total;
  const centre = owner ? settlementKey(owner) === key : false;
  // the hex is held again when the countdown ends and the garrison has reached this much
  const need = Math.ceil(c.force * CONTESTED_HOLD_FACTOR);
  return [
    { kind: 'head', text: t('ui.aegis.contested.head') },
    { kind: 'warn', text: t('ui.aegis.contested.warn') },
    { kind: 'kv', text: t('ui.aegis.contested.left'), value: spanText(c.left) },
    {
      kind: 'kv',
      text: t('ui.aegis.contested.garrison'),
      value: t('ui.aegis.contested.garrison_value', { strength: garrison, force: need }),
    },
    {
      kind: 'bar',
      text: '',
      frac: need > 0 ? Math.min(1, garrison / need) : 1,
      tone: garrison >= need ? 'good' : 'bad',
    },
    {
      kind: 'dim',
      text: t(
        garrison >= need
          ? 'ui.aegis.contested.holding'
          : centre
            ? 'ui.aegis.contested.hint_centre'
            : 'ui.aegis.contested.hint',
      ),
    },
    { kind: 'dim', text: t('ui.aegis.contested.online') },
  ];
}

/** The strike on a hex, if there is one: inbound, landed or being fought. */
export function strikeRows(state: ColonyState, key: string, nowMs: number): Row[] {
  const a = state.aegis.attacks.find((x) => x.hex === key && x.status !== 'waiting');
  if (!a) return [];
  const force = attackStrength(state, a);
  const rows: Row[] = [{ kind: 'head', text: t('ui.aegis.strike.head') }];
  if (a.status === 'warning') {
    rows.push({
      kind: 'warn',
      text: t('ui.aegis.strike.inbound', { time: timeLeft(a.landAt, nowMs) }),
    });
    rows.push({
      kind: 'kv',
      text: t('ui.aegis.strike.force'),
      value: t('ui.aegis.strike.force_value', { force, tier: t(`aegis.tier.${a.tier}`) }),
    });
    rows.push({
      kind: 'dim',
      text: t(a.choice === 'defend' ? 'ui.aegis.strike.you_defend' : 'ui.aegis.strike.answer'),
    });
  } else {
    rows.push({ kind: 'warn', text: t('ui.aegis.strike.landed') });
    rows.push({
      kind: 'kv',
      text: t('ui.aegis.strike.force'),
      value: t('ui.aegis.strike.force_value', { force, tier: t(`aegis.tier.${a.tier}`) }),
    });
  }
  return rows;
}

/** The colony's one-line mark of a soldier's state in a list. */
export interface StationEntry {
  id: string;
  name: string;
  classId: string;
  rank: string;
  strength: number;
  woundMinutes: number;
  /** Stationed at the settlement the picker is for. */
  here: boolean;
  /** Stationed at another settlement (its name). */
  elsewhere: string | null;
  /** Away on a mission, or riding home from a drop: cannot be stationed or relieved now. */
  busy: boolean;
  /** Busy with the Long Convoy (M4g). */
  convoy?: boolean;
}

/** The enlisted soldiers for the Garrison picker of a settlement, in roster order, each marked with where they are. */
export function stationCandidates(
  state: ColonyState,
  settlement: Pick<Settlement, 'id'>,
  minute: number,
): StationEntry[] {
  const out: StationEntry[] = [];
  for (const c of state.colonists) {
    if (!c.soldier?.active) continue;
    const rec = fighting(c);
    const at = rec.stationedAt ?? null;
    out.push({
      id: c.id,
      name: colonistName(c, t),
      classId: rec.classId,
      rank: rec.rank,
      strength: Math.round(soldierStrength(rec, minute)),
      woundMinutes: isWounded(rec, minute) ? rec.woundedUntil - minute : 0,
      here: at === settlement.id,
      elsewhere:
        at !== null && at !== settlement.id ? settlementName(at, state.eden.settlements) : null,
      busy: rec.missionId !== null || rec.homeAt !== undefined,
      ...(rec.missionId === 'convoy' ? { convoy: true } : {}),
    });
  }
  // the roster's own order: a tap toggles a soldier, and the rows must not jump under the finger
  return out;
}

/** Soldiers stationed at a settlement as roster rows for its panel. */
export function stationedRows(
  state: ColonyState,
  settlement: Pick<Settlement, 'id'>,
  minute: number,
): Row[] {
  const soldiers: Colonist[] = stationedAt(state, settlement.id);
  if (soldiers.length === 0) return [{ kind: 'dim', text: t('ui.aegis.garrison.nobody') }];
  return soldiers.map((c): Row => {
    const rec = fighting(c);
    const wound = isWounded(rec, minute) ? rec.woundedUntil - minute : 0;
    const walking =
      rec.arrivesAt !== undefined && rec.arrivesAt > minute ? rec.arrivesAt - minute : 0;
    return {
      kind: 'kv',
      text: colonistName(c, t),
      value:
        wound > 0
          ? t('ui.aegis.garrison.wounded', { span: spanText(wound) })
          : walking > 0
            ? t('ui.aegis.garrison.arriving', { span: spanText(walking) })
            : `${t(`class.${rec.classId}.name`)}, ${t(`rank.${rec.rank}.name`)}`,
    };
  });
}
