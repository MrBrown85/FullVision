// Fails when a page or script names a file in the wrong case.
//
// A Mac's file system ignores the case of a file name, and so do the unit
// tests that run on it. GitHub's Linux machines and Netlify do not: a page that asks for
// /shared/Calc.js loads on the Mac and gets a 404 on the site. This reads
// every src= and href= in the three pages and every relative import in
// shared/, s/, teacher/ and teacher-mobile/, and reports a name that matches
// a file only when case is ignored. A file that is missing altogether is not
// this check's business (a build output, a rewrite, a lazy-loaded file).
// Run it on a case-sensitive machine (the checks job on GitHub): there the
// "exact name" test below is the file system's own.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PAGES = ['teacher/app.html', 's/index.html', 'teacher-mobile/index.html'];
const CODE_DIRS = ['shared', 's', 'teacher', 'teacher-mobile'];

/** The first segment of `rel` (under root) whose case differs from the folder's entry, or ''. */
export function caseMismatch(root, rel) {
  let dir = root;
  const parts = rel.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch {
      return '';
    }
    if (names.includes(parts[i])) {
      dir = path.join(dir, parts[i]);
      continue;
    }
    const other = names.find(n => n.toLowerCase() === parts[i].toLowerCase());
    return other ? `${parts.slice(0, i).concat(parts[i]).join('/')} (the file is ${other})` : '';
  }
  return '';
}

function localRef(ref) {
  if (!ref || /^([a-z][a-z0-9+.-]*:|\/\/|#|\{|\$)/i.test(ref) || /[{}$]|\$\{/.test(ref)) return null;
  return ref.split(/[?#]/)[0] || null;
}

/** The names a page's tags and a script's imports ask for, as paths under root. */
export function referencesIn(text, fromFile, isHtml) {
  const refs = [];
  const re = isHtml
    ? /\b(?:src|href)\s*=\s*["']([^"']+)["']/g
    : /(?:\bfrom\s*|\bimport\s*\(?\s*|importScripts\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/g;
  for (const m of text.matchAll(re)) {
    const ref = localRef(m[1]);
    if (!ref) continue;
    const abs = ref.startsWith('/') ? ref : path.posix.join(path.posix.dirname(fromFile), ref);
    refs.push(path.posix.normalize(abs).replace(/^\/+/, ''));
  }
  return refs;
}

function* codeFiles(root, dir) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') yield* codeFiles(root, rel);
    } else if (/\.(m?js|cjs|ts)$/.test(e.name)) yield rel;
  }
}

export function caseProblems(root) {
  const problems = [];
  const files = [...PAGES.map(p => [p, true])];
  for (const d of CODE_DIRS) {
    if (fs.existsSync(path.join(root, d))) for (const f of codeFiles(root, d)) files.push([f, false]);
  }
  for (const [file, isHtml] of files) {
    if (!fs.existsSync(path.join(root, file))) continue;
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const ref of referencesIn(text, file, isHtml)) {
      const bad = caseMismatch(root, ref);
      if (bad) problems.push(`${file}: ${ref} differs in case at ${bad}`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const problems = caseProblems(root);
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('Every page and import names its file in the right case.');
}
