/**
 * The words of the hover card (M4k, pure): a room's or a person's name, staffing, output and best skill.
 */
import { t } from '../../../i18n';
import { slotsOf, takesCrew } from '../../../data/colony/rooms';
import { buildRuntime, fullRatePerHour } from '../../../shared/colony';
import type { ColonyState } from '../../../shared/colony';
import { bestSkill } from '../assignPlan';
import { fullName, jobText, roomName, whole } from '../colonyText';

export interface HoverModel {
  title: string;
  lines: string[];
}

const oneDecimal = (n: number): string => String(Math.round(n * 10) / 10);
const skillName = (id: string): string => t(`skill.${id}.name`);

export function roomHover(state: ColonyState, roomId: string): HoverModel | null {
  const rt = buildRuntime(state).find((r) => r.room.id === roomId);
  if (!rt) return null;
  const { room, def } = rt;
  const lines: string[] = [];
  const workers = state.colonists.filter((c) => c.roomId === room.id && !c.building);
  if (takesCrew(def)) {
    lines.push(
      t('ui.hover.staffing', { staffed: workers.length, total: slotsOf(def, room.cells) }),
    );
  }
  if (room.construction) lines.push(t('ui.hover.building'));
  else if (def.produces) {
    const rate = fullRatePerHour(rt);
    if (def.produces.resource === 'power') {
      lines.push(t('ui.colony.power_supplying', { amount: whole(rate) }));
    } else {
      lines.push(
        room.powered
          ? t('ui.hover.output', {
              amount: oneDecimal(rate),
              resource: t(`resource.${def.produces.resource}.name`),
            })
          : t('ui.colony.power_off'),
      );
      if (room.tray >= 1) {
        lines.push(t('ui.hover.tray', { amount: whole(room.tray) }));
      }
    }
  }
  if (def.skill && takesCrew(def)) {
    const skill = def.skill;
    const level = workers.reduce((m, c) => Math.max(m, c.skills[skill]), 0);
    lines.push(t('ui.hover.room_skill', { skill: skillName(skill), level }));
  }
  return { title: roomName(room), lines };
}

export function personHover(state: ColonyState, colonistId: string): HoverModel | null {
  const c = state.colonists.find((x) => x.id === colonistId);
  if (!c) return null;
  const lines = [jobText(state, c)];
  const rt = buildRuntime(state).find((r) => r.room.id === c.roomId);
  if (rt && !c.building && rt.def.produces) {
    const without = {
      ...rt,
      workers: rt.workers.filter((w) => w.id !== c.id),
      contrib: rt.contrib.filter((_, i) => rt.workers[i]!.id !== c.id),
    };
    const share = fullRatePerHour(rt) - fullRatePerHour(without);
    lines.push(
      t('ui.hover.share', {
        amount: oneDecimal(share),
        resource: t(`resource.${rt.def.produces.resource}.name`),
      }),
    );
  }
  const best = bestSkill(c);
  lines.push(t('ui.hover.best_skill', { skill: skillName(best.skill), level: best.level }));
  return { title: fullName(c), lines };
}
