import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tables } from '../src/i18n';

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('string keys used by the client exist', () => {
  it('every literal t("...") and labelKey in src/game is in en.json', () => {
    const missing: string[] = [];
    for (const file of tsFiles('src/game')) {
      const src = readFileSync(file, 'utf8');
      const re = /(?:\bt\(\s*|labelKey:\s*)(['"])([a-z][\w.]*\.[\w.]+)\1/g;
      for (const m of src.matchAll(re)) {
        if (!((m[2] as string) in tables.en)) missing.push(`${file}: ${m[2]}`);
      }
      // Template keys like t(`battle.action.${type}`): check every known suffix exists.
    }
    expect(missing).toEqual([]);
  });

  it('dynamic battle keys have a full set', () => {
    for (const type of [
      'move',
      'dash',
      'shoot',
      'overwatch',
      'hunker',
      'reload',
      'useItem',
      'revive',
    ])
      expect(tables.en[`battle.action.${type}`], type).toBeDefined();
    for (const phase of ['player', 'enemy', 'environment', 'ended'])
      expect(tables.en[`battle.hud.phase_${phase}`], phase).toBeDefined();
    for (const id of ['rifleman', 'marksman', 'heavy', 'medic', 'mote', 'skitter', 'warden'])
      expect(tables.en[`battle.glyph.${id}`], id).toBeDefined();
    for (const k of ['x1', 'x2', 'skip'])
      expect(tables.en[`battle.hud.speed_${k}`], k).toBeDefined();
  });
});
