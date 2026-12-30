/**
 * The student page as a browser loads it: a context of its own holding the
 * scripts s/index.html runs (its classic tags, then its entry's files), in its order, and nothing else. tests/setup.js
 * loads shared/data.ts for every test file; this context has no data layer,
 * so shared/calc.ts runs here on s/student-data.ts alone, as it does on a
 * student's phone.
 *
 * A module the page imports later (an import() in its files, docs/plans/
 * es-modules-plan.md slice 9) is fetched as a browser would: its path from
 * s/ goes on `fetched` (its address with any ?retry=N on `fetchedAs`), and
 * it runs in the context a moment later; a second import of the same address
 * gets the same run, and one that failed is fetched again, as today's
 * Chromium and WebKit do. A file s/index.html names by a tag is run again
 * when imported: a test takes its global away to stand for an older copy of
 * index.html that lacked the tag. A script the page adds (a <script src>
 * appended to <head>) is fetched the same way. `net.fail(src)` returning
 * true makes that fetch fail instead.
 *
 * openStudentPage() returns { ctx, T, root(), calls, replies, probes, fetched,
 * fetchedAs, net, store, start, click, type, choose, submit, tick, settle, run,
 * watchGlobals, showAll }.
 * fetch is a stand-in for the student-submit function. It records every
 * call and answers from `replies`, with one exception. Since S0-W1 the page
 * puts every typed or scanned code to the function's `card` route before it
 * opens it as a slip. The stand-in answers that question as the real
 * function answers a slip's code or one nobody holds, { ok: false, error:
 * 'not_found' }, and records it in `probes`, so `calls` and `replies` stay
 * what they were: the slip routes' own. In Demo Mode nothing may be asked
 * at all, so there a `card` question lands in `calls` like any other and
 * fails the test that counts them.
 * A test of the card's own routes sets `server`, a function from a request
 * body to a reply: it then answers everything, and every call is in `calls`.
 * `store` is what the page has kept in localStorage and `tab` what it has
 * kept in sessionStorage; openStudentPage({ store }) opens the page on a
 * device that already holds something (the same device, opened again).
 * `addresses` is each address the page has put in the bar (replaceState).
 * A test of sending work sets `storage`, a function from (url, init) to
 * { status, json, blob }: every fetch that is not the function's goes to it
 * (an upload link's PUT, a download link's GET) and is recorded in
 * `storageCalls`.
 * openStudentPage({ noStorage: true }) is a private window, where every use
 * of localStorage throws.
 *
 * The window. fire(name) sends the window an event (pageshow, storage,
 * pointerdown, keydown, scroll…) and fireDocument(name) the document.
 * hide() and show() make the tab hidden or visible, as switching tabs or
 * closing a lid does. advance(ms) moves the page's clock (Date.now) on
 * without running its timers, as a closed lid does; a timer the page set
 * for longer than a second never fires here, so a test moves the clock and
 * then sends the event that would wake the page, or runTicks(), which
 * fires each repeating timer the page has set, once. runTimers() fires each
 * one-shot timer the page has set that is due by the page's clock, as if it
 * had run on time; a timer fires once, whichever way it comes.
 *
 * What is on screen. There is no layout here, so the page's
 * IntersectionObserver is a stand-in a test drives: onScreen(el => true or
 * false) tells every observer which of the rows it watches are in view.
 *
 * watchGlobals(files) finds every global name those files read that the
 * page does not define (a reader the teacher's apps get from
 * shared/data.ts, say) and returns a Set that fills with each such name as
 * the page's code reaches for it, behind a `typeof` guard or not.
 * spyGlobals(names) returns a Set that fills with each of those globals as
 * the page's code reads it.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { buildSync } from 'esbuild';
import { parse } from 'acorn';
import { simple } from 'acorn-walk';
import { sourceTypeOf } from '../../scripts/source-type.mjs';
import { codeOf } from '../../scripts/source-code.mjs';
import { entryImports, isEntryTag } from '../../scripts/modules/entry-list.mjs';
import { moduleGraph, staticImports } from '../../scripts/modules/import-graph.mjs';
import { appSource } from './app-source.js';
import { parseHTML } from 'linkedom';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/* A file's dynamic import()s, each made a call of the page's own __pageImport(from, address): the context has no
   module loader, so the page's imports are fetched by openStudentPage, as its script tags were. `rel` is the file's
   path from the repo root, which its import paths are relative to. Positions and lines hold. */
function withImports(text, rel, module) {
  if (!/\bimport\s*\(/.test(text)) return text;
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: module ? 'module' : 'script' });
  const calls = [];
  simple(ast, { ImportExpression: node => calls.push(node) });
  let out = text;
  for (const node of calls.sort((a, b) => b.start - a.start))
    out = out.slice(0, node.start) + `__pageImport(${JSON.stringify(rel)}, ` + out.slice(node.source.start);
  return out;
}

// What works a grade out comes from layer/, whose files put nothing on the page's window: they run here in one, as built.
const ENGINE = 'shared/student-grades.ts';
let engine = '';
function engineCode() {
  const contents = "export { gradesOnPage } from './layer/student-page/student-grades.ts';";
  const stdin = { contents, resolveDir: ROOT, loader: 'ts' };
  engine ||= buildSync({ stdin, bundle: true, write: false, format: 'iife', globalName: 'engine' }).outputFiles[0].text;
  return engine + '\nconst { gradesOnPage } = engine;\n';
}

/* A file's text to run in the page's context: a classic script as it is, a module's text (appSource) in a block,
   so its own names stay its own, as in a browser, and what it offers reaches the page through its bridge. */
export function asScript(file) {
  const module = sourceTypeOf(codeOf(String(file), readFileSync(file, 'utf8'))) === 'module';
  const text = withImports(appSource(file), relative(ROOT, file), module);
  if (relative(ROOT, file) === ENGINE) return '(function () {' + engineCode() + text + '\n})();';
  return module ? '{' + text + '\n}' : text;
}

/** The scripts s/index.html runs, as paths from the repo root, in the order a browser runs them: its classic tags
    (all ahead of its entry), then the files its one entry module imports, in the entry's order (s/entry.js, written
    by scripts/modules/entry.mjs; docs/plans/es-modules-plan.md, slice 10). shared/entry-guard.js is left out: it
    watches the entry's own tag, which no test loads. */
export function studentPageScripts() {
  const html = readFileSync(resolve(ROOT, 's/index.html'), 'utf8');
  const fromPage = src => posix.normalize(posix.join('s', src));
  return [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g)].flatMap(m => {
    const rel = fromPage(m[1]);
    if (isEntryTag(m[0])) return entryImports(readFileSync(resolve(ROOT, rel), 'utf8'), rel);
    return rel === 'shared/entry-guard.js' ? [] : [rel];
  });
}

/** Every file s/index.html loads by itself, as repo paths: each tag's file (the guard among them) and, for its entry
    tag, s/entry.js and every module it reaches by a static import, at any depth (scripts/modules/import-graph.mjs
    moduleGraph). Not what the page fetches later by import(). `read(rel)` reads a
    file from the repo; a test passes its own to check a page or entry changed in memory. `outside` lists each
    static import that names another site (no file to read): resolveImport leaves those out of the graph. */
export function studentPageFiles(read = rel => readFileSync(resolve(ROOT, rel), 'utf8')) {
  const html = read('s/index.html');
  const files = [];
  const outside = [];
  for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g)) {
    if (/^(https?:)?\/\//.test(m[1])) {
      outside.push(m[1]);
      continue;
    }
    const rel = posix.normalize(posix.join('s', m[1]));
    if (!isEntryTag(m[0])) {
      files.push(rel);
      continue;
    }
    for (const url of moduleGraph(['/' + rel], u => read(u.slice(1)))) {
      files.push(url.slice(1));
      outside.push(...staticImports(read(url.slice(1))).filter(spec => /^(https?:)?\/\//.test(spec)));
    }
  }
  return Object.assign(files, { outside });
}

/** A reader for studentPageFiles() whose s/entry.js has `line` added as its last import: what a later pull request
    adding a file to the page looks like. */
export function entryWithLine(line, read = rel => readFileSync(resolve(ROOT, rel), 'utf8')) {
  return rel => {
    const text = read(rel);
    if (rel !== 's/entry.js') return text;
    const at = text.indexOf('\n// Every file above has run');
    if (at < 0) throw new Error('s/entry.js has no last line to add before');
    return text.slice(0, at) + '\n' + line + text.slice(at);
  };
}

/** Every name a script reads that it does not declare itself, at any depth. */
export function freeNames(file) {
  const source = codeOf(file, readFileSync(resolve(ROOT, file), 'utf8'));
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: sourceTypeOf(source) });
  const read = new Set();
  const declared = new Set();
  const named = node => node.id && declared.add(node.id.name);
  simple(ast, {
    Identifier: node => read.add(node.name),
    VariablePattern: node => declared.add(node.name),
    FunctionDeclaration: named,
    FunctionExpression: named,
    ClassDeclaration: named,
  });
  return [...read].filter(name => !declared.has(name));
}

export function openStudentPage(opts = {}) {
  // The scripts load before #app exists, so the page doesn't start itself.
  const { document, window } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  const calls = [];
  const replies = [];
  const probes = [];
  const storageCalls = [];
  const fetched = [];
  const fetchedAs = [];
  const net = { fail: () => false };
  const out = { server: null };
  let pending = 0;
  const store = opts.store || {};
  const addresses = [];
  const tab = {};
  const storage = kept => ({
    getItem: k => (k in kept ? kept[k] : null),
    setItem: (k, v) => (kept[k] = String(v)),
    removeItem: k => delete kept[k],
  });
  const ticking = [];
  // One-shot timers the page has set and not yet run or cleared: handle → { fire, at }.
  const timers = new Map();
  let pageNow = () => Date.now(); // the page's own clock, once its context exists
  const win = new EventTarget();
  const observers = [];
  class FakeIntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.watched = new Set();
      observers.push(this);
    }
    observe(el) {
      this.watched.add(el);
    }
    unobserve(el) {
      this.watched.delete(el);
    }
    disconnect() {
      this.watched.clear();
      const at = observers.indexOf(this);
      if (at >= 0) observers.splice(at, 1);
    }
  }
  let visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
  const sandbox = {
    document,
    console,
    // A long timer (an end a session was given) must not hold the test run open.
    setTimeout: (fn, ms) => {
      const fire = () => {
        if (!timers.delete(t)) return;
        fn();
      };
      const t = setTimeout(fire, ms);
      if (ms > 1000) t.unref();
      timers.set(t, { fire, at: pageNow() + (Number(ms) || 0) });
      return t;
    },
    clearTimeout: t => {
      timers.delete(t);
      clearTimeout(t);
    },
    addEventListener: win.addEventListener.bind(win),
    removeEventListener: win.removeEventListener.bind(win),
    IntersectionObserver: opts.noObserver ? undefined : FakeIntersectionObserver,
    /* A repeating timer never fires by itself here (the loading screen
       turns its lines on one, and nothing waits on that). A test fires them:
       runTicks() runs each repeating timer the page has set, once, as the
       passing of that much time does. */
    setInterval: fn => {
      ticking.push(fn);
      return ticking.length;
    },
    clearInterval: n => {
      if (n > 0) ticking[n - 1] = null;
    },
    __ENV: { SUPABASE_URL: 'https://x.supabase.co' },
    scrollTo() {},
    history: { replaceState: (state, title, address) => addresses.push(address) },
    location: { pathname: '/s/', hash: '' },
    // A private window: every use of localStorage throws.
    localStorage: opts.noStorage
      ? new Proxy(
          {},
          {
            get() {
              throw new Error('SecurityError');
            },
          },
        )
      : storage(store),
    sessionStorage: storage(tab),
    fetch: async (url, init) => {
      // Anything but the function (a page's upload link, a page's download link) goes to `storage`.
      if (out.storage && !/\/functions\/v1\/student-submit\?/.test(url)) {
        storageCalls.push({ url, method: (init && init.method) || 'GET', headers: (init && init.headers) || {} });
        pending += 1;
        try {
          const r = await out.storage(url, init || {});
          return {
            ok: r.status >= 200 && r.status < 300,
            status: r.status,
            json: async () => r.json || {},
            blob: async () => r.blob,
          };
        } finally {
          setTimeout(() => (pending -= 1), 0);
        }
      }
      const body = JSON.parse(init.body);
      const answer = r => ({ json: async () => JSON.parse(JSON.stringify(r)) });
      if (out.server) {
        calls.push({ url, body, init });
        // The function takes a moment (it hashes the caller's address);
        // settle() waits until every call has been answered.
        pending += 1;
        try {
          return answer(await out.server(body));
        } finally {
          setTimeout(() => (pending -= 1), 0);
        }
      }
      const demo = !!(out.T && out.T.state() && out.T.state().demo);
      if (body.route === 'card' && !demo) {
        probes.push({ url, body, init });
        return answer({ ok: false, error: 'not_found' });
      }
      calls.push({ url, body });
      return answer(replies.length ? replies.shift() : { ok: true });
    },
  };
  // openStudentPage({ objectUrls: true }): URL.createObjectURL gives each picture a blob: address of its own.
  if (opts.objectUrls) {
    let made = 0;
    sandbox.URL = { createObjectURL: () => 'blob:page/' + ++made, revokeObjectURL() {} };
    // A page's picture, as the browser holds it (s/handouts.ts makes a JPEG of each).
    sandbox.Blob = Blob;
    // A handout file's text is read as a browser reads it (shared/handout-viewer.ts).
    sandbox.TextDecoder = TextDecoder;
  }
  // openStudentPage({ device }): what the browser offers beyond the page (navigator, Notification,
  // PushManager, matchMedia for the installed app), as the App Icon Count reads it.
  Object.assign(sandbox, opts.device || {});
  // Every browser the page runs in has it: a quiz try's order is drawn from md5 of UTF-8 bytes
  // (shared/quiz-try-rules.ts).
  sandbox.TextEncoder = TextEncoder;
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  pageNow = () => vm.runInContext('Date.now()', ctx);
  /* The file at `src`: a path from s/ ('../shared/calc.ts'), or from the site's root ('/vendor/pdfjs/pdf.min.js'). */
  const fileOf = src => (src.startsWith('/') ? resolve(ROOT, '.' + src) : resolve(ROOT, 's', src));
  /* Fetch the file at `src`, then run it in the page. → 'ran'; 'failed' when the fetch fails (net.fail, or no such
     file: the server's 404); or the error the file threw as it ran. Never throws from its timer. */
  const fetchAndRun = (src, address) =>
    new Promise(done => {
      fetched.push(src);
      fetchedAs.push(address);
      pending += 1;
      setTimeout(() => {
        pending -= 1;
        const file = fileOf(src);
        if (net.fail(src) || !existsSync(file)) return done('failed');
        try {
          // A module's text in a block (asScript): a file index.html ran already may be fetched again (an older copy).
          vm.runInContext(asScript(file), ctx, { filename: src });
        } catch (e) {
          return done(e);
        }
        return done('ran');
      }, 0);
    });
  /* A script tag: onerror when the fetch fails; onload once it ran, even when it threw, as a browser does (the error
     goes to the console, as a browser reports it). */
  const append = document.head.appendChild.bind(document.head);
  document.head.appendChild = el => {
    const address = el && el.tagName === 'SCRIPT' ? el.getAttribute('src') || '' : '';
    if (!address) return append(el);
    fetchAndRun(address.replace(/\?.*$/, ''), address).then(got => {
      if (got === 'failed') return el.onerror && el.onerror();
      if (got !== 'ran') console.error(got);
      return el.onload && el.onload();
    });
    return append(el);
  };
  /* import(address) in the file at `from`: one run per address, kept once it ran (a module runs once) or threw (a
     browser keeps a module that threw, and every import of it rejects with that error); a failed fetch is not kept,
     so the next import fetches it again. Either way the import rejects, as in a browser. A retry's address
     (?retry=1, s/app.ts) is the same file on `fetched`, and a module of its own. */
  const modules = new Map();
  sandbox.__pageImport = (from, address) => {
    const path = address.replace(/\?.*$/, '');
    const file = path.startsWith('/') ? resolve(ROOT, '.' + path) : resolve(ROOT, dirname(from), path);
    const src = relative(resolve(ROOT, 's'), file);
    const key = src + (address.match(/\?.*$/) || [''])[0];
    if (modules.has(key)) return modules.get(key);
    const got = fetchAndRun(src, key).then(result => {
      if (result === 'ran') return {};
      if (result !== 'failed') throw result;
      modules.delete(key);
      throw new TypeError('Failed to fetch dynamically imported module: ' + key);
    });
    modules.set(key, got);
    return got;
  };
  // A module in a block (asScript): what it offers reaches the page through its bridge (window.X = X), which a test
  // can take away again.
  // openStudentPage({ leaveOut: ['s/app.ts'] }): a copy of index.html without those tags.
  studentPageScripts()
    .filter(f => !(opts.leaveOut || []).includes(f))
    .forEach(f => vm.runInContext(asScript(resolve(ROOT, f)), ctx, { filename: f }));

  const app = document.createElement('div');
  app.id = 'app';
  document.body.appendChild(app);
  const run = code => vm.runInContext(code, ctx);
  const T = run('StudentPage._test');
  out.T = T;
  const root = () => document.getElementById('app');
  const find = sel => {
    const el = root().querySelector(sel);
    if (!el) throw new Error('not on the page: ' + sel);
    return el;
  };
  const tick = () => new Promise(r => setTimeout(r, 0));
  // Until the page has nothing left to fetch and has drawn what came.
  const settle = async () => {
    do {
      await tick();
    } while (pending > 0);
    await tick();
  };
  return Object.assign(out, {
    ctx,
    T,
    run,
    root,
    calls,
    replies,
    probes,
    storageCalls,
    fetched,
    fetchedAs,
    net,
    store,
    addresses,
    tab,
    observers,
    fire: (name, init) => {
      const e = new Event(name);
      win.dispatchEvent(Object.assign(e, init));
    },
    fireDocument: name => document.dispatchEvent(new window.Event(name)),
    hide: () => {
      visibility = 'hidden';
      document.dispatchEvent(new window.Event('visibilitychange'));
    },
    show: () => {
      visibility = 'visible';
      document.dispatchEvent(new window.Event('visibilitychange'));
    },
    runTicks: () => {
      ticking.slice().forEach(fn => {
        try {
          if (fn) fn();
        } catch (e) {
          /* the loading screen's own timer, after its screen has gone */
        }
      });
    },
    runTimers: () => {
      [...timers.values()]
        .filter(x => x.at <= pageNow())
        .sort((a, b) => a.at - b.at)
        .forEach(x => x.fire());
    },
    advance: ms =>
      run('Date.now = (function (now, by) { return function () { return now() + by; }; })(Date.now, ' + ms + ')'),
    onScreen: inView => {
      observers.slice().forEach(o => {
        const entries = [...o.watched]
          .filter(el => root().contains(el))
          .map(el => ({ target: el, isIntersecting: !!inView(el) }));
        if (entries.length) o.callback(entries, o);
      });
    },
    tick,
    settle,
    // How many fetches and scripts are still out (a reply counts until a turn after it was handed over).
    inFlight: () => pending,
    watchGlobals: files => {
      const reached = new Set();
      const defined = name => {
        try {
          return run('typeof ' + name) !== 'undefined';
        } catch (e) {
          return true; // a keyword-like name (arguments, undefined): not a global to supply
        }
      };
      [...new Set(files.flatMap(freeNames))]
        .filter(name => !defined(name))
        .forEach(name =>
          Object.defineProperty(sandbox, name, {
            configurable: true,
            get() {
              reached.add(name);
              return undefined;
            },
          }),
        );
      return reached;
    },
    spyGlobals: names => {
      const used = new Set();
      names.forEach(name => {
        const value = sandbox[name];
        Object.defineProperty(sandbox, name, {
          configurable: true,
          get() {
            used.add(name);
            return value;
          },
        });
      });
      return used;
    },
    start: async hash => {
      T.start(root(), hash);
      await settle();
    },
    click: async sel => {
      find(sel).dispatchEvent(new window.Event('click', { bubbles: true }));
      await settle();
    },
    /* All Assignments (the header's list button, S4-F1): every piece in one
       list, as the page drew it before To Do, Sent and Back. A tab's
       switch draws at once, so nothing needs waiting for. Nothing happens
       when it is already showing, or when no card's page is up. */
    showAll: () => {
      const b = root().querySelector('[data-act="all-open"]');
      if (b && b.getAttribute('aria-pressed') !== 'true') b.dispatchEvent(new window.Event('click', { bubbles: true }));
    },
    // A click that is not waited for: what it started is still on its way.
    tap: sel => {
      find(sel).dispatchEvent(new window.Event('click', { bubbles: true }));
    },
    type: (sel, value) => {
      const el = find(sel);
      el.value = value;
      el.dispatchEvent(new window.Event('input', { bubbles: true }));
    },
    choose: (sel, value) => {
      root()
        .querySelectorAll(sel + ' option')
        .forEach(o => o.removeAttribute('selected'));
      if (value !== '') find(sel + ' option[value="' + value + '"]').setAttribute('selected', '');
    },
    submit: async sel => {
      find(sel).dispatchEvent(new window.Event('submit', { bubbles: true }));
      await settle();
    },
    // A form sent and not waited for.
    send: sel => {
      find(sel).dispatchEvent(new window.Event('submit', { bubbles: true }));
    },
  });
}

/**
 * A `page` reply written with each grade as the score tables' rows
 * ({ score, tag_scores, rubric_scores }, what get_assessment_detail gives a
 * teacher) as the server sends it: each grade a copy, { v, value, modifier,
 * comment, tags, criteria, checks } (migrations/2026110902_grade_return.sql,
 * 3). Everything else in the reply is left as written.
 */
export function asServerSends(reply) {
  const level = (r, criterion) =>
    Object.assign(
      { value: r.value, modifier: r.modifier || 0, comment: r.comment || null },
      criterion ? { beyond: r.beyond || null } : {},
    );
  const copy = rows => {
    if (!rows) return rows;
    const score = rows.score || {};
    return {
      v: 1,
      value: score.value == null ? null : score.value,
      modifier: score.value == null ? 0 : score.modifier || 0,
      comment: score.comment || null,
      tags: Object.fromEntries((rows.tag_scores || []).map(r => [r.tag_id, level(r, false)])),
      criteria: Object.fromEntries((rows.rubric_scores || []).map(r => [r.criterion_id, level(r, true)])),
      checks: [],
    };
  };
  return Object.assign({}, reply, {
    assessments: (reply.assessments || []).map(a =>
      'grade' in a ? Object.assign({}, a, { grade: copy(a.grade) }) : a,
    ),
  });
}
