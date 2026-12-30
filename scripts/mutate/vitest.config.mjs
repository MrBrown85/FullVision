// The vitest settings for a mutation run (scripts/mutate.mjs): the repo's own (vitest.config.js) with two changes.
// A plugin loads the mutant's text (FV_MUTATE_TEXT, a file the run rewrites before each mutant) whenever the file
// under test (FV_MUTATE_TARGET) is imported: tests/setup.js imports shared/calc.ts as an ES module, and other app
// modules import it too. And one setup file in front, scripts/mutate/setup.mjs, which hands the same text to a test
// that reads the file itself and records the functions a test file reached. Nothing else differs.
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { testGroups } from '../old-layer-tests.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
process.env.TZ = 'America/Vancouver';

const target = process.env.FV_MUTATE_TARGET && path.resolve(process.env.FV_MUTATE_TARGET);
const textFile = process.env.FV_MUTATE_TEXT;

/** Hands vite the mutant's text in place of the file under test. The run drops vitest's copy before each mutant. */
const mutant = {
  name: 'fv-mutate',
  enforce: /** @type {'pre'} */ ('pre'),
  load(id) {
    if (!target || !textFile) return null;
    return path.resolve(id.split('?')[0]) === target ? fs.readFileSync(textFile, 'utf8') : null;
  },
};

export default defineConfig({
  root,
  plugins: [mutant],
  test: {
    root,
    setupFiles: ['./scripts/mutate/setup.mjs', './tests/setup.js'],
    globals: true,
    projects: testGroups(['tests/**/*.test.js']),
    testTimeout: 20000,
    // The repo's own pool: a test that sets the time zone mid-run (bulletins-data) needs a process of its own.
    pool: 'forks',
    maxWorkers: 1,
    silent: true,
    reporters: [{}],
    watch: false,
    // Off: vitest keeps transformed files on disk between runs, keyed by the file's own text, so every mutant
    // would be handed the first text it cached (and the coverage pass's probes would never run).
    fsModuleCache: false,
  },
});
