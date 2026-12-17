/**
 * A hand-made colony report for the dev hook (`?colonyReport=demo`, `__colony.showDemoReport()`): every
 * entry kind, using rooms and colonists that exist in the given colony. Not real simulation output.
 */
import type { ColonyState, Room } from '../../shared/colony';
import type { ColonyReport, ReportEntry } from '../../shared/colony/report';

export function demoReport(state: ColonyState): ColonyReport {
  const away = 8 * 60 + 12;
  const from = state.minute - away;
  const room = (i: number): Room => state.rooms[i % state.rooms.length] as Room;
  const names = state.colonists.slice(0, 3).map((c) => c.id);
  const at = (h: number, m = 0): number => from + h * 60 + m;
  const entries: ReportEntry[] = [
    { kind: 'tray_full', minute: at(1, 20), roomId: room(1).id, roomType: room(1).type },
    { kind: 'cryo_gift', minute: at(2), amount: 12 },
    { kind: 'build_done', minute: at(2, 45), roomId: room(2).id, roomType: room(2).type },
    { kind: 'upgrade_done', minute: at(3, 30), roomId: room(3).id, roomType: room(3).type },
    { kind: 'dig_done', minute: at(4), layer: 2 },
    {
      kind: 'power_shortage',
      minute: at(4, 40),
      until: at(5, 25),
      roomIds: [room(1).id, room(4).id],
    },
    { kind: 'hungry', minute: at(5, 50), until: at(6, 40) },
    { kind: 'strike', minute: at(6, 10), until: at(7, 5), colonistIds: names.slice(0, 1) },
    { kind: 'strike', minute: at(6, 30), until: at(7, 20), colonistIds: names.slice(0, 2) },
    { kind: 'strike', minute: at(7), until: null, colonistIds: names },
    { kind: 'hungry', minute: at(7, 40), until: null },
    { kind: 'power_shortage', minute: at(7, 55), until: null, roomIds: [room(4).id] },
  ];
  return {
    fromMinute: from,
    toMinute: state.minute,
    awayMinutes: away,
    capped: false,
    produced: { rations: 184, alloys: 96, data: 41, cryo: 6 },
    salvage: 0,
    eaten: 160,
    shuttle: { runs: 2, delivered: { rations: 96, alloys: 140, data: 18 }, down: 4, up: 1 },
    moraleBefore: 72,
    moraleAfter: 58,
    entries,
  };
}
