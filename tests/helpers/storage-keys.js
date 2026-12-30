/* Where the app reaches the browser's localStorage, and under which keys (tests/storage-kinds.test.js).

   Each app file, and each inline script of the app's pages, is read with acorn. Every use of `localStorage` is one
   of these:
   - a read, write or removal of a key (getItem, setItem, removeItem), or of one key through the data layer's
     _safeParseLS or _safeLSSet. The key is worked out from the source: its text, or how it starts ('gb-scores-').
     A name is followed to what it was set to, a function to what it answers, and a parameter to what the calls of
     its function pass.
   - a look through every key (localStorage.key, .length, Object.keys(localStorage)), or all of them cleared;
   - localStorage handed on whole (`store || localStorage`, a call that takes it).
   What cannot be worked out is said to be unknown, never left out: the test lists each by hand. */
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { parse } from 'acorn';
import { ancestor } from 'acorn-walk';
import { sourceTypeOf } from '../../scripts/source-type.mjs';
import { codeOf } from '../../scripts/source-code.mjs';

const ONE_KEY = { __proto__: null, getItem: 'read', setItem: 'write', removeItem: 'remove' };
const DATA_LAYER = { __proto__: null, _safeParseLS: 'read', _safeLSSet: 'write' };
const DEEP = 6;

const isStorage = n =>
  !!n &&
  ((n.type === 'Identifier' && n.name === 'localStorage') ||
    (n.type === 'MemberExpression' && !n.computed && n.property.name === 'localStorage'));
const isFunction = n => /Function/.test(n.type);
const nameOf = callee =>
  callee.type === 'Identifier'
    ? callee.name
    : callee.type === 'MemberExpression' && !callee.computed
      ? callee.property.name
      : null;

/** The app's files as { file, source }: the app folders' scripts, and the pages' inline scripts. */
export function appFiles(root, dirs = ['shared', 'teacher-mobile', 's']) {
  const out = [];
  for (const dir of dirs)
    for (const name of readdirSync(resolve(root, dir)).sort())
      if (/\.(js|ts)$/.test(name) && !name.endsWith('.d.ts')) out.push({ file: dir + '/' + name });
      else if (name.endsWith('.html')) out.push({ file: dir + '/' + name });
  for (const name of readdirSync(root).sort()) if (/^(sw\.js|.+\.html)$/.test(name)) out.push({ file: name });
  return out.flatMap(({ file }) => {
    const text = readFileSync(resolve(root, file), 'utf-8');
    if (!file.endsWith('.html')) return [{ file, source: codeOf(file, text) }];
    const scripts = [...text.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)];
    return scripts
      .filter(m => !/type="(application|text)\/(?!javascript)/.test(m[1]))
      .map(m => ({ file, source: text.slice(0, m.index).replace(/[^\n]/g, '') + m[2], module: /module/.test(m[1]) }));
  });
}

/** Every use of localStorage in `files`: { file, line, fn, op, keys, unknown }. `op` is read, write, remove, scan,
 * clear or whole; `keys` is each key worked out, as { text, whole } (`whole` false: how the key starts). */
export function storageUses(files) {
  const programs = files.map(({ file, source, module }) => {
    const text = source.replace(/^#!.*/, '');
    const type = module ? 'module' : sourceTypeOf(text);
    return { file, ast: parse(text, { ecmaVersion: 'latest', sourceType: type, locations: true }) };
  });

  /* What each file declares and calls, by name: every variable's value, every function, every call's arguments. */
  const byName = () => {
    const map = new Map();
    return {
      add: item => void (map.has(item.name) ? map.get(item.name).push(item) : map.set(item.name, [item])),
      named: name => map.get(name) || [],
    };
  };
  const sets = byName(); // { file, name, value, fns }
  const functions = byName(); // { file, name, node, top }
  const functionOf = new Map(); // its node → the same
  const calls = byName(); // { file, name, args, fns }
  const uses = [];
  for (const { file, ast } of programs) {
    const inside = trail => trail.filter(isFunction);
    const fnName = trail => {
      for (let i = trail.length - 1; i >= 0; i--) {
        const hit = functionOf.get(trail[i]);
        if (hit) return hit.name;
      }
      return '(top)';
    };
    const note = (node, trail, op, key) => uses.push({ file, node, trail: trail.slice(), op, key });
    const named = (node, name) => {
      const top = ast.body.some(n => n === node || n.declaration === node);
      if (!isFunction(node)) return;
      const fn = { file, name, node, top };
      functions.add(fn);
      functionOf.set(node, fn);
    };
    ancestor(ast, {
      FunctionDeclaration: n => void (n.id && named(n, n.id.name)),
      VariableDeclarator(n, _s, trail) {
        if (n.id.type !== 'Identifier' || !n.init) return;
        if (isFunction(n.init)) named(n.init, n.id.name);
        else sets.add({ file, name: n.id.name, value: n.init, fns: inside(trail) });
      },
      AssignmentExpression(n, _s, trail) {
        const name = n.left.type === 'Identifier' ? n.left.name : nameOf(n.left);
        if (!name || n.operator !== '=') return;
        if (isFunction(n.right)) named(n.right, name);
        else sets.add({ file, name, value: n.right, fns: inside(trail) });
      },
      Property(n, _s, trail) {
        if (n.computed || n.key.type !== 'Identifier' || n.shorthand) return;
        if (isFunction(n.value)) named(n.value, n.key.name);
        else if (n.value.type !== 'Identifier' || n.value.name !== n.key.name)
          sets.add({ file, name: n.key.name, value: n.value, fns: inside(trail) });
      },
      CallExpression: (n, _s, trail) =>
        void calls.add({
          file,
          name: nameOf(n.callee),
          through: n.callee.type === 'MemberExpression' ? nameOf(n.callee.object) : null,
          args: n.arguments,
          fns: inside(trail),
        }),
    });
    ancestor(ast, {
      CallExpression(n, _s, trail) {
        const name = nameOf(n.callee);
        const from = n.callee.type === 'MemberExpression' ? n.callee.object : null;
        // Any store's getItem counts (a page may hand localStorage on as `store`), but sessionStorage's.
        if (from && ONE_KEY[name] && nameOf(from) !== 'sessionStorage') note(n, trail, ONE_KEY[name], n.arguments[0]);
        else if (from && isStorage(from)) note(n, trail, name === 'clear' ? 'clear' : 'scan');
        else if (DATA_LAYER[name]) note(n, trail, DATA_LAYER[name], n.arguments[0]);
        else if (n.arguments.some(isStorage)) note(n, trail, name === 'keys' ? 'scan' : 'whole');
      },
      MemberExpression(n, _s, trail) {
        if (!isStorage(n.object) || isStorage(n)) return;
        const up = trail[trail.length - 2];
        if (up.type === 'CallExpression' && up.callee === n) return; // counted as the call
        if (n.computed) note(n, trail, 'read', n.property);
        else note(n, trail, ONE_KEY[n.property.name] ? 'whole' : 'scan');
      },
      Identifier(n, _s, trail) {
        const up = trail[trail.length - 2];
        if (n.name !== 'localStorage' || !up) return;
        if (up.type === 'MemberExpression') return; // `localStorage.x` above; `window.localStorage` below
        if (up.type === 'CallExpression' && up.arguments.includes(n)) return;
        if (/^(UnaryExpression|IfStatement|ExpressionStatement)$/.test(up.type)) return; // is there one at all
        note(n, trail, 'whole');
      },
    });
    /* `window.localStorage` kept or handed on. */
    ancestor(ast, {
      MemberExpression(n, _s, trail) {
        const up = trail[trail.length - 2];
        if (!isStorage(n) || up.type === 'MemberExpression') return;
        if (up.type === 'CallExpression' && up.arguments.includes(n)) return;
        note(n, trail, 'whole');
      },
    });
    uses.filter(u => u.file === file && !u.fn).forEach(u => (u.fn = fnName(u.trail)));
  }

  const UNKNOWN = [{ unknown: true }];
  const uniq = list => [...new Map(list.map(k => [JSON.stringify(k), k])).values()];

  /** What `node` can be, as a list of { text, whole } or { unknown }. `fns`: the functions around it, outermost first. */
  function textsOf(node, file, fns, deep) {
    if (!node || deep > DEEP) return UNKNOWN;
    const next = n => textsOf(n, file, fns, deep + 1);
    const join = (lefts, right) =>
      uniq(
        lefts.flatMap(l => {
          if (l.unknown || !l.whole) return [l];
          return right().map(r =>
            r.unknown ? { text: l.text, whole: false } : { text: l.text + r.text, whole: r.whole },
          );
        }),
      );
    switch (node.type) {
      case 'Literal':
        return [{ text: String(node.value), whole: true }];
      case 'TemplateLiteral':
        return node.quasis.reduce(
          (out, q, i) => {
            const here = join(out, () => [{ text: q.value.cooked, whole: true }]);
            return node.expressions[i] ? join(here, () => next(node.expressions[i])) : here;
          },
          /** @type {any[]} */ ([{ text: '', whole: true }]),
        );
      case 'BinaryExpression':
        return node.operator === '+' ? join(next(node.left), () => next(node.right)) : UNKNOWN;
      case 'ConditionalExpression':
        return uniq(next(node.consequent).concat(next(node.alternate)));
      case 'LogicalExpression':
        return uniq(next(node.left).concat(next(node.right)));
      case 'Identifier':
        return nameTexts(node.name, file, fns, deep);
      case 'MemberExpression':
        return node.computed ? UNKNOWN : nameTexts(node.property.name, null, [], deep);
      case 'CallExpression': {
        if (node.callee.type !== 'Identifier') return UNKNOWN; // localStorage.key(i), keys.pop()
        const name = node.callee.name;
        const mine = functions.named(name).filter(f => f.file === file);
        const fs = mine.length ? mine : functions.named(name);
        if (!fs.length) return UNKNOWN;
        return uniq(fs.flatMap(f => answers(f, deep)));
      }
      default:
        return UNKNOWN;
    }
  }
  /* What a function answers. */
  function answers(f, deep) {
    if (f.node.body.type !== 'BlockStatement') return textsOf(f.node.body, f.file, [f.node], deep + 1);
    const out = [];
    ancestor(f.node.body, {
      ReturnStatement(n, _s, trail) {
        if (!trail.some(isFunction)) out.push(...textsOf(n.argument, f.file, [f.node], deep + 1));
      },
    });
    return out.length ? out : UNKNOWN;
  }
  /* What a name holds: a parameter of a function around it, else what it was set to nearest around, in the file, or
     (a name of another file) anywhere in the app. */
  function nameTexts(name, file, fns, deep) {
    for (let i = fns.length - 1; i >= 0; i--) {
      const fn = fns[i];
      const at = fn.params.findIndex(p => p.type === 'Identifier' && p.name === name);
      if (at >= 0) return paramTexts(fn, at, file, deep);
      const here = sets.named(name).filter(s => s.file === file && s.fns[s.fns.length - 1] === fn);
      if (here.length) return uniq(here.flatMap(s => textsOf(s.value, file, s.fns, deep + 1)));
    }
    const top = file ? sets.named(name).filter(s => s.file === file && !s.fns.length) : [];
    const found = top.length ? top : sets.named(name).filter(s => s.file !== file);
    if (!found.length || found.length > 4) return UNKNOWN;
    return uniq(found.flatMap(s => textsOf(s.value, s.file, s.fns, deep + 1)));
  }
  function paramTexts(fn, at, file, deep) {
    const f = functionOf.get(fn);
    if (!f) return UNKNOWN;
    const own = other => functions.named(f.name).some(x => x.file === other); // that file calls its own
    // Its own file's calls; another file's calls to a top-level function, or through a name the function's file sets
    // at its top (`Bank._read(…)`, Bank its wrapper), unless that other file has a function of the name itself.
    const holds = name => sets.named(name).some(x => x.file === f.file && !x.fns.length);
    const reaches = c => (f.top || (c.through && holds(c.through))) && !own(c.file);
    const to = calls.named(f.name).filter(c => (c.file === file || reaches(c)) && c.args[at]);
    if (!to.length) return UNKNOWN;
    return uniq(to.flatMap(c => textsOf(c.args[at], c.file, c.fns, deep + 1)));
  }

  return uses.map(u => {
    const texts = u.key ? textsOf(u.key, u.file, u.trail.filter(isFunction), 0) : [];
    return {
      file: u.file,
      line: u.node.loc.start.line,
      fn: u.fn,
      op: u.op,
      keys: texts.filter(t => !t.unknown && t.text),
      unknown: texts.some(t => t.unknown || !t.text),
    };
  });
}
