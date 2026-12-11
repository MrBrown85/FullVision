/* shared/calc.js run as a classic script for one describe block, over the module tests/setup.js imported
   (docs/plans/es-modules-plan.md, "The Bridge", rule 4: a test that runs a file's text itself goes through
   appSource).

   For a block whose tests put their own function in place of one of calc.js's (`globalThis.getCourseLetterData = …`,
   or a wrapper that counts calls) to see what calc.js makes of it. While calc.js was a classic script, each call it
   made to its own functions went through the global, so the stand-in was used; a module's calls reach its own
   functions. In the block, calc.js's globals are a copy run from the same text as a script, whose calls go through
   the global as before; after it, they are the module's again, so every other test in the file runs the module.

   The text is the module's with its import line, export words and getter-and-setter bridge taken out (appSource),
   and its five top-level consts declared with var, so that each of its names is a property of the global that can be
   put back after the block. Its caches are the module's one set: its `var _tagScoresCache = {}` and the rest find the
   getter and setter the module put on window (scripts/modules/rules.mjs, rule 5) and set the module's variables. */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInThisContext } from 'node:vm';
import { afterAll, beforeAll } from 'vitest';
import { appSource } from './app-source.js';

const FILE = resolve(import.meta.dirname, '..', '..', 'shared/calc.js');

/** calc.js's names as the bridge puts them on the global; the getter-and-setter ones are one variable already. */
async function bridged() {
  const ns = await import(pathToFileURL(FILE).href);
  return Object.keys(ns).filter(n => {
    const d = Object.getOwnPropertyDescriptor(globalThis, n);
    return d && !d.get;
  });
}

/** Each name → the script copy's value, from the first block that asks in this file. */
let script = null;

/** Call inside a describe: its tests run calc.js's script copy; the module's names come back after it. */
export function calcAsScript() {
  let moduleCopies = null;
  beforeAll(async () => {
    const names = await bridged();
    moduleCopies = Object.fromEntries(names.map(n => [n, globalThis[n]]));
    if (script) {
      Object.assign(globalThis, script);
      return;
    }
    const text = appSource(FILE).replace(/^const (\w+) =/gm, 'var $1 =');
    runInThisContext(text, { filename: 'shared/calc.js' });
    script = Object.fromEntries(names.map(n => [n, globalThis[n]]));
  });
  afterAll(() => {
    Object.assign(globalThis, moduleCopies);
  });
}
