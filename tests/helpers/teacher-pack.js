/**
 * The iPhone teacher app's pack (scripts/build-teacher-pack.mjs), run as the phone runs it: in a context of its own
 * holding only what the app gives JavaScriptCore (console, localStorage, the timers, crypto.getRandomValues), with no
 * window, document, network or storage of its own.
 *
 * runPack({ now, storage }) gives the context. `now` fixes its clock; `storage` is the Map localStorage keeps, so a
 * second run with the same Map is the app opened again.
 */
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import { packTeacherPack } from '../../scripts/build-teacher-pack.mjs';
import { pinClock } from './student-math.js';
import { GOLDEN } from './golden-grades.js';
import { newBankIndex } from './bc-bank-fixture.js';

let packed = null;

/* The app's side of the pack's network (scripts/teacher-pack/supabase.mjs): a teacher signed in as TEACHER, answers
   from `answers` (RPC name → function(args) → body), every request kept in `requests`. Offline, nothing answers. */
export const TEACHER = { id: 'aaaaaaaa-0000-4000-8000-00000000000a', email: 'teacher@example.ca' };

export function fakeHost(answers = {}) {
  const host = {
    online: true,
    requests: [],
    signedIn: true,
    origin: () => 'https://example.supabase.co',
    session: () => (host.signedIn ? JSON.stringify({ access_token: 'token', user: TEACHER }) : null),
    refresh: done => done(host.session()),
    signOut: () => (host.signedIn = false),
    curriculum: () => JSON.stringify(newBankIndex(['SCI8'])),
    request(json, done) {
      const req = JSON.parse(json);
      host.requests.push(req);
      if (!host.online) return setTimeout(() => done(0, ''), 0);
      const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(req.path);
      const answer = rpc && answers[rpc[1]];
      const body = answer ? answer(req.body || {}) : rpc ? null : [];
      setTimeout(() => done(200, body == null ? '' : JSON.stringify(body)), 0);
    },
  };
  return host;
}

export async function runPack({ now, storage = new Map(), host = fakeHost(), env = true } = {}) {
  packed = packed || (await packTeacherPack());
  const quiet = () => {};
  const ctx = vm.createContext({
    console: { log: quiet, info: quiet, warn: quiet, error: quiet, debug: quiet },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
      clear: () => storage.clear(),
      key: i => [...storage.keys()][i] ?? null,
      get length() {
        return storage.size;
      },
    },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    crypto: { getRandomValues: a => globalThis.crypto.getRandomValues(a) },
    FullVisionHost: host,
    __ENV: env ? { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_KEY: 'public-key' } : undefined,
  });
  if (now) pinClock(ctx, now);
  vm.runInContext(packed.text, ctx, { filename: 'teacher-pack.gen.js' });
  return { ctx, storage, host, fingerprint: packed.fingerprint };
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
