// scripts/mutate/setup.mjs: runs before tests/setup.js in a mutation run (scripts/mutate.mjs), and only there.
//
// The tests import the changed text of the file under test through the plugin in scripts/mutate/vitest.config.mjs
// (calc.js is an ES module). Here readFileSync hands back the same text (FV_MUTATE_READ, a file the run rewrites
// before each mutant) whenever the file under test (FV_MUTATE_TARGET) is read, so a test that reads the file's text
// itself sees the mutant too, as it would if the change were real.
//
// In the coverage pass the text carries a probe in every function (mutants.mjs, instrument); the functions a test
// file reached are written to FV_MUTATE_HITS when it ends.
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { afterAll } from 'vitest';

const target = process.env.FV_MUTATE_TARGET && path.resolve(process.env.FV_MUTATE_TARGET);
// The text a reader sees (FV_MUTATE_READ): the mutant's, or in the coverage pass the file's own, without probes.
const textFile = process.env.FV_MUTATE_READ || process.env.FV_MUTATE_TEXT;
const REAL = Symbol.for('fv.mutate.realReadFileSync');

if (target && textFile) {
  // One wrapper per thread, however many test files the thread runs.
  if (!fs[REAL]) {
    const real = fs.readFileSync;
    fs[REAL] = real;
    fs.readFileSync = function (file, options) {
      if (typeof file === 'string' && path.resolve(file) === target) {
        const text = real.call(fs, textFile, 'utf8');
        const encoding = typeof options === 'string' ? options : options && options.encoding;
        return encoding ? text : Buffer.from(text, 'utf8');
      }
      return real.apply(fs, arguments);
    };
    syncBuiltinESMExports();
  }
}

globalThis.__fvMutHits = {};
afterAll(() => {
  if (process.env.FV_MUTATE_HITS)
    fs.writeFileSync(process.env.FV_MUTATE_HITS, JSON.stringify(Object.keys(globalThis.__fvMutHits).map(Number)));
});
