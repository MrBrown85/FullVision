// scripts/modules/readers.mjs: the tests and tools that would miss a file once it is a module. The pilot (#2541)
// found three that slice 1 had missed: a tool that ran the file's text, and two tag regexes that matched only
// `<script defer src=…>`. convert.mjs lists every one it finds rather than guess at a rewrite.
import * as acorn from 'acorn';
import { listsFile } from '../split/plain.mjs';
import { readPages } from './repo.mjs';

const TOOLING = /^(tests|e2e|e2e-real|scripts|netlify)\/|^[^/]+\.(?:m?js|toml)$|^_headers$/;
const CODE = /\.(?:m|c)?js$/;
const RUNS_TEXT = /\breadFileSync\b|\breadFile\(|\brunIn(?:This)?Context\b|\bnew Function\b|\beval\(/;
const THROUGH_BRIDGE = /\bappSource\(|\bloadModule\(/;
const code = text => text.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/[^\n]*/g, '$1'); // comments out, roughly

/** Every word in the tests: a global a test reads by name keeps its place on the bridge. */
export function testWords(repo) {
  const words = new Set();
  for (const rel of repo.list().filter(f => /^(tests|e2e|e2e-real)\//.test(f) && CODE.test(f)))
    for (const w of repo.read(rel).match(/[A-Za-z_$][\w$]*/g) || []) words.add(w);
  return words;
}

/** One line per test or tool that reads a converted file's text without appSource(), and per regex that would
    stop matching its tag. `handled` are the files the converter rewrites itself. */
export function readerReport(repo, rels, handled) {
  const out = [];
  const tooling = repo.list().filter(f => TOOLING.test(f) && !f.startsWith('scripts/modules/') && !handled.includes(f));
  for (const name of tooling) {
    const text = repo.read(name);
    for (const rel of rels) {
      if (!listsFile(name, text, rel)) continue;
      if (!CODE.test(name)) out.push(`${name} names ${rel}`);
      else if (RUNS_TEXT.test(code(text)) && !THROUGH_BRIDGE.test(code(text)))
        out.push(`${name} reads ${rel}'s text without appSource() or loadModule()`);
    }
  }
  const tags = moduleTags(repo, rels);
  for (const name of tooling.filter(f => CODE.test(f))) out.push(...tagRegexes(name, repo.read(name), tags));
  return out;
}

/** Each converted file's tag as a page has it now, and as it will be. */
function moduleTags(repo, rels) {
  const out = [];
  for (const page of readPages(repo))
    for (const t of page.tags.filter(t => rels.includes(t.path))) {
      const before = page.html.slice(t.start, t.end);
      out.push({ before, after: before.replace(/\sdefer(?=[\s>])/i, ' type="module"') });
    }
  return out;
}

/** A regex literal that matches a file's defer tag but not its module tag. */
export function tagRegexes(name, text, tags) {
  const out = [];
  let tokens;
  try {
    tokens = [...acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true })];
  } catch {
    return [];
  }
  for (const t of tokens) {
    if (t.type.label !== 'regexp' || !/<script/i.test(t.value.pattern)) continue;
    const re = () => new RegExp(t.value.pattern, t.value.flags);
    const missed = tags.find(tag => re().test(tag.before) && !re().test(tag.after));
    if (missed)
      out.push(`${name}:${t.loc.start.line} /${t.value.pattern}/ matches ${missed.before} but not its module tag`);
  }
  return out;
}
