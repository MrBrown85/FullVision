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
    for (const rel of rels.filter(rel => namesFile(name, text, rel)))
      out.push(...(CODE.test(name) ? textReads(name, text, rel) : [`${name} names ${rel}`]));
  }
  const tags = moduleTags(repo, rels);
  for (const name of tooling.filter(f => CODE.test(f)))
    out.push(...tagRegexes(name, repo.read(name), tags), ...tagTexts(name, repo.read(name), tags));
  return out;
}

/** listsFile (a string names the file), and one more shape: a test that names it without `.js` and adds `.js` back
    in a template or a sum, as tests/grader-audio-group-model.test.js did before #2589 fixed it by hand:
        for (const f of ['shared/recording-model', …]) readFileSync(new URL(`../${f}.js`, import.meta.url))
    The stem may be the whole path less `.js`, or its last part beside a string that ends in its folder
    (`['recording-model']` with `../shared/${f}.js`). */
export function namesFile(name, text, rel) {
  if (listsFile(name, text, rel)) return true;
  if (!CODE.test(name) || !rel.endsWith('.js')) return false;
  let strings;
  try {
    strings = [...acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true })]
      .filter(t => t.type.label === 'string' || t.type.label === 'template')
      .map(t => String(t.value));
  } catch {
    return false;
  }
  const stem = rel.slice(0, -3);
  const base = stem.split('/').pop();
  const dir = stem.slice(0, -base.length);
  const named =
    strings.some(s => s === stem || s.endsWith('/' + stem)) ||
    (strings.includes(base) && strings.some(s => s === dir || s.endsWith('/' + dir)));
  return named && strings.some(s => s.startsWith('.js'));
}

/** The name a readFile() argument builds from a template or a sum with a variable in it, as a RegExp a file's path
    can be tested against (`../${f}.js` → /(?:^|\/).*\.js$/), or null when the name is not built. */
export function builtName(arg) {
  let outer = null;
  const take = n => {
    if (!outer || n.end - n.start > outer.end - outer.start) outer = n;
  };
  walk.simple(arg, {
    TemplateLiteral: n => n.expressions.length && take(n),
    BinaryExpression: n => n.operator === '+' && take(n),
  });
  if (!outer) return null;
  const parts = [];
  const flat = n => {
    if (n.type === 'BinaryExpression' && n.operator === '+') [n.left, n.right].forEach(flat);
    else if (n.type === 'Literal' && typeof n.value === 'string') parts.push(n.value);
    else if (n.type === 'TemplateLiteral')
      n.quasis.forEach((q, i) => parts.push(q.value.cooked, ...(i < n.expressions.length ? [null] : [])));
    else parts.push(null);
  };
  flat(outer);
  if (!parts.includes(null)) return null;
  if (typeof parts[0] === 'string') parts[0] = parts[0].replace(/^(?:\.{0,2}\/)+/, '');
  const re = parts.map(p => (p === null ? '.*' : p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'))).join('');
  return new RegExp('(?:^|/)' + re + '$');
}

/** Each readFileSync() or readFile() in a file that names `rel`: one whose strings name it, one that builds a name
    that could be it, or one that names no file. */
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
      const built = builtName(n.arguments[0]);
      if (strings.some(s => s.includes(rel))) out.push(`${name}:${line} reads ${rel} as text, not through appSource()`);
      else if (built) {
        if (built.test(rel))
          out.push(`${name}:${line} reads a file whose name it builds, perhaps ${rel}, not through appSource()`);
      } else if (!strings.some(s => /\.\w+$/.test(s)))
        out.push(`${name}:${line} reads a file it names by a variable, perhaps ${rel}, not through appSource()`);
    },
  });
  return out;
}

/** Each converted file's tag as a page has it now, and as it will be. */
function moduleTags(repo, rels) {
  const out = [];
  for (const page of readPages(repo).filter(p => !p.onDemand))
    for (const t of page.tags.filter(t => rels.includes(t.path))) {
      const before = page.html.slice(t.start, t.end);
      out.push({ rel: t.path, before, after: before.replace(/\sdefer(?=[\s>])/i, ' type="module"') });
    }
  return out;
}

/** A string that holds a file's defer tag, or its `load('…')` line in tests/setup*.js, as text: a test that checks
    the page or the setup by `toContain` (tests/mobile-markup.test.js did, and failed once markup.js was a module). */
export function tagTexts(name, text, tags) {
  const out = [];
  let tokens;
  try {
    tokens = [...acorn.tokenizer(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true })];
  } catch {
    return [];
  }
  for (const t of tokens) {
    if (t.type.label !== 'string' && t.type.label !== 'template') continue;
    const value = String(t.value);
    const line = t.loc.start.line;
    const tag = tags.find(tag => value.includes(tag.before.slice(0, tag.before.indexOf('>') + 1)));
    if (tag) out.push(`${name}:${line} holds ${tag.rel}'s defer tag as text, which becomes a module tag`);
    const load = tags.find(tag => value.includes(`load('${tag.rel}')`) && !value.includes(`loadModule('${tag.rel}')`));
    if (load)
      out.push(`${name}:${line} holds load('${load.rel}') as text, which tests/setup*.js changes to loadModule()`);
  }
  return [...new Set(out)];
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
