// scripts/modules/readers.mjs: the tests and tools that would miss a file once it is a module. The pilot (#2541)
// found three that slice 1 had missed: a tool that ran the file's text, and two tag regexes that matched only
// `<script defer src=…>`. convert.mjs lists every one it finds rather than guess at a rewrite.
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { analyze as scopes } from 'eslint-scope';
import { listsFile } from '../split/plain.mjs';
import { isAppFile, readPages } from './repo.mjs';
import { isCodeFile } from '../source-code.mjs';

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

/* The global object, as a test names it. */
const GLOBAL = new Set(['window', 'globalThis', 'global', 'self']);
const isTheGlobal = n => !!n && n.type === 'Identifier' && GLOBAL.has(n.name);
const IDENT = /^[A-Za-z_$][\w$]*$/;
const keyOf = p => (p.type === 'Property' && !p.computed ? p.key.name || String(p.key.value) : null);

/**
 * Rule TEST_SEAMS (rules.mjs): the names a test sets on the global object, to stub an app function or reset its
 * state, as Map(name → the tests that set it). A test sets a name by:
 *   - a bare `X = …` (or `X++`, `X += …`) to a name none of its own scopes declares;
 *   - `window.X = …`, `globalThis.X = …`, `global['X'] = …` (`self` too);
 *   - `vi.spyOn(globalThis, 'X')`, `Object.defineProperty(window, 'X', …)`;
 *   - `Object.assign(globalThis, { X, … })`, `Object.defineProperties(window, { X: … })`.
 * A test that sets globals by a name it works out (`globalThis[fn] = mocks[fn]`, `Object.assign(window, mocks)`)
 * cannot be read exactly, so every key of every object in it, and every string in it that is a name, counts as set:
 * more names than it sets, never fewer. A name counted that the test does not set costs only a getter and setter
 * that behave as the global did. Browser specs count too: their page scripts stub the page's globals.
 */
export function testSets(repo) {
  const out = new Map();
  const note = (name, rel) => {
    const had = out.get(name) || [];
    if (!had.includes(rel)) out.set(name, [...had, rel]);
  };
  const info = new Map();
  for (const rel of repo.list().filter(f => /^(tests|e2e|e2e-real)\//.test(f) && CODE.test(f) && !SKIP.test(f))) {
    let ast;
    try {
      ast = acorn.parse(repo.read(rel), {
        ecmaVersion: 'latest',
        sourceType: 'module',
        allowHashBang: true,
        ranges: true,
      });
    } catch {
      continue;
    }
    for (const r of scopes(ast, { ecmaVersion: 2026, sourceType: 'module', range: true }).globalScope.through)
      if (r.isWrite()) note(r.identifier.name, rel);
    let worksOut = false;
    let setsByName = false; // `globalThis[name] = …`: a helper that sets the names it is handed
    const named = new Set();
    /* A name the test gives the global object (`const w = window`, as e2e/mobile-pull-refresh.spec.js's page script
       does, then `w.X = …`) is the global object too. Any binding of that name anywhere in the file counts, so a
       same-named variable elsewhere adds names, never hides one. */
    const aliases = new Set();
    walk.full(ast, n => {
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && isTheGlobal(n.init)) aliases.add(n.id.name);
      if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && isTheGlobal(n.right))
        aliases.add(n.left.name);
    });
    const isGlobal = n => isTheGlobal(n) || (!!n && n.type === 'Identifier' && aliases.has(n.name));
    walk.full(ast, n => {
      if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && isGlobal(n.left.object)) {
        const k = n.left.property;
        if (!n.left.computed) note(k.name, rel);
        else if (k.type === 'Literal' && typeof k.value === 'string') note(k.value, rel);
        else worksOut = setsByName = true;
      }
      // A test's own helper given the global object and a name, as tests/student-page-draw-once.test.js's
      // spy(globalThis, 'withMissingLeftOut') (`owner[name] = …` inside it): the name counts as set.
      if (
        n.type === 'CallExpression' &&
        n.arguments.length >= 2 &&
        isGlobal(n.arguments[0]) &&
        n.arguments[1].type === 'Literal' &&
        typeof n.arguments[1].value === 'string' &&
        IDENT.test(n.arguments[1].value)
      )
        note(n.arguments[1].value, rel);
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed) {
        const method = n.callee.property.name;
        const [on, what] = n.arguments;
        if (isGlobal(on) && (method === 'spyOn' || method === 'defineProperty')) {
          if (what && what.type === 'Literal' && typeof what.value === 'string') note(what.value, rel);
          else worksOut = true;
        }
        if (isGlobal(on) && n.callee.object.name === 'Object' && /^(assign|defineProperties)$/.test(method))
          for (const o of n.arguments.slice(1))
            if (o.type === 'ObjectExpression' && o.properties.every(keyOf))
              o.properties.forEach(p => note(keyOf(p), rel));
            else worksOut = true;
      }
      if (n.type === 'Property' && keyOf(n)) named.add(keyOf(n));
      if (n.type === 'Literal' && typeof n.value === 'string' && IDENT.test(n.value)) named.add(n.value);
    });
    if (worksOut) for (const k of named) note(k, rel);
    info.set(rel, { setsByName, named, ast });
  }
  /* A helper that works out the names it sets (tests/helpers/pin-writer-calls.js: `globalThis[name] = …` for each
     name it is handed, and for the names it reads from another test's text) sets every name-like string of each test
     that imports it, and of each test file it reads by a literal path. */
  const helpers = [...info].filter(([k, v]) => v.setsByName && k.startsWith('tests/helpers/')).map(([k]) => k);
  for (const helper of helpers) {
    walk.full(info.get(helper).ast, n => {
      const a = n.type === 'CallExpression' && n.arguments[0];
      if (a && a.type === 'Literal' && typeof a.value === 'string' && info.has(a.value))
        for (const k of info.get(a.value).named) note(k, helper);
    });
    for (const [rel, v] of info)
      if (v.ast.body.some(st => st.type === 'ImportDeclaration' && joinRel(rel, st.source.value) === helper))
        for (const k of v.named) note(k, rel);
  }
  return out;
}

/* A relative import's path from a repo file, as a repo path ('tests/a.test.js' + './helpers/b.js' → 'tests/helpers/b.js'). */
function joinRel(from, spec) {
  if (typeof spec !== 'string' || !spec.startsWith('.')) return null;
  const parts = from.split('/').slice(0, -1);
  for (const p of spec.split('/')) {
    if (p === '..') parts.pop();
    else if (p !== '.') parts.push(p);
  }
  return parts.join('/');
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
  if (!CODE.test(name) || !isCodeFile(rel)) return false;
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
  return named && strings.some(s => /^\.(js|ts)/.test(s));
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
