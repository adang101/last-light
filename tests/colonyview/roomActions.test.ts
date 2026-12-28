import { describe, expect, it } from 'vitest';
import { notePointer } from '../../src/game/ui/pointer';
import { t } from '../../src/i18n';
import { applyAction, cloneState, createColony } from '../../src/shared/colony';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../src/shared/colony';
import type { ColonyUiHost, Mode, PanelAction } from '../../src/game/colony/interaction';
import {
  ConfirmArm,
  DEMOLISH_CONFIRM_MS,
  demolishRefund,
  roomPanelActions,
} from '../../src/game/colony/roomActions';

/** A scripted host: runs actions through the real rules and records what the buttons asked for. */
function makeHost(initial: ColonyState) {
  const log: string[] = [];
  const host = {
    state: initial,
    mode: { kind: 'browse' } as Mode,
    dispatch(action: ColonyAction): ColonyErrorKey | null {
      log.push(action.type);
      const r = applyAction(host.state, action, host.state.minute);
      host.state = r.state;
      return r.ok ? null : (r.error as ColonyErrorKey);
    },
    setMode(m: Mode) {
      host.mode = m;
      log.push(`mode:${m.kind}`);
    },
    select(sel: { kind: string; id: string } | null) {
      log.push(sel ? `select:${sel.id}` : 'select:null');
    },
  } satisfies ColonyUiHost & { log?: never };
  return { host: host as ColonyUiHost & { state: ColonyState }, log };
}

const by = (actions: PanelAction[], id: string) => actions.find((a) => a.id === id);
const start = () => createColony(7, 0);

describe('room panel actions', () => {
  it('offers Upgrade, Move and Demolish for a built room, all enabled on a fresh quarters', () => {
    const s = start();
    const q = s.rooms.find((r) => r.type === 'quarters')!;
    const { host } = makeHost(s);
    const a = roomPanelActions(host, q.id, new ConfirmArm(() => 0));
    expect(a.map((x) => x.id)).toEqual(['upgrade', 'move', 'demolish']);
    expect(a.every((x) => x.enabled)).toBe(true);
    expect(by(a, 'demolish')!.danger).toBe(true);
    // Upgrade shows its cost: 2.5 x 100 per cell, 2 cells
    expect(by(a, 'upgrade')!.vars).toMatchObject({ amount: 500 });
  });

  it('gives the bunker no build actions: its upgrade, the Cryo Bay upgrade and the crew posts of the Bridge (M3e, M4b)', () => {
    const s = start();
    const b = s.rooms.find((r) => r.type === 'command_bunker')!;
    expect(roomPanelActions(makeHost(s).host, b.id).map((a) => a.id)).toEqual([
      'upgrade',
      'hull_cryo_bay',
      'add_worker',
    ]);
  });

  it('shows Collect only with a whole unit in the tray, labelled with the amount', () => {
    const s = cloneState(start());
    const h = s.rooms.find((r) => r.type === 'hydroponics')!;
    h.tray = 0.9;
    expect(by(roomPanelActions(makeHost(s).host, h.id), 'collect')).toBeUndefined();
    h.tray = 14.7;
    const { host, log } = makeHost(s);
    const c = by(roomPanelActions(host, h.id), 'collect')!;
    expect(c.enabled).toBe(true);
    expect(c.vars).toMatchObject({ amount: 14 });
    c.onClick();
    expect(log).toContain('collect');
    expect(host.state.resources.rations).toBe(300 + 14);
  });

  it('disables Collect with the storage reason when stores are full', () => {
    const s = cloneState(start());
    const h = s.rooms.find((r) => r.type === 'hydroponics')!;
    h.tray = 10;
    s.resources.rations = 1000;
    const c = by(roomPanelActions(makeHost(s).host, h.id), 'collect')!;
    expect(c).toMatchObject({ enabled: false, reasonKey: 'colony.error.storage_full' });
  });

  it('disables Upgrade with the right reason: no Alloys, no builder, tier 3, busy', () => {
    const s = cloneState(start());
    const q = s.rooms.find((r) => r.type === 'quarters')!;
    s.resources.alloys = 10;
    expect(by(roomPanelActions(makeHost(s).host, q.id), 'upgrade')).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.cannot_afford',
    });
    const s2 = cloneState(start());
    s2.colonists.forEach((c) => (c.building = true));
    expect(
      by(
        roomPanelActions(makeHost(s2).host, s2.rooms.find((r) => r.type === 'quarters')!.id),
        'upgrade',
      ),
    ).toMatchObject({ enabled: false, reasonKey: 'ui.colony.build.no_builder' });
    const s3 = cloneState(start());
    s3.rooms.find((r) => r.type === 'quarters')!.tier = 3;
    expect(
      by(
        roomPanelActions(makeHost(s3).host, s3.rooms.find((r) => r.type === 'quarters')!.id),
        'upgrade',
      ),
    ).toMatchObject({ enabled: false, reasonKey: 'colony.error.max_tier' });
  });

  it('disables Move for a staffed room and Move and Demolish while under construction', () => {
    const s = start();
    const reactor = s.rooms.find((r) => r.type === 'reactor')!;
    expect(by(roomPanelActions(makeHost(s).host, reactor.id), 'move')).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.not_empty',
    });
    const built = applyAction(
      s,
      { type: 'build', roomType: 'lab', layer: 2, x: 0, cells: 1, builderId: s.colonists[0]!.id },
      0,
    ).state;
    const lab = built.rooms.find((r) => r.type === 'lab')!;
    const a = roomPanelActions(makeHost(built).host, lab.id);
    expect(by(a, 'move')).toMatchObject({ enabled: false, reasonKey: 'colony.error.room_busy' });
    expect(by(a, 'demolish')).toMatchObject({
      enabled: false,
      reasonKey: 'colony.error.room_busy',
    });
    expect(by(a, 'upgrade')).toMatchObject({ enabled: false, reasonKey: 'colony.error.room_busy' });
  });

  it('Move enters move mode for the room', () => {
    const s = start();
    const q = s.rooms.find((r) => r.type === 'quarters')!;
    const { host, log } = makeHost(s);
    by(roomPanelActions(host, q.id), 'move')!.onClick();
    expect(host.mode).toEqual({ kind: 'move', roomId: q.id });
    expect(log).toContain('mode:move');
  });

  it('every reason key is a real string', () => {
    const s = cloneState(start());
    s.resources.alloys = 0;
    for (const r of s.rooms) {
      for (const a of roomPanelActions(makeHost(s).host, r.id)) {
        if (a.reasonKey) expect(t(a.reasonKey, a.reasonVars), a.reasonKey).not.toBe(a.reasonKey);
      }
    }
  });
});

describe('demolish confirmation', () => {
  it('needs a second tap within 3 seconds and refunds half of what was paid', () => {
    notePointer('touch'); // the words for a finger
    let now = 1000;
    const arm = new ConfirmArm(() => now);
    const s = start();
    const q = s.rooms.find((r) => r.type === 'quarters')!;
    const { host, log } = makeHost(s);
    const first = by(roomPanelActions(host, q.id, arm), 'demolish')!;
    expect(first.labelKey).toBe('ui.colony.action.demolish');
    first.onClick();
    expect(log).toEqual(['select:' + q.id]); // armed, nothing demolished yet
    expect(host.state.rooms.some((r) => r.id === q.id)).toBe(true);

    const armed = by(roomPanelActions(host, q.id, arm), 'demolish')!;
    expect(armed.labelKey).toBe('ui.colony.action.demolish_confirm');
    expect(armed.vars).toEqual({ amount: demolishRefund(q) });
    expect(demolishRefund(q)).toBe(100);

    // too late: the arm expired, the label resets and a tap arms again
    now += DEMOLISH_CONFIRM_MS + 1;
    const late = by(roomPanelActions(host, q.id, arm), 'demolish')!;
    expect(late.labelKey).toBe('ui.colony.action.demolish');
    late.onClick();
    expect(host.state.rooms.some((r) => r.id === q.id)).toBe(true);

    // second tap in time demolishes and closes the panel
    now += 500;
    by(roomPanelActions(host, q.id, arm), 'demolish')!.onClick();
    expect(host.state.rooms.some((r) => r.id === q.id)).toBe(false);
    expect(log.at(-1)).toBe('select:null');
    expect(host.state.resources.alloys).toBe(500 + 100);
  });

  it('arming one room does not arm another', () => {
    const arm = new ConfirmArm(() => 0);
    arm.arm('r1');
    expect(arm.isArmed('r1')).toBe(true);
    expect(arm.isArmed('r2')).toBe(false);
    arm.disarm();
    expect(arm.isArmed('r1')).toBe(false);
  });
});
