/** The craft on a Hangar's sheet: posts, what a repair still needs, and a repair that arms before it spends. */
import { describe, expect, it } from 'vitest';
import { craftActions, craftLines, repairNeeds } from '../../src/game/colony/hangarSheet';
import type { ColonyUiHost } from '../../src/game/colony/interaction';
import { ConfirmArm } from '../../src/game/colony/roomActions';
import { roomSheetRows } from '../../src/game/colony/roomSheet';
import { applyAction } from '../../src/shared/colony/actions';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';

function colony(): ColonyState {
  const s = createColony(4, 0);
  delete s.campaign.opening;
  s.campaign.mode = 'sandbox';
  s.campaign.act = 2;
  s.aegis.act = 2;
  s.sectionsOpen = 1;
  s.rooms.push({
    id: 'r90',
    type: 'hangar',
    layer: 0,
    x: 13,
    cells: 2,
    tier: 2,
    tray: 0,
    powered: true,
  });
  s.hangar.craft.push({ id: 'c-j1', kind: 'flint', post: 'stood_down', until: 0 });
  return s;
}

function host(start: ColonyState) {
  const h = {
    state: start,
    sent: [] as ColonyAction[],
    dispatch(a: ColonyAction) {
      h.sent.push(a);
      const r = applyAction(h.state, a, h.state.minute);
      if (r.ok) h.state = r.state;
      return r.error ?? null;
    },
    select: () => {},
  };
  return h;
}
const as = (h: ReturnType<typeof host>) => h as unknown as ColonyUiHost;

describe('a Hangar sheet', () => {
  it('lists every craft with its post, and says what a wreck still needs', () => {
    const s = colony();
    expect(craftLines(s).map((c) => [c.name, c.status, c.post])).toEqual([
      ['K-01', 'wreck', null],
      ['K-02', 'wreck', null],
      ['Flint 1', 'ready', 'stood_down'],
    ]);
    const needs = repairNeeds(s, 1);
    expect(needs).toContain('Kindling Refit research');
    expect(needs).toContain('a recovered pilot');
    expect(needs).toContain('1500 Alloys');
    const rows = roomSheetRows(s, 'r90', 0)!;
    expect(rows).toContainEqual({ kind: 'kv', text: 'Flint 1', value: 'Stood down' });
    expect(rows).toContainEqual({ kind: 'kv', text: 'K-01', value: 'Wrecked' });
  });

  it('moves a craft on from post to post by one button', () => {
    const h = host(colony());
    const press = () => craftActions(as(h), new ConfirmArm(), 'r90')[0]!;
    for (const post of ['escort', 'watch', 'stood_down']) {
      expect(press().id).toBe('post:c-j1');
      press().onClick();
      expect(h.state.hangar.craft[0]!.post).toBe(post);
    }
  });

  it('offers a repair only when it can start, and spends on the second tap', () => {
    const s = colony();
    expect(craftActions(as(host(s)), new ConfirmArm(), 'r90').map((a) => a.id)).toEqual([
      'post:c-j1',
    ]);
    s.research.done.push('kindling_refit');
    s.rooms.find((r) => r.id === 'r90')!.tier = 3; // 6 berths: a Kindling's 4 beside the Flint
    s.colonists[0]!.kindling = { role: 'pilot', rating: 2 } as never;
    s.colonists[0]!.roomId = null;
    Object.assign(s.resources, { alloys: 1500, salvage: 150, data: 300, cryo: 50 });
    s.rooms.push({
      id: 'r91',
      type: 'reactor',
      layer: 2,
      x: 0,
      cells: 3,
      tier: 3,
      tray: 0,
      powered: true,
    });
    expect(repairNeeds(s, 1)).toEqual([]);
    const h = host(s);
    const arm = new ConfirmArm();
    const button = () => craftActions(as(h), arm, 'r90').find((a) => a.id === 'repair:1:cryo')!;
    button().onClick();
    expect(h.sent).toEqual([]);
    expect(button().labelKey).toBe('ui.hangar.action.confirm');
    button().onClick();
    expect(h.state.hangar.kindlings[0]!.status).toBe('repair');
    expect(craftActions(as(h), arm, 'r90').map((a) => a.id)).toEqual(['post:c-j1']);
  });

  it('lists the whole price before the button is pressed, and marks what is short', () => {
    const s = colony();
    Object.assign(s.resources, { alloys: 200, salvage: 150, data: 300, cryo: 10 });
    const rows = roomSheetRows(s, 'r90', 0)!;
    expect(rows).toContainEqual({
      kind: 'warn',
      text: 'Alloys: 1500 needed, short (you have 200)',
    });
    expect(rows).toContainEqual({ kind: 'kv', text: 'Precursor salvage', value: '150' });
    expect(rows).toContainEqual({ kind: 'kv', text: 'Data', value: '300' });
    expect(rows).toContainEqual({ kind: 'kv', text: 'Time', value: '3 days' });
    expect(rows).toContainEqual({
      kind: 'warn',
      text: 'Her crew: 50 Cryo-stock or 6 banked wakes, short (you have 10 and 0)',
    });
  });

  it('does not call an unpowered Hangar ready for a repair', () => {
    const s = colony();
    s.rooms.find((r) => r.id === 'r90')!.powered = false;
    expect(repairNeeds(s, 1)).toContain('a working tier 2 Hangar');
  });
});
