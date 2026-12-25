/**
 * A hand-made colony report for the dev hook (`?colonyReport=demo`, `__colony.showDemoReport()`): every
 * entry kind, using rooms and colonists that exist in the given colony. Not real simulation output.
 */
import type { ColonyState, Room } from '../../shared/colony';
import type { ColonyReport, ReportEntry } from '../../shared/colony/report';
import { signalOn } from '../../shared/signal/state';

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
  // In Act II the Signal adds its lines: a spike, a doubled one, a sweep, the Aegis riled and a Silent squad noticed.
  const signal = signalOn(state);
  if (signal) {
    entries.push(
      { kind: 'spike', minute: at(2, 10), source: 'assault', added: 3, doubled: false },
      { kind: 'sweep', minute: at(3, 15), until: at(5, 15) },
      { kind: 'spike', minute: at(4, 20), source: 'capture', added: 4, doubled: true },
      { kind: 'riled', minute: at(4, 20), region: 'ashfall_canyon', until: at(4, 20) + 1440 },
      { kind: 'noticed', minute: at(6, 45), missionId: 'm1' },
    );
    entries.sort((a, b) => a.minute - b.minute);
  }
  return {
    ...(signal
      ? { signal: { detectionBefore: 31, detectionAfter: 38, spikes: 7, sweeps: 1 } }
      : {}),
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
