import { describe, expect, it } from 'vitest';
import { ARMOR, BOSSES, CLASSES, ENEMIES, RANKS, WEAPONS } from '../src/data';
import * as data from '../src/data';
import { tables } from '../src/i18n';

/** Collect every string stored under a property named `*Key` anywhere in the data. */
function collectKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => collectKeys(v, out));
  else if (value && typeof value === 'object') {
    for (const [prop, v] of Object.entries(value)) {
      if (prop.endsWith('Key') && typeof v === 'string') out.push(v);
      else collectKeys(v, out);
    }
  }
  return out;
}

describe('data integrity', () => {
  const keys = collectKeys(Object.values(data));

  it('references plenty of string keys', () => {
    expect(keys.length).toBeGreaterThan(100);
  });

  it('every referenced string key exists in en.json', () => {
    const missing = keys.filter((k) => !(k in tables.en));
    expect(missing).toEqual([]);
  });

  it('en.json has no unused data-derived keys (data.* namespaces are all referenced)', () => {
    const used = new Set(keys);
    const dataNamespaces = /^(rank|class|branch|weapon|armor|enemy|boss)\./;
    const unused = Object.keys(tables.en).filter((k) => dataNamespaces.test(k) && !used.has(k));
    expect(unused).toEqual([]);
  });

  it('ids are unique', () => {
    for (const list of [CLASSES, WEAPONS, ARMOR, ENEMIES, BOSSES, RANKS]) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('matches the design bible counts', () => {
    expect(CLASSES).toHaveLength(6);
    expect(ENEMIES.filter((e) => e.faction === 'vael')).toHaveLength(9);
    expect(ENEMIES.filter((e) => e.faction === 'harvester')).toHaveLength(4);
    expect(BOSSES).toHaveLength(5);
    expect(WEAPONS).toHaveLength(12);
  });

  it('values are sane', () => {
    for (const w of WEAPONS) expect(w.damage[0]).toBeLessThanOrEqual(w.damage[1]);
    for (const e of ENEMIES)
      if (e.attack.damage) expect(e.attack.damage[0]).toBeLessThanOrEqual(e.attack.damage[1]);
    for (const c of CLASSES) expect(ARMOR.some((a) => a.id === c.armorId)).toBe(true);
  });
});
