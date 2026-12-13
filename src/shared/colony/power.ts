/** Power balance (bible: colony rules, "Power"). Power is a rate, never a stock. */
import { buildRuntime, fullRatePerHour, powerDraw } from './core';
import type { RoomRt } from './core';
import type { ColonyState, PowerStatus } from './types';

/** Power status of a runtime view (also used by the simulation each step). */
export function powerOfRuntime(rts: readonly RoomRt[]): PowerStatus {
  let supply = 0;
  let demand = 0;
  const candidates: { rt: RoomRt; draw: number; order: number }[] = [];
  for (const rt of rts) {
    if (rt.def.produces?.resource === 'power') supply += fullRatePerHour(rt);
    const draw = powerDraw(rt.room, rt.def);
    demand += draw;
    if (draw > 0 && rt.def.shutdownOrder !== undefined) {
      candidates.push({ rt, draw, order: rt.def.shutdownOrder });
    }
  }
  const shutdown: string[] = [];
  if (demand > supply) {
    candidates.sort((a, b) =>
      a.order !== b.order ? a.order - b.order : a.rt.room.id < b.rt.room.id ? -1 : 1,
    );
    let left = demand;
    for (const c of candidates) {
      if (left <= supply) break;
      shutdown.push(c.rt.room.id);
      left -= c.draw;
    }
  }
  return { supply, demand, shutdown };
}

/**
 * Supply is the Reactors' current output (staffing and morale apply). Demand is `POWER_PER_CELL` per cell of
 * every complete drawing room, +`DEEP_EXTRA_POWER` per cell below `DEEP_LAYER`; `demand` is reported before any
 * shutdown. Rooms shut down by ascending `shutdownOrder` (ties by room id) until the rest fits the supply; rooms
 * without a `shutdownOrder` never shut down, so a deficit can remain. A shut room neither draws nor produces.
 */
export function powerStatus(state: ColonyState): PowerStatus {
  return powerOfRuntime(buildRuntime(state));
}
