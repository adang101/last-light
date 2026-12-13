import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS build script
import { OUT, bundleColony } from '../../scripts/build-functions.mjs';

describe('edge function bundle', () => {
  it('supabase/functions/_shared/colony.js is up to date with src/shared/colony', async () => {
    const fresh: string = await bundleColony();
    expect(readFileSync(OUT as string, 'utf8'), 'run `npm run build:functions`').toBe(fresh);
  });
});
