// Large text in a real browser (M4h): on the colony view and the war table, with a strike warning up, no two controls
// may lie across each other. Run against a dev server:
//   PLAYWRIGHT=/path/to/playwright node scripts/large-text-check.mjs http://localhost:5790/ [screenshot dir]
/* global window, document -- the functions handed to the page run in the browser */
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const url = process.argv[2] ?? 'http://localhost:5790/';
const shots = process.argv[3];

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
let failed = false;

for (const font of ['0', '1']) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((legible) => {
    localStorage.setItem('lastlight.textSize', '1.5');
    localStorage.setItem('lastlight.legibleFont', legible);
  }, font);
  const enter = async (query) => {
    await page.goto(new URL(`?backend=local&${query}`, url).href);
    // (the Act II link waits at the title for a slot to be entered; the opening's goes straight in)
    await page.waitForFunction(() => window.__colony || window.__game?.scene.isActive('Title'), null, { timeout: 90000 }); // prettier-ignore
    await page.evaluate(() => {
      if (!window.__colony) window.__game.scene.getScene('Title').scene.start('Colony');
    });
    await page.waitForFunction(() => window.__colony, null, { timeout: 90000 });
  };
  await enter('story=act2');
  await page.waitForTimeout(1500);

  // an Act II colony with a strike on its way, laid over the new one (never saved past the next sync)
  const stage = () =>
    page.evaluate(async () => {
      const { deserializeColony } = await import('/src/shared/colony/index.ts');
      const raw = await (await fetch('/tests/calls/fixtures/v12-act2-ch7.json?raw')).text();
      const json = raw.startsWith('export default')
        ? JSON.parse(raw.slice('export default '.length).replace(/;?\s*(\/\/.*)?$/s, ''))
        : raw;
      const s = deserializeColony(json);
      const now = window.__colony.state.minute;
      s.missions = [];
      s.campaign.attacks = {};
      const hex = Object.keys(s.eden.hexes).find((k) => k !== '0,0');
      s.aegis.attacks = [
        {
          id: 'a1',
          status: 'warning',
          tier: 2,
          hex,
          dueAt: now,
          landAt: now + 40,
          choice: 'none',
          soldierIds: [],
          garrison: 40,
          garrisonSize: 6,
          battleSeed: 7,
          contactAt: null,
          openedAt: null,
        },
      ];
      window.__colony.patch((st) => Object.assign(st, s, { seed: st.seed, minute: now }));
      window.__colony.refreshHud();
    });

  /** Read the story's cards away: they cover everything. */
  const quiet = async () => {
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(500);
      const pressed = await page.evaluate(() => {
        const b = [...document.querySelectorAll('#a11y-mirror button')].find((x) =>
          /^(next|read on|go|continue|take the watch)$/i.test(x.textContent),
        );
        b?.click();
        return !!b;
      });
      if (!pressed) return;
    }
  };

  const overlaps = () =>
    page.evaluate(() => {
      const boxes = window.__mirror
        .read()
        .actions.map((a) => ({ label: a.label.slice(0, 40), r: a.rect() }))
        .filter((a) => a.r && a.r.w > 0);
      const inside = (a, b) =>
        a.x >= b.x - 1 &&
        a.y >= b.y - 1 &&
        a.x + a.w <= b.x + b.w + 1 &&
        a.y + a.h <= b.y + b.h + 1;
      const out = [];
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) {
          const w = Math.min(a.r.x + a.r.w, b.r.x + b.r.w) - Math.max(a.r.x, b.r.x);
          const h = Math.min(a.r.y + a.r.h, b.r.y + b.r.h) - Math.max(a.r.y, b.r.y);
          // (a card's own buttons lie inside it)
          if (w > 1.5 && h > 1.5 && !inside(a.r, b.r) && !inside(b.r, a.r))
            out.push(`${a.label} / ${b.label}`);
        }
      });
      return out;
    });

  const judge = async (name) => {
    const bad = await overlaps();
    const seen = await page.evaluate(() =>
      window.__mirror
        .read()
        .actions.filter((a) => a.rect())
        .map((a) => a.label.slice(0, 24)),
    );
    console.log(`    ${seen.join(' | ')}`);
    // a screen with almost nothing on it would pass: the tabs and a few controls must be there
    if (seen.length < 8) bad.push('too little on screen to judge');
    if (shots) await page.screenshot({ path: `${shots}/lt-${name}-${font}.png` });
    console.log(`${bad.length ? 'FAIL' : 'ok '} ${name}, legible ${font}: ${bad.join('; ')}`);
    failed ||= bad.length > 0;
  };
  for (const tab of ['colony', 'map']) {
    await quiet();
    await page.evaluate((t) => window.__colony.setTab(t), tab);
    await page.waitForTimeout(tab === 'map' ? 2500 : 700);
    await stage();
    await quiet();
    await stage();
    await page.waitForTimeout(900);
    await quiet();
    await page.waitForTimeout(900);
    await judge(tab);
  }
  // the opening's first task, with the radio speaking under it
  await enter('opening=slip');
  await quiet();
  await page.waitForTimeout(900);
  await judge('opening');
  if (errors.length) console.log(errors.slice(0, 3));
  failed ||= errors.length > 0;
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
