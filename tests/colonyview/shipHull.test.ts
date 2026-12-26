import { afterEach, describe, expect, it } from 'vitest';
import { MAX_LAYERS } from '../../src/data/colony/balance';
import { HULL_BAYS } from '../../src/game/colony/art';
import { flyTo, limits, newCamera, stepCamera } from '../../src/game/colony/feel/camera';
import { planHullFx } from '../../src/game/colony/IncidentFx';
import { hullBayAt, hullBayRect } from '../../src/game/colony/hullBays';
import {
  centerOn,
  roomRect,
  screenToWorld,
  useBounds,
  type Viewport,
} from '../../src/game/colony/layout';
import {
  boundsAt,
  bayX,
  deckY,
  hullKey,
  hullLook,
  mountX,
  roomsBounds,
  sealedDecks,
  seesWhole,
  shipBox,
  shipWounds,
  wholeView,
} from '../../src/game/colony/shipHull';
import { createColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';

const OPEN = Array.from({ length: MAX_LAYERS + 1 }, (_, i) => i).filter((n) => n >= 2);
/** A phone, a desktop, a phone on its side: the colony's part of each. */
const SCREENS: Viewport[] = [
  { x: 0, y: 140, w: 390, h: 648 },
  { x: 0, y: 52, w: 1440, h: 792 },
  { x: 0, y: 48, w: 844, h: 290 },
];

function home(): ColonyState {
  const s = createColony(3, 0);
  delete s.campaign.opening;
  s.campaign.mode = 'story';
  s.campaign.phase = 'chapter';
  return s;
}

describe('what stands on her', () => {
  it('has flat plate under both bays, apart from each other, with any number of decks', () => {
    for (const open of OPEN) {
      const [a, b] = (['shuttle', 'cryo'] as const).map((id) => ({
        x: bayX(id, open),
        w: HULL_BAYS[id].w,
      }));
      for (const m of [a!, b!])
        for (const x of [m.x + 2, m.x + m.w - 2]) expect(deckY(x, open)).toBe(deckY(m.x + m.w / 2, open)); // prettier-ignore
      expect(b!.x).toBeGreaterThan(a!.x + a!.w);
    }
  });

  it('keeps every turret near its room, on the hull and off the bays', () => {
    for (const open of OPEN)
      for (let c = 0; c < 10; c++) {
        const room = 200 + c * 176;
        const x = mountX(room, open);
        expect(Math.abs(x - room)).toBeLessThan(330);
        for (const id of ['shuttle', 'cryo'] as const) {
          const from = bayX(id, open);
          expect(x + 26 < from || x - 26 > from + HULL_BAYS[id].w).toBe(true);
        }
      }
  });

  it('puts a turret over a standing Point Defense room only', () => {
    const s = home();
    expect(planHullFx(s).some((i) => i.id.endsWith(':mount'))).toBe(false);
    const room = { ...s.rooms[1]!, id: 'pd', type: 'point_defense' as const };
    s.rooms.push(room);
    const mount = planHullFx(s).find((i) => i.id === 'pd:mount')!;
    const r = roomRect(room);
    expect(mount.y).toBeLessThan(deckY(r.x + r.w / 2, s.layersOpen));
    room.down = true;
    expect(planHullFx(s).some((i) => i.id === 'pd:mount')).toBe(false);
  });

  it('keeps the bays under the finger', () => {
    const s = home();
    for (const id of ['cryo', 'shuttle'] as const) {
      const r = hullBayRect(id, s.layersOpen);
      expect(hullBayAt(s, r.x + r.w / 2, r.y + r.h / 2, 1)).toBe(id);
    }
  });
});

describe('her looks, from the save alone', () => {
  it('is half built until the fight over Eden is done', () => {
    const s = home();
    for (const step of ['slip', 'escape', 'eden'] as const) {
      s.campaign.opening = { step, stage: 0, t: 0 } as never;
      expect(hullLook(s)).toMatchObject({ half: true, open: [] });
    }
    delete s.campaign.opening;
    expect(hullLook(s).half).toBe(false);
  });

  it('closes her wounds as decks are restored and rooms repaired', () => {
    const s = home();
    const count = (): number => hullLook(s).open.length;
    s.layersOpen = 2;
    expect(count()).toBe(8);
    s.rooms[1]!.integrity = 0;
    for (let n = 3; n <= MAX_LAYERS; n++) {
      const was = count();
      s.layersOpen = n;
      expect(count()).toBeLessThan(was);
    }
    s.layersOpen = MAX_LAYERS;
    s.rooms[1]!.integrity = 100;
    expect(hullLook(s).open).toEqual([]);
  });

  it('never opens a wound that the painter does not have', () => {
    for (const open of OPEN)
      for (const i of hullLook({ ...home(), layersOpen: open }).open)
        expect(shipWounds(sealedDecks(open))[i]).toBeDefined();
  });

  it('is painted again only for another outline', () => {
    const s = home();
    const keys = [2, 3, 4, 5, 6].map((n) => hullKey(hullLook({ ...s, layersOpen: n })));
    expect(keys[0]).toBe(keys[1]);
    expect(keys[1]).toBe(keys[2]);
    expect(new Set(keys).size).toBe(3);
  });
});

describe('how far one may look', () => {
  afterEach(() => useBounds(null));
  const setup = (open: number, vp: Viewport) => {
    const free = { x: vp.x + 8, y: vp.y + 8, w: vp.w - 16, h: vp.h - 80 };
    const whole = wholeView(open, vp, free, 1);
    const rooms = roomsBounds(open);
    return { free, whole, at: (z: number) => boundsAt(z, rooms, 1, whole, vp), rooms };
  };

  it('shows all of her inside the free part of any screen', () => {
    for (const vp of SCREENS)
      for (const open of OPEN) {
        const { whole, free } = setup(open, vp);
        const b = shipBox(open);
        const a = screenToWorld(whole, vp, free.x, free.y);
        const z = screenToWorld(whole, vp, free.x + free.w, free.y + free.h);
        expect(a.x).toBeLessThanOrEqual(b.x);
        expect(a.y).toBeLessThanOrEqual(b.y);
        expect(z.x).toBeGreaterThanOrEqual(b.x + b.w);
        expect(z.y).toBeGreaterThanOrEqual(b.y + b.h);
        expect(seesWhole(whole.zoom, whole.zoom, 1)).toBe(true);
        expect(seesWhole(1, whole.zoom, 1)).toBe(false);
      }
  });

  it('does not wander into the bow while the rooms are worked', () => {
    for (const open of OPEN) {
      const { rooms, at } = setup(open, SCREENS[0]!);
      expect(at(1)).toEqual(rooms);
      expect(at(3)).toEqual(rooms);
      expect(rooms.x + rooms.w - 1872).toBeLessThan(180);
    }
  });

  it('flies out to all of her and back without an edge in the way', () => {
    for (const vp of SCREENS) {
      const { whole, at } = setup(4, vp);
      useBounds(at);
      const near = centerOn({ scrollX: 0, scrollY: 0, zoom: 1 }, vp, 900, 700);
      const cam = newCamera({ ...near });
      const steps = [whole.zoom, 1, 2, 3];
      for (const to of [whole, near]) {
        flyTo(cam, to, vp, false);
        for (let i = 0; i < 400 && (cam.zoom || cam.goal); i++) {
          stepCamera(cam, 16, at, vp, steps, { still: false, held: false });
          const l = limits(cam.view.zoom, at(cam.view.zoom), vp);
          expect(cam.view.scrollX).toBeGreaterThanOrEqual(l.x.lo - 1);
          expect(cam.view.scrollX).toBeLessThanOrEqual(l.x.hi + 1);
        }
        expect(cam.view.zoom).toBeCloseTo(to.zoom, 5);
        expect(cam.view.scrollX).toBeCloseTo(to.scrollX, 0);
        expect(cam.view.scrollY).toBeCloseTo(to.scrollY, 0);
      }
    }
  });
});
