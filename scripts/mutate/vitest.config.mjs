// The vitest settings for a mutation run (scripts/mutate.mjs): the repo's own (vitest.config.js) with one setup
// file in front, scripts/mutate/setup.mjs, which hands the tests the changed text. Nothing else differs.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.TZ = 'America/Vancouver';

export default defineConfig({
  root,
  test: {
    root,
    setupFiles: ['./scripts/mutate/setup.mjs', './tests/setup.js'],
    globals: true,
    include: ['tests/**/*.test.js'],
    testTimeout: 20000,
    // The repo's own pool: a test that sets the time zone mid-run (bulletins-data) needs a process of its own.
    pool: 'forks',
    maxWorkers: 1,
    silent: true,
    reporters: [{}],
    watch: false,
  },
});
