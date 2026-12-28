// Plays the whole opening (M4k K4b) in a real browser, in parts that run side by side: each step with the mouse on a
// desktop and by touch on a phone, with a reload in the middle of it, then the skip, and the whole opening once by
// keyboard alone. Three browsers at most. Run against a dev server:
// `npx vite --port 6606 --strictPort`, then `node scripts/opening-check.mjs http://localhost:6606/ [screenshots]`.
// Needs Playwright (`PLAYWRIGHT=/path/to/playwright` when it is not installed here). A part starts at its step by the
// dev link; the slip and the keyboard walk start at the title. Cards, buttons and crew are pressed and dragged where
// they stand; the ship battles are run on by many ticks a frame with Auto and the hangar is finished by the tests'
// scripted player, both through the calls the game itself makes. `ONLY=eden,keys` runs some parts.
/* global window, document, requestAnimationFrame -- the functions handed to the page run in the browser */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const base = process.argv[2] ?? 'http://localhost:6606/';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const DEVICES = {
  desktop: { viewport: { width: 1280, height: 800 } },
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, // prettier-ignore
};
let failed = 0;
const errors = [];
const started = Date.now();

/** A page and what a part does with it. `keys`: everything is pressed from the keyboard. */
async function open(browser, name, device, keys = false) {
  const context = await browser.newContext(DEVICES[device]);
  const page = await context.newPage();
  page.setDefaultTimeout(150_000);
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  const touch = device === 'phone';
  const wait = (ms) => page.waitForTimeout(ms);
  const check = (ok, what, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${detail && !ok ? `  (${detail})` : ''}`);
  };
  const shot = async (file) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}-${file}.png` });
  };
  const goto = async (query = '') => {
    const url = new URL(base);
    url.search = `?backend=local${query}`;
    await page.goto(url.href);
  };
  const press = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const targets = () => page.evaluate(() => window.__targets?.() ?? []);
  const find = async (label) => (await targets()).find((x) => label.test(x.label) && x.w > 0);
  // only a button has the focus: the page's body holds every label at once
  const focused = () =>
    page.evaluate(() =>
      document.activeElement?.tagName === 'BUTTON' ? document.activeElement.textContent : '',
    );
  const frames = () =>
    page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
  /** Press the control of that name: where it stands, or with Tab and Enter. */
  const tap = async (label, timeout = 90_000) => {
    const end = Date.now() + timeout;
    for (;;) {
      let at = await find(label);
      if (at) {
        if (!keys) {
          // a control made this instant is not live until the game's next frame: press what is there after two
          await frames();
          at = (await find(label)) ?? at;
          await press(at.x + at.w / 2, at.y + at.h / 2);
          await wait(200);
          return true;
        }
        const all = (await targets()).length;
        for (let i = 0; i < all * 2 + 4; i++) {
          await page.keyboard.press('Tab');
          if (label.test(await focused())) {
            await page.keyboard.press('Enter');
            await wait(250);
            return true;
          }
        }
      }
      if (Date.now() > end) {
        const list = (await targets()).map((x) => x.label).join(' | ');
        await shot('stuck');
        throw new Error(`no control ${label} among: ${list}`);
      }
      await wait(200);
    }
  };
  const colony = () =>
    page.evaluate(() => {
      const c = window.__colony.state.campaign;
      return { step: c.opening?.step ?? null, stage: c.opening?.stage ?? null, chapter: c.chapter };
    });
  const at = async (step, stage = null) => {
    await page.waitForFunction(
      ([step, stage]) => {
        const o = window.__colony?.state?.campaign?.opening;
        return o?.step === step && (stage === null || o.stage === stage);
      },
      [step, stage],
      { polling: 200 },
    );
    check(true, `reached ${step}${stage === null ? '' : ` ${stage}`}`);
  };
  const cardUp = () => page.waitForFunction(() => window.__colony?.story?.().card);
  /** Get through the card: every page where `turn`, else by Skip, then the button named. */
  const card = async (file, button, turn = false) => {
    await cardUp();
    await wait(300);
    await shot(file);
    // the next card may come the moment this one goes: told apart by its id
    const which = () => page.evaluate(() => window.__colony?.story?.().card ?? null);
    const mine = await which();
    for (let i = 0; i < 16; i++) {
      if (await find(button)) return tap(button);
      const skip = !turn && (await find(/^Skip$/));
      await tap(skip ? /^Skip$/ : new RegExp(`^Next|${button.source}`));
      if ((await which()) !== mine) return true;
    }
    throw new Error(`the card never offered ${button}`);
  };
  const resume = async () => {
    await tap(/New colony|Continue colony/);
    await page.waitForFunction(() => window.__colony?.state);
  };
  const reload = async (label) => {
    const before = await colony();
    await wait(500); // the save goes out
    await page.reload();
    await resume();
    const after = await colony();
    check(
      after.step === before.step && after.stage === before.stage,
      `reload in ${label} resumes there`,
      `${JSON.stringify(before)} -> ${JSON.stringify(after)}`,
    );
  };
  const drag = async (from, to) => {
    if (!touch) {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await wait(100);
      await page.mouse.up();
    } else {
      const cdp = await context.newCDPSession(page);
      const send = (type, p) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      await send('touchStart', from);
      for (let i = 1; i <= 8; i++) {
        await send('touchMove', {
          x: from.x + ((to.x - from.x) * i) / 8,
          y: from.y + ((to.y - from.y) * i) / 8,
        });
        await wait(20);
      }
      await wait(100);
      await send('touchEnd');
      await cdp.detach();
    }
    await wait(300);
  };
  const labels = async () => (await targets()).map((x) => x.label);
  return { page, context, labels, check, shot, goto, tap, find, wait, colony, at, card, cardUp, resume, reload, drag, press, keys }; // prettier-ignore
}

/**
 * Press Zoom. A room's sheet hides the button on a phone, and a press that lands late on a loaded machine can open one
 * at any moment: whatever sheet is up is closed first, for as long as the button is being looked for.
 */
async function pressZoom(p) {
  const end = Date.now() + 20_000;
  while (Date.now() < end) {
    if (await p.find(/^Close$/)) {
      await p.tap(/^Close$/, 20_000);
      await p.wait(400);
    } else if (await p.find(/^Zoom/)) break;
    else await p.wait(200);
  }
  await p.tap(/^Zoom/, 1); // there now, or this says what stands in its place
}

/** Out to all of her with the Zoom button, then press the room: the view closes in on it. */
async function closeInOn(p, type) {
  const zoom = () => p.page.evaluate(() => window.__colony.scene.view.zoom);
  const near = await zoom();
  // from a view already far out the first press comes back in, and the second goes out
  for (let i = 0; i < 2 && !((await zoom()) < near * 0.5); i++) {
    await pressZoom(p);
    await p.wait(900); // the flight there
  }
  const at = await p.page.evaluate((type) => {
    const c = window.__colony;
    return c.roomPoint(c.state.rooms.find((r) => r.type === type).id);
  }, type);
  await p.press(at.x, at.y);
  await p.wait(900);
}

/** Drag idle people into a room until `done`. */
async function crew(p, type, done) {
  for (let tries = 0; tries < 12 && !(await done()); tries++) {
    // a miss pans the ship, perhaps away from everyone
    if (tries > 0) await closeInOn(p, type);
    const pick = await p.page.evaluate((type) => {
      const c = window.__colony;
      const room = c.state.rooms.find((r) => r.type === type);
      const busy = new Set(c.state.vault.responders.map((r) => r.id));
      const vp = c.viewport;
      const seen = (q) =>
        q && q.x > vp.x + 8 && q.x < vp.x + vp.w - 8 && q.y > vp.y + 90 && q.y < vp.y + vp.h - 90;
      const who = c.state.colonists.filter(
        (x) => x.roomId !== room.id && !busy.has(x.id) && seen(c.colonistPoint(x.id)),
      );
      who.sort((a, b) => Number(a.roomId !== null) - Number(b.roomId !== null));
      return { from: who[0] ? c.colonistPoint(who[0].id) : null, to: c.roomPoint(room.id) };
    }, type);
    if (pick.from) await p.drag(pick.from, pick.to);
    else await p.wait(600);
  }
  return done();
}

/** Press a build spot the game offers, one in view. */
async function place(p) {
  const at = await p.page.evaluate(() => {
    const c = window.__colony;
    const vp = c.viewport;
    const hydro = c.state.rooms.find((r) => r.type === 'hydroponics');
    const quarters = c.state.rooms.find((r) => r.type === 'quarters');
    const a = c.roomPoint(hydro.id);
    const mid = (r) => r.x + r.cells / 2;
    const cell = (a.x - c.roomPoint(quarters.id).x) / (mid(hydro) - mid(quarters));
    return c
      .spots()
      .filter((s) => s.layer === hydro.layer)
      .map((s) => ({ x: a.x + cell * (s.x + 0.5 - mid(hydro)), y: a.y }))
      .find((q) => q.x > vp.x + 12 && q.x < vp.x + vp.w - 12);
  });
  await p.press(at.x, at.y);
}

const battleUp = (p) =>
  p.page.waitForFunction(() => window.__battle?.session && window.__battle.built);
/** Run the fight on by many ticks a frame, the captain giving the orders. */
const run = (p, ticks) =>
  p.page.evaluate((ticks) => {
    const s = window.__battle;
    const ses = s.session;
    if (!ses.auto) ses.setAuto(true);
    ses.paused = false;
    for (let i = 0; i < ticks && ses.state.result === null; i++) s.onTick(ses.tick());
    return { tick: ses.state.tick, result: ses.state.result };
  }, ticks);
async function finishFight(p, step, file) {
  let r = await run(p, 200);
  for (let i = 0; i < 60 && r.result === null; i++) r = await run(p, 100);
  p.check(r.result !== null, `${step} ends`, JSON.stringify(r));
  await p.wait(2500);
  await p.shot(`${file}-result`);
  await p.tap(/^Continue$/);
}

const deckUp = (p) =>
  p.page.waitForFunction(() => window.__battle?.tilePoint && window.__battle.state);
/** The tests' scripted player fights the deck out through the battle's own rules. */
const finishDeck = (p) =>
  p.page.evaluate(async () => {
    const { createFairPlayer } = await import('/tests/battle/fairBot.ts');
    const { applyAction } = await import('/src/shared/battle/index.ts');
    const scene = window.__battle.scene;
    let state = scene.state;
    const player = createFairPlayer();
    for (let i = 0; i < 600 && state.outcome === 'ongoing'; i++) {
      const next = applyAction(state, player(state) ?? { type: 'endTurn' });
      if (!next.ok) break;
      state = next.state;
    }
    scene.state = state;
    scene.showEnd();
    return state.outcome;
  });

const slipRooms = (p) =>
  p.page.evaluate(() => window.__colony.state.rooms.map((r) => r.type).join());

const PARTS = {
  async slip(p) {
    await p.goto();
    await p.resume();
    await p.card('01-last-burn', /Take the watch/, true);
    await p.at('slip', 0);
    await p.wait(600);
    await p.shot('02-hydroponics');
    p.check(!(await slipRooms(p)).includes('reactor'), 'no Reactor stands in the slip yet');
    p.check(!(await p.find(/Collect all|Restore deck|^Map|^Ship/)), 'the slip is bare');
    await p.reload('the slip (Hydroponics)');
    p.check(
      await crew(p, 'hydroponics', async () => (await p.colony()).stage !== 0),
      'Hydroponics is crewed by dragging',
    );
    await p.card('03-outer-four', /Carry on/);
    await p.at('slip', 1);
    await p.wait(600);
    await p.shot('04-reactor');
    await p.reload('the slip (Reactor)');
    await p.card('04b-outer-four-again', /Carry on/);
    await p.tap(/^Build/);
    await p.wait(300);
    // its name is on the left of the row, clear of the width buttons
    const row = await p.find(/^Reactor/);
    await p.press(row.x + row.w * 0.15, row.y + row.h / 2);
    await p.wait(400);
    await p.shot('05-placing');
    await place(p);
    await p.at('slip', 2);
    await p.wait(1200);
    await p.shot('06-fire');
    await p.reload('the slip (fire)');
    await crew(p, 'quarters', async () => {
      const n = await p.page.evaluate(() => window.__colony.state.vault.responders.length);
      return n >= 3 || (await p.colony()).stage !== 2;
    });
    await p.shot('07-fighting');
    await p.at('slip', 3);
    await p.wait(1000);
    await p.shot('08-news');
    await p.reload('the slip (news)');
    await p.card('09-pale', /We don't have half a hull/);
    await p.at('escape');
    await p.wait(500);
    await p.shot('10-order');
  },

  async escape(p) {
    await p.goto('&opening=escape');
    await p.card('11-clamp', /Cast off/);
    await battleUp(p);
    await p.wait(1000);
    await p.shot('12-escape-a');
    await run(p, 150);
    await p.wait(1500);
    await p.shot('12-escape-b');
    const before = await run(p, 0);
    await p.page.reload();
    await p.resume();
    await p.card('12-escape-again', /Cast off/);
    await battleUp(p);
    const after = await run(p, 0);
    p.check(after.tick >= before.tick - 15, 'reload in escape resumes the fight', `${before.tick} -> ${after.tick}`); // prettier-ignore
    await finishFight(p, 'escape', '12-escape');
    await p.at('eden');
    await p.wait(800);
    await p.shot('13-ending');
  },

  async eden(p) {
    await p.goto('&opening=eden');
    await p.card('14-jump', /Carry on/);
    await p.card('15-harrow', /Battle stations/);
    await battleUp(p);
    await run(p, 150);
    await p.wait(1500);
    await p.shot('16-eden-a');
    const before = await run(p, 0);
    await p.page.reload();
    await p.resume();
    await p.card('16-eden-jump', /Carry on/);
    await p.card('16-eden-again', /Battle stations/);
    await battleUp(p);
    const after = await run(p, 0);
    p.check(after.tick >= before.tick - 15, 'reload in eden resumes the fight', `${before.tick} -> ${after.tick}`); // prettier-ignore
    await run(p, 300);
    await p.wait(1500);
    await p.shot('16-eden-b');
    await finishFight(p, 'eden', '16-eden');
    await p.at('hangar');
  },

  async hangar(p) {
    await p.goto('&opening=hangar');
    await p.card('17-hangar', /Fight it/, true);
    await deckUp(p);
    await p.wait(1500);
    await p.shot('18-deck');
    await p.page.reload();
    await p.resume();
    await p.card('18b-hangar-again', /Fight it/);
    await deckUp(p);
    p.check(true, 'reload in the hangar comes back to the deck');
    await p.wait(800);
    const outcome = await finishDeck(p);
    p.check(outcome !== 'ongoing', 'the hangar fight ends', outcome);
    await p.wait(800);
    await p.shot('19-debrief');
    await p.tap(/Return to the colony|Back to the Ember/);
    await p.at('lances');
  },

  async lances(p) {
    await p.goto('&opening=lances');
    await p.card('20-lances', /^Choose$/);
    await p.wait(800);
    await p.shot('21-choose');
    await p.reload('the lances');
    await p.card('21b-lances-again', /^Choose$/);
    await p.tap(/Let the Bridge choose/); // offered after ten seconds
    await p.at('orbit');
    await p.wait(600);
    await p.shot('23-chosen');
    await p.reload('first orbit');
    await p.card('24-orbit', /^Begin$/);
    await p.page.waitForFunction(() => window.__colony.state.campaign.mode === 'story');
    await p.wait(1000);
    await p.shot('25-chapter-one');
    const end = await p.colony();
    p.check(end.chapter === 1 && end.step === null, 'chapter 1 begins', JSON.stringify(end));
  },

  async skip(p) {
    // from the middle of a step, pressed twice
    await p.goto('&opening=slip');
    await p.at('slip', 0);
    await p.tap(/Skip the opening/);
    p.check((await p.colony()).step === 'slip', 'one press of skip asks first');
    await p.tap(/Skip to orbit/);
    await p.at('orbit');
    await p.card('27-orbit-skipped', /^Begin$/);
    await p.page.waitForFunction(() => window.__colony.state.campaign.chapter === 1);
    // a new colony: an account that has finished is offered the skip at once, by its saves alone
    await p.wait(800);
    await p.page.evaluate(() => {
      const keep = window.localStorage.getItem('lastlight.save.2');
      window.localStorage.clear();
      window.localStorage.setItem('lastlight.save.2', keep);
    });
    await p.goto();
    await p.resume();
    await p.cardUp();
    await p.card('26-skip-offer', /Skip to orbit/);
    await p.at('orbit');
    p.check(true, 'the saves offer the skip');
  },

  /** The whole opening with Tab, Enter, Space and the arrows. */
  async keys(p) {
    const key = (k) => p.page.keyboard.press(k);
    const heading = () =>
      p.page.evaluate(() => document.querySelector('#a11y-mirror h2').textContent);
    /** Walk the ship's cursor until the room named is under it. */
    const walkTo = async (name) => {
      await p.page.evaluate(() => document.activeElement?.blur());
      const way = 'Down Left Right Right Right Down Left Left Left Up Up Right Right Down Left Left Left Left Down Left Left Up Down Left Left Right Left'; // prettier-ignore
      for (const k of way.split(' ')) {
        await key(`Arrow${k}`);
        await p.wait(250);
        if (name.test(await heading())) return true;
      }
      return false;
    };
    await p.goto();
    await p.resume();
    await p.card('k-last-burn', /Take the watch/);
    await p.at('slip', 0);
    await p.wait(600);
    p.check(await walkTo(/hydroponics/i), 'the arrows reach Hydroponics');
    for (let i = 0; i < 4 && (await p.colony()).stage === 0; i++) {
      await p.tap(/add worker|assign|add crew/i, 20_000);
      await p.tap(/trait|idle|free|no post|unassigned/i, 20_000);
      await p.wait(400);
    }
    p.check((await p.colony()).stage > 0, 'colonists are crewed from the keyboard');
    await p.card('k-outer-four', /Carry on/);
    await p.at('slip', 1);
    await p.tap(/^build/i);
    await p.tap(/^Reactor/);
    await p.page.evaluate(() => document.activeElement?.blur());
    for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
      await key(k);
      await p.wait(250);
      if (await p.page.evaluate(() => !document.querySelector('.a11y-ring').hidden)) break;
    }
    await key('Enter');
    await p.at('slip', 2);
    await p.wait(500);
    p.check(await walkTo(/quarters/i), 'the arrows reach the fire');
    // Hale is there already: it takes the player's own people to put it out
    const hands = () =>
      p.page.evaluate(() => window.__colony.state.vault.responders.filter((r) => r.id).length);
    for (let i = 0; i < 3 && (await hands()) < 2 && (await p.colony()).stage === 2; i++) {
      await p.tap(/send crew|^send|add crew/i, 20_000);
      if ((await hands()) < 2) {
        const list = (await p.labels()).find((l) => /trait|idle|free|no post|unassigned|engineering/i.test(l)); // prettier-ignore
        console.log(`     keys: fire list: ${(await p.labels()).slice(0, 8).join(' | ')}`);
        if (list) await p.tap(/trait|idle|free|no post|unassigned|engineering/i, 20_000);
      }
    }
    p.check((await hands()) >= 2, 'crew are sent to the fire from the keyboard');
    await p.at('slip', 3);
    await p.card('k-pale', /half a hull/);
    for (const [step, name, button] of [
      ['escape', 'k-clamp', /Cast off/],
      ['eden', 'k-harrow', /Battle stations/],
    ]) {
      await p.at(step);
      if (step === 'eden') await p.card('k-jump', /Carry on/);
      await p.card(name, button);
      await battleUp(p);
      await p.tap(/^Auto/);
      await key('Space');
      await finishFight(p, step, `k-${step}`);
    }
    await p.at('hangar');
    await p.card('k-hangar', /Fight it/);
    await deckUp(p);
    await p.wait(800);
    // the next Marine, a tile under the cursor, a move: then the scripted player
    await p.page.evaluate(() => document.activeElement?.blur());
    const moved = () => p.page.evaluate(() => window.__battle.state.actionLog.length > 0);
    await key('n');
    // walk the board's cursor out from the Marine until a move is taken: Enter previews, Enter again moves
    for (const k of 'Up Up Right Up Left Down Down Down Right Right Right'.split(' ')) {
      await key(`Arrow${k}`);
      await p.wait(300);
      await key('Enter');
      await p.wait(300);
      await key('Enter');
      await p.wait(900);
      if (await moved()) break;
    }
    p.check(await moved(), 'a Marine is moved from the keyboard');
    await p.wait(1500);
    await finishDeck(p);
    await p.tap(/Return to the colony|Back to the Ember/);
    await p.at('lances');
    await p.card('k-lances', /^Choose$/);
    await p.tap(/Let the Bridge choose/);
    await p.at('orbit');
    await p.card('k-orbit', /^Begin$/);
    await p.page.waitForFunction(() => window.__colony.state.campaign.chapter === 1);
    p.check(true, 'the keyboard alone reaches chapter 1');
  },
};

// the longest first, so that the three browsers finish together
const jobs = [
  ['keys', 'desktop'],
  ['slip', 'desktop'],
  ['slip', 'phone'],
  ...['eden', 'escape', 'hangar', 'lances', 'skip'].flatMap((part) => [
    [part, 'desktop'],
    [part, 'phone'],
  ]),
].filter(([part]) => !process.env.ONLY || process.env.ONLY.split(',').includes(part));

async function worker() {
  const browser = await chromium.launch({
    args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
  });
  while (jobs.length > 0) {
    const [part, device] = jobs.shift();
    const name = `${part}-${device}`;
    const from = Date.now();
    let p;
    try {
      p = await open(browser, name, device, part === 'keys');
      await PARTS[part](p);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}: the part stopped: ${e.message.split('\n')[0].slice(0, 300)}`);
      await p?.shot('stuck').catch(() => {});
    }
    await p?.context.close();
    console.log(`     ${name}: ${Math.round((Date.now() - from) / 1000)} s`);
  }
  await browser.close();
}

await Promise.all([worker(), worker(), worker()]);
for (const e of errors) console.log(`page error: ${e}`);
console.log(`${failed} failed, ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(failed || errors.length ? 1 : 0);
