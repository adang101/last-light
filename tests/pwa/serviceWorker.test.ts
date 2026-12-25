/** The built service worker: a cache per build, the old ones removed, and still a game to run offline afterwards. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { stampServiceWorker } from '../../scripts/serviceWorkerStamp';

const ROOT = 'https://example.test/game/';
const made: string[] = [];
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** A built site with one main script, stamped; returns its service worker's source. */
function build(main: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'll-sw-'));
  made.push(dir);
  mkdirSync(join(dir, 'assets'));
  mkdirSync(join(dir, 'pixel'));
  writeFileSync(join(dir, 'index.html'), main);
  writeFileSync(join(dir, `assets/${main}.js`), main);
  writeFileSync(join(dir, 'assets/showcase-x.js'), 'x');
  writeFileSync(join(dir, 'pixel/unit.png'), 'png');
  writeFileSync(join(dir, 'sw.js'), readFileSync('public/sw.js', 'utf8'));
  stampServiceWorker(dir);
  return readFileSync(join(dir, 'sw.js'), 'utf8');
}

type Store = Map<string, Map<string, string>>;

/** Run a worker's install and activate over the caches a browser holds. */
async function install(source: string, store: Store): Promise<void> {
  const url = (r: unknown) => (typeof r === 'string' ? r : (r as { url: string }).url);
  const cache = (entries: Map<string, string>) => ({
    addAll: async (list: string[]) => list.forEach((u) => entries.set(u, `fresh ${u}`)),
    keys: async () => [...entries.keys()].map((u) => ({ url: u })),
    match: async (r: unknown) => entries.get(url(r)),
    put: async (r: unknown, body: string) => void entries.set(url(r), body),
  });
  const caches = {
    open: async (name: string) => {
      if (!store.has(name)) store.set(name, new Map());
      return cache(store.get(name)!);
    },
    keys: async () => [...store.keys()],
    delete: async (name: string) => store.delete(name),
  };
  const on = new Map<string, (e: unknown) => void>();
  const self = {
    location: `${ROOT}sw.js`,
    addEventListener: (type: string, fn: (e: unknown) => void) => on.set(type, fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  new Function('self', 'caches', source)(self, caches);
  for (const type of ['install', 'activate']) {
    let work: Promise<unknown> = Promise.resolve();
    on.get(type)!({ waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  }
}

describe('the service worker of a build', () => {
  it('is named for its build, and the same build for the same files', () => {
    const name = (sw: string) => /^const BUILD = '(\w+)';$/m.exec(sw)![1];
    expect(name(build('main-a'))).toBe(name(build('main-a')));
    expect(name(build('main-a'))).not.toBe(name(build('main-b')));
  });

  it('removes the old caches, carries over what is still its own, and leaves others alone', async () => {
    const store: Store = new Map([
      [
        'last-light-v1',
        new Map([
          [`${ROOT}assets/main-old.js`, 'old'],
          [`${ROOT}pixel/unit.png`, 'seen'],
        ]),
      ],
      ['another-app', new Map([['x', 'y']])],
    ]);
    await install(build('main-b'), store);
    const names = [...store.keys()].filter((n) => n.startsWith('last-light-'));
    expect(names).toHaveLength(1);
    expect(names[0]).not.toBe('last-light-v1');
    expect(store.has('another-app')).toBe(true);
    const held = store.get(names[0]!)!;
    // the art is fetched at install, so it is there offline whether or not an older cache held it
    expect([...held.keys()].sort()).toEqual(
      [ROOT, `${ROOT}assets/main-b.js`, `${ROOT}pixel/unit.png`].sort(),
    );
    expect(held.get(`${ROOT}pixel/unit.png`)).toBe(`fresh ${ROOT}pixel/unit.png`);
  });
});
