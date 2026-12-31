// What each live build does only because a file is in it, where no import says so. Two things, and both have been lost by
// taking a file out that nothing seemed to need:
//   starts   a file that does something as it loads: turns a switch on, listens, sets a timer, hands a part to another
//   missing  a name a file asks the window for that no file of that build puts there
// tests/live-acts.json is today's list, and tests/live-acts.test.js fails when a build loses a start or a name.
//
//   node scripts/live-acts.mjs            how the code differs from the list
//   node scripts/live-acts.mjs --update   writes the list again: only when each one lost is meant to go
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { traverse } from '@babel/core';
import { liveBuilds, once } from './one-grade-place/live.mjs';

/** @typedef {import('./one-grade-place/live.mjs').Source} Source */
/** @typedef {Record<string, { starts: string[], missing: string[] }>} Acts */

const ROOT = resolve(import.meta.dirname, '..');
const LIST = resolve(ROOT, 'tests/live-acts.json');
const WINDOW = /^(?:window|globalThis|self|w|g)$/;
const FUNCTION = /Function|ClassMethod|ObjectMethod/;

/** Putting its own names on the window, which `missing` follows, and `'use strict'`. @param {any} statement */
function isOwnName({ expression: it }) {
  if (it?.type === 'CallExpression' && it.callee.object?.name === 'Object')
    return WINDOW.test(it.arguments[0]?.name ?? '');
  return it?.type === 'AssignmentExpression' && WINDOW.test(it.left.object?.name ?? '');
}

/** Whether `const x = (function () { … })()` listens, sets a timer or is handed on inside. @param {any} node */
function isBusy(node) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(isBusy);
  if (typeof node.type !== 'string') return false;
  const { callee } = node;
  if (FUNCTION.test(node.type)) return false;
  if (node.type === 'CallExpression') {
    const name = callee.property?.name ?? callee.name;
    if (/^(?:addEventListener|setInterval|setTimeout|configure|subscribe|onChange)$/.test(name)) return true;
    if (FUNCTION.test(callee.type) && isBusy(callee.body)) return true;
  }
  return Object.entries(node).some(([key, value]) => key !== 'loc' && !/omments$/.test(key) && isBusy(value));
}

const isStart = (/** @type {any} */ statement) =>
  /^(?:Expression|If|For|ForOf|ForIn|While|Try|Block)Statement$/.test(statement.type)
    ? !isOwnName(statement)
    : /^(?:Export\w+|Variable)Declaration$/.test(statement.type) && isBusy(statement);
const starts = once((/** @type {Source} */ { tree }) => tree.body.some(isStart));

/** Which file puts each name on the window: types/globals/ has one line for each. @type {Map<string, string>} */
const GIVES = new Map(
  globSync('types/globals/**/*.d.ts', { cwd: ROOT }).flatMap(file =>
    [
      ...readFileSync(resolve(ROOT, file), 'utf8').matchAll(
        /^declare var (\w+): typeof import\('(?:\.\.\/)+([^']+)'\)/gm,
      ),
    ].map(([, name, from]) => /** @type {[string, string]} */ ([name, from])),
  ),
);
const asks = once((/** @type {Source} */ { tree, text }) => {
  /** @type {Set<string>} */
  const found = new Set();
  traverse(/** @type {any} */ ({ type: 'File', program: tree }), {
    Program: path => Object.keys(/** @type {any} */ (path.scope).globals).forEach(name => found.add(name)),
    MemberExpression({ node: { object, property } }) {
      if (WINDOW.test(/** @type {any} */ (object).name ?? '')) found.add(/** @type {any} */ (property).name);
    },
  });
  // One that is asked for only if it is there can do without it.
  const isAsked = (/** @type {string} */ name) =>
    new RegExp(`typeof (?:\\w+\\.)?${name}\\b|\\w\\.${name}\\s*(?:&&|\\?|\\))`).test(text);
  return [...found].filter(name => GIVES.has(name)).map(name => `${name}${isAsked(name) ? ' (if there)' : ''}`);
});

/** @param {Record<string, string>} [edits] files as they would be, for a test @returns {Acts} */
export function actsNow(edits = {}) {
  return Object.fromEntries(
    Object.entries(liveBuilds(ROOT, edits)).map(([build, files]) => {
      const all = [...files.values()];
      const missing = all.flatMap(source =>
        asks(source)
          .filter(name => !files.has(/** @type {string} */ (GIVES.get(name.replace(' (if there)', '')))))
          .map(name => `${source.file}: ${name}`),
      );
      return [
        build,
        {
          starts: all
            .filter(starts)
            .map(({ file }) => file)
            .sort(),
          missing: missing.sort(),
        },
      ];
    }),
  );
}

export const readActs = () => /** @type {Acts} */ (JSON.parse(readFileSync(LIST, 'utf8')));

/** What a build has lost, in words. @param {Acts} was @param {Acts} now */
export const lost = (was, now) =>
  Object.entries(was).flatMap(([build, had]) => [
    ...had.starts
      .filter(file => !now[build]?.starts.includes(file))
      .map(file => `${build}: ${file} no longer loads, and what it starts is gone`),
    ...(now[build]?.missing ?? [])
      .filter(each => !had.missing.includes(each))
      .map(each => `${build}: ${each} is asked for, and nothing puts it on the window`),
  ]);

if (process.argv[1] === import.meta.filename) {
  const now = actsNow();
  if (process.argv.includes('--update')) writeFileSync(LIST, JSON.stringify(now, null, 2) + '\n');
  else console.log(lost(readActs(), now).join('\n') || 'As listed.');
}
