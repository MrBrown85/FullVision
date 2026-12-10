// scripts/modules/readers.mjs: the tests and tools that would miss a file once it is a module. The pilot (#2541)
// found three that slice 1 had missed: a tool that ran the file's text, and two tag regexes that matched only
// `<script defer src=…>`. convert.mjs lists every one it finds rather than guess at a rewrite.
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { listsFile } from '../split/plain.mjs';
import { isAppFile, readPages } from './repo.mjs';

const CODE = /\.(?:m|c)?js$/;
const NAMES_ONLY = /^(?:netlify\.toml|_headers)$/;
const SKIP = /^(?:vendor|node_modules|tests\/fixtures|scripts\/modules)\//;

/** Every word in the tests: a global a test reads by name keeps its place on the bridge. */
export function testWords(repo) {
  const words = new Set();
  for (const rel of repo.list().filter(f => /^(tests|e2e|e2e-real)\//.test(f) && CODE.test(f)))
    for (const w of repo.read(rel).match(/[A-Za-z_$][\w$]*/g) || []) words.add(w);
  return words;
}

/** One line per place a test or tool reads a converted file's text itself (readFileSync, not appSource()), and per
    tag regex that would stop matching its tag. `handled` are the files the converter rewrites itself. */
export function readerReport(repo, rels, handled) {
  const out = [];
  const tooling = repo
    .list()
    .filter(f => (CODE.test(f) || NAMES_ONLY.test(f)) && !isAppFile(f) && !SKIP.test(f) && !handled.includes(f));
  for (const name of tooling) {
    const text = repo.read(name);
    for (const rel of rels.filter(rel => listsFile(name, text, rel)))
      out.push(...(CODE.test(name) ? textReads(name, text, rel) : [`${name} names ${rel}`]));
  }
  const tags = moduleTags(repo, rels);
  for (const name of tooling.filter(f => CODE.test(f))) out.push(...tagRegexes(name, repo.read(name), tags));
  return out;
}

/** Each readFileSync() or readFile() in a file that names `rel`: one whose strings name it, or that names no file. */
export function textReads(name, text, rel) {
  let ast;
  try {
    ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true, allowHashBang: true });
  } catch {
    return [`${name} names ${rel} and does not parse: check it by hand`];
  }
  const out = [];
  walk.simple(ast, {
    CallExpression(n) {
      const callee = n.callee.type === 'MemberExpression' ? n.callee.property : n.callee;
      if (!callee || !/^readFile(?:Sync)?$/.test(callee.name) || !n.arguments.length) return;
      const strings = [];
      walk.simple(n.arguments[0], {
        Literal: l => typeof l.value === 'string' && strings.push(l.value),
        TemplateElement: q => strings.push(q.value.cooked),
      });
      const line = n.loc.start.line;
      if (strings.some(s => s.includes(rel))) out.push(`${name}:${line} reads ${rel} as text, not through appSource()`);
      else if (!strings.some(s => /\.\w+$/.test(s)))
        out.push(`${name}:${line} reads a file it names by a variable, perhaps ${rel}, not through appSource()`);
    },
  });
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
