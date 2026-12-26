// Plays the ship by hand in a real browser (M4k, "The ship under the hand"): real mouse, wheel, touch and key events.
// Run against a dev server: `npx vite --port 6601 --strictPort` and `node scripts/ship-feel-check.mjs http://localhost:6601/`.
// An optional second argument is a folder for screenshots. Needs Playwright (`PLAYWRIGHT=/path/to/playwright` when it
// is not installed here). Frame times in a browser without a GPU are far slower than on a device: compare, do not read
// them as the game's frame rate.
// The colony is the same every time: a fixed seed (`&storySeed=`, dev builds only), a fixed instant for the page's
// clock, the colony's minute held still once she is loaded (no strike, card or minute's produce comes between a deed
// and the look at it), and the crew standing at places of their own. Two browsers play at once: the desktop's pointer on one, its keys and then the
// phone on the other.
/* global window, document, requestAnimationFrame -- the functions handed to the page run in the browser */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const url = new URL(process.argv[2] ?? 'http://localhost:6601/');
url.searchParams.set('backend', 'local');
url.searchParams.set('story', 'act2');
const SEED = 1;
const AT = Date.UTC(2030, 0, 15, 12, 0);
url.searchParams.set('storySeed', String(SEED));
const shots = process.argv[3];

/** Each part keeps its own lines, so the two read one after the other though they are played at once. */
const output = new AsyncLocalStorage();
const say = (...words) => output.getStore().lines.push(words.join(' '));
const errors = [];
let failed = 0;
const check = async (page, ok, what, detail = '') => {
  if (!ok) failed++;
  say(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
  if (!ok && page) say(`     on screen: ${await onScreen(page)}`);
};

/** What was on screen, for a failed step. */
const onScreen = (page) =>
  page.evaluate(() => {
    const c = window.__colony;
    const f = c.feel();
    const sc = c.scene;
    return JSON.stringify({
      minute: c.state.minute,
      seed: c.state.seed,
      dialog: f.dialog,
      story: c.story(),
      opening: c.opening(),
      report: sc.report.isOpen,
      people: sc.people.isOpen,
      selection: c.selection,
      mode: sc.mode.kind,
      tab: c.tab,
      view: c.view,
      whole: f.whole,
      hover: f.hover,
      cursor: window.__game.canvas.style.cursor,
      incidents: c.state.vault.incidents.map((i) => i.kind),
      attacks: c.state.aegis.attacks.length,
      a11y: [...document.querySelectorAll('#a11y-mirror button')]
        .map((b) => b.textContent)
        .slice(0, 30),
      alert: document.querySelector('[role="alertdialog"]')?.textContent?.slice(0, 120) ?? null,
    });
  });

async function open(viewport, touch) {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  await context.addInitScript((at) => {
    const real = Date.now.bind(Date);
    const shift = at - real();
    Date.now = () => real() + shift;
  }, AT);
  const page = await context.newPage();
  output.getStore().page = page;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url.href);
  await page.waitForFunction(() => window.__game?.scene.isActive('Title'), null, {
    timeout: 90000,
  });
  await page.waitForTimeout(500);
  const press = async (re) => {
    const b = page.locator('#a11y-mirror button', { hasText: re }).first();
    if (!(await b.count())) return false;
    await b.evaluate((e) => e.click());
    await page.waitForTimeout(600);
    return true;
  };
  await press(/new colony|continue colony/i);
  await page.waitForFunction(() => window.__colony, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const start = await page.evaluate(() => ({
    seed: window.__colony.state.seed,
    minute: window.__colony.state.minute,
  }));
  await check(
    page,
    start.seed === SEED && start.minute >= AT / 60000 && start.minute < AT / 60000 + 5,
    'the fixed colony is the one in play',
    `seed ${start.seed}, ${start.minute - AT / 60000} min on`,
  );
  // A throwaway run: nothing is sent to the save, so what the script stages is not overwritten by it. And the colony's
  // minute stands still from here (the animations and the camera run on).
  await page.evaluate(() => {
    const { scene } = window.__colony;
    scene.speed = 2;
    const minute = scene.clock.nowMinute();
    scene.clock = { nowMinute: () => minute };
  });
  await page.evaluate(() => {
    window.__wheels = 0;
    window.addEventListener('wheel', () => window.__wheels++, { capture: true, passive: true });
  });
  return { browser, context, page, press };
}

/** Read the story cards away. */
async function readCards(page, press) {
  for (let i = 0; i < 8; i++) {
    if (!(await page.evaluate(() => window.__colony.story().card))) break;
    await press(/^(go|read on|continue|next|got it|begin|onward)/i);
  }
}

/** Out to all of her, by every way there is, and back to the rooms. */
async function wholeShip(page, h, name, tapAt) {
  await calm(page);
  await h.home();
  const near = await h.view();
  await page.keyboard.press('f');
  await h.settle();
  const f = await h.feel();
  const s = f.ship;
  const hidden = f.chrome.filter(
    (r) => r.x < s.x + s.w && r.x + r.w > s.x && r.y < s.y + s.h && r.y + r.h > s.y,
  );
  const vp = await h.g(() => ({ ...window.__colony.viewport }));
  await check(
    page,
    f.whole && s.x >= vp.x && s.x + s.w <= vp.x + vp.w && s.y >= vp.y && s.y + s.h <= vp.y + vp.h,
    `${name}: F steps out to all of the ship`,
    `${Math.round(s.w)}x${Math.round(s.h)} at ${f.wholeZoom.toFixed(3)}x`,
  );
  await check(page, hidden.length === 0, `${name}: nothing of her is under a bar or a button`, JSON.stringify(hidden)); // prettier-ignore
  await check(page, !f.words, `${name}: the words over the rooms are put away`);
  await shot(page, `${name}-whole`);
  await page.keyboard.press('f');
  await h.settle();
  const again = await h.view();
  await check(
    page,
    again.zoom === near.zoom && Math.abs(again.scrollX - near.scrollX) < 1,
    `${name}: and back to the rooms`,
  );
  const zoom = page.locator('#a11y-mirror button', { hasText: /zoom/i }).first();
  await zoom.evaluate((e) => e.click());
  await h.settle();
  await check(page, (await h.feel()).whole, `${name}: so does the Zoom button`);
  const room = await h.g(() => {
    const c = window.__colony;
    const r = c.state.rooms.find((x) => x.type === 'hydroponics');
    return { id: r.id, ...c.roomPoint(r.id) };
  });
  await tapAt(room.x, room.y);
  await h.settle();
  const in1 = await h.g((id) => ({ at: window.__colony.roomPoint(id), sel: window.__colony.selection }), room.id); // prettier-ignore
  await check(
    page,
    (await h.view()).zoom === near.zoom &&
      in1.sel === null &&
      in1.at.x > vp.x &&
      in1.at.x < vp.x + vp.w &&
      in1.at.y > vp.y &&
      in1.at.y < vp.y + vp.h,
    `${name}: a tap on a room from there goes in to it`,
  );
  await h.home();
}

/** Fill these rooms' trays to the brim (all of a type when a type is given). */
const fillTrays = (page, ids, amount = 0) =>
  page.evaluate(
    async ([ids, amount]) => {
      const { buildRuntime } = await import('/src/shared/colony/index.ts');
      const { trayCap } = await import('/src/game/colony/roomStatus.ts');
      window.__colony.patch((s) => {
        for (const rt of buildRuntime(s)) {
          if (ids.includes(rt.room.id) || ids.includes(rt.room.type))
            rt.room.tray = amount || trayCap(rt);
        }
        for (const k of ['rations', 'alloys', 'data']) s.resources[k] = 0;
      });
    },
    [ids, amount],
  );

/** A quiet ship: no fires, no strikes, one full tray and two, known, free hands. */
const calm = async (page) => {
  // a story card may have come up over the ship since
  for (let i = 0; i < 6 && (await page.evaluate(() => window.__colony.story().card)); i++) {
    await page
      .locator('#a11y-mirror button', {
        hasText: /^(go|read on|continue|next|got it|begin|onward)/i,
      })
      .first()
      .evaluate((e) => e.click());
    await page.waitForTimeout(500);
  }
  await page.evaluate(() => {
    const g = window.__colony;
    g.setTab('colony');
    g.patch((s) => {
      s.aegis.attacks = [];
      s.vault.incidents = [];
      s.vault.responders = [];
      for (const r of s.rooms) {
        if (r.tray > 0) r.tray = 0;
        delete r.down;
      }
    });
    // the ship lives on under the check: a fire that broke out between two steps would change every offer
    const hush = () => {
      const now = g.state;
      if (now.vault.incidents.length === 0 && now.aegis.attacks.length === 0) return;
      g.patch((s) => {
        s.aegis.attacks = [];
        s.vault.incidents = [];
        s.vault.responders = [];
        for (const r of s.rooms) delete r.down;
      });
    };
    window.__hush ??= setInterval(hush, 40);
    g.closeReport();
    g.scene.select(null);
  });
  // nobody running to a post: a press must find what it was aimed at
  await page.waitForFunction(() => window.__colony.commuting().length === 0, null, {
    timeout: 30000,
  });
  // and nobody strolling: each stands at a place of their own in their room, the same every run (where they walk to
  // is drawn from Math.random, and whoever stands in the way decides what a press finds)
  await page.evaluate(() => {
    const turn = window.__turn ?? 0;
    const rooms = new Map();
    const actors = [...window.__colony.scene.actors.values()];
    for (const a of actors.sort((x, y) => x.id.localeCompare(y.id))) {
      const key = `${a.plan.layer}:${a.plan.x0}`;
      rooms.set(key, [...(rooms.get(key) ?? []), a]);
    }
    for (const crew of rooms.values()) {
      crew.forEach((a, i) => {
        const at = ((i + 0.5) / crew.length + turn * 0.37) % 1;
        a.x = a.plan.x0 + (a.plan.x1 - a.plan.x0) * at;
        a.phase = 'stand';
        a.tx = a.x;
        a.timer = 1e9;
        a.img.setX(a.x);
      });
    }
  });
};

const helpers = (page) => {
  const g = (fn, arg) => page.evaluate(fn, arg);
  const settle = async () => {
    // still for two looks running
    await page.waitForFunction(() => window.__colony.feel().atRest, null, { timeout: 15000 });
    await page.waitForTimeout(120);
  };
  /** The crew move along their rooms, the same way every run, and stand again. */
  const stroll = async () => {
    await g(() => (window.__turn = (window.__turn ?? 0) + 1));
    await calm(page);
    await page.waitForTimeout(120);
  };
  const sighted = (where) =>
    g((where) => {
      const c = window.__colony;
      const clear = c.feel().clear;
      const banner = c.missionUi()?.banner ?? null;
      void banner;
      for (const who of c.state.colonists) {
        if (who.building || (where === 'idle' && who.roomId !== null)) continue;
        if (where !== 'idle' && who.roomId === null) continue;
        const p = c.colonistPoint(who.id);
        if (!p || p.x < 60 || p.x > clear.x + clear.w - 420 || p.y < 200) continue;
        if (p.y > clear.y + clear.h - 140) continue;
        const hit = c.scene.hitTest(p.x, p.y);
        // someone a room would take (soldiers walk the ship but hold no post)
        if (hit?.kind === 'colonist' && c.scene.offers(hit.id).length > 0)
          return { id: hit.id, ...p };
      }
      return null;
    }, where);
  /** A point of a room where no person stands, so a press is the room's. */
  const roomSpot = (id) =>
    g((id) => {
      const c = window.__colony;
      const p = c.roomPoint(id);
      const z = c.view.zoom;
      for (const dy of [0, -20, 20]) {
        for (const dx of [0, -30, 30, -55, 55]) {
          const q = { x: p.x + dx * z, y: p.y + dy * z };
          if (q.x < 60 || q.x > c.feel().clear.w - 60 || q.y < 170 || q.y > 780) continue;
          const hit = c.scene.hitTest(q.x, q.y);
          if (hit?.kind === 'room' && hit.id === id) return { id, ...q };
        }
      }
      return null;
    }, id);
  return {
    g,
    settle,
    roomSpot,
    /** Such a point in the first room that has one `fits` likes. */
    emptyRoom: async (fits) => {
      const rooms = await g(() =>
        window.__colony.state.rooms.map((r) => ({ id: r.id, tray: r.tray })),
      );
      for (const { id, tray } of rooms) {
        const q = await roomSpot(id);
        if (q && fits({ ...q, tray })) return q;
      }
      return null;
    },
    stroll,
    /** The view the ship opens at (F, from there, steps out to all of her). */
    home: async () => {
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press('f');
        await settle();
        if (!(await page.evaluate(() => window.__colony.feel().whole))) return;
      }
    },
    view: () => g(() => ({ ...window.__colony.view })),
    feel: () => g(() => window.__colony.feel()),
    state: () => g(() => window.__colony.state),
    frames: (n = 2) =>
      g(
        (n) =>
          new Promise((done) => {
            const f = () => (n-- > 0 ? requestAnimationFrame(f) : done());
            requestAnimationFrame(f);
          }),
        n,
      ),
    /** A person who is on screen and clear of the bars, with their point. */
    person: async (where) => {
      // they wander where they like: when nobody stands in sight, let them walk on a little and look again
      for (let i = 0; i < 12; i++) {
        const found = await sighted(where ?? null);
        if (found) return found;
        await stroll();
      }
      return null;
    },
    /** A bare spot of the ship (no person, no tray) to take hold of. */
    bare: () =>
      g(() => {
        const c = window.__colony;
        const clear = c.feel().clear;
        for (let y = clear.y + clear.h * 0.62; y > clear.y + 60; y -= 24) {
          for (let x = clear.x + clear.w * 0.55; x > 40; x -= 40) {
            const hit = c.scene.hitTest(x, y);
            const hits = c.scene.input.hitTestPointer({ x, y, camera: null });
            void hits;
            if (hit?.kind !== 'colonist') return { x, y };
          }
        }
        return { x: clear.w / 2, y: clear.y + clear.h / 2 };
      }),
    /** A wheel step, seen by the game before anything looks (the mouse call does not wait for the page). */
    wheel: async (dx, dy) => {
      const count = () => g(() => window.__wheels);
      const was = await count();
      await page.mouse.wheel(dx, dy);
      await page.waitForFunction((n) => window.__wheels > n, was, { timeout: 15000 });
    },
    roomPoints: () =>
      g(() =>
        window.__colony.state.rooms.map((r) => ({ id: r.id, ...window.__colony.roomPoint(r.id) })),
      ),
  };
};

const shot = async (page, name) =>
  shots && (await page.screenshot({ path: `${shots}/${name}.png` }));

async function frameTimes(page, drag) {
  const run = page.evaluate(
    () =>
      new Promise((res) => {
        const t = [];
        let last = performance.now();
        const end = last + 2500;
        const f = (n) => {
          t.push(n - last);
          last = n;
          if (n < end) requestAnimationFrame(f);
          else res(t);
        };
        requestAnimationFrame(f);
      }),
  );
  await drag();
  const t = (await run).slice(2).sort((a, b) => a - b);
  const mean = t.reduce((a, b) => a + b, 0) / t.length;
  return `median ${t[t.length >> 1].toFixed(1)} ms, p95 ${t[Math.floor(t.length * 0.95)].toFixed(1)} ms, mean ${mean.toFixed(1)} ms over ${t.length} frames`;
}

// --- desktop: mouse and keyboard ---------------------------------------------------------------------------
const started = Date.now();
async function pointer() {
  const { browser, context, page, press } = await open({ width: 1440, height: 900 }, false);
  const h = helpers(page);
  await shot(page, 'desk-story');
  await readCards(page, press);
  await calm(page);
  await h.settle();
  await shot(page, 'desk-open');
  const opened = await h.view();
  say(`    opening zoom ${opened.zoom}, ${Math.round(1440 / opened.zoom / 176)} columns across`);

  // a flick glides and stops. Each event waits for a frame, and without a GPU a large frame is so long that the
  // pointer would look stopped before it let go: the flick is made on a smaller window.
  await page.setViewportSize({ width: 900, height: 620 });
  await h.settle();
  await h.g(() => (window.__colony.scene.cam.view.scrollX = 40));
  await h.g(() => window.__colony.scene.applyView());
  const bare = await h.bare();
  await page.mouse.move(bare.x, bare.y);
  await page.mouse.down();
  const before = await h.view();
  await page.mouse.move(bare.x - 60, bare.y);
  await h.frames(1);
  const followed = await h.view();
  await check(
    page,
    Math.abs(followed.scrollX - before.scrollX - 60 / before.zoom) < 1.5,
    'the view follows the pointer exactly',
    `${(followed.scrollX - before.scrollX).toFixed(1)} world px for 60 screen px at ${before.zoom}x`,
  );
  await page.mouse.up();
  await h.settle();
  // The flick's events carry their own times, 16 ms apart, as a hand's do: however long a frame takes here.
  const mouse = await context.newCDPSession(page);
  const t0ms = Date.now() / 1000;
  const stampedMouse = (type, x, i, buttons = 1) =>
    mouse.send('Input.dispatchMouseEvent', {
      type,
      x,
      y: bare.y,
      button: 'left',
      buttons,
      clickCount: 1,
      timestamp: t0ms + i * 0.016,
    });
  await h.g(
    () => ((window.__colony.scene.cam.view.scrollX = 40), window.__colony.scene.applyView()),
  );
  await stampedMouse('mousePressed', bare.x, 0);
  let i = 1;
  for (const d of [60, 100, 140, 180]) await stampedMouse('mouseMoved', bare.x - d, i++);
  await stampedMouse('mouseReleased', bare.x - 180, i, 0);
  const released = await h.view();
  await h.frames(3);
  const gliding = await h.view();
  await check(
    page,
    gliding.scrollX > released.scrollX + 1,
    'a flick glides on',
    `${released.scrollX.toFixed(0)} to ${gliding.scrollX.toFixed(0)}`,
  );
  await h.settle();
  const rest = await h.view();
  await page.waitForTimeout(200);
  await check(
    page,
    (await h.view()).scrollX === rest.scrollX,
    'and comes to a stop',
    `${rest.scrollX.toFixed(0)}`,
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await h.settle();
  await h.home();
  await h.g(
    () => ((window.__colony.scene.cam.view.scrollX = 40), window.__colony.scene.applyView()),
  );

  // the edges give softly and spring back
  const left = (await h.feel()).bounds.x;
  await h.g(
    (x) => ((window.__colony.scene.cam.view.scrollX = x + 40), window.__colony.scene.applyView()),
    left,
  );
  const edge = await h.bare();
  await page.mouse.move(edge.x, edge.y);
  await page.mouse.down();
  for (let i = 1; i <= 6; i++) await page.mouse.move(edge.x + i * 100, edge.y);
  for (let i = 1; i <= 3; i++) await page.mouse.move(edge.x + 600 - i, edge.y);
  await h.frames(1);
  const pulled = await h.view();
  await page.waitForTimeout(150);
  await page.mouse.up();
  await h.settle();
  const back = await h.view();
  await check(
    page,
    pulled.scrollX < left - 5 &&
      pulled.scrollX > left - 95 / pulled.zoom &&
      Math.abs(back.scrollX - left) < 1,
    'the edge gives and springs back',
    `${pulled.scrollX.toFixed(0)} then ${back.scrollX.toFixed(0)}`,
  );

  // wheel: continuous, towards the pointer, settling on a crisp step
  await h.home();
  const at = { x: 500, y: 520 };
  await page.mouse.move(at.x, at.y);
  const world = () =>
    h.g((p) => {
      const c = window.__colony;
      const vp = c.viewport;
      return {
        x: (p.x - vp.x) / c.view.zoom + c.view.scrollX,
        y: (p.y - vp.y) / c.view.zoom + c.view.scrollY,
        zoom: c.view.zoom,
      };
    }, at);
  const z0 = await world();
  const trace = h.g(
    () =>
      new Promise((done) => {
        const seen = [];
        let n = 0;
        const f = () => {
          seen.push(window.__colony.view.zoom);
          if (++n < 40) requestAnimationFrame(f);
          else done(seen);
        };
        requestAnimationFrame(f);
      }),
  );
  await h.wheel(0, -100);
  const zooms = await trace;
  await h.settle();
  const z1 = await world();
  const steps = (await h.feel()).steps;
  const between = new Set(zooms.filter((z) => z > z0.zoom && z < z1.zoom)).size;
  await check(
    page,
    z1.zoom > z0.zoom && between >= 2,
    'a notch of the wheel zooms smoothly',
    `${z0.zoom} to ${z1.zoom} through ${between} values`,
  );
  await check(page, steps.includes(z1.zoom), 'and settles on a crisp step', String(z1.zoom));
  await check(
    page,
    Math.hypot(z1.x - z0.x, z1.y - z0.y) < 3,
    'towards the pointer',
    `moved ${Math.hypot(z1.x - z0.x, z1.y - z0.y).toFixed(2)} world px`,
  );
  // a trackpad: small and sideways steps pan; its pinch zooms
  const t0 = await h.view();
  await h.wheel(30, 12);
  await h.frames(2);
  const t1 = await h.view();
  await check(
    page,
    t1.zoom === t0.zoom && t1.scrollX > t0.scrollX,
    'a trackpad scroll pans',
    `${(t1.scrollX - t0.scrollX).toFixed(1)}, zoom ${t1.zoom}`,
  );
  await page.waitForTimeout(350);
  await page.keyboard.down('Control');
  await h.wheel(0, 8);
  await h.wheel(0, 12);
  await page.keyboard.up('Control');
  await h.settle();
  await check(
    page,
    (await h.view()).zoom < t1.zoom,
    'a trackpad pinch zooms',
    `${t1.zoom} to ${(await h.view()).zoom}`,
  );
  await h.home();

  // hover: the cursor and the card
  await calm(page);
  await h.settle();
  const cursor = () => h.g(() => window.__game.canvas.style.cursor);
  const worker = await h.person();
  await page.mouse.move(worker.x, worker.y);
  await h.frames(3);
  await check(
    page,
    (await cursor()) === 'grab',
    'hovering a person shows the grab cursor',
    await cursor(),
  );
  await check(page, (await h.feel()).hover !== null, 'and a card');
  await shot(page, 'desk-hover');
  const roomSpot = await h.emptyRoom((q) => q.x < 1000 && q.y > 200 && q.y < 700);
  await page.mouse.move(roomSpot.x, roomSpot.y);
  await h.frames(3);
  await check(
    page,
    (await cursor()) === 'pointer',
    'hovering a room shows the hand',
    await cursor(),
  );
  await shot(page, 'desk-hover-room');

  // carry: picked up on the first movement, dropped to assign
  await calm(page);
  await h.home();
  // make one free post: somebody steps out of a room that is on screen
  const freed = await h.g(() => {
    const c = window.__colony;
    const room = c.state.rooms.find((r) => {
      const p = c.roomPoint(r.id);
      return (
        ['hydroponics', 'reactor', 'mine_shaft', 'lab'].includes(r.type) &&
        p.x > 100 &&
        p.x < 1300 &&
        p.y > 160 &&
        p.y < 780 &&
        c.state.colonists.some((x) => x.roomId === r.id && !x.building)
      );
    });
    c.patch((s) => {
      s.colonists.find((x) => x.roomId === room.id && !x.building).roomId = null;
    });
    return room.id;
  });
  await calm(page);
  await h.frames(3);
  const idle = await h.person('idle');
  const who = idle ?? (await h.person());
  await page.mouse.move(who.x, who.y);
  await page.mouse.down();
  await page.mouse.move(who.x + 5, who.y - 2);
  await h.frames(1);
  // (the crew walk about: whoever was under the pointer at the press is the one in the hand)
  const carried = (await h.feel()).carrying;
  await check(page, carried !== null, 'a person is picked up on the first drag movement', '5 px');
  who.id = carried ?? who.id;
  await check(page, (await cursor()) === 'grabbing', 'with the grabbing cursor');
  await h.frames(2);
  const offers = (await h.feel()).offers;
  await check(
    page,
    offers.length > 0 && offers.every((o) => o.label),
    'every room that takes them lights with what they add',
    offers
      .map((o) => o.label)
      .slice(0, 4)
      .join(', '),
  );
  const target = await h.g((id) => ({ id, ...window.__colony.roomPoint(id) }), freed);
  if (target) {
    await page.mouse.move((who.x + target.x) / 2, target.y - 40, { steps: 4 });
    await page.mouse.move(target.x, target.y, { steps: 4 });
    await h.frames(2);
    await shot(page, 'desk-carry');
    await page.mouse.up();
    await page.waitForTimeout(100);
    const now = (await h.state()).colonists.find((c) => c.id === who.id).roomId;
    await check(
      page,
      now === target.id,
      'the drop assigns them',
      `${who.id} into ${target.id}, now in ${now}`,
    );
  } else {
    await check(page, false, 'a room with a free post is on screen for the drop');
    await page.mouse.up();
  }
  await page.waitForTimeout(900);

  // a full room swaps out its weakest
  await calm(page);
  const swapper = () =>
    h.g(() => {
      const c = window.__colony;
      const free = c.state.colonists.filter((x) => !x.building);
      for (const who of free) {
        const p = c.colonistPoint(who.id);
        if (!p || p.x < 60 || p.x > 1000 || p.y < 200 || p.y > 760) continue;
        if (c.scene.hitTest(p.x, p.y)?.id !== who.id) continue;
        if (!c.scene.offers(who.id).some((o) => o.plan?.swapId)) continue;
        return { id: who.id, ...p };
      }
      return null;
    });
  let full = await swapper();
  for (let i = 0; i < 12 && !full; i++) {
    await h.stroll();
    full = await swapper();
  }
  await page.mouse.move(full.x, full.y);
  await page.mouse.down();
  await page.mouse.move(full.x + 6, full.y - 6);
  await h.frames(3);
  full.id = (await h.feel()).carrying ?? full.id;
  const swaps = (await h.feel()).offers.filter((o) => /swap/i.test(o.label));
  const swapAt = await h.g(
    (ids) => {
      for (const id of ids) {
        const p = window.__colony.roomPoint(id);
        if (p.x > 60 && p.x < 1380 && p.y > 160 && p.y < 780) return { id, ...p };
      }
      return null;
    },
    swaps.map((o) => o.room),
  );
  if (swapAt) {
    const crew = async () =>
      (await h.state()).colonists
        .filter((c) => c.roomId === swapAt.id)
        .map((c) => c.id)
        .sort();
    const was = await crew();
    await page.mouse.move(swapAt.x, swapAt.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const is = await crew();
    await check(
      page,
      is.includes(full.id) &&
        is.length === was.length &&
        was.filter((id) => !is.includes(id)).length === 1,
      'a drop on a full room swaps one worker',
      `${was.length} posts`,
    );
  } else {
    await check(page, false, 'a full room is on screen for the swap', `${swaps.length} offered`);
    await page.mouse.up();
  }

  // a panel lies over the ship and moves no room
  await calm(page);
  await h.home();
  const still = await h.roomPoints();
  const click = await h.emptyRoom((q) => q.x < 900 && q.y > 250 && q.y < 700 && q.tray < 1);
  await page.mouse.click(click.x, click.y);
  await page.waitForTimeout(350);
  const panel = await h.g(() => ({
    sel: window.__colony.selection,
    cover: window.__colony.feel().cover,
  }));
  const after = await h.roomPoints();
  const worst = Math.max(...still.map((r, i) => Math.hypot(r.x - after[i].x, r.y - after[i].y)));
  await check(
    page,
    panel.sel?.kind === 'room' && panel.cover.right > 300 && worst < 0.01,
    'opening a panel moves no room',
    `selected ${JSON.stringify(panel.sel)}, cover ${panel.cover.right}px, moved ${worst.toFixed(2)}px`,
  );
  await shot(page, 'desk-panel');
  await page.mouse.click(700, 400, { button: 'right' });
  await page.waitForTimeout(200);
  await check(
    page,
    (await h.g(() => window.__colony.selection)) === null,
    'a right click closes the panel',
  );

  // select a person, right click a room: they are sent
  await calm(page);
  const send = await h.person();
  await page.mouse.click(send.x, send.y);
  await page.waitForTimeout(250);
  send.id = (await h.g(() => window.__colony.selection))?.id ?? send.id;
  let dest = null;
  const posts = await h.g(
    (id) =>
      window.__colony.scene
        .offers(id)
        .filter((o) => o.plan?.actions.length)
        .map((o) => o.roomId),
    send.id,
  );
  for (const id of posts) if ((dest = await h.roomSpot(id))) break;
  await page.mouse.click(dest.x, dest.y, { button: 'right' });
  await page.waitForTimeout(250);
  await check(
    page,
    (await h.state()).colonists.find((c) => c.id === send.id).roomId === dest.id,
    'select a person, right click a room: they go there',
  );
  await page.keyboard.press('Escape');

  // one tap collects a full tray and opens nothing; a drag sweeps them up
  await calm(page);
  const trayRooms = await h.g(() => {
    const c = window.__colony;
    const out = c.state.rooms
      .filter((r) => ['hydroponics', 'mine_shaft', 'lab'].includes(r.type))
      .filter((r) => {
        const p = c.roomPoint(r.id);
        return p.x > 60 && p.x < 1380 && p.y > 200 && p.y < 760;
      });
    return out.map((r) => r.id);
  });
  await fillTrays(page, trayRooms);
  await h.frames(3);
  const trayOf = async (id) => (await h.state()).rooms.find((r) => r.id === id).tray;
  let first = null;
  for (const id of trayRooms) if ((first = await h.roomSpot(id))) break;
  const full0 = await trayOf(first.id);
  // (the trays' patch may have sent someone walking: look again for a clear spot)
  await page.waitForFunction(() => window.__colony.commuting().length === 0, null, {
    timeout: 30000,
  });
  first = await h.roomSpot(first.id);
  await page.mouse.click(first.x, first.y);
  await page.waitForTimeout(250);
  // (what the store has no room for stays in the tray)
  const full1 = await trayOf(first.id);
  await check(
    page,
    full1 < full0 - 1 && (await h.g(() => window.__colony.selection)) === null,
    'one tap on a room with a full tray collects it, no panel',
    `${full0.toFixed(0)} to ${full1.toFixed(0)}`,
  );
  // every tray room, the tapped one filled again
  const rest2 = [...trayRooms];
  if (rest2.length >= 2) {
    // from one tray icon, across the others
    // small trays for the sweep and C, so the storage holds them all
    await fillTrays(page, rest2, 20);
    await h.frames(3);
    const icon = await h.g((id) => {
      const c = window.__colony;
      const p = c.roomPoint(id);
      // the middle of the icon (it bobs): half way between the first and last heights that find it
      const hits = [];
      for (let dy = 0; dy < 140; dy += 2) if (c.scene.trayAt(p.x, p.y - dy)) hits.push(p.y - dy);
      return hits.length ? { x: p.x, y: (hits[0] + hits[hits.length - 1]) / 2 } : null;
    }, rest2[0]);
    await page.mouse.move(icon.x, icon.y);
    await page.mouse.down();
    const view = await h.view();
    for (const id of rest2.slice(1)) {
      const p = await h.g((id) => window.__colony.roomPoint(id), id);
      await page.mouse.move(p.x, p.y, { steps: 3 });
    }
    await page.mouse.up();
    await page.waitForTimeout(150);
    const unswept = [];
    for (const id of rest2) {
      const tray = await trayOf(id);
      if (tray >= 1) unswept.push(`${id} ${tray.toFixed(1)}`);
    }
    await check(
      page,
      unswept.length === 0 && (await h.view()).scrollX === view.scrollX,
      'a drag across full trays collects them all',
      `${rest2.length} trays, the view stayed; left: ${unswept.join(', ') || 'none'}`,
    );
  } else await check(page, false, 'two tray rooms are on screen', String(trayRooms.length));

  await browser.close();
}

// --- desktop: the keys, the pan and the whole ship ---------------------------------------------------------
async function keys() {
  const { browser, page, press } = await open({ width: 1440, height: 900 }, false);
  const h = helpers(page);
  await readCards(page, press);
  await calm(page);
  await h.settle();

  // the keys
  await calm(page);
  await page.mouse.move(5, 300);
  await h.home();
  const home = await h.view();
  await h.g(
    () => ((window.__colony.scene.cam.view.scrollX = 0), window.__colony.scene.applyView()),
  );
  home.scrollX = 0;
  await page.keyboard.down('d');
  await page.waitForTimeout(350);
  await page.keyboard.up('d');
  const rolling = await h.view();
  await page.waitForTimeout(150);
  const coasted = await h.view();
  await h.settle();
  await check(
    page,
    rolling.scrollX > home.scrollX && coasted.scrollX > rolling.scrollX,
    'D pans with a run-up and a glide',
    `${home.scrollX.toFixed(0)}, ${rolling.scrollX.toFixed(0)}, ${coasted.scrollX.toFixed(0)}`,
  );
  for (const [key, axis, sign] of [
    ['a', 'scrollX', -1],
    ['s', 'scrollY', 1],
    ['w', 'scrollY', -1],
  ]) {
    const was = await h.view();
    await page.keyboard.down(key);
    await page.waitForTimeout(300);
    await page.keyboard.up(key);
    await h.settle();
    await check(page, sign * ((await h.view())[axis] - was[axis]) > 0, `${key.toUpperCase()} pans`);
  }
  for (const [out, inn] of [
    ['q', 'e'],
    ['-', '+'],
  ]) {
    await h.home();
    const z = (await h.view()).zoom;
    await page.keyboard.press(inn);
    await h.settle();
    const up = (await h.view()).zoom;
    await page.keyboard.press(out);
    await h.settle();
    await check(
      page,
      up > z && (await h.view()).zoom === z,
      `${inn} zooms in and ${out} out`,
      `${z} ${up}`,
    );
  }
  for (const key of ['f', 'Home']) {
    await page.keyboard.press('e');
    await h.settle();
    await page.keyboard.press(key);
    await h.settle();
    await check(page, (await h.view()).zoom === home.zoom, `${key} frames the ship`);
  }
  await calm(page);
  await page.keyboard.press('b');
  await h.frames(2);
  await check(page, (await h.feel()).buildOpen, 'B opens Build');
  await page.keyboard.press('b');
  await h.frames(2);
  await check(page, !(await h.feel()).buildOpen, 'B closes it');
  await calm(page);
  await fillTrays(page, ['hydroponics'], 20);
  await h.frames(2);
  await page.keyboard.press('c');
  await page.waitForTimeout(200);
  await check(
    page,
    (await h.state()).rooms.every((r) => r.type !== 'hydroponics' || r.tray < 10),
    'C collects all',
  );
  for (const [key, tab] of [
    ['2', 'map'],
    ['3', 'squads'],
    ['4', 'research'],
    ['1', 'colony'],
  ]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(key === '2' ? 1500 : 500);
    await check(
      page,
      (await h.g(() => window.__colony.tab)) === tab,
      `${key} opens the ${tab} tab`,
    );
  }
  await page.keyboard.press('5');
  await page.waitForTimeout(400);
  await check(page, (await h.feel()).dialog, '5 opens the Ship sheet');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await calm(page);
  await page.keyboard.press(' ');
  await h.settle();
  const jumped = await h.g(() => window.__colony.selection);
  await check(
    page,
    jumped?.kind === 'colonist',
    'Space jumps to an idle person when nothing is worse',
    JSON.stringify(jumped),
  );
  await fillTrays(page, ['hydroponics']);
  await calm(page);
  await fillTrays(page, ['hydroponics']);
  await page.keyboard.press(' ');
  await h.settle();
  await check(
    page,
    (await h.g(() => window.__colony.selection)) === null,
    'a full tray comes before them, shown not opened',
  );
  await page.keyboard.press('?');
  await h.frames(3);
  await check(page, (await h.feel()).keys, '? lists the keys');
  await shot(page, 'desk-keys');
  await page.keyboard.press('Escape');
  await h.frames(2);
  await check(page, !(await h.feel()).keys, 'Esc closes the list');

  // nothing fires while a dialog is open
  await calm(page);
  await h.g(() => window.__colony.openRoster());
  await page.waitForTimeout(300);
  const held = await h.g(() => ({ v: { ...window.__colony.view }, tab: window.__colony.tab }));
  for (const k of ['e', 'q', '-', '+', 'f', 'Home', 'b', 'c', '2', '3', ' ', '?'])
    await page.keyboard.press(k);
  await page.keyboard.down('d');
  await page.waitForTimeout(250);
  await page.keyboard.up('d');
  await page.mouse.move(700, 500);
  await h.wheel(0, -300);
  await page.waitForTimeout(400);
  const now = await h.g(() => ({
    v: { ...window.__colony.view },
    tab: window.__colony.tab,
    feel: window.__colony.feel(),
    sel: window.__colony.selection,
  }));
  await check(
    page,
    JSON.stringify(now.v) === JSON.stringify(held.v) &&
      now.tab === held.tab &&
      !now.feel.buildOpen &&
      !now.feel.keys &&
      now.sel === null,
    'no shortcut, WASD or wheel fires while a list is up',
  );
  await page.keyboard.press('Escape');

  // frame times during a pan
  await page.waitForTimeout(300);
  say(
    '    desktop pan:',
    await frameTimes(page, async () => {
      await page.mouse.move(700, 600);
      await page.mouse.down();
      const end = Date.now() + 2500;
      for (let i = 0; Date.now() < end; i++)
        await page.mouse.move(700 + Math.sin(i / 9) * 150, 600 + Math.cos(i / 9) * 40);
      await page.mouse.up();
    }),
  );
  await wholeShip(page, h, 'desk', (x, y) => page.mouse.click(x, y));
  await browser.close();
}

// --- phone: touch -------------------------------------------------------------------------------------------
async function phone() {
  const { browser, context, page, press } = await open({ width: 390, height: 844 }, true);
  const h = helpers(page);
  await shot(page, 'phone-story');
  await readCards(page, press);
  await calm(page);
  await h.settle();
  await shot(page, 'phone-open');
  const cdp = await context.newCDPSession(page);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: i + 1 })),
    });

  const who = await h.g(() => {
    const c = window.__colony;
    for (const w of c.state.colonists) {
      const p = c.colonistPoint(w.id);
      if (
        p &&
        !w.building &&
        p.x > 40 &&
        p.x < 340 &&
        p.y > 330 &&
        p.y < 640 &&
        c.scene.hitTest(p.x, p.y)?.id === w.id
      )
        return { id: w.id, ...p };
    }
    return null;
  });
  if (who) {
    await touch('touchStart', [who]);
    await touch('touchMove', [{ x: who.x + 12, y: who.y - 4 }]);
    await h.frames(3);
    await check(
      page,
      (await h.feel()).carrying === who.id,
      'touch: a person is picked up on the first drag',
    );
    await shot(page, 'phone-carry');
    await touch('touchEnd', []);
    await page.waitForTimeout(400);
  } else await check(page, false, 'touch: a person is on screen');

  await h.g(
    () => ((window.__colony.scene.cam.view.scrollX = 500), window.__colony.scene.applyView()),
  );
  await h.frames(1);
  // a height with nobody under any of the touches below: a press on a person picks them up
  const nobody = () =>
    h.g(() => {
      const c = window.__colony;
      for (let y = 540; y > 270; y -= 12)
      if ([60, 100, 140, 180, 220, 260, 300].every((x) => c.scene.hitTest(x, y)?.kind !== 'colonist')) return { x: 200, y }; // prettier-ignore
      return { x: 200, y: 300 };
    });
  const bare = await nobody();
  const v0 = await h.view();
  const start = Date.now() / 1000;
  const stamped = (type, x, i) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === null ? [] : [{ x, y: bare.y, id: 1 }],
      timestamp: start + i * 0.016,
    });
  await stamped('touchStart', 300, 0);
  for (let i = 1; i <= 5; i++) await stamped('touchMove', 300 - i * 40, i);
  await stamped('touchEnd', null, 6);
  const v1 = await h.view();
  await h.frames(3);
  const v2 = await h.view();
  await check(
    page,
    v1.scrollX > v0.scrollX && v2.scrollX > v1.scrollX,
    'touch: a flick pans and glides',
    `${v0.scrollX.toFixed(0)}, ${v1.scrollX.toFixed(0)}, ${v2.scrollX.toFixed(0)}`,
  );
  await h.settle();

  const z0 = (await h.view()).zoom;
  const mid = { x: 195, y: (await nobody()).y };
  await touch('touchStart', [{ x: mid.x - 40, y: mid.y }]);
  await touch('touchStart', [
    { x: mid.x - 40, y: mid.y },
    { x: mid.x + 40, y: mid.y },
  ]);
  for (let i = 1; i <= 4; i++)
    await touch('touchMove', [
      { x: mid.x - 40 - i * 12, y: mid.y },
      { x: mid.x + 40 + i * 12, y: mid.y },
    ]);
  await h.frames(4);
  const pinched = (await h.view()).zoom;
  await touch('touchEnd', []);
  await h.settle();
  const z1 = (await h.view()).zoom;
  await check(
    page,
    pinched > z0 && (await h.feel()).steps.includes(z1),
    'touch: a pinch zooms continuously and settles on a step',
    `${z0}, ${pinched.toFixed(3)} held, ${z1}`,
  );

  // back to the opening view: after the pinch a room can be wider than the phone
  await calm(page);
  await h.home();
  const room = await h.g(() => {
    const c = window.__colony;
    for (const r of c.state.rooms) {
      const p = c.roomPoint(r.id);
      for (const dx of [0, -40, 40, -70, 70]) {
        const q = { x: p.x + dx * c.view.zoom, y: p.y };
        if (q.x < 30 || q.x > 360 || q.y < 160 || q.y > 640) continue;
        const hit = c.scene.hitTest(q.x, q.y);
        if (hit?.kind === 'room' && hit.id === r.id && r.tray < 1) return q;
      }
    }
    return null;
  });
  if (room) {
    const was = await h.roomPoints();
    await page.touchscreen.tap(room.x, room.y);
    await page.waitForTimeout(400);
    const is = await h.roomPoints();
    const worst = Math.max(...was.map((r, i) => Math.hypot(r.x - is[i].x, r.y - is[i].y)));
    await check(
      page,
      (await h.g(() => window.__colony.selection))?.kind === 'room' && worst < 0.01,
      'touch: the bottom sheet moves no room',
      `${worst.toFixed(2)}px`,
    );
    await shot(page, 'phone-panel');
  } else await check(page, false, 'touch: a room is on screen to tap');
  await calm(page);
  await h.frames(3);
  const hover = await h.g(() => window.__colony.feel().hover);
  await check(page, hover === null, 'touch: no hover card');
  say(
    '    phone pan:',
    await frameTimes(page, async () => {
      await touch('touchStart', [{ x: 200, y: bare.y }]);
      const end = Date.now() + 2500;
      for (let i = 0; Date.now() < end; i++)
        await touch('touchMove', [{ x: 200 + Math.sin(i / 9) * 120, y: bare.y }]);
      await touch('touchEnd', []);
    }),
  );
  await wholeShip(page, h, 'phone', (x, y) => page.touchscreen.tap(x, y));
  await browser.close();
}

/** Play one part and keep its lines; a part that throws is a failure, shown with its screen, and the others run. */
async function run(part) {
  const store = { lines: [], page: null };
  await output.run(store, async () => {
    try {
      await part();
    } catch (e) {
      await check(store.page, false, `the ${part.name} part ran to its end`, e.stack);
    }
  });
  return store.lines;
}

// two at once, no more
const [first, second] = await Promise.all([
  run(pointer),
  run(keys).then(async (lines) => [...lines, ...(await run(phone))]),
]);
for (const line of [...first, ...second]) console.log(line);
await output.run({ lines: [], page: null }, async () => {
  await check(null, errors.length === 0, 'no page errors', errors.slice(0, 3).join(' | '));
  console.log(output.getStore().lines[0]);
});
console.log(
  `${failed ? `${failed} FAILED` : 'all passed'} in ${Math.round((Date.now() - started) / 1000)} s`,
);
process.exit(failed ? 1 : 0);
