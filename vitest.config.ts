import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    environment: 'node',
    // Many tests play whole battles or days of the colony, and a shared CI runner can be several times slower than a
    // desktop. The limit only stops a hung test; a test that needs longer sets its own.
    testTimeout: 60_000,
  },
});
