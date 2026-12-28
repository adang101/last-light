import { describe, expect, it } from 'vitest';
import { gearKey } from '../../src/data/gear/items';
import { groundRoomRows } from '../../src/game/ground/groundModel';
import { fxId, groundRoomFx } from '../../src/game/ground/roomFx';
import { roomSheetRows } from '../../src/game/colony/roomSheet';
import type { ColonyState } from '../../src/shared/colony';
import { t } from '../../src/i18n';
import { crew, makeCinders, put, warColony } from '../ground/helpers';

describe('the Drop Bay, Weapons Deck and Hangar in the cutaway', () => {
  it("draws one tube a tier, emptying as the day's drops are made", () => {
    const { s } = warColony();
    const bay = put(s, 'drop_bay', 2);
    let tubes = groundRoomFx(s, s.minute).filter((f) => f.kind === 'tube');
    expect(tubes.map((f) => (f.kind === 'tube' ? f.state : ''))).toEqual(['racked', 'racked']);
    s.ground.drops.push(s.minute - 60);
    tubes = groundRoomFx(s, s.minute).filter((f) => f.kind === 'tube');
    expect(tubes.map((f) => (f.kind === 'tube' ? f.state : ''))).toEqual(['empty', 'racked']);
    // a drop mission on its way: the last emptied tube arms
    s.missions.push({ drop: true, status: 'outbound', arriveAt: s.minute + 10 } as never);
    tubes = groundRoomFx(s, s.minute).filter((f) => f.kind === 'tube');
    expect(tubes.map((f) => (f.kind === 'tube' ? f.state : ''))).toEqual(['arming', 'racked']);
    expect(new Set(tubes.map(fxId)).size).toBe(2);
    expect(tubes.every((f) => f.roomId === bay.id)).toBe(true);
  });

  it('lights one column a Charge, up to the columns the tier installed', () => {
    const { s } = warColony();
    put(s, 'weapons_deck', 1);
    expect(groundRoomFx(s, s.minute).some((f) => f.kind === 'charge')).toBe(false);
    s.ground.charge = 2;
    const f = groundRoomFx(s, s.minute).find((x) => x.kind === 'charge');
    expect(f && f.kind === 'charge' ? f.level : -1).toBe(2);
    s.ground.charge = 5;
    const g = groundRoomFx(s, s.minute).find((x) => x.kind === 'charge');
    expect(g && g.kind === 'charge' ? g.level : -1).toBe(3); // tier 1 holds three columns
  });

  const crafts = (s: ColonyState) =>
    groundRoomFx(s, s.minute).flatMap((f) => (f.kind === 'craft' ? [f] : []));

  it("parks the armory's support units in the Hangar, up to its berths", () => {
    const { s } = warColony();
    put(s, 'hangar', 1);
    s.military.armory[gearKey('mule', 1)] = 1;
    s.military.armory[gearKey('recon_drone', 1)] = 2;
    // a tier 1 Hangar holds two; the third waits out of sight
    expect(crafts(s).map((f) => f.load.kind)).toEqual(['drone', 'drone']);
  });

  it('stands each craft in the Hangar the rules give it, a Kindling on her dock', () => {
    const { s } = warColony();
    s.rooms = s.rooms.filter((r) => r.type !== 'hangar');
    const one = put(s, 'hangar', 2);
    const two = put(s, 'hangar', 3);
    s.hangar.kindlings.forEach((k) => Object.assign(k, { status: 'ready', until: 0 }));
    Object.assign(s.hangar.kindlings[1]!, { status: 'repair', until: s.minute + 60 });
    s.hangar.craft = [
      { id: 'c1', kind: 'flint', post: 'watch', until: 0 },
      { id: 'c2', kind: 'flint', post: 'watch', until: s.minute + 5 },
    ];
    const at = (id: string) =>
      crafts(s)
        .filter((f) => f.roomId === id)
        .map((f) => f.load);
    expect(at(one.id)).toMatchObject([{ kind: 'kindling', n: 1, state: 'whole' }]);
    expect(at(two.id)).toMatchObject([
      { kind: 'kindling', n: 2, state: 'repair' },
      { kind: 'flint', repair: false },
      { kind: 'flint', repair: true },
    ]);
    const under = () =>
      groundRoomFx(s, s.minute).flatMap((f) => (f.kind === 'fitting' ? [f.fitting] : []));
    expect(under()).toEqual(['dock', 'dock']);
    s.hangar.kindlings.forEach((k) => (k.status = 'lost'));
    // the small craft stand on the floor and the gantry, which are the room's own
    expect(under()).toEqual([]);
    expect(new Set(groundRoomFx(s, s.minute).map(fxId)).size).toBe(
      groundRoomFx(s, s.minute).length,
    );
    // nothing is drawn over a wreck
    one.integrity = 0;
    expect(groundRoomFx(s, s.minute).some((f) => f.roomId === one.id)).toBe(false);
  });

  it('draws nothing of the war in Act I', () => {
    const { s } = warColony();
    put(s, 'drop_bay', 1);
    put(s, 'hangar', 1);
    s.military.armory[gearKey('mule', 1)] = 1;
    s.aegis.act = 1;
    s.campaign.act = 1;
    expect(groundRoomFx(s, s.minute).map((f) => f.kind)).not.toContain('tube');
  });
});

describe('the room sheets', () => {
  it("the Drop Bay sheet shows the day's drops, the Cinders ready and the course", () => {
    const { s, ids } = warColony();
    const bay = put(s, 'drop_bay', 2);
    makeCinders(s, [ids[0]!]);
    s.ground.drops.push(s.minute - 10);
    const c = s.colonists.find((x) => x.id === ids[1])!;
    c.soldier!.cinderUntil = s.minute + 120;
    const rows = roomSheetRows(s, bay.id, s.minute)!;
    expect(rows.find((r) => r.text === t('ui.ground.room.drops_today'))?.value).toBe('1 of 2');
    expect(rows.find((r) => r.text === t('ui.ground.room.cinders_ready'))?.value).toBe('1 of 1');
    expect(rows.some((r) => r.text === t('ui.ground.room.course'))).toBe(true);
    s.ground.drops.push(s.minute - 5);
    const full = roomSheetRows(s, bay.id, s.minute)!;
    expect(full.some((r) => r.text.startsWith('The next drop frees up'))).toBe(true);
  });

  it('the Weapons Deck sheet shows the Charge held and whether it is refilling', () => {
    const { s } = warColony();
    const deck = put(s, 'weapons_deck', 1);
    s.ground.charge = 1;
    const unstaffed = roomSheetRows(s, deck.id, s.minute)!;
    expect(unstaffed.find((r) => r.text === t('ui.ground.room.charge_held'))?.value).toBe('1 of 3');
    expect(unstaffed.some((r) => r.text === t('ui.ground.room.charge_unstaffed'))).toBe(true);
    crew(s, deck);
    const staffed = roomSheetRows(s, deck.id, s.minute)!;
    expect(staffed.some((r) => r.text === t('ui.ground.room.charge_next'))).toBe(true);
  });

  it('the Hangar sheet lists what is parked, and nothing of it shows in Act I', () => {
    const { s } = warColony();
    const hangar = put(s, 'hangar', 1);
    s.military.armory[gearKey('bulldog', 1)] = 1;
    const rows = roomSheetRows(s, hangar.id, s.minute)!;
    expect(rows.some((r) => r.text === t('support.unit.bulldog'))).toBe(true);
    s.aegis.act = 1;
    s.campaign.act = 1;
    expect(groundRoomRows(s, hangar, s.minute)).toEqual([]);
  });
});
