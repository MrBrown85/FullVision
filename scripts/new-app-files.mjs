// The computer app's styles come in one file, in one order. A page's code comes when the page is opened (app/routes.tsx), and
// between two rules as strong as each other the later one wins: if styles came with their pages, how a page looks would go
// by which was opened first. So the app's first import is every style sheet, in the order its files would ask for them with
// every page imported at the top of routes.tsx.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ENTRY = 'app/main.tsx';
const ROUTES = 'app/routes.tsx';
/** These two bring their own, after the rest: most visits never open them. */
const BRING_THEIR_OWN = ['./ReportingPage.tsx', './AddWorkPage.tsx'];

const IMPORTED = /^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?'(\.[^']+)'/gm;
const OPENED_LATER = /\bimport\('(\.[^']+)'\)/g;

const all = (/** @type {RegExp} */ words, /** @type {string} */ code) =>
  [...code.matchAll(words)].map(found => found[1]);

/** Every file the entry comes to, in the order they are asked for. @param {string} root @returns {string[]} */
function filesOf(root) {
  const seen = new Set();
  /** @type {string[]} */
  const files = [];
  const visit = (/** @type {string} */ file) => {
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    files.push(file);
    if (!/\.[jt]sx?$/.test(file)) return;
    const code = readFileSync(file, 'utf8');
    let imports = all(IMPORTED, code);
    if (file === resolve(root, ROUTES)) {
      const pages = all(OPENED_LATER, code).filter(page => !BRING_THEIR_OWN.includes(page));
      imports = [...imports, ...pages].sort((one, other) => one.localeCompare(other, 'en'));
    }
    for (const path of imports) visit(resolve(file, '..', path));
  };
  visit(resolve(root, ENTRY));
  return files;
}

/** @param {string} root */
export const stylesOf = root => filesOf(root).filter(file => file.endsWith('.css'));

/** What the pages share, which comes in one file with the first of them. @param {string} root */
export function isPagesOwn(root) {
  const files = new Set(filesOf(root));
  return (/** @type {string} */ id) => files.has(id.split('?')[0]) || id.includes('/node_modules/');
}

/** @param {string} root @returns {import('vite').Plugin[]} */
export const stylesFirst = root => [
  {
    name: 'fv-styles-first',
    enforce: 'pre',
    transform(code, id) {
      if (id !== resolve(root, ENTRY)) return null;
      // On the first line, so an error's line is still the file's own.
      const first = stylesOf(root).map(file => `import ${JSON.stringify(file)};`);
      return { code: first.join('') + code, map: null };
    },
  },
  {
    // Vite leaves a style sheet's file to the page that reads a class from it, unless it is said to do something itself.
    name: 'fv-styles-stay',
    enforce: 'post',
    apply: 'build',
    transform: (code, id) =>
      /\.module\.css$/.test(id) ? { code, map: null, moduleSideEffects: 'no-treeshake' } : null,
  },
];
