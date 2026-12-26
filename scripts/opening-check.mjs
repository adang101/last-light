// Plays the whole opening (M4k K4b) from the title in a real browser, twice side by side: with the mouse on a desktop
// and by touch on a phone, with a reload in the middle of each step, then the skip. Run against a dev server:
// `npx vite --port 6606 --strictPort`, then `node scripts/opening-check.mjs http://localhost:6606/ [screenshots]`.
// Needs Playwright (`PLAYWRIGHT=/path/to/playwright` when it is not installed here). Cards, buttons and crew are
// pressed and dragged where they stand; the two ship battles are run on by many ticks a frame with Auto, and the
// hangar is given up by ending turns, both through the same calls the game makes.
/* global window -- the functions handed to the page run in the browser */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const base = process.argv[2] ?? 'http://localhost:6606/';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
let failed = 0;
const errors = [];

async function run(name, viewport, touch) {
  const check = (ok, what, detail = '') => {
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${what}${detail && !ok ? `  (${detail})` : ''}`);
  };
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: touch ? 2 : 1,
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  const url = new URL(base);
  url.search = '?backend=local';
  const started = Date.now();
  await page.goto(url.href);
  const shot = async (file) => {
    if (shots) await page.screenshot({ path: `${shots}/${name}-${file}.png` });
  };
  const wait = (ms) => page.waitForTimeout(ms);
  const press = async (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const targets = () => page.evaluate(() => window.__targets?.() ?? []);
  /** Press the control of that name where it stands. */
  const tap = async (label, timeout = 60_000) => {
    const end = Date.now() + timeout;
    for (;;) {
      const at = (await targets()).find((x) => label.test(x.label) && x.w > 0);
      if (at) {
        await press(at.x + at.w / 2, at.y + at.h / 2);
        await wait(250);
        return true;
      }
      if (Date.now() > end) {
        check(false, `no control ${label}`, (await targets()).map((x) => x.label).join(' | '));
        await shot('stuck');
        return false;
      }
      await wait(200);
    }
  };
  const colony = () =>
    page.evaluate(() => {
      const s = window.__colony.state;
      return {
        step: s.campaign.opening?.step ?? null,
        stage: s.campaign.opening?.stage ?? null,
        chapter: s.campaign.chapter,
        mode: s.campaign.mode,
      };
    });
  const at = async (step, stage, timeout = 120_000) => {
    const ok = await page
      .waitForFunction(
        ([step, stage]) => {
          const o = window.__colony?.state?.campaign?.opening;
          return o?.step === step && (stage === null || o.stage === stage);
        },
        [step, stage],
        { timeout, polling: 200 },
      )
      .then(() => true)
      .catch(() => false);
    check(ok, `reached ${step}${stage === null ? '' : ` ${stage}`}`);
    if (!ok) await shot('stuck');
    return ok;
  };
  /** Turn the pages of the card that is up (or comes) until `button` has been pressed. */
  const read = async (file, button) => {
    await page.waitForFunction(() => window.__colony?.story?.().card, null, { timeout: 90_000 });
    await wait(400);
    await shot(file);
    for (let i = 0; i < 16; i++) {
      const list = (await targets()).map((x) => x.label);
      if (list.some((l) => button.test(l))) return tap(button);
      // the next page, or the button itself where this was the last
      if (!(await tap(new RegExp(`^Next|${button.source}`)))) return false;
      if (!(await page.evaluate(() => window.__colony.story().card))) return true;
    }
    check(false, `the card never offered ${button}`);
    return false;
  };
  const reload = async (label) => {
    const before = await colony();
    await wait(600); // the save goes out
    await page.reload();
    await tap(/New colony|Continue colony/);
    await page.waitForFunction(() => window.__colony?.state, null, { timeout: 90_000 });
    await wait(800);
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
      await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
      await page.mouse.move(to.x, to.y, { steps: 6 });
      await wait(150);
      await page.mouse.up();
    } else {
      const cdp = await context.newCDPSession(page);
      const send = (type, p) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
      await send('touchStart', from);
      for (let i = 1; i <= 10; i++) {
        await send('touchMove', {
          x: from.x + ((to.x - from.x) * i) / 10,
          y: from.y + ((to.y - from.y) * i) / 10,
        });
        await wait(30);
      }
      await wait(150);
      await send('touchEnd');
      await cdp.detach();
    }
    await wait(500);
  };
  /** Drag idle people into a room until `done`. */
  const crew = async (type, done) => {
    for (let tries = 0; tries < 10 && !(await done()); tries++) {
      const pick = await page.evaluate((type) => {
        const c = window.__colony;
        const room = c.state.rooms.find((r) => r.type === type);
        const busy = new Set(c.state.vault.responders.map((r) => r.id));
        const vp = c.viewport;
        const seen = (p) =>
          p && p.x > vp.x + 8 && p.x < vp.x + vp.w - 8 && p.y > vp.y + 90 && p.y < vp.y + vp.h - 90;
        const who = c.state.colonists.filter(
          (x) => x.roomId !== room.id && !busy.has(x.id) && seen(c.colonistPoint(x.id)),
        );
        who.sort((a, b) => Number(a.roomId !== null) - Number(b.roomId !== null));
        return who.length
          ? { from: c.colonistPoint(who[0].id), to: c.roomPoint(room.id) }
          : { from: null, to: c.roomPoint(room.id) };
      }, type);
      if (!pick.from) {
        await wait(1000);
        continue;
      }
      await drag(pick.from, pick.to);
    }
    return done();
  };

  const whole = async () => {
    await tap(/New colony|Continue colony/);
    // step 1: the slip
    await page.waitForFunction(() => window.__colony?.state, null, { timeout: 120_000 });
    await read('01-last-burn', /Take the watch/);
    await at('slip', 0);
    await wait(1500);
    await shot('02-hydroponics');
    await reload('the slip (Hydroponics)');
    check(
      await crew('hydroponics', async () => (await colony()).stage !== 0),
      'Hydroponics is crewed by dragging',
    );
    await read('03-outer-four', /Carry on/);
    await at('slip', 1);
    await wait(1500);
    await shot('04-reactor');
    await reload('the slip (Reactor)');
    // the Outer Four page is told again after a reload
    await read('04b-outer-four-again', /Carry on/);
    await tap(/^Build/);
    // its name is on the left of the row, clear of the width buttons
    const row = (await targets()).find((x) => /^Reactor/.test(x.label) && x.w > 0);
    if (row) await press(row.x + row.w * 0.15, row.y + row.h / 2);
    await wait(600);
    await shot('05-placing');
    for (let i = 0; i < 3 && (await colony()).stage === 1; i++) {
      // press the middle of a spot the game offers, one in view
      const p = await page.evaluate(() => {
        const c = window.__colony;
        const vp = c.viewport;
        const hydro = c.state.rooms.find((r) => r.type === 'hydroponics');
        const quarters = c.state.rooms.find((r) => r.type === 'quarters');
        const a = c.roomPoint(hydro.id);
        const mid = (r) => r.x + r.cells / 2;
        const cell = (a.x - c.roomPoint(quarters.id).x) / (mid(hydro) - mid(quarters));
        return (
          c
            .spots()
            .filter((s) => s.layer === hydro.layer)
            .map((s) => ({ x: a.x + cell * (s.x + 0.5 - mid(hydro)), y: a.y }))
            .find((q) => q.x > vp.x + 12 && q.x < vp.x + vp.w - 12) ?? null
        );
      });
      if (!p) break;
      await press(p.x, p.y);
      await wait(600);
      await shot('05b-placed');
      const confirm = (await targets()).find((x) => /^(Build|Confirm|Place)/.test(x.label));
      if (confirm && (await colony()).stage === 1) {
        await press(confirm.x + confirm.w / 2, confirm.y + confirm.h / 2);
        await wait(600);
      }
    }
    await at('slip', 2, 20_000);
    await wait(2500);
    await shot('06-fire');
    await reload('the slip (fire)');
    await crew('quarters', async () => {
      const n = await page.evaluate(() => window.__colony.state.vault.responders.length);
      return n >= 3 || (await colony()).stage !== 2;
    });
    await shot('07-fighting');
    await at('slip', 3, 90_000);
    await wait(1500);
    await shot('08-news');
    await reload('the slip (news)');
    await read('09-pale', /We don't have half a hull/);
    // step 2: the escape
    await at('escape', null);
    await wait(800);
    await shot('10-order');
    const fight = async (step, file, midReload) => {
      const up = () =>
        page.waitForFunction(() => window.__battle?.session && window.__battle.built, null, {
          timeout: 120_000,
        });
      await up();
      await wait(1500);
      await shot(`${file}a`);
      // unpause, watch a while at speed
      const run = (ticks) =>
        page.evaluate((ticks) => {
          const s = window.__battle;
          const ses = s.session;
          if (!ses.auto) ses.setAuto(true);
          ses.paused = false;
          for (let i = 0; i < ticks && ses.state.result === null; i++) s.onTick(ses.tick());
          return { tick: ses.state.tick, result: ses.state.result };
        }, ticks);
      await run(150);
      await wait(2500);
      await shot(`${file}b`);
      if (midReload) {
        const before = await run(0);
        await page.reload();
        await tap(/New colony|Continue colony/);
        if (step === 'escape') await read(`${file}-again`, /Cast off/);
        else {
          await read(`${file}-jump`, /Carry on/);
          await read(`${file}-again`, /Battle stations/);
        }
        await up();
        const after = await run(0);
        check(
          after.tick >= before.tick - 15,
          `reload in ${step} resumes the fight`,
          `${before.tick} -> ${after.tick}`,
        );
        await wait(800);
      }
      await run(200);
      await wait(2500);
      await shot(`${file}c`);
      let r = await run(200);
      for (let i = 0; i < 60 && r.result === null; i++) r = await run(100);
      check(r.result !== null, `${step} ends`, JSON.stringify(r));
      await wait(5000);
      await shot(`${file}d`);
      await tap(/^Continue$/);
    };
    await read('11-clamp', /Cast off/);
    await fight('escape', '12-escape', true);
    await at('eden', null);
    await wait(1200);
    await shot('13-ending');
    await read('14-jump', /Carry on/);
    await read('15-harrow', /Battle stations/);
    await fight('eden', '16-eden', true);
    // step 4: the hangar
    await at('hangar', null);
    await read('17-hangar', /Fight it/);
    const board = () =>
      page.waitForFunction(() => window.__battle?.tilePoint && window.__battle.state, null, {
        timeout: 120_000,
      });
    await board();
    await wait(2500);
    await shot('18-deck');
    await page.reload();
    await tap(/New colony|Continue colony/);
    await read('18b-hangar-again', /Fight it/);
    await board();
    check(true, 'reload in the hangar comes back to the deck');
    await wait(1500);
    // one turn by hand, then the tests' scripted player fights it out through the same rules
    for (let i = 0; i < 2; i++) {
      const end = (await targets()).find((x) => /End turn|^Confirm/i.test(x.label));
      if (end) await press(end.x + end.w / 2, end.y + end.h / 2);
      await wait(1200);
    }
    await wait(4000);
    const outcome = await page.evaluate(async () => {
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
    check(outcome !== 'ongoing', 'the hangar fight ends', outcome);
    await wait(1500);
    await shot('19-debrief');
    await tap(/Return to the colony|Back to the Ember/, 120_000);
    // step 5: the lances
    await at('lances', null);
    await read('20-lances', /Choose/);
    await wait(1200);
    await shot('21-choose');
    await reload('the lances');
    await read('21b-lances-again', /Choose/);
    await wait(11_000);
    await shot('22-bridge-button');
    await tap(/Let the Bridge choose/);
    await at('orbit', null);
    await wait(1000);
    await shot('23-chosen');
    await reload('first orbit');
    await read('24-orbit', /^Begin$/);
    await page.waitForFunction(() => window.__colony.state.campaign.mode === 'story', null, {
      timeout: 30_000,
    });
    await wait(1500);
    await shot('25-chapter-one');
    const end = await colony();
    check(end.chapter === 1 && end.step === null, 'chapter 1 begins', JSON.stringify(end));
  };
  // SKIP_ONLY=1: the skip alone, as an account that has finished
  if (process.env.SKIP_ONLY) {
    await page.evaluate(() => window.localStorage.setItem('lastlight.opening.done', '1'));
  } else await whole();
  // the skip from the middle of a step, pressed twice
  const fresh = async () => {
    await page.evaluate(() => {
      for (const k of Object.keys(window.localStorage))
        if (/^lastlight\.(save|story)\./.test(k)) window.localStorage.removeItem(k);
    });
    await page.reload();
    await tap(/New colony|Continue colony/);
  };
  await fresh();
  await read('25b-last-burn', /Take the watch/);
  await at('slip', 0);
  await wait(800);
  await tap(/Skip the opening/);
  check((await colony()).step === 'slip', 'one press of skip asks first');
  await tap(/Skip to orbit/);
  await at('orbit', null);

  // a new colony on an account that has finished is offered it at once
  await page.evaluate(() => {
    for (const k of Object.keys(window.localStorage))
      if (k.startsWith('lastlight.save.') || k.startsWith('lastlight.story.'))
        window.localStorage.removeItem(k);
  });
  await page.reload();
  await tap(/New colony|Continue colony/);
  await read('26-skip-offer', /Skip to orbit/);
  await at('orbit', null);
  await read('27-orbit-skipped', /^Begin$/);
  await page.waitForFunction(() => window.__colony.state.campaign.chapter === 1, null, {
    timeout: 30_000,
  });
  check(true, 'the skip reaches chapter 1');
  console.log(`${name}: ${Math.round((Date.now() - started) / 1000)} s`);
  await context.close();
}

await Promise.all([
  run('desktop', { width: 1280, height: 800 }, false),
  run('phone', { width: 390, height: 844 }, true),
]).catch((e) => {
  failed++;
  console.log(`FAIL the run stopped: ${e.message}`);
});
for (const e of errors) console.log(`page error: ${e}`);
await browser.close();
process.exit(failed || errors.length ? 1 : 0);
