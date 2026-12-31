/**
 * The iPhone teacher app's pack (scripts/build-teacher-pack.mjs), run as the phone runs it: in a context of its own
 * holding only what the app gives JavaScriptCore (console, localStorage, the timers, crypto.getRandomValues), with no
 * window, document, network or storage of its own.
 *
 * runPack({ now, storage }) gives the context. `now` fixes its clock; `storage` is the Map localStorage keeps, so a
 * second run with the same Map is the app opened again. Call the first run's `close()` before that: a phone has one app
 * at a time.
 */
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import { packTeacherPack } from '../../scripts/build-teacher-pack.mjs';
import { pinClock } from './student-math.js';
import { GOLDEN } from './golden-grades.js';
import { newBankIndex } from './bc-bank-fixture.js';

const packs = new Map();

/* The app's side of the pack's network (scripts/teacher-pack/supabase.mjs): a teacher signed in as TEACHER, answers
   from `answers` (RPC name → function(args) → body), every request kept in `requests`. Offline, nothing answers. `files` is what
   the app keeps on the disk (ios/TeacherKit/Sources/TeacherKit/Engine/Store+Files.swift), so it outlives a run as `storage` does. */
export const TEACHER = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', email: 'teacher@example.ca' };

/** The app's rows (ios/TeacherKit/Sources/TeacherKit/Engine/Store+Rows.swift), on the disk too. `isFull`: no room. */
function fakeRows() {
  let kept = new Map();
  const at = ({ space, key }) => JSON.stringify([space, key]);
  return {
    isFull: false,
    read: space =>
      `[${[...kept.values()].filter(r => r.space === space).map(r => `[${JSON.stringify(r.key)},${r.value}]`)}]`,
    write(json) {
      if (this.isFull) return 'full';
      const next = new Map(kept);
      for (const one of JSON.parse(json)) {
        if ('value' in one) next.set(at(one), one);
        else if ('key' in one) next.delete(at(one));
        else
          for (const [id, r] of next)
            if (one.start ? r.space.startsWith(one.start) : r.space === one.space) next.delete(id);
      }
      kept = next;
      return '';
    },
    kept: () => [...kept.values()],
  };
}

function fakeFiles() {
  const bytes = new Map();
  const rows = new Map();
  let made = 0;
  const of = name => (name ? { file: name, size: bytes.get(name).bytes.length, type: bytes.get(name).type } : null);
  return {
    bytes,
    put(base64, type) {
      const name = 'file-' + ++made;
      bytes.set(name, { bytes: Buffer.from(base64, 'base64'), type });
      return name;
    },
    release() {},
    hash: name => (bytes.has(name) ? createHash('sha256').update(bytes.get(name).bytes).digest('hex') : null),
    text: name => (bytes.has(name) ? bytes.get(name).bytes.toString() : null),
    read: name => (bytes.has(name) ? bytes.get(name).bytes.toString('base64') : null),
    waiting: () => JSON.stringify([...rows.values()].map(r => r.meta)),
    keep(json) {
      JSON.parse(json).forEach(r => rows.set(r.meta.id, r));
      return '';
    },
    save(json) {
      const meta = JSON.parse(json);
      if (rows.has(meta.id)) rows.get(meta.id).meta = meta;
    },
    of(id) {
      const r = rows.get(id);
      return r ? JSON.stringify({ photo: of(r.photo), thumb: of(r.thumb) }) : null;
    },
    drop(json) {
      for (const id of JSON.parse(json)) {
        const r = rows.get(id);
        if (r) [r.photo, r.thumb].forEach(name => bytes.delete(name));
        rows.delete(id);
      }
    },
    clear() {
      rows.clear();
      bytes.clear();
    },
    /** All of it, to go in a file. */
    kept: () => ({
      rows: [...rows.values()],
      bytes: Object.fromEntries(
        [...bytes].map(([name, one]) => [name, { ...one, bytes: one.bytes.toString('base64') }]),
      ),
    }),
    /** A phone that has this on it already. */
    fill(kept) {
      kept.rows.forEach(row => rows.set(row.meta.id, structuredClone(row)));
      for (const [name, one] of Object.entries(kept.bytes))
        bytes.set(name, { ...one, bytes: Buffer.from(one.bytes, 'base64') });
      made = bytes.size;
    },
  };
}

/** The pages of printed reports, as a Mac keeps them (Engine+Files.swift). */
function fakeCopies(kept = new Map()) {
  return {
    get: id => kept.get(id) ?? null,
    put: (id, pages) => !!kept.set(id, pages),
    drop: id => void kept.delete(id),
  };
}

export function fakeHost(answers = {}) {
  const host = {
    answers,
    changes: [], // what the app's screens were told
    changed: (from, to) => host.changes.push([from, to]),
    pictures: {}, // address → what fetch answers
    files: fakeFiles(),
    rows: fakeRows(),
    copies: fakeCopies(),
    live: { open: () => 0, say() {}, hangUp() {} }, // a line that never opens
    online: true,
    requests: [],
    signedIn: true,
    origin: () => 'https://example.supabase.co',
    session: () =>
      host.signedIn
        ? JSON.stringify({ access_token: 'token', expires_at: Date.now() / 1000 + 3600, user: TEACHER })
        : null,
    refresh: done => done(host.session()),
    signOut: () => (host.signedIn = false),
    curriculum: () => JSON.stringify(newBankIndex(['SCI8'])),
    fetch(json, done) {
      const req = JSON.parse(json);
      const found = host.online && host.pictures[req.url];
      if (!req.url.startsWith('/')) host.requests.push({ path: req.url, ...req });
      if (!found) return setTimeout(() => done(host.online ? 404 : 0, null, 0, ''), 0);
      const name = host.files.put(Buffer.from(found).toString('base64'), 'image/jpeg');
      setTimeout(() => done(200, name, found.length, 'image/jpeg'), 0);
    },
    request(json, done, file) {
      const req = JSON.parse(json);
      if (file) req.file = host.files.bytes.get(file).bytes.toString();
      host.requests.push(req);
      if (!host.online) return setTimeout(() => done(0, ''), 0);
      if (file && host.upload) {
        const kept = host.upload(req.path, req.file);
        return kept.then(
          () => done(200, '{}'),
          () => done(400, '{}'),
        );
      }
      const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(req.path);
      const answer = rpc && host.answers[rpc[1]];
      const body = answer ? answer(req.body || {}) : rpc ? null : [];
      // An answer may take its time (tests/phone-new-layer.test.js).
      setTimeout(async () => {
        const said = await body;
        done(200, said == null ? '' : JSON.stringify(said));
      }, 0);
    },
  };
  return host;
}

/** What one run of the app is given, until it is closed as a phone ends it: from then on it reads and writes nothing, sends
    nothing, and hears from no timer and no answer still on its way. */
function untilClosed() {
  let isClosed = false;
  const act =
    does =>
    (...given) =>
      isClosed ? undefined : does(...given.map(one => (typeof one === 'function' ? act(one) : one)));
  const all = given =>
    new Proxy(given, {
      get(from, name) {
        const one = from[name];
        if (typeof one === 'function') return act((...args) => from[name](...args));
        return one && typeof one === 'object' ? all(one) : one;
      },
    });
  return { act, all, close: () => void (isClosed = true) };
}

/** `pack` makes the text to run: the iPhone app's, or the door's (scripts/build-door-pack.mjs). */
export async function runPack({
  now,
  storage = new Map(),
  host = fakeHost(),
  env = true,
  pack = packTeacherPack,
} = {}) {
  if (!packs.has(pack)) packs.set(pack, await pack());
  const packed = packs.get(pack);
  const quiet = () => {};
  const { act, all, close } = untilClosed();
  const ctx = vm.createContext({
    console: { log: quiet, info: quiet, warn: quiet, error: quiet, debug: quiet },
    localStorage: all({
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
      clear: () => storage.clear(),
      key: i => [...storage.keys()][i] ?? null,
      get length() {
        return storage.size;
      },
    }),
    setTimeout: act(setTimeout),
    clearTimeout,
    setInterval: act(setInterval),
    clearInterval,
    crypto: { getRandomValues: a => globalThis.crypto.getRandomValues(a) },
    FullVisionHost: all(host),
    __ENV: env ? { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_KEY: 'public-key' } : undefined,
  });
  if (now) pinClock(ctx, now);
  vm.runInContext(packed.text, ctx, { filename: 'teacher-pack.gen.js' });
  return { ctx, storage, host, close, fingerprint: packed.fingerprint };
}

/** The app opened, as the app opens it (scripts/teacher-pack/start.mjs), on the class `cid`. */
export const openApp = (ctx, cid) => ctx.FullVisionTeacher.open(cid);

/** A signed-in teacher with one class, the History 12 eval fixture, as the server sends it. */
export function serverWith(bundle) {
  const course = bundle.gradebook.course;
  return fakeHost({
    bootstrap_teacher: () => ({ id: TEACHER.id, email: TEACHER.email }),
    list_teacher_courses: () => [course],
    get_class_bundle: () => bundle,
  });
}

export const settle = ms => new Promise(r => setTimeout(r, ms));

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
