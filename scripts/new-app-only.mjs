// Whether a browser run needs today's app at all: playwright.config.js builds it, 700 files, only for a run that does.
// Anything not sure to be the new web app's alone counts as needing both. tests/new-app-only.test.js.
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = path => readFileSync(path, 'utf8');
const NEW = String.raw`(?:NEW_APP|server\.site)`;
const TODAYS =
  /\bbaseURL\b|\bbuiltFile\b|\bentryFile\b|\bappBooted\b|e2e-server\.mjs|\b8347\b|\bPORT\b|\bdist\b(?!-app)|\bimport\(|^import '\./m;
/** The options that leave a run to the specs it names, whose value, if any, is after an "=". */
const HARMLESS =
  /^--(?:headed|debug|quiet|list|(?:project|workers|reporter|retries|repeat-each|timeout|max-failures|trace|output)=.*)$/;

/** Every page the code opens is the new app's, and it uses nothing of today's build. */
function opensOnlyNew(code) {
  const named = [...code.matchAll(new RegExp(String.raw`\bconst (\w+) = (?:${NEW} \+|.\$\{${NEW}\})`, 'g'))];
  const start = ['NEW_APP', String.raw`server\.site`, ...named.map(([, name]) => name)].join('|');
  const allowed = new RegExp(String.raw`^\s*(?:(?:${start})(?: \+|\)|,)|.\$\{(?:${start})\}|'about:blank'\))`);
  return !TODAYS.test(code) && code.split(/\bgoto\(/).every((after, at) => !at || allowed.test(after));
}

const words = code => new Set(code.match(/[A-Za-z_$][\w$]*/g));
const DECLARED = /^(?:export )?(?:async )?(?:const|let|function|class) (?=\w)/;

/** The parts of a helper file that a spec reaches: what it imports, and what those name in turn. */
function reached(code, names) {
  const parts = code.split(new RegExp(`^(?=${DECLARED.source.slice(1)})`, 'm'));
  const wanted = new Set(names);
  const found = new Set();
  for (const name of wanted)
    for (const part of parts)
      if (!found.has(part) && /^\w+/.exec(part.replace(DECLARED, ''))?.[0] === name) {
        found.add(part);
        for (const word of words(part)) wanted.add(word);
      }
  return [...found].join('\n');
}

/** Whether a spec, with the helpers it reaches, uses the new app alone. `names`: what is imported from a helper.
    @param {string} code @param {(file: string) => string} [helper] a file beside it @param {Set<string>} [names] */
export function newAppAlone(code, helper = file => read(resolve('e2e', file)), names) {
  const plain = code.replace(/^\s*(?:\/\*[\s\S]*?\*\/|\/\/.*$)/gm, ''); // not '/**' inside an address
  const used = names ? reached(plain, names) : plain;
  const imports = [...plain.matchAll(/^import ([^;]*?) from '(\.[^']+)';/gm)];
  if (!names && !imports.some(([, , from]) => from.startsWith('./new-app'))) return false;
  if (!opensOnlyNew(used.replace(/^import [^;']* from [^;]*;/gm, ''))) return false;
  return imports.every(([, what, from]) => {
    const taken = [...words(what)].filter(name => !names || words(used).has(name));
    if (!taken.length || from === './new-app.js') return true; // new-app.js is the address itself, made from PORT
    if (from.startsWith('../')) return !from.includes('e2e-build');
    return what.startsWith('{') && newAppAlone(helper(from.slice(2)), helper, new Set(taken));
  });
}

/** @param {string[]} argv the run's own, as process.argv has it */
export function runsNewAppAlone(argv, { ci = !!process.env.CI, folder = resolve('e2e') } = {}) {
  const asked = argv.slice(argv.indexOf('test') + 1);
  const named = asked.filter(arg => !arg.startsWith('-'));
  if (ci || !argv.includes('test') || !named.length) return false;
  if (!asked.every(arg => named.includes(arg) || HARMLESS.test(arg))) return false;
  // Playwright reads each name as a pattern on the whole path, so "report.spec.js" is every report's spec.
  const specs = readdirSync(folder).filter(file => file.endsWith('.spec.js'));
  return named.every(name => {
    const pattern = new RegExp(name.replace(/(:\d+){1,2}$/, ''), 'i');
    const meant = specs.filter(file => pattern.test(resolve(folder, file)));
    return meant.length > 0 && meant.every(file => newAppAlone(read(resolve(folder, file))));
  });
}
