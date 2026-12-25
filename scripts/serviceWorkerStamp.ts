/**
 * After a build, writes into the built `sw.js` which build it is and what it is made of, so that each deploy has a
 * cache of its own and the service worker can clear out the old ones.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir: string, under = ''): string[] =>
  readdirSync(join(dir, under)).flatMap((name) => {
    const path = under ? `${under}/${name}` : name;
    return statSync(join(dir, path)).isDirectory() ? walk(dir, path) : [path];
  });

/**
 * Needed to play without a network: the page, its scripts, styles and fonts, the pixel art and the icons. Not the
 * showcase page's, nor the old font format.
 */
const core = (file: string): boolean =>
  (/^assets\/.*\.(js|css|woff2)$/.test(file) && !/\/showcase-/.test(file)) ||
  /^pixel\//.test(file) ||
  /^(manifest\.webmanifest|icon[^/]*)$/.test(file);

export function stampServiceWorker(dir: string): void {
  const files = walk(dir)
    .filter((f) => f !== 'sw.js')
    .sort();
  const hash = createHash('sha256');
  for (const f of files)
    hash
      .update(f)
      .update('\0')
      .update(readFileSync(join(dir, f)));
  const lines: Record<string, string> = {
    BUILD: `'${hash.digest('hex').slice(0, 12)}'`,
    CORE: JSON.stringify(['./', ...files.filter(core).map((f) => `./${f}`)]),
    FILES: JSON.stringify(['./', ...files.map((f) => `./${f}`)]),
  };
  const path = join(dir, 'sw.js');
  let sw = readFileSync(path, 'utf8');
  for (const [name, value] of Object.entries(lines)) {
    const line = new RegExp(`^const ${name} = [^;]*;`, 'm');
    if (!line.test(sw)) throw new Error(`sw.js has no line for ${name}`);
    sw = sw.replace(line, () => `const ${name} = ${value};`);
  }
  writeFileSync(path, sw);
}
