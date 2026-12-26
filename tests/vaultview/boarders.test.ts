/**
 * Boarders on the room sheet, the arming list and the boarders drawn in the cutaway (M4c screens): strength, armed
 * and unarmed crew, the cut-through warning, the list of crew to arm first, and the plan of the boarders overlay, the
 * clamped Skiff and the armed crew's sheet.
 */
import { describe, expect, it } from 'vitest';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import type { ColonyEvent, ColonyState, Room } from '../../src/shared/colony/types';
import { armedIds, boardersInRoom, launchBoarding } from '../../src/shared/vault';
import { t } from '../../src/i18n';
import {
  BOARDERS_ATTACK,
  BOARDERS_IDLE,
  SKIFF_ANCHOR,
  colonyKeys,
} from '../../src/game/colony/art';
import { armRows, boarderRows, togglePin } from '../../src/game/colony/boardersModel';
import { planFx } from '../../src/game/colony/IncidentFx';
import { roomRect } from '../../src/game/colony/layout';
import { deckY } from '../../src/game/colony/shipHull';
import { roomPanelActions } from '../../src/game/colony/roomActions';
import { roomSheetRows } from '../../src/game/colony/roomSheet';
import type { ColonyUiHost } from '../../src/game/colony/interaction';
import { colonistPixelKey } from '../../src/game/colony/pixelArt';
import { addDefense, scenario } from '../vault/scenarios';

function boarded(): { s: ColonyState; room: Room } {
  const s = scenario({ seed: 3, act: 2, tier: 2, vigils: ['v1', 'v2'], chapter: 8 });
  addDefense(s);
  // no Point Defense crew: the craft always gets through
  for (const c of s.colonists) {
    if (c.roomId === s.rooms.find((r) => r.type === 'point_defense')!.id) c.roomId = null;
  }
  markSeen(s, s.minute);
  let inc = null;
  for (let k = 0; inc === null && k < 80; k++) {
    inc = launchBoarding(s, `b${k}`, 2, s.minute, [] as ColonyEvent[]);
  }
  expect(inc).not.toBeNull();
  return { s, room: s.rooms.find((r) => r.id === inc!.roomId)! };
}

describe('the boarders section of the room sheet', () => {
  it('shows strength, armed and unarmed crew and when they cut through', () => {
    const { s, room } = boarded();
    const rows = boarderRows(s, room, s.minute);
    expect(rows[0]).toEqual({ kind: 'head', text: t('ui.boarders.head') });
    expect(rows.find((r) => r.text === t('ui.boarders.strength'))!.value).toBe(
      t('ui.colony.incident.strength', { cur: 18, max: 18 }),
    );
    expect(rows.find((r) => r.text === t('ui.boarders.armed'))).toBeDefined();
    expect(rows.find((r) => r.text === t('ui.boarders.unarmed'))).toBeDefined();
    expect(rows.some((r) => r.kind === 'warn' && /Cut through/.test(r.text))).toBe(true);
    // the same rows reach the room's sheet, under the incident
    const sheet = roomSheetRows(s, room.id, s.minute)!;
    expect(sheet.some((r) => r.text === t('ui.boarders.head'))).toBe(true);
  });

  it('counts the crew in the room and splits them by who the Armory arms', () => {
    const { s, room } = boarded();
    const crew = s.colonists.slice(0, 3);
    for (const c of crew) c.roomId = room.id;
    const party = boardersInRoom(s, room.id)[0]!;
    expect(party.armed.length + party.unarmed.length).toBeGreaterThanOrEqual(3);
    const rows = boarderRows(s, room, s.minute);
    const armed = rows.find((r) => r.text === t('ui.boarders.armed'))!;
    expect(armed.value).toBe(String(party.armed.length));
    expect(rows.find((r) => r.text === t('ui.boarders.unarmed'))!.value).toBe(
      String(party.unarmed.length),
    );
  });

  it('is empty in a room with no boarders', () => {
    const { s, room } = boarded();
    const other = s.rooms.find((r) => r.id !== room.id)!;
    expect(boarderRows(s, other, s.minute)).toEqual([]);
  });

  it('says so at the Bridge', () => {
    const { s } = boarded();
    const bridge = s.rooms.find((r) => r.type === 'command_bunker')!;
    s.vault.incidents.find((i) => i.kind === 'boarding')!.roomId = bridge.id;
    expect(
      boarderRows(s, bridge, s.minute).some((r) => r.text === t('ui.boarders.at_bridge')),
    ).toBe(true);
  });
});

describe('arming crew', () => {
  it('lists crew aboard, soldiers first, then the pinned ones, then the best Combat', () => {
    const { s } = boarded();
    const a = s.colonists[5]!;
    const b = s.colonists[2]!;
    s.vault.armed = [a.id, b.id];
    const rows = armRows(s, s.minute);
    expect(rows).toHaveLength(s.colonists.length);
    const pinned = rows.filter((r) => r.pinned > 0).map((r) => r.id);
    expect(pinned).toEqual([a.id, b.id]);
    expect(rows[0]!.id).toBe(a.id);
    expect(rows.find((r) => r.id === a.id)!.armed).toBe(true);
  });

  it('toggles a pin and sends it through the rules', () => {
    const { s } = boarded();
    const id = s.colonists[7]!.id;
    const list = togglePin(s, id);
    expect(list).toEqual([id]);
    const r = applyAction(s, { type: 'armCrew', colonistIds: list }, s.minute);
    expect(r.ok).toBe(true);
    expect(armedIds(r.state).has(id)).toBe(true);
    expect(togglePin(r.state, id)).toEqual([]);
  });

  it('offers Arm crew on a boarded room, who is armed on the Armory, and the Ship status on the Bridge', () => {
    const { s, room } = boarded();
    const host = {
      state: s,
      dispatch: () => null,
      setMode: () => undefined,
      select: () => undefined,
      openShip: () => undefined,
      openArmList: () => undefined,
      openMemorial: () => undefined,
    } as unknown as ColonyUiHost;
    const ids = (r: Room) => roomPanelActions(host, r.id).map((a) => a.id);
    expect(ids(room)).toContain('arm_crew');
    expect(ids(s.rooms.find((r) => r.type === 'armory')!)).toContain('arm_list');
    expect(ids(s.rooms.find((r) => r.type === 'command_bunker')!)).toContain('ship_status');
  });
});

describe('boarders in the cutaway', () => {
  it('draws the boarders on the middle cell, idle until somebody fights them, flipped toward the Bridge', () => {
    const { s, room } = boarded();
    for (const c of s.colonists) if (c.roomId === room.id) c.roomId = null;
    s.vault.responders = [];
    const item = planFx(s).find((i) => i.id === `${room.id}:boarders`)!;
    expect(item.keys).toEqual(BOARDERS_IDLE.map((f) => colonyKeys.boarders(f)));
    expect(item.layer).toBe('under');
    const bridge = s.rooms.find((r) => r.type === 'command_bunker')!;
    const rc = roomRect(room).x + roomRect(room).w / 2;
    const bc = roomRect(bridge).x + roomRect(bridge).w / 2;
    expect(item.flip).toBe(bc < rc);
    s.colonists[0]!.roomId = room.id;
    expect(planFx(s).find((i) => i.id === `${room.id}:boarders`)!.keys).toEqual(
      BOARDERS_ATTACK.map((f) => colonyKeys.boarders(f)),
    );
  });

  it('clamps a Skiff to the hull above a hull-ring room, anchored on the outer hull', () => {
    const { s, room } = boarded();
    expect(room.layer).toBe(0);
    const skiff = planFx(s).find((i) => i.id === `${room.id}:skiff`)!;
    expect(skiff.layer).toBe('sky');
    const r = roomRect(room);
    expect(skiff.x + SKIFF_ANCHOR.x).toBe(r.x + r.w / 2);
    expect(skiff.y + SKIFF_ANCHOR.y).toBe(deckY(r.x + r.w / 2, s.layersOpen));
  });

  it('draws nothing for a ship with no boarders', () => {
    const s = scenario({ seed: 3, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
    expect(planFx(s).filter((i) => /boarders|skiff/.test(i.id))).toEqual([]);
  });

  it('armed crew use the armed sheet key', () => {
    expect(colonistPixelKey('c1', 'hardhat', true)).toContain('.armed.');
    expect(colonistPixelKey('c1', 'hardhat')).not.toContain('.armed.');
  });
});
