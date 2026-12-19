/**
 * The iPhone teacher app's pack (scripts/build-teacher-math.mjs), run as the phone runs it: in a context of its own
 * holding only what the app gives JavaScriptCore (console, localStorage, the timers, crypto.getRandomValues), with no
 * window, document, network or storage of its own.
 *
 * runPack({ now, storage }) gives the context. `now` fixes its clock; `storage` is the Map localStorage keeps, so a
 * second run with the same Map is the app opened again.
 */
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import { packTeacherMath } from '../../scripts/build-teacher-math.mjs';
import { pinClock } from './student-math.js';
import { GOLDEN } from './golden-grades.js';

let packed = null;

export async function runPack({ now, storage = new Map() } = {}) {
  packed = packed || (await packTeacherMath());
  const quiet = () => {};
  const ctx = vm.createContext({
    console: { log: quiet, info: quiet, warn: quiet, error: quiet, debug: quiet },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
      clear: () => storage.clear(),
      key: i => [...storage.keys()][i] ?? null,
      get length() {
        return storage.size;
      },
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    crypto: { getRandomValues: a => globalThis.crypto.getRandomValues(a) },
  });
  if (now) pinClock(ctx, now);
  vm.runInContext(packed.text, ctx, { filename: 'teacher-math.gen.js' });
  return { ctx, storage, fingerprint: packed.fingerprint };
}

/* The golden grades' own readers (tests/helpers/golden-grades.js), put into the pack's context so they read the
   pack's functions: the same fields, views, styles and switches the golden file records. */
const READERS = [
  'categoryAssessments',
  'levelsOf',
  'shownOf',
  'settingsOf',
  'withValue',
  'switchesOf',
  'recordClass',
  'canonical',
  'differences',
];

export function addGoldenReaders(ctx) {
  const text = readFileSync(new URL('./golden-grades.js', import.meta.url), 'utf8');
  const ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  const code = ast.body
    .map(st => (st.type === 'ExportNamedDeclaration' ? st.declaration : st))
    .filter(st => st && st.type === 'FunctionDeclaration' && READERS.includes(st.id.name))
    .map(st => text.slice(st.start, st.end));
  if (code.length !== READERS.length) throw new Error('tests/helpers/golden-grades.js no longer has every reader');
  vm.runInContext(
    `var STYLES = ['proficiency', 'letter', 'both'];
     var METHODS = ['average', 'mostRecent', 'highest', 'median', 'mode', 'decayingAvg'];
     var expect = v => ({ toBe: w => { if (v !== w) throw new Error('expected ' + v + ' to be ' + w); } });
     ${code.join('\n')}`,
    ctx,
    { filename: 'golden-readers.js' },
  );
}

export const golden = name => JSON.parse(readFileSync(GOLDEN, 'utf8')).classes[name];
