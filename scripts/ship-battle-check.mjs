// Plays ship battles by hand in a real browser (M4k part 2): real mouse, key and touch events on the battle screen.
// Run against a dev server: `npx vite --port 6602 --strictPort` and `node scripts/ship-battle-check.mjs
// http://localhost:6602/`. An optional second argument is a folder for screenshots. Needs Playwright
// (`PLAYWRIGHT=/path/to/playwright` when it is not installed here). Three parts run side by side. To end a battle in
// seconds the script runs many of the game's ticks a frame, through the same calls its clock makes. Frame
// times in a browser without a GPU are far slower than on a device: compare them, do not read them as the frame rate.
/* global window, requestAnimationFrame -- the functions handed to the page run in the browser */
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const base = process.argv[2] ?? 'http://localhost:6602/';
const shots = process.argv[3];

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
let failed = 0;
const errors = [];
const check = (ok, what, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail && !ok ? `  (${detail})` : ''}`);
};

async function open(query, viewport, touch) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const url = new URL(base);
  url.search = `?backend=local&${query}`;
  await page.goto(url.href);
  const ready = () =>
    page.waitForFunction(() => window.__battle?.session && window.__battle.built, null, {
      timeout: 120000,
    });
  await ready();
  await page.waitForTimeout(400);
  return { context, page, ready };
}

const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
};

/** What the page knows: the battle's tick, log and the rest, as plain data. */
const read = (page) =>
  page.evaluate(() => {
    const s = window.__battle;
    const { state, log, paused, speed, auto } = s.session;
    return {
      tick: state.tick,
      result: state.result,
      log: log.map(([, o]) => o),
      paused,
      speed,
      auto,
      toast: s.hud.toastWords,
      state: JSON.stringify({ ...state, events: [] }),
      drawn: s.anim,
    };
  });
const last = (r) => r.log[r.log.length - 1] ?? {};

/** The camera has come to rest (a busy machine draws few frames a second). */
const settled = async (page) => {
  await page.waitForTimeout(120);
  await page.waitForFunction(
    () => {
      const c = window.__battle.cam;
      return !c.goal && !c.zoom && c.vx === 0 && c.vy === 0;
    },
    null,
    { timeout: 30000, polling: 100 },
  );
  await page.waitForTimeout(120);
};

/** Screen points of the things to press. */
const where = {
  control: (page, target) =>
    page.evaluate((target) => {
      const r = window.__battle.hud.spot(target);
      return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null;
    }, target),
  /** A tap on one of a Power column's pips (0: its picture). */
  pip: (page, i, pip) =>
    page.evaluate(
      ([i, pip]) => {
        const c = window.__battle.hud.columns[i];
        return pip === 0
          ? { x: c.box.x + c.box.w * 0.25, y: c.box.y + c.box.h / 2 }
          : { x: c.box.x + c.box.w * 0.68, y: c.pipBase - (pip - 0.5) * c.pipH };
      },
      [i, pip],
    ),
  enemy: (page, i) =>
    page.evaluate((i) => {
      const b = window.__battle.enemy.roomBox(i);
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    }, i),
  /** Bare floor of a room, brought into view first. */
  room: async (page, id) => {
    await page.evaluate((id) => window.__battle.lookAt(id), id);
    await settled(page);
    return page.evaluate((id) => {
      const s = window.__battle;
      const r = s.ember.roomRect(id);
      for (const share of [0.12, 0.88, 0.3, 0.7, 0.5]) {
        const x = r.x + r.w * share;
        if (!s.ember.personAt(x, r.y + 96)) return s.project(x, r.y + 96);
      }
      return s.project(r.x + 10, r.y + 20);
    }, id);
  },
  /** Somebody on their feet, and a room they are not in. */
  mover: async (page, skip = 0) => {
    const pick = await page.evaluate((skip) => {
      const v = window.__battle.view.ember;
      const people = v.crew.filter((p) => !p.down && !p.walking);
      const p = people[skip % people.length];
      const room = v.rooms.find((r) => r.id !== p.roomId && r.crewIds.length < r.holds - 1);
      return { id: p.id, from: p.roomId, to: room.id };
    }, skip);
    await page.evaluate((id) => window.__battle.lookAt(id), pick.from);
    await settled(page);
    const at = await page.evaluate((id) => {
      const s = window.__battle;
      const f = s.ember.feet(id);
      return s.project(f.x, f.y - 34);
    }, pick.id);
    return { ...pick, at };
  },
};

/** Let the clock run (fast) until the battle says so, then pause it. */
async function until(page, predicate, speed = 8) {
  await page.evaluate((speed) => {
    const s = window.__battle.session;
    s.speed = speed;
    s.paused = false;
  }, speed);
  await page.waitForFunction(predicate, null, { timeout: 90000, polling: 50 });
  await page.evaluate(() => {
    const s = window.__battle.session;
    s.paused = true;
    s.speed = 1;
  });
  await page.waitForTimeout(150);
}

/** Fight out the rest, many ticks a frame, through the same calls the game's own clock makes. */
const fastForward = (page) =>
  page.evaluate(async () => {
    const s = window.__battle;
    s.session.paused = false;
    while (s.session.state.result === null) {
      for (let i = 0; i < 25 && s.session.state.result === null; i++) s.onTick(s.session.tick());
      await new Promise((r) => requestAnimationFrame(r));
    }
  });

/** The end: the card, the handover, and the same battle replayed from it. */
async function finish(page, label, press) {
  await page.waitForFunction(() => window.__battle.hud.cardOpen, null, { timeout: 30000 });
  await shot(page, `${label}-results`);
  const card = await page.evaluate(
    () => window.__battle.session.state.result && window.__battle.hud.cardOpen,
  );
  check(card, `${label}: the results card is up`);
  const button = await page.evaluate(() => {
    const list = [];
    const walk = (o) => {
      if (o.type === 'Container' && o.bg && o.label?.text === 'Continue') list.push(o);
      o.list?.forEach(walk);
    };
    window.__battle.children.list.forEach(walk);
    const b = list[0];
    return b ? { x: b.x, y: b.y } : null;
  });
  await press(button.x, button.y);
  await page.waitForFunction(() => window.__handover, null, { timeout: 10000 });
  const replay = await page.evaluate(async () => {
    const rules = await import('/src/shared/shipbattle/index.ts');
    const { session } = window.__battle;
    const h = window.__handover;
    const r = rules.replayShipBattle(session.setup, h.seed, h.log);
    const bare = (s) => JSON.stringify({ ...s, events: [] });
    return {
      ok: r.ok,
      same: r.ok && bare(r.state) === bare(session.state),
      result: h.result,
      tick: session.state.tick,
      orders: h.log.length,
    };
  });
  check(
    replay.ok && replay.same,
    `${label}: the result equals the replay of its log (${replay.result}, ${replay.tick} ticks, ${replay.orders} orders)`,
    JSON.stringify(replay),
  );
}

// --- desktop: mouse and keys --------------------------------------------------------------------------------------
async function desktop() {
  const { page } = await open(
    'shipBattle=aegis_harrier&ship=strong&seed=11',
    { width: 1440, height: 900 },
    false,
  );
  const click = (p, button = 'left') => page.mouse.click(p.x, p.y, { button });
  const key = async (k) => {
    await page.keyboard.press(k);
    await page.waitForTimeout(120);
  };
  const drag = async (a, b) => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  await shot(page, 'desktop-opening');
  let r = await read(page);
  check(r.paused && r.tick === 0, 'desktop: the battle opens paused');

  await click(await where.control(page, 'weapon:gun_port'));
  await page.mouse.move((await where.enemy(page, 1)).x, (await where.enemy(page, 1)).y, {
    steps: 4,
  });
  await page.waitForTimeout(250);
  await shot(page, 'desktop-aiming');
  await click(await where.enemy(page, 1));
  r = await read(page);
  check(
    last(r).type === 'aim' && last(r).weapon === 'gun_port' && last(r).room === 1,
    'desktop: aim by clicking a weapon, then an enemy room',
    JSON.stringify(last(r)),
  );
  await key('2');
  await click(await where.enemy(page, 0));
  r = await read(page);
  check(last(r).weapon === 'gun_star' && last(r).room === 0, 'desktop: aim with the number keys');
  await key('1');
  await key('h');
  r = await read(page);
  check(last(r).type === 'hold' && last(r).held === true, 'desktop: hold fire');
  await key('h');
  await key('Escape');

  await key('Shift+Z');
  r = await read(page);
  check(last(r).type === 'power' && last(r).system === 'flak', 'desktop: take Power with keys');
  await key('x');
  r = await read(page);
  check(last(r).type === 'power' && last(r).system === 'guns', 'desktop: give Power with keys');
  const before = r.log.length;
  for (let i = 0; i < 4; i++) await key('v');
  r = await read(page);
  check(
    r.toast === 'No Power pips free.' || r.toast === 'That system cannot take that much Power.',
    'desktop: a refused order says why',
    r.toast,
  );
  for (let i = 0; i < 4; i++) await key('Shift+V');
  await click(await where.pip(page, 1, 1));
  r = await read(page);
  check(
    r.log.length > before && last(r).system === 'guns' && last(r).pips <= 1,
    'desktop: set Power by clicking a pip',
    JSON.stringify(last(r)),
  );
  const a = await where.pip(page, 0, 1);
  const b = await where.pip(page, 0, 2);
  await click(await where.pip(page, 0, 1));
  await drag(a, b);
  r = await read(page);
  check(
    last(r).system === 'flak' && last(r).pips === 2,
    'desktop: drag pips',
    JSON.stringify(last(r)),
  );

  let m = await where.mover(page);
  const to = await where.room(page, m.to);
  m = await where.mover(page);
  await drag(m.at, to);
  r = await read(page);
  check(
    last(r).type === 'move' && last(r).personId === m.id,
    'desktop: drag a person to a room',
    JSON.stringify(last(r)),
  );
  m = await where.mover(page, 3);
  await click(m.at);
  const there = await where.room(page, m.to);
  await click(there, 'right');
  r = await read(page);
  check(
    last(r).type === 'move' && last(r).personId === m.id,
    'desktop: select a person and right click a room',
    JSON.stringify(last(r)),
  );
  const count = r.log.length;
  await key('n');
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
    await key(k);
    await key('Enter');
    r = await read(page);
    if (r.log.length > count) break;
    await key('n');
  }
  check(
    r.log.length > count && last(r).type === 'move',
    'desktop: send a person with the keyboard alone',
    r.toast,
  );

  // pause stops everything
  await key(' ');
  await page.waitForTimeout(700);
  r = await read(page);
  check(!r.paused && r.tick > 0, 'desktop: Space starts the clock');
  await key(' ');
  const held = await read(page);
  await page.waitForTimeout(900);
  r = await read(page);
  check(
    r.paused && r.state === held.state && r.drawn === held.drawn,
    'desktop: paused, nothing moves',
  );
  await shot(page, 'desktop-paused');
  await key('t');
  check((await read(page)).speed === 2, 'desktop: 2x');

  const reactor = await page.evaluate(
    () => window.__battle.view.ember.rooms.find((x) => x.role === 'medbay').id,
  );
  await click(await where.room(page, reactor));
  await key('b');
  r = await read(page);
  check(last(r).type === 'vent' && last(r).open === true, 'desktop: vent a room');
  await key('b');
  check(last(await read(page)).open === false, 'desktop: close the vent');
  await key('Escape');

  await until(page, () =>
    window.__battle.view.ember.rooms.some((x) => x.fire + x.breach + x.boarders > 0),
  );
  await shot(page, 'desktop-fire');
  const hurt = await page.evaluate(
    () => window.__battle.view.ember.rooms.find((x) => x.fire + x.breach + x.boarders > 0)?.id,
  );
  const n = (await read(page)).log.length;
  await click(await where.room(page, hurt));
  await key('r');
  r = await read(page);
  check(
    (r.log.length > n && last(r).type === 'answer') || r.toast !== '',
    'desktop: send help to a room in trouble',
    r.toast,
  );
  await key('Escape');

  await click(await where.control(page, 'auto'));
  r = await read(page);
  check(r.auto === true, 'desktop: Auto on');
  await click(await where.control(page, 'auto'));
  await key('o');
  await key('o');
  check((await read(page)).auto === false, 'desktop: Auto off again');
  await key('o');
  await fastForward(page);
  const stats = await page.evaluate(() => window.__battle.stats);
  console.log(
    `     desktop ms per frame: rules ${stats.rules.toFixed(2)}, drawing ${stats.draw.toFixed(2)}, all ${stats.total.toFixed(2)}, renderer ${stats.render.toFixed(2)}`,
  );
  await finish(page, 'desktop', (x, y) => page.mouse.click(x, y));
}

// --- phone: touch -------------------------------------------------------------------------------------------------
async function phone() {
  const { page, context } = await open(
    'shipBattle=aegis_vigil&ship=normal&seed=5',
    { width: 390, height: 844 },
    true,
  );
  const cdp = await context.newCDPSession(page);
  const tap = async (p) => {
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForTimeout(150);
  };
  const touch = (type, p) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  const drag = async (a, b) => {
    await touch('touchStart', a);
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', { x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
      await page.waitForTimeout(30);
    }
    await touch('touchEnd');
    await page.waitForTimeout(300);
  };
  await shot(page, 'phone-opening');
  // two fingers: out, then in again
  {
    const vp = await page.evaluate(() => window.__battle.lay.ember);
    const mid = { x: vp.w / 2, y: vp.y + vp.h / 2 };
    const pair = (d) => [
      { x: mid.x - d, y: mid.y, id: 1 },
      { x: mid.x + d, y: mid.y, id: 2 },
    ];
    const zoom = () => page.evaluate(() => window.__battle.cam.view.zoom);
    const pinch = async (from, to) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pair(from)[0]] }); // prettier-ignore
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pair(from) });
      for (let i = 1; i <= 6; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pair(from + ((to - from) * i) / 6) }); // prettier-ignore
        await page.waitForTimeout(40);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settled(page);
    };
    // the battle opens on the whole ship, then closes in on her rooms
    const whole = await page.evaluate(() => window.__battle.steps[0]);
    await page.waitForFunction(() => !window.__battle.glide, null, { timeout: 60_000 });
    const z0 = await zoom();
    check(z0 > whole * 1.5, 'phone: from the whole ship the view closes in on the rooms', `${whole} ${z0}`); // prettier-ignore
    await pinch(150, 50);
    const z1 = await zoom();
    await pinch(50, 160);
    const z2 = await zoom();
    check(z1 < z0 && z2 > z1 && (await read(page)).log.length === 0, 'phone: pinch zooms out and in, giving no order', `${z0} ${z1} ${z2}`); // prettier-ignore
    // the F key shows all of her, then her rooms as the battle opened on them
    await page.keyboard.press('f');
    await settled(page);
    const far = await zoom();
    await page.keyboard.press('f');
    await settled(page);
    const near = await zoom();
    check(Math.abs(far - whole) < 0.01 && Math.abs(near - z0) < 0.01, 'phone: F shows the whole ship and goes back', `${far} ${near}`); // prettier-ignore
  }
  await tap(await where.control(page, 'weapon:missiles'));
  await shot(page, 'phone-aiming');
  await tap(await where.enemy(page, 1));
  let r = await read(page);
  check(
    last(r).type === 'aim' && last(r).weapon === 'missiles' && last(r).room === 1,
    'phone: aim by tapping',
    JSON.stringify(last(r)),
  );
  await tap(await where.pip(page, 2, 1));
  r = await read(page);
  check(
    last(r).type === 'power' && last(r).system === 'engines',
    'phone: tap a pip',
    JSON.stringify(last(r)),
  );
  await tap(await where.pip(page, 1, 0));
  r = await read(page);
  check(last(r).type === 'power' && last(r).system === 'guns', 'phone: tap a system', r.toast);
  await tap(await where.pip(page, 0, 1));
  await drag(await where.pip(page, 0, 1), await where.pip(page, 0, 2));
  r = await read(page);
  check(
    last(r).system === 'flak' && last(r).pips === 2,
    'phone: drag pips',
    JSON.stringify(last(r)),
  );

  let m = await where.mover(page);
  await tap(m.at);
  const to = await where.room(page, m.to);
  await tap(to);
  r = await read(page);
  check(
    last(r).type === 'move' && last(r).personId === m.id,
    'phone: tap a person, then a room',
    JSON.stringify(last(r)),
  );
  // drag somebody within what the screen shows
  m = await where.mover(page, 2);
  const target = await page.evaluate((from) => {
    const s = window.__battle;
    const vp = s.lay.ember;
    for (const room of s.view.ember.rooms) {
      if (room.id === from) continue;
      const b = s.ember.roomRect(room.id);
      for (let share = 0.1; share < 1; share += 0.2) {
        const p = s.project(b.x + b.w * share, b.y + 96);
        if (p.x > 8 && p.x < vp.w - 8 && p.y > vp.y && p.y < vp.y + vp.h) return p;
      }
    }
    return null;
  }, m.from);
  await drag(m.at, target);
  r = await read(page);
  check(
    last(r).type === 'move' && last(r).personId === m.id,
    'phone: drag a person',
    JSON.stringify(last(r)),
  );
  // a drag on bare hull pans
  const view = () => page.evaluate(() => ({ ...window.__battle.cam.view }));
  const at = await page.evaluate(() => {
    const vp = window.__battle.lay.ember;
    return { x: vp.w - 60, y: vp.y + 16 };
  });
  const v0 = await view();
  // one way or the other: the view may already be at an end
  await drag(at, { x: at.x - 200, y: at.y });
  await page.waitForTimeout(600);
  let moved = Math.abs((await view()).scrollX - v0.scrollX);
  if (moved < 30) {
    await drag({ x: at.x - 260, y: at.y }, { x: at.x, y: at.y });
    await page.waitForTimeout(600);
    moved = Math.abs((await view()).scrollX - v0.scrollX);
  }
  check(moved > 30, 'phone: a drag on the hull pans the Ember');
  check((await read(page)).log.length === r.log.length, 'phone: panning gives no order');

  await tap(await where.control(page, 'weapon:wing'));
  r = await read(page);
  check(last(r).type === 'wing', 'phone: launch the Kindlings', r.toast);
  await tap(await where.control(page, 'pause'));
  await page.waitForTimeout(800);
  await tap(await where.control(page, 'pause'));
  const held = await read(page);
  check(held.paused && held.tick > 0, 'phone: tap Go, tap Pause');
  await page.waitForTimeout(700);
  check((await read(page)).state === held.state, 'phone: paused, nothing moves');

  await until(page, () => window.__battle.view.shots.some((x) => x.side === 'enemy'), 2);
  await shot(page, 'phone-incoming');
  await until(
    page,
    () => window.__battle.view.shots.some((x) => x.kind === 'dawnbreaker'),
    8,
  ).catch(() => {});
  await page.evaluate(() => (window.__battle.session.paused = false));
  await page.waitForTimeout(1100);
  await shot(page, 'phone-dawnbreaker');
  await tap(await where.control(page, 'auto'));
  await fastForward(page);
  await finish(page, 'phone', (x, y) => page.touchscreen.tap(x, y));
}

// --- leave and come back, and break off -----------------------------------------------------------------------------
async function resume() {
  const { page, ready } = await open(
    'shipBattle=aegis_harrier&ship=normal&seed=23',
    { width: 844, height: 390 },
    true,
  );
  await shot(page, 'landscape-opening');
  await page.touchscreen.tap(...Object.values(await where.control(page, 'weapon:gun_port')));
  await page.waitForTimeout(150);
  await shot(page, 'landscape-aiming');
  await page.touchscreen.tap(...Object.values(await where.enemy(page, 1)));
  await until(page, () => window.__battle.session.state.tick > 140);
  await shot(page, 'landscape-paused');
  const left = await read(page);
  await page.reload();
  await ready();
  await page.waitForTimeout(500);
  const back = await read(page);
  check(
    back.paused && back.tick === left.tick && back.state === left.state,
    'leave and return: the same state, paused',
    `${left.tick} then ${back.tick}`,
  );
  check(JSON.stringify(back.log) === JSON.stringify(left.log), 'leave and return: the same log');
  await page.keyboard.press('k');
  await page.waitForTimeout(200);
  const yes = await page.evaluate(() => {
    let found = null;
    const walk = (o) => {
      if (o.label?.text === 'Break off now') found = { x: o.x, y: o.y };
      o.list?.forEach(walk);
    };
    window.__battle.children.list.forEach(walk);
    return found;
  });
  await page.touchscreen.tap(yes.x, yes.y);
  await page.waitForTimeout(200);
  check(last(await read(page)).type === 'break_off', 'break off, after asking');
  await fastForward(page);
  await page.waitForFunction(() => window.__battle.hud.cardOpen, null, { timeout: 60000 });
  await page.reload();
  await ready();
  await page
    .waitForFunction(() => window.__battle.hud.cardOpen, null, { timeout: 30000 })
    .then(
      () => check(true, 'leave on the results card and return: the card is there again'),
      () => check(false, 'leave on the results card and return: the card is there again'),
    );
  await finish(page, 'landscape', (x, y) => page.touchscreen.tap(x, y));
  check(
    await page.evaluate(() =>
      Object.keys(window.localStorage).every((k) => !k.startsWith('lastlight.shipbattle.aegis')),
    ),
    'a finished battle is no longer kept',
  );
}

// --- the opening's lessons: spare Power, plain words, the drive, what their rooms do, cards and barks ----------------
async function lessons() {
  const { page } = await open('shipBattle=pale_cutter&ship=normal&seed=3', { width: 1280, height: 720 }, false); // prettier-ignore
  const words = () =>
    page.evaluate(() => {
      const s = window.__battle;
      const of = (id) => s.hud.texts.get(id);
      const shown = (id) => (of(id)?.visible ? of(id).text : '');
      return {
        free: shown('power.head'),
        lit: s.hud.model.powerTakers,
        prompt: shown('prompt'),
        gun: shown('w.state.gun_star'),
        drive: shown('drive.value'),
        note: shown('drive.note'),
        rate: s.view.ember.jump.rate,
      };
    });
  let w = await words();
  check(
    w.free === 'Power: 1 free' && w.lit.includes('guns') && /1 Power free/.test(w.prompt),
    'spare Power is lit, pulses and is said on the paused opening',
    JSON.stringify(w),
  );
  check(w.gun === 'Guns need 2 Power', 'an unpowered gun says which system needs Power', w.gun);
  check(/\d:\d\d/.test(w.drive) && /Reactor/.test(w.note), 'the drive says how long and why', `${w.drive} ${w.note}`); // prettier-ignore
  await page.keyboard.press('x');
  await page.waitForTimeout(200);
  w = await words();
  check(w.lit.length === 0 && !/free: tap|Power free/.test(w.prompt), 'and it goes once the pip is used', JSON.stringify(w)); // prettier-ignore

  const before = w.rate;
  const move = await page.evaluate(() => {
    const s = window.__battle;
    const bridge = s.view.ember.rooms.find((r) => r.role === 'bridge');
    const to = s.view.ember.rooms.find((r) => r.type === 'quarters');
    return s.order({ type: 'move', personId: bridge.crewIds[0], roomId: to.id });
  });
  await page.waitForTimeout(300);
  w = await words();
  check(move && w.rate < before && /Bridge/.test(w.note), 'taking the Bridge crew away is seen on the drive', `${before} to ${w.rate}: ${w.note}`); // prettier-ignore

  await page.keyboard.press('1');
  const guns = await where.enemy(page, 1);
  await page.mouse.move(guns.x, guns.y, { steps: 3 });
  await page.waitForTimeout(250);
  const card = await page.evaluate(() => window.__battle.hoverCard.title_);
  check(/^Guns/.test(card) && /half as fast/.test((await words()).prompt), 'pointing at their room says what hitting it does', card); // prettier-ignore
  await shot(page, 'desktop-effect');
  await page.mouse.click(guns.x, guns.y);

  await page.evaluate(() => {
    window.__battle.teach.hold({ titleKey: 'shipbattle.ui.menu_title', bodyKey: 'shipbattle.ui.menu_body', buttonKey: 'shipbattle.ui.back' }); // prettier-ignore
    window.__battle.session.paused = false;
  });
  await page.waitForTimeout(300);
  const tick = (await read(page)).tick;
  await page.waitForTimeout(500);
  check((await read(page)).tick === tick, 'a teaching card holds the clock');
  await shot(page, 'desktop-card');
  const back = await page.evaluate(() => {
    let found = null;
    const walk = (o) => {
      if (o.label?.text === 'Back to the fight') found = { x: o.x, y: o.y };
      o.list?.forEach(walk);
    };
    window.__battle.children.list.forEach(walk);
    return found;
  });
  await page.mouse.click(back.x, back.y);
  await page.evaluate(() => window.__battle.teach.say({ textKey: 'shipbattle.ui.retarget', speakerKey: 'name.wren', bark: true })); // prettier-ignore
  await page.waitForTimeout(400);
  const bark = await page.evaluate(() => window.__battle.overlay.lineText.visible && window.__battle.overlay.lineText.text); // prettier-ignore
  check(/^Wren: /.test(bark || ''), 'a bark is shown over the fight, and the card is gone', bark);
  await shot(page, 'desktop-bark');
}

const started = Date.now();
await Promise.all(
  [desktop, phone, resume, lessons].map((part) =>
    part().catch((e) => check(false, `${part.name} stopped`, e.message.split('\n')[0])),
  ),
);
check(errors.length === 0, 'no errors in the page', errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`${failed} failed, ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(failed ? 1 : 0);
