import { afterEach, describe, expect, it } from 'vitest';
import { SHIP_COLUMNS, SHIP_DECKS, forwardSectionOf } from '../../src/data/colony/shipGrid';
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
  HULL_X,
  deckY,
  hullSheets,
  hullLook,
  mountX,
  roomsBounds,
  seesWhole,
  shipBox,
  wholeView,
  wingHangarAt,
} from '../../src/game/colony/shipHull';
import { BLOCK, WOUNDS } from '../../src/game/pixel/ember/shipPlan';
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
  it('has flat plate under both bays, apart from each other', () => {
    const [a, b] = (['shuttle', 'cryo'] as const).map((id) => ({
      x: bayX(id),
      w: HULL_BAYS[id].w,
    }));
    for (const m of [a!, b!])
      for (const x of [m.x + 2, m.x + m.w - 2]) expect(deckY(x)).toBe(deckY(m.x + m.w / 2));
    expect(b!.x).toBeGreaterThan(a!.x + a!.w);
  });

  it('keeps every turret near its room, on flat plate and off the bays', () => {
    for (let c = 0; c < 10; c++) {
      const room = 200 + c * 176;
      const x = mountX(room);
      expect(Math.abs(x - room)).toBeLessThan(330);
      expect(deckY(x - 20)).toBe(deckY(x + 20));
      for (const id of ['shuttle', 'cryo'] as const) {
        const from = bayX(id);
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
    expect(mount.y).toBeLessThan(deckY(r.x + r.w / 2));
    room.down = true;
    expect(planHullFx(s).some((i) => i.id === 'pd:mount')).toBe(false);
  });

  it('keeps the bays under the finger', () => {
    const s = home();
    for (const id of ['cryo', 'shuttle'] as const) {
      const r = hullBayRect(id);
      expect(hullBayAt(s, r.x + r.w / 2, r.y + r.h / 2, 1)).toBe(id);
    }
  });
});

describe('her looks, from the save alone', () => {
  it('is half built until the fight over Eden is done', () => {
    const s = home();
    for (const step of ['slip', 'escape', 'eden'] as const) {
      s.campaign.opening = { step, stage: 0, t: 0 } as never;
      expect(hullLook(s)).toMatchObject({ half: true, gun: 'new', covers: ['hangars'], open: [] });
    }
    delete s.campaign.opening;
    expect(hullLook(s).half).toBe(false);
  });

  it('has the wing in four hangars of eight cells each, two above the gun and two below', () => {
    const found = new Map<number, number>();
    for (let deck = 0; deck < SHIP_DECKS; deck++)
      for (let x = 0; x < SHIP_COLUMNS; x++) {
        const n = wingHangarAt(deck, x);
        if (n === null) continue;
        expect(forwardSectionOf(deck, x)).toBe(
          ['upper_mid', 'upper_bow', 'lower_mid', 'lower_bow'][n - 1],
        );
        found.set(n, (found.get(n) ?? 0) + 1);
      }
    expect([...found].sort()).toEqual([1, 2, 3, 4].map((n) => [n, 8]));
  });

  it('closes her wounds as decks are restored and rooms repaired', () => {
    const s = home();
    const count = (): number => hullLook(s).open.length;
    s.layersOpen = 2;
    expect(count()).toBe(16);
    s.sectionsOpen = 4;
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
        expect(WOUNDS[i]).toBeDefined();
  });

  it('is painted again only when the yard’s ship is made whole, never for a deck', () => {
    const s = home();
    const keys = [2, 3, 4, 5, 6].map((n) => hullSheets(hullLook({ ...s, layersOpen: n })).join());
    expect(new Set(keys).size).toBe(1);
    s.campaign.opening = { step: 'slip', stage: 0, t: 0 } as never;
    expect(hullSheets(hullLook(s))[0]).not.toBe(hullSheets(hullLook(home()))[0]);
  });

  it('mends the gun a step with every section, and clears its wrecks and closes its wounds', () => {
    const looks = [0, 1, 2, 3, 4].map((n) => hullLook({ ...home(), sectionsOpen: n }));
    expect(looks.map((l) => l.gun)).toEqual([0, 1, 2, 3, 4]);
    expect(looks.map((l) => l.covers.length)).toEqual([4, 3, 2, 1, 0]);
    looks.slice(1).forEach((l, i) => expect(l.open.length).toBeLessThan(looks[i]!.open.length));
    for (const l of looks) expect(hullSheets(l)[0]).toBe('hull.whole');
  });
});

describe('how far one may look', () => {
  afterEach(() => useBounds(null));
  const setup = (vp: Viewport) => {
    const free = { x: vp.x + 8, y: vp.y + 8, w: vp.w - 16, h: vp.h - 80 };
    const whole = wholeView(vp, free, 1);
    const rooms = roomsBounds();
    return { free, whole, at: (z: number) => boundsAt(z, rooms, 1, whole, vp), rooms };
  };

  it('shows all of her inside the free part of any screen', () => {
    for (const vp of SCREENS) {
      const { whole, free } = setup(vp);
      const b = shipBox();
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
    const { rooms, at } = setup(SCREENS[0]!);
    expect(at(1)).toEqual(rooms);
    expect(at(3)).toEqual(rooms);
    expect(rooms.x + rooms.w - HULL_X - BLOCK.w).toBeLessThan(180);
  });

  it('flies out to all of her and back without an edge in the way', () => {
    for (const vp of SCREENS) {
      const { whole, at } = setup(vp);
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
