// Proposed eslint.config.mjs for FullVision (no bundler, script-tag globals).
// Two rules only, no-undef and no-unused-vars, both warnings, except in the
// files listed in scripts/lint-ratchet.mjs, where an undefined name is an error.
// Page globals come from the <script src> tags of the four pages, computed at
// load time by scripts/lint-globals.mjs (so nothing generated is committed).
import fs from 'node:fs';
import globals from 'globals';
import { sourceTypeOf } from './scripts/source-type.mjs';
import { isCodeFile, readCode } from './scripts/source-code.mjs';
import * as tsParser from './scripts/eslint-ts-parser.mjs';
import { definedBy, pageGlobals } from './scripts/lint-globals.mjs';
import { NO_UNDEF_FILES, strictGlobals, guardedWhere } from './scripts/lint-ratchet.mjs';
import { guardedGlobals } from './scripts/lint-guarded-globals.mjs';

const { byFile, pages } = pageGlobals(import.meta.dirname);

const RULES = {
  'no-undef': 'warn',
  // vars:'local' — a top-level var/function in a classic script is a page
  // global other files use, so only locals are checked.
  'no-unused-vars': ['warn', { vars: 'local', args: 'after-used', caughtErrors: 'none' }],
};

// One block per page-file, its globals the union of the pages that load it.
// The files in scripts/lint-ratchet.mjs instead get only the globals a
// <script> tag defines on every page loading them, and fv/guarded-globals in
// place of no-undef, as an error (S19-D15).
const perFile = Object.entries(byFile).map(([file, pageNames]) =>
  NO_UNDEF_FILES.includes(file)
    ? {
        files: [file],
        plugins: { fv: { rules: { 'guarded-globals': guardedGlobals } } },
        languageOptions: { globals: strictGlobals(file, byFile, pages) },
        rules: {
          'no-undef': 'off',
          'fv/guarded-globals': ['error', { where: guardedWhere(file, byFile, pages) }],
        },
      }
    : {
        files: [file],
        languageOptions: {
          globals: Object.assign({}, ...pageNames.map(p => pages[p].globals)),
        },
      },
);

// Browser files with an import or an export are modules; every other one is a classic script
// (docs/plans/es-modules-plan.md). None is a module yet.
const moduleFiles = ['shared', 'teacher-mobile', 's']
  .flatMap(dir =>
    fs
      .readdirSync(import.meta.dirname + '/' + dir, { recursive: true })
      .filter(f => isCodeFile(f))
      .map(f => dir + '/' + f),
  )
  .filter(f => sourceTypeOf(readCode(import.meta.dirname + '/' + f)) === 'module');

// .ts app files: espree on the text with its types blanked (scripts/eslint-ts-parser.mjs).
const tsFiles = ['shared/**/*.ts', 'teacher-mobile/**/*.ts', 's/**/*.ts'];

// Every name the shared files put on the page, for the tests and for the files only the computer app's bundle loads.
const sharedFiles = moduleFiles.filter(file => file.startsWith('shared/'));
const inShared = Object.fromEntries(sharedFiles.flatMap(definedBy).map(name => [name, 'writable']));
const onlyInTheApp = sharedFiles.filter(file => !byFile[file]);

export default [
  {
    ignores: [
      'node_modules/**',
      '.claude/**',
      'dist/**',
      'dist-vite/**',
      'vendor/**',
      '**/*.min.js',
      'curriculum_data.js',
      'shared/bank-*.js',
      'help/**',
      'supabase/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  {
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  // Browser code: classic scripts sharing one global scope per page.
  {
    files: ['shared/**/*.js', 'teacher-mobile/**/*.js', 's/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'script',
      globals: { ...globals.browser, Sentry: 'readonly', module: 'readonly' },
    },
    rules: RULES,
  },
  {
    files: tsFiles,
    languageOptions: {
      parser: tsParser,
      sourceType: 'module',
      globals: { ...globals.browser, Sentry: 'readonly' },
    },
    rules: RULES,
  },
  { files: onlyInTheApp, languageOptions: { globals: inShared } },
  ...perFile,
  ...(moduleFiles.length ? [{ files: moduleFiles, languageOptions: { sourceType: 'module' } }] : []),
  // The service worker.
  {
    files: ['sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } },
    rules: RULES,
  },
  // Node scripts and configs.
  {
    files: ['scripts/**/*.{js,mjs,cjs}', '*.config.js', 'eslint.config.mjs', 'netlify/**/*.{js,mjs}'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node, Netlify: 'readonly' } },
    rules: RULES,
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
  // Vitest: modules whose globals are the shared files' and the phone page's plus vitest's.
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
        ...globals.vitest,
        ...inShared,
        ...pages.phone.globals,
        loadModule: 'readonly', // tests/setup.js
      },
    },
    rules: RULES,
  },
  // Playwright specs: Node modules; code inside page.evaluate runs in the page.
  {
    files: [
      'e2e/**/*.js',
      'e2e-real/**/*.js',
      'e2e-saves/**/*.js',
      'e2e-live/**/*.js',
      'e2e-perf/**/*.js',
      'e2e-visual/**/*.js',
    ],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser, ...inShared, ...pages.phone.globals },
    },
    rules: RULES,
  },
];
