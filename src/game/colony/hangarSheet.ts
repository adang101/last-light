/**
 * The craft on a Hangar's sheet (bible: "Two Kindlings, never sixteen"): each craft with its post and a button that
 * changes it, and for K-01 and K-02 what their repair still needs.
 */
import { t } from '../../i18n';
import { KINDLING_REPAIR } from '../../data/hangar/balance';
import { applyAction } from '../../shared/colony';
import type { ColonyState, CraftPost } from '../../shared/colony';
import type { Colonist, HangarKindling } from '../../shared/colony/types';
import { kindlingPilotError, repairError, repairHangar } from '../../shared/hangar/actions';
import {
  berthsTotal,
  berthsUsed,
  postsFor,
  craftReady,
  kindlingReady,
} from '../../shared/hangar/rules';
import { flightRating } from '../../shared/kindlings/pilots';
import { bankedWakes } from '../../shared/kindlings/states';
import { hasNode } from '../../shared/research/effects';
import { spanText } from '../squads/squadText';
import { fullName, type Row } from './colonyText';
import type { ColonyUiHost, PanelAction } from './interaction';
import type { ConfirmArm } from './roomActions';

export interface CraftLine {
  id: string;
  name: string;
  /** Null for a wreck and a lost Kindling. */
  post: CraftPost | null;
  status: 'ready' | 'repair' | 'wreck' | 'lost';
  /** Minutes until it is fit to fly. */
  left: number;
}

const postName = (post: CraftPost): string => t(`ui.hangar.post.${post}`);
const kindlingName = (k: Pick<HangarKindling, 'no'>): string => `K-0${k.no}`;

/** Every craft aboard: K-01 and K-02 first, then the Lanterns and the Flints as they were built. */
export function craftLines(s: ColonyState): CraftLine[] {
  const out: CraftLine[] = s.hangar.kindlings.map((k) => {
    const flying = k.status === 'ready' || k.status === 'repair';
    return {
      id: `k${k.no}`,
      name: kindlingName(k),
      post: k.status === 'ready' ? k.post : null,
      status: k.status === 'ready' && !kindlingReady(k, s.minute) ? 'repair' : k.status,
      left: flying ? Math.max(0, k.until - s.minute) : 0,
    };
  });
  for (const kind of ['lantern', 'flint'] as const) {
    s.hangar.craft
      .filter((c) => c.kind === kind)
      .forEach((c, i) => {
        out.push({
          id: c.id,
          name: t(`ui.hangar.${kind}_n`, { n: i + 1 }),
          post: c.post,
          status: craftReady(c, s.minute) ? 'ready' : 'repair',
          left: Math.max(0, c.until - s.minute),
        });
      });
  }
  return out;
}

/** The pilot a repair would take: the least rated who can, so the best is left for the shuttle. */
export function pilotFor(s: ColonyState): Colonist | null {
  const can = s.colonists.filter((c) => kindlingPilotError(s, c) === null);
  can.sort((a, b) => flightRating(a) - flightRating(b) || (a.id < b.id ? -1 : 1));
  return can[0] ?? null;
}

/** The repair's whole price, each line marked when the ship is short of it. */
export function costRows(s: ColonyState): Row[] {
  const r = KINDLING_REPAIR;
  const rows: Row[] = [{ kind: 'sub', text: t('ui.hangar.cost.head') }];
  const line = (key: 'alloys' | 'salvage' | 'data', need: number): void => {
    const have = Math.floor(s.resources[key]);
    const name = t(`ui.hangar.cost.${key}`);
    rows.push(
      have >= need
        ? { kind: 'kv', text: name, value: String(need) }
        : { kind: 'warn', text: t('ui.hangar.cost.short', { name, amount: need, have }) },
    );
  };
  line('alloys', r.alloys);
  line('salvage', r.salvage);
  line('data', r.data);
  const vars = {
    cryo: r.cryo,
    wakes: r.wakes,
    have: Math.floor(s.resources.cryo),
    banked: bankedWakes(s.kindlings),
  };
  const crew = s.resources.cryo >= r.cryo || bankedWakes(s.kindlings) >= r.wakes;
  rows.push({
    kind: crew ? 'dim' : 'warn',
    text: t(crew ? 'ui.hangar.cost.crew' : 'ui.hangar.cost.crew_short', vars),
  });
  rows.push({ kind: 'kv', text: t('ui.hangar.cost.time'), value: t('ui.hangar.cost.days', { days: r.minutes / (24 * 60) }) }); // prettier-ignore
  return rows;
}

/** What K-`no`'s repair still needs, one plain line each; empty when it can start. */
export function repairNeeds(s: ColonyState, no: number, materials = true): string[] {
  const out: string[] = [];
  const need = (key: string, vars?: Record<string, number>): void =>
    void out.push(t(`ui.hangar.need.${key}`, vars));
  const r = KINDLING_REPAIR;
  if (!hasNode(s, 'kindling_refit')) need('research');
  if (!repairHangar(s)) need('hangar');
  if (berthsTotal(s) - berthsUsed(s) < 4) need('berths');
  if (materials && s.resources.alloys < r.alloys) need('alloys', { amount: r.alloys });
  if (materials && s.resources.salvage < r.salvage) need('salvage', { amount: r.salvage });
  if (materials && s.resources.data < r.data) need('data', { amount: r.data });
  if (materials && s.resources.cryo < r.cryo && bankedWakes(s.kindlings) < r.wakes) need('crew');
  if (!pilotFor(s)) need('pilot');
  if (s.hangar.kindlings.some((k) => k.status === 'repair' && k.no !== no)) need('wait');
  return out;
}

/** The sheet's rows about craft. */
export function craftRows(s: ColonyState): Row[] {
  const free = Math.max(0, berthsTotal(s) - berthsUsed(s));
  const rows: Row[] = [
    { kind: 'head', text: t('ui.hangar.head') },
    { kind: 'kv', text: t('ui.hangar.free'), value: String(free) },
  ];
  for (const c of craftLines(s)) {
    const value =
      c.status === 'repair'
        ? t('ui.hangar.in_repair', { time: spanText(c.left) })
        : c.status === 'ready'
          ? postName(c.post!)
          : t(`ui.hangar.${c.status}`);
    rows.push({ kind: c.status === 'lost' ? 'warn' : 'kv', text: c.name, value } as Row);
  }
  if (s.hangar.kindlings.some((k) => k.status === 'wreck')) rows.push(...costRows(s));
  for (const k of s.hangar.kindlings) {
    if (k.status !== 'wreck') continue;
    const needs = repairNeeds(s, k.no, false);
    const name = kindlingName(k);
    rows.push({
      kind: 'dim',
      text: needs.length
        ? t('ui.hangar.needs', { name, list: needs.join(', ') })
        : repairNeeds(s, k.no).length
          ? t('ui.hangar.needs_cost', { name })
          : t('ui.hangar.can_repair', { name, days: KINDLING_REPAIR.minutes / (24 * 60) }),
    });
  }
  rows.push({ kind: 'dim', text: t('ui.hangar.note') });
  return rows;
}

/** The buttons: each craft that can change its post, then each wreck whose repair can start now. */
export function craftActions(host: ColonyUiHost, arm: ConfirmArm, roomId: string): PanelAction[] {
  const s = host.state;
  const out: PanelAction[] = [];
  for (const c of craftLines(s)) {
    const k = s.hangar.kindlings.find((x) => `k${x.no}` === c.id);
    if (k && k.status !== 'ready') continue;
    const kind = k ? 'kindling' : s.hangar.craft.find((x) => x.id === c.id)!.kind;
    const posts = postsFor(kind);
    const next = posts[(posts.indexOf(c.post!) + 1) % posts.length]!;
    out.push({
      id: `post:${c.id}`,
      labelKey: 'ui.hangar.action.post',
      vars: { name: c.name, post: postName(next) },
      enabled: true,
      onClick: () => void host.dispatch({ type: 'setPost', craftId: c.id, post: next }),
    });
  }
  const pilot = pilotFor(s);
  for (const k of s.hangar.kindlings) {
    if (k.status !== 'wreck' || !pilot) continue;
    for (const wakes of [false, true]) {
      // banked wakes are offered only when there are enough of them
      if (wakes && bankedWakes(s.kindlings) < KINDLING_REPAIR.wakes) continue;
      if (repairError(s, k.no, wakes) !== null) continue;
      const action = { type: 'repairKindling', no: k.no, pilotId: pilot.id, wakes } as const;
      if (!applyAction(s, action, s.minute).ok) continue;
      const id = `repair:${k.no}:${wakes ? 'wakes' : 'cryo'}`;
      const armed = arm.isArmed(id);
      out.push({
        id,
        labelKey: armed
          ? 'ui.hangar.action.confirm'
          : `ui.hangar.action.repair_${wakes ? 'wakes' : 'cryo'}`,
        vars: {
          name: kindlingName(k),
          pilot: fullName(pilot),
          amount: wakes ? KINDLING_REPAIR.wakes : KINDLING_REPAIR.cryo,
          alloys: KINDLING_REPAIR.alloys,
          salvage: KINDLING_REPAIR.salvage,
          data: KINDLING_REPAIR.data,
          days: KINDLING_REPAIR.minutes / (24 * 60),
          crew: t(`ui.hangar.action.crew_${wakes ? 'wakes' : 'cryo'}`, {
            amount: wakes ? KINDLING_REPAIR.wakes : KINDLING_REPAIR.cryo,
          }),
        },
        enabled: true,
        onClick: () => {
          if (arm.isArmed(id)) {
            arm.disarm();
            void host.dispatch(action);
          } else {
            arm.arm(id);
            host.select({ kind: 'room', id: roomId }); // redraw the button as "tap again"
          }
        },
      });
    }
  }
  return out;
}
