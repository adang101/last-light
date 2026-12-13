/** A scripted player for the sync tests: builds, assigns and collects, at increasing minutes. */
import type { ColonyAction, ColonyState, SyncAction } from '../../src/shared/colony';

export function scriptedLog(state: ColonyState, startMinute: number, firstSeq = 1): SyncAction[] {
  const freeIds = state.colonists.filter((c) => !c.roomId).map((c) => c.id);
  const builder = freeIds[0]!;
  const hydro = state.rooms.find((r) => r.type === 'hydroponics')!;
  const worker = state.colonists.find((c) => c.roomId === hydro.id)!.id;
  const steps: [number, ColonyAction][] = [
    [0, { type: 'build', roomType: 'quarters', layer: 1, x: 4, cells: 1, builderId: builder }],
    [3, { type: 'assign', colonistId: worker, roomId: null }],
    [10, { type: 'build', roomType: 'quarters', layer: 1, x: 5, cells: 1, builderId: builder }],
    [200, { type: 'collectAll' }],
    [260, { type: 'assign', colonistId: worker, roomId: hydro.id }],
    [300, { type: 'lock', colonistId: worker, locked: true }],
    [400, { type: 'collect', roomId: hydro.id }],
    [401, { type: 'autoAssign' }],
  ];
  return steps.map(([dt, action], i) => ({
    seq: firstSeq + i,
    minute: startMinute + dt,
    action,
  }));
}
