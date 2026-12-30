/**
 * Every file of ours that a GitHub workflow or an npm script names is there. A nightly run asked for a test that had been
 * deleted, which fails every night and nowhere else (Dec 29, 2026). Comments count: they say where to look.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const WORKFLOWS = '.github/workflows/';
const FOLDERS =
  'tests|e2e[\\w-]*|scripts|shared|teacher|teacher-mobile|s|app|features|door|layer|data-api|database|migrations|docs|supabase|ui';
/** A path in one of our folders, or one of the config files beside them. A pattern (`*`) or a made-up name (`<name>`) isn't one. */
const NAMED = new RegExp(
  `(?<![\\w./*$}-])(?:(?:${FOLDERS})/[\\w./-]+|(?:playwright|vite|vitest)[\\w.-]*\\.config)\\.(?:m?js|tsx?|sh|sql|md|json|html|css)(?![\\w*/-])`,
  'g',
);
/** Written by a step before it is read. */
const MADE = /\.gen\.|^e2e[\w-]*\/results/;

const namedIn = text => [...new Set(text.match(NAMED) ?? [])].filter(file => !MADE.test(file));
const missing = file => !existsSync(resolve(ROOT, file));

it('finds the names it is to check', () => {
  const text = 'run: npx vitest run tests/gone.test.js # as scripts/there.mjs says; not e2e/new-*.spec.js, dist/app.js';
  expect(namedIn(text)).toEqual(['tests/gone.test.js', 'scripts/there.mjs']);
});

it.each(readdirSync(resolve(ROOT, WORKFLOWS)).filter(name => /\.ya?ml$/.test(name)))(
  'every file %s names is there',
  name => {
    expect(namedIn(readFileSync(resolve(ROOT, WORKFLOWS, name), 'utf8')).filter(missing)).toEqual([]);
  },
);

it('every file an npm script names is there', () => {
  const { scripts } = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
  expect(namedIn(Object.values(scripts).join('\n')).filter(missing)).toEqual([]);
});
