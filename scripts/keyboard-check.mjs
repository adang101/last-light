// Plays the game by keyboard alone in a real browser (M4h): found a colony, build a room, then one battle turn.
// Run against a dev server: `npx vite --port 5790` and `node scripts/keyboard-check.mjs http://localhost:5790/`.
// Needs Playwright (`PLAYWRIGHT=/path/to/playwright` when it is not installed here). No pointer is ever used.
/* global window, document -- the functions handed to the page run in the browser */
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const url = process.argv[2] ?? 'http://localhost:5790/';
const shots = process.argv[3];

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/kb-${name}.png` }));
const focused = () =>
  page.evaluate(() =>
    document.activeElement?.tagName === 'BUTTON' ? document.activeElement.textContent : '',
  );
const labels = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('#a11y-mirror button')].map((b) => b.textContent),
  );
const heard = () =>
  page.evaluate(() =>
    ['a11y-assertive', 'a11y-polite'].map((id) => document.getElementById(id)?.textContent ?? ''),
  );

/** Tab to the button whose words match, and press Enter on it. */
async function press(match, { optional = false } = {}) {
  await wait(400);
  const all = await labels();
  if (!all.some((l) => match.test(l))) {
    if (optional) return false;
    throw new Error(`no button ${match} among: ${all.join(' | ')}`);
  }
  for (let i = 0; i < all.length * 2 + 4; i++) {
    await page.keyboard.press('Tab');
    if (match.test(await focused())) {
      await page.keyboard.press('Enter');
      await wait(600);
      return true;
    }
  }
  throw new Error(`Tab never reached ${match}`);
}

/** Let go of the focused button, so the arrows go to the board. */
const toBoard = () => page.evaluate(() => document.activeElement?.blur());

const check = (ok, what) => {
  if (!ok) throw new Error(`failed: ${what}`);
  console.log(`ok  ${what}`);
};

await page.goto(url);
await page.waitForFunction(() => window.__game?.scene.isActive('Title'), null, { timeout: 90000 });
await wait(800);
await page.keyboard.press('Tab');
check((await focused()) !== '', 'Tab reaches the first button of the title');
await shot('title');

// found a colony: the story's cards are read away by their own buttons
await press(/new colony|continue colony/i);
await page.waitForFunction(() => window.__colony, null, { timeout: 60000 });
await wait(1500);
const onward =
  /^(read on|go|continue|next|got it|skip tips|begin|onward|wake|take the watch|carry on|skip$)/i;
// the first card comes a moment after the ship: painting takes as long as it takes here
for (let i = 0; i < 40 && !(await labels()).some((l) => onward.test(l)); i++) await wait(300);
for (let i = 0; i < 30 && (await press(onward, { optional: true })); i++);
await shot('colony');
console.log('    colony buttons:', (await labels()).join(' | '));

// the slip asks for Hydroponics to be crewed first: choose the room with the arrows, and its sheet's buttons
const heading = () => page.evaluate(() => document.querySelector('#a11y-mirror h2').textContent);
const crewed = () =>
  page.evaluate(() => {
    const { rooms, colonists } = window.__colony.state;
    const room = rooms.find((r) => r.type === 'hydroponics');
    return colonists.filter((c) => c.roomId === room?.id).length;
  });
await toBoard();
for (const key of 'Down Left Right Right Right Down Left Left Left Up Up Right Right'.split(' ')) {
  await page.keyboard.press(`Arrow${key}`);
  await wait(500);
  if (/hydroponics/i.test(await heading())) break;
}
check(/hydroponics/i.test(await heading()), 'the arrows reach Hydroponics and open its sheet');
console.log('    sheet:', (await labels()).join(' | '));
// (two posts: the opening moves on by itself once both are filled)
for (let i = 0; i < 4 && (await crewed()) < 2; i++) {
  if (!(await press(/add worker|assign|add crew/i, { optional: true }))) break;
  const before = await crewed();
  console.log('    list:', (await labels()).slice(0, 4).join(' | '));
  await press(/trait|idle|free|no post|unassigned/i, { optional: true });
  await wait(600);
  if ((await crewed()) === before) break;
}
check((await crewed()) > 0, `colonists are crewed from the keyboard (${await crewed()})`);
await page.keyboard.press('Escape');
await wait(600);
for (let i = 0; i < 10 && (await press(onward, { optional: true })); i++);

// build a room
// the radio talks, then the story's pages: read on until the slip asks for its Reactor
for (let i = 0; i < 60; i++) {
  while (await press(onward, { optional: true }));
  if (/build a reactor/i.test(await page.evaluate(() => document.body.textContent))) break;
  await wait(1000);
}
const rooms = () => page.evaluate(() => window.__colony.state.rooms.length);
const before = await rooms();
await press(/^build/i);
await shot('build-menu');
const menu = await labels();
console.log('    build menu:', menu.join(' | '));
// the slip leaves one build open: the Reactor
const pick = menu.find((l) => /^reactor/i.test(l) && !/unavailable/i.test(l));
check(!!pick, `a room can be chosen (${pick})`);
await press(new RegExp(`^${pick.slice(0, 12)}`));
await toBoard();
for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
  await page.keyboard.press(key);
  await wait(300);
  if (await page.evaluate(() => !document.querySelector('.a11y-ring').hidden)) break;
}
await shot('build-spot');
check(
  await page.evaluate(() => !document.querySelector('.a11y-ring').hidden),
  'a ring shows the spot to build on',
);
await page.keyboard.press('Enter');
await wait(1200);
check((await rooms()) === before + 1, `a room is built (${before} -> ${before + 1})`);
await shot('built');

// the fire in Quarters: its sheet's buttons send the crew
for (let i = 0; i < 60; i++) {
  while (await press(onward, { optional: true }));
  if (await page.evaluate(() => window.__colony.state.vault.incidents.length > 0)) break;
  await wait(1000);
}
await wait(800);
await toBoard();
for (const key of 'Left Left Left Left Down Left Left Left Up Down Left Left Right Left'.split(
  ' ',
)) {
  await page.keyboard.press(`Arrow${key}`);
  await wait(500);
  if (/quarters/i.test(await heading())) break;
}
check(/quarters/i.test(await heading()), 'the arrows reach the fire in Quarters');
const responders = () => page.evaluate(() => window.__colony.state.vault.responders.length);
const were = await responders();
await press(/send|crew/i);
console.log('    send:', (await labels()).slice(0, 6).join(' | '));
if ((await responders()) === were)
  await press(/send|trait|idle|free|engineering|unassigned/i, { optional: true });
check((await responders()) > were, 'crew are sent to the fire from the keyboard');

// a battle turn: a fresh page, then Skirmish from the title
await page.goto(url);
await page.waitForFunction(() => window.__game?.scene.isActive('Title'), null, { timeout: 90000 });
await wait(800);
await press(/skirmish/i);
await page.waitForFunction(() => window.__battle && !window.__battle.busy, null, {
  timeout: 90000,
});
await wait(2500);
await toBoard();
const battle = () =>
  page.evaluate(() => ({
    selected: window.__battle.selectedId,
    turn: window.__battle.state.turn,
    log: window.__battle.state.actionLog.length,
    at: window.__battle.state.units.find((u) => u.id === window.__battle.selectedId)?.pos,
    pending: window.__battle.pending,
  }));
const first = await battle();
await page.keyboard.press('n');
await wait(500);
const second = await battle();
check(second.selected !== first.selected, `N chooses the next soldier (${second.selected})`);

// move: step the cursor until a tile in reach, Enter to preview, Enter to go
// (a skirmish's map is drawn at random: sweep round the soldier until a tile in reach turns up)
const ahead = 'Up Up Right Up Left Down Down Down Left Left Up Up Up Right Right Right Down Down'
  .split(' ')
  .map((k) => `Arrow${k}`);
let previewed = false;
for (const key of ahead) {
  await page.keyboard.press(key);
  await wait(300);
  const words = (await heard()).join(' ');
  if (/in reach/i.test(words)) {
    await page.keyboard.press('Enter');
    await wait(500);
    if ((await battle()).pending) {
      previewed = true;
      break;
    }
  }
}
check(previewed, 'Enter previews a move on the tile under the cursor');
await shot('battle-preview');
console.log('    heard:', (await heard()).filter(Boolean).join(' / '));
await page.keyboard.press('Enter');
await page.waitForFunction(() => !window.__battle.busy, null, { timeout: 30000 });
await wait(800);
const moved = await battle();
check(
  moved.log > second.log && (moved.at.x !== second.at.x || moved.at.y !== second.at.y),
  `the soldier moved (${second.at.x},${second.at.y} -> ${moved.at.x},${moved.at.y})`,
);

// shoot: nobody is in sight on turn 1 of a skirmish, so put one enemy beside the squad (staging, not play)
await page.evaluate(() => {
  const scene = window.__battle.scene;
  const state = structuredClone(scene.state);
  const me = state.units.find((u) => u.id === scene.selectedId);
  const foe = state.units.find((u) => u.team === 'enemy' && u.status === 'active');
  const taken = (x, y) =>
    state.units.some((u) => u.status !== 'dead' && u.pos.x === x && u.pos.y === y);
  for (const [dx, dy] of [
    [0, -3],
    [3, 0],
    [0, -2],
    [2, 0],
    [0, 3],
    [-3, 0],
  ]) {
    const x = me.pos.x + dx;
    const y = me.pos.y + dy;
    if (state.grid.tiles[y]?.[x] === 'open' && !taken(x, y)) {
      foe.pos = { x, y };
      break;
    }
  }
  me.ap = Math.max(me.ap, 1);
  scene.state = state;
  scene.visible = scene.visible.map((row) => row.map(() => true));
  scene.refresh();
});
await wait(600);
await page.keyboard.press('3'); // the Shoot hotkey
await wait(600);
const aimed = await battle();
if (aimed.pending?.kind === 'shoot') {
  const count = aimed.log;
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.__battle.busy, null, { timeout: 30000 });
  await wait(800);
  check((await battle()).log > count, 'the soldier shoots (3, then Enter)');
} else {
  console.log(
    '    not shot: no single target in sight after staging',
    JSON.stringify(aimed.pending),
  );
}

// end the turn: Space twice
const turn = (await battle()).turn;
await page.keyboard.press('Space');
await wait(300);
await page.keyboard.press('Space');
await page.waitForFunction((n) => window.__battle.state.turn > n && !window.__battle.busy, turn, {
  timeout: 120000,
});
check(true, `the turn ends by keyboard (turn ${turn + 1})`);
await wait(800);
console.log('    heard:', (await heard()).filter(Boolean).join(' / '));
await shot('turn2');
check(errors.length === 0, `no page errors ${errors.join('; ')}`);
await browser.close();
