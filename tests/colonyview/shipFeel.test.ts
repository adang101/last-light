/** M4k, "The ship under the hand": the camera, what a press means, the wheel, the keys, the drop and the crew. */
import { describe, expect, it } from 'vitest';
import {
  GIVE_PX,
  NO_COVER,
  ZOOM_IDLE_MS,
  atRest,
  clampScroll,
  dragView,
  drive,
  fling,
  flickVelocity,
  flyTo,
  halt,
  newCamera,
  openingZoom,
  rectShows,
  settleStep,
  stepCamera,
  zoomTo,
  type Camera,
} from '../../src/game/colony/feel/camera';
import { WheelReader, dragKind, isDrag } from '../../src/game/colony/feel/pointer';
import { nextUrgent, shortcutFor, type KeyContext } from '../../src/game/colony/feel/shortcuts';
import { dropPlan, weakestWorker } from '../../src/game/colony/feel/assign';
import { offerText } from '../../src/game/colony/feel/offer';
import {
  CHEER_MS,
  SWING_MAX,
  TURN_MS,
  cheerLift,
  fallDone,
  hanging,
  startFall,
  stepFall,
  stepSwing,
  turnWidth,
  WORK_SPELL_MS,
  pickMotion,
  secondSpell,
  turnBeat,
  type Doing,
} from '../../src/game/colony/feel/crewMotion';
import { getRoomDef, slotsOf } from '../../src/data/colony/rooms';
import { applyAction, isCrew, moraleFactor, workerContribution } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { runningColony } from '../colony/helpers';

const world = { w: 1928, h: 1800 };
const vp = { x: 0, y: 50, w: 1000, h: 700 };
const steps = [1, 2, 3];
const at = (scrollX: number, scrollY = 100, zoom = 1) => ({ scrollX, scrollY, zoom });

/** Run the camera for `ms` in frames of `frame`. */
function run(cam: Camera, ms: number, frame = 16, still = false, held = false): void {
  for (let t = 0; t < ms; t += frame) {
    stepCamera(cam, frame, world, vp, steps, { still, held, cover: NO_COVER });
  }
}

const worldUnder = (cam: Camera, sx: number, sy: number) => ({
  x: (sx - vp.x) / cam.view.zoom + cam.view.scrollX,
  y: (sy - vp.y) / cam.view.zoom + cam.view.scrollY,
});

describe('the camera follows, glides and gives', () => {
  it('keeps the point under the finger exactly', () => {
    const v = dragView(at(400, 100, 2), -60, 30, world, vp, false);
    expect(v.scrollX).toBeCloseTo(430);
    expect(v.scrollY).toBeCloseTo(85);
  });

  it('gives less and less past an edge, and never more than the limit', () => {
    const little = dragView(at(0), 40, 0, world, vp, false).scrollX;
    const far = dragView(at(0), 4000, 0, world, vp, false).scrollX;
    expect(little).toBeLessThan(0);
    expect(little).toBeGreaterThan(-40);
    expect(far).toBeLessThan(little);
    expect(far).toBeGreaterThanOrEqual(-GIVE_PX);
    expect(dragView(at(0), 4000, 0, world, vp, true).scrollX).toBe(0);
  });

  it('springs back to the edge when let go', () => {
    const cam = newCamera(dragView(at(0), 500, 0, world, vp, false));
    run(cam, 1500);
    expect(cam.view.scrollX).toBe(0);
    expect(atRest(cam)).toBe(true);
  });

  it('glides after a flick, slows and stops, the same in any frame rate', () => {
    const glide = (frame: number) => {
      const cam = newCamera(at(100));
      fling(cam, -900, 0, false);
      stepCamera(cam, frame, world, vp, steps, { still: false, held: false });
      const first = cam.view.scrollX;
      run(cam, 3000, frame);
      return { first, end: cam.view.scrollX, rest: atRest(cam) };
    };
    const fast = glide(8);
    expect(fast.first).toBeGreaterThan(100);
    expect(fast.end).toBeGreaterThan(fast.first + 100);
    expect(fast.rest).toBe(true);
    // it runs down by itself, well short of the far edge
    expect(fast.end).toBeLessThan(500);
    expect(Math.abs(glide(50).end - fast.end)).toBeLessThan(8);
  });

  it('does not glide under reduced motion', () => {
    const cam = newCamera(at(100));
    fling(cam, -900, 0, true);
    run(cam, 200, 16, true);
    expect(cam.view.scrollX).toBe(100);
  });

  it('stops when a hand takes hold', () => {
    const cam = newCamera(at(100));
    fling(cam, -900, 0, false);
    halt(cam);
    run(cam, 200);
    expect(cam.view.scrollX).toBe(100);
  });

  it('reads the flick from the events own times, sparse or not', () => {
    const path = (gap: number) => [0, 1, 2, 3].map((i) => ({ t: i * gap, x: i * 20, y: 0 }));
    expect(flickVelocity(path(16), 52).vx).toBeCloseTo(1250);
    // a slow device: events a frame apart still tell it
    expect(flickVelocity(path(130), 478).vx).toBeGreaterThan(100);
    // the hand stopped before letting go
    expect(flickVelocity(path(16), 200).vx).toBe(0);
  });

  it('runs up and glides for the keys', () => {
    const cam = newCamera(at(100));
    drive(cam, 1, 0, 16, false);
    const early = cam.vx;
    for (let i = 0; i < 40; i++) drive(cam, 1, 0, 16, false);
    expect(cam.vx).toBeGreaterThan(early * 3);
    run(cam, 100);
    expect(cam.view.scrollX).toBeGreaterThan(140);
  });
});

describe('zoom', () => {
  it('moves through the values between, keeps the point, and settles on a step', () => {
    const cam = newCamera(at(300, 200));
    const point = worldUnder(cam, 620, 380);
    zoomTo(cam, 1.3, 620, 380, steps);
    const seen: number[] = [];
    for (let t = 0; t < 1200; t += 16) {
      stepCamera(cam, 16, world, vp, steps, { still: false, held: false });
      seen.push(cam.view.zoom);
      expect(worldUnder(cam, 620, 380).x).toBeCloseTo(point.x, 6);
      expect(worldUnder(cam, 620, 380).y).toBeCloseTo(point.y, 6);
    }
    expect(seen.filter((z) => z > 1 && z < 1.3).length).toBeGreaterThan(2);
    expect(cam.view.zoom).toBe(2);
    expect(atRest(cam)).toBe(true);
  });

  it('never ignores a small turn of the wheel, and does not jump back past where it started', () => {
    expect(settleStep(1.16, 1, steps)).toBe(2);
    expect(settleStep(1.85, 2, steps)).toBe(1);
    expect(settleStep(1.02, 1, steps)).toBe(1);
    // a key or a button asks for a step outright: it stays there, coming down too
    expect(settleStep(2, 3, steps)).toBe(2);
    expect(settleStep(3, 2, steps)).toBe(3);
    expect(settleStep(9, 2, steps)).toBe(3);
  });

  it('waits to settle while two fingers hold it', () => {
    const cam = newCamera(at(300));
    zoomTo(cam, 1.4, 500, 400, steps, true);
    run(cam, ZOOM_IDLE_MS * 4);
    expect(cam.view.zoom).toBeCloseTo(1.4);
  });

  it('flies to a view and lands exactly there', () => {
    const cam = newCamera(at(300, 200));
    const to = at(500, 300, 2);
    flyTo(cam, to, vp, false);
    run(cam, 1500);
    expect(cam.view.zoom).toBe(2);
    expect(cam.view.scrollX).toBeCloseTo(500, 0);
    expect(cam.view.scrollY).toBeCloseTo(300, 0);
  });

  it('opens with the decks across the screen where that stays readable', () => {
    // a 2x screen wide enough: the step at which the whole deck fits
    expect(openingZoom(1872, 1920, [0.5, 1, 1.5], 1)).toBe(1);
    // none fits: the smallest readable step, never the half size whose words cannot be read
    expect(openingZoom(1872, 1440, [0.5, 1, 1.5], 1)).toBe(1);
    expect(openingZoom(1872, 1440, [1, 2, 3], 2)).toBe(1);
    // a little colony fits closer
    expect(openingZoom(600, 1440, [1, 2, 3], 2)).toBe(2);
  });
});

describe('a panel lies over the ship', () => {
  it('lets the view go further by what is covered, and moves nothing by itself', () => {
    const view = at(world.w - vp.w);
    const cover = { right: 340, bottom: 0 };
    expect(clampScroll(view, world, vp, cover).scrollX).toBe(view.scrollX);
    expect(clampScroll(at(9999), world, vp, cover).scrollX).toBe(world.w - vp.w + 340);
    const r = { x: view.scrollX + 800, y: 200, w: 100, h: 100 };
    expect(rectShows(view, vp, r)).toBe(true);
    expect(rectShows(view, vp, r, cover)).toBe(false);
  });
});

describe('what a press means', () => {
  it('a drag on a person carries, on anything else pans, on a tray sweeps', () => {
    expect(dragKind('person', 'left', true)).toBe('carry');
    expect(dragKind('room', 'left', true)).toBe('pan');
    expect(dragKind('empty', 'left', true)).toBe('pan');
    expect(dragKind('tray', 'left', true)).toBe('sweep');
    expect(dragKind('person', 'right', true)).toBe('pan');
    expect(dragKind('person', 'middle', true)).toBe('pan');
    expect(dragKind('person', 'left', false)).toBe('pan');
    expect(dragKind('person', 'left', true, false)).toBe('pan');
  });

  it('is a drag on the first real movement', () => {
    expect(isDrag(4, 0, false)).toBe(true);
    expect(isDrag(2, 0, false)).toBe(false);
    expect(isDrag(4, 0, true)).toBe(false);
    expect(isDrag(9, 0, true)).toBe(true);
  });
});

describe('the wheel and the trackpad', () => {
  const e = (dx: number, dy: number, t: number, over: { ctrl?: boolean; mode?: number } = {}) => ({
    dx,
    dy,
    t,
    mode: over.mode ?? 0,
    ctrl: over.ctrl ?? false,
    shift: false,
  });

  it('a wheel notch zooms, in pixels or in lines', () => {
    const r = new WheelReader();
    expect(r.read(e(0, -100, 0))).toMatchObject({ kind: 'zoom' });
    const up = new WheelReader().read(e(0, -3, 0, { mode: 1 }));
    expect(up.kind === 'zoom' && up.factor > 1).toBe(true);
  });

  it('a two-finger scroll pans, and stays a pan when it speeds up', () => {
    const r = new WheelReader();
    expect(r.read(e(0, 6, 0))).toEqual({ kind: 'pan', dx: 0, dy: 6 });
    expect(r.read(e(0, 90, 16))).toEqual({ kind: 'pan', dx: 0, dy: 90 });
    expect(r.read(e(0, 100, 2000)).kind).toBe('zoom');
  });

  it('a pinch zooms, gently', () => {
    const z = new WheelReader().read(e(0, -500, 0, { ctrl: true }));
    expect(z.kind === 'zoom' && z.factor > 1 && z.factor < 1.4).toBe(true);
  });
});

describe('the keys', () => {
  const free: KeyContext = { dialog: false, typing: false, menu: false };
  const all = [
    'q',
    'e',
    '-',
    '+',
    'f',
    'Home',
    'b',
    'c',
    '1',
    '2',
    '3',
    '4',
    '5',
    ' ',
    '?',
  ] as const;

  it('each does its own thing', () => {
    expect(all.map((key) => shortcutFor({ key }, free)?.kind)).toEqual([
      'zoom',
      'zoom',
      'zoom',
      'zoom',
      'frame',
      'frame',
      'build',
      'collect',
      'tab',
      'tab',
      'tab',
      'tab',
      'tab',
      'urgent',
      'help',
    ]);
    expect(shortcutFor({ key: 'Q' }, free)).toEqual({ kind: 'zoom', dir: -1 });
    expect(shortcutFor({ key: '=' }, free)).toEqual({ kind: 'zoom', dir: 1 });
  });

  it('never fire in a dialog, a text field or with a modifier', () => {
    for (const key of all) {
      expect(shortcutFor({ key }, { ...free, dialog: true })).toBeNull();
      expect(shortcutFor({ key }, { ...free, typing: true })).toBeNull();
      expect(shortcutFor({ key, ctrl: true }, free)).toBeNull();
      expect(shortcutFor({ key, meta: true }, free)).toBeNull();
    }
    // the build menu keeps only the key that closes it
    expect(all.filter((key) => shortcutFor({ key }, { ...free, menu: true }))).toEqual(['b']);
  });

  it('Space goes to an incident, then a full tray, then an idle person, and round again', () => {
    const state = (rooms: string[]) =>
      ({ vault: { incidents: rooms.map((roomId) => ({ roomId })) } }) as unknown as ColonyState;
    expect(nextUrgent(state(['r2']), ['r3'], ['c1'], null)).toEqual({
      kind: 'incident',
      roomId: 'r2',
    });
    const first = nextUrgent(state([]), ['r3', 'r4'], ['c1'], null);
    expect(first).toEqual({ kind: 'tray', roomId: 'r3' });
    const second = nextUrgent(state([]), ['r3', 'r4'], ['c1'], first);
    expect(second).toEqual({ kind: 'tray', roomId: 'r4' });
    expect(nextUrgent(state([]), ['r3', 'r4'], ['c1'], second)).toEqual(first);
    expect(nextUrgent(state([]), [], ['c1'], second)).toEqual({ kind: 'idle', colonistId: 'c1' });
    expect(nextUrgent(state([]), [], [], null)).toBeNull();
  });
});

describe('dropping a person on a room', () => {
  const colony = runningColony(3);
  const room = colony.rooms.find(
    (r) =>
      r.type === 'hydroponics' && colony.colonists.some((c) => c.roomId === r.id && !c.building),
  )!;
  const def = getRoomDef(room.type);
  const posts = slotsOf(def, room.cells);
  const idle = colony.colonists.filter((c) => c.roomId === null && isCrew(colony, c));

  /** The room filled to its last post. */
  const full = (): ColonyState => {
    let s = colony;
    for (const c of idle.slice(0, posts)) {
      const res = applyAction(s, { type: 'assign', colonistId: c.id, roomId: room.id }, s.minute);
      if (res.ok) s = res.state;
    }
    // workers who differ, so there is a weakest to find: the last one is the worst hand
    s = structuredClone(s);
    const staff = s.colonists.filter((c) => c.roomId === room.id);
    staff.forEach((c, i) => {
      c.skills = { ...c.skills, [def.skill!]: 9 - i * 2 };
      c.traits = [];
      c.morale = 70;
    });
    return s;
  };

  it('says what they would add', () => {
    const s = structuredClone(colony);
    for (const c of s.colonists) if (c.roomId === room.id) c.roomId = null;
    const plan = dropPlan(s, idle[0]!.id, room)!;
    expect(plan.actions).toHaveLength(1);
    expect(plan.gain).toBeGreaterThan(0);
  });

  it('swaps a full room’s weakest worker out, with assigns alone', () => {
    const s = full();
    const staff = (x: ColonyState) => x.colonists.filter((c) => c.roomId === room.id);
    expect(staff(s)).toHaveLength(posts);
    const newcomer = s.colonists.find((c) => c.roomId === null && isCrew(s, c))!;
    const weak = weakestWorker(s, room)!;
    const adds = (c: (typeof s.colonists)[number]) =>
      workerContribution(c, def) * moraleFactor(c.morale);
    for (const c of staff(s)) expect(adds(weak)).toBeLessThanOrEqual(adds(c));
    expect(Math.max(...staff(s).map(adds))).toBeGreaterThan(adds(weak));
    const plan = dropPlan(s, newcomer.id, room)!;
    expect(plan.swapId).toBe(weak.id);
    expect(plan.actions.every((a) => a.type === 'assign')).toBe(true);
    let after = s;
    for (const a of plan.actions) {
      const res = applyAction(after, a, after.minute);
      expect(res.ok).toBe(true);
      if (res.ok) after = res.state;
    }
    const ids = staff(after).map((c) => c.id);
    expect(ids).toContain(newcomer.id);
    expect(ids).not.toContain(weak.id);
    expect(ids).toHaveLength(posts);
  });

  it('a swap from another post trades places', () => {
    const s = full();
    const other = s.colonists.find(
      (c) => c.roomId !== null && c.roomId !== room.id && !c.building && isCrew(s, c),
    )!;
    const plan = dropPlan(s, other.id, room)!;
    expect(plan.actions.at(-1)).toEqual({
      type: 'assign',
      colonistId: plan.swapId,
      roomId: other.roomId,
    });
  });

  it('spares a pinned worker while another can make way', () => {
    const s = full();
    const weak = weakestWorker(s, room)!;
    weak.locked = true;
    const next = weakestWorker(s, room)!;
    expect(next.id === weak.id).toBe(posts === 1);
    weak.locked = false;
  });
});

describe('the words over a lit room', () => {
  const offer = (over: { gain: number | null; swapId: string | null; resource: string | null }) =>
    offerText({
      roomId: 'r',
      rect: { x: 0, y: 0, w: 1, h: 1 },
      respond: false,
      plan: { roomId: 'r', actions: [{ type: 'dig' }], ...over },
    });

  it('promises another pair of hands only where there is one', () => {
    expect(offer({ gain: null, resource: null, swapId: null })).toBe('+1 crew');
    expect(offer({ gain: null, resource: null, swapId: 'c1' })).toBe('Swap places');
    expect(offer({ gain: 12, resource: 'rations', swapId: null })).toBe('+12 Rations/h');
    expect(offer({ gain: -4, resource: 'alloys', swapId: 'c1' })).toBe('Swap: -4 Alloys/h');
  });
});

describe('people have weight', () => {
  it('swings from the hand and comes to hang straight', () => {
    let s = hanging();
    for (let i = 0; i < 5; i++) s = stepSwing(s, 40, 16);
    expect(Math.abs(s.angle)).toBeGreaterThan(0.1);
    expect(Math.abs(s.angle)).toBeLessThanOrEqual(SWING_MAX);
    for (let i = 0; i < 200; i++) s = stepSwing(s, 0, 16);
    expect(Math.abs(s.angle)).toBeLessThan(0.01);
  });

  it('falls, lands and is done', () => {
    let f = startFall(0);
    for (let i = 0; i < 100 && !fallDone(f); i++) f = stepFall(f, 120, 16);
    expect(f.y).toBe(120);
    expect(fallDone(f)).toBe(true);
  });

  it('turns through a sliver, hops and comes down', () => {
    expect(turnWidth(TURN_MS / 2)).toBeLessThan(0.3);
    expect(turnWidth(TURN_MS)).toBe(1);
    expect(cheerLift(CHEER_MS / 4)).toBeGreaterThan(5);
    expect(cheerLift(CHEER_MS)).toBe(0);
  });

  const still: Doing = {
    carried: false,
    fall: null,
    climb: null,
    trip: null,
    bearing: false,
    stagger: -1,
    cheer: -1,
    hurt: false,
    incident: null,
    turn: -1,
    strolling: false,
    working: false,
    second: null,
  };
  const shows = (over: Partial<Doing>) => pickMotion({ ...still, ...over })?.motion ?? null;

  it('shows the motion for what they are doing', () => {
    expect(shows({})).toBeNull();
    expect(shows({ carried: true, incident: 'fire' })).toBe('dangle');
    expect(shows({ fall: -1 })).toBe('fall');
    expect(pickMotion({ ...still, fall: 120 })).toEqual({ motion: 'land', at: 120 });
    expect(shows({ trip: 'walk', incident: 'fire' })).toBe('run');
    expect(shows({ trip: 'walk', bearing: true })).toBe('carry');
    expect(shows({ trip: 'ride' })).toBe('ride');
    expect(shows({ climb: 10, trip: 'ride' })).toBe('climb');
    expect(shows({ stagger: 0, incident: 'breach' })).toBe('stagger');
    expect(shows({ cheer: 0, working: true })).toBe('cheer');
    expect(shows({ turn: 0, strolling: true })).toBe('turn');
    expect(shows({ hurt: true })).toBe('hurt');
    expect(shows({ incident: 'fire' })).toBe('douse');
    expect(shows({ incident: 'breach' })).toBe('patch');
    expect(shows({ incident: 'boarding' })).toBe('drill');
    expect(shows({ working: true, second: 'tend' })).toBe('tend');
    expect([0, 60, 120, 180].map(turnBeat)).toEqual([0, 55, 55, 0]);
  });

  it('keeps neighbours out of step, and changes each over in time', () => {
    for (const t of [0, 3000, 7000, 20_000]) expect(secondSpell(0, t)).not.toBe(secondSpell(1, t));
    expect(secondSpell(0, WORK_SPELL_MS)).not.toBe(secondSpell(0, 0));
  });
});
