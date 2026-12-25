/** The deploy to the live project: from main only, and with a tool whose version is chosen, not whatever is newest. */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const yml = readFileSync('.github/workflows/supabase.yml', 'utf8');

describe('the Supabase deploy', () => {
  it('refuses, first of all, any ref but main', () => {
    const steps = yml.slice(yml.indexOf('    steps:'));
    const first = /^ {6}- name: Refuse any ref but main\n {8}run: \|\n((?: {10}.*\n)+)/m.exec(
      steps,
    );
    expect(steps.indexOf('      - ')).toBe(first?.index);
    const run = (ref: string) =>
      spawnSync('bash', ['-e', '-c', first![1]!], {
        env: { ...process.env, GITHUB_REF: ref },
        encoding: 'utf8',
      });
    expect(run('refs/heads/main').status).toBe(0);
    for (const ref of ['refs/heads/claude/some-work', 'refs/heads/main2', 'refs/tags/main']) {
      expect(run(ref).status, ref).toBe(1);
      expect(run(ref).stdout).toContain('from main only');
    }
  });

  it('installs a pinned version of the Supabase tool', () => {
    expect(yml).toMatch(/uses: supabase\/setup-cli@v1\n(.*\n){1,4} {10}version: \d+\.\d+\.\d+\n/);
  });
});
