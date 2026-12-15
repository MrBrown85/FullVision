/* What the app counts as To Grade, for badge_push.py: the teacher's own
   code, signed in, loading each class from the database the suite built.

   Reads { url, teacher, courses: [course id, ...] } on stdin. Loads the data
   layer, Draft and Returned and the grader (shared/*.js, as tests/setup.js
   and teacher/app.html load them) in this process's global scope, signed in
   (_useSupabase), with a stand-in Supabase client whose rpc() runs each call
   in that database through psql, as the teacher (role authenticated, the
   teacher's id as the API sets it). Each class is loaded the way the app
   loads it (initData: get_class_bundle, then the grade rows, the student work
   and the feedback reads it starts), then
   GraderWork.classWorkCounts(cid).tograde is asked.

   Writes { counts: { course id: To Grade }, pieces: { course id: { piece id:
   GraderWork.workCounts(cid, aid).tograde } }, rpcs: [names called] } on stdout.
   Never against gradebook-prod: the url must be on this computer. */
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { appSource } from '../../tests/helpers/app-source.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
// The request arrives on stdin, read here and not with readFileSync, so a tool that looks for reads of app files
// (scripts/modules/readers.mjs) does not mistake it for one.
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
const url = new URL(input.url);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) throw new Error('only a database on this computer');
const PSQL = process.env.PSQL || 'psql';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
if (!UUID.test(input.teacher)) throw new Error('teacher id');

// ── The browser the data layer expects ──
const store = () => ({
  _s: {},
  getItem(k) {
    return Object.hasOwn(this._s, k) ? this._s[k] : null;
  },
  setItem(k, v) {
    this._s[k] = String(v);
  },
  removeItem(k) {
    delete this._s[k];
  },
  clear() {
    this._s = {};
  },
  key(i) {
    return Object.keys(this._s)[i] ?? null;
  },
  get length() {
    return Object.keys(this._s).length;
  },
});
globalThis.window = globalThis;
globalThis.localStorage = store();
globalThis.sessionStorage = store();
const element = () => ({
  innerHTML: '',
  style: {},
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  setAttribute() {},
  getAttribute: () => null,
  removeAttribute() {},
  appendChild() {},
  addEventListener() {},
  contains: () => false,
  closest: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  childNodes: [],
  nodeType: 1,
  tagName: 'DIV',
});
globalThis.document = {
  createElement: element,
  createTextNode: t => ({ nodeType: 3, textContent: t }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {},
  body: element(),
  documentElement: element(),
  visibilityState: 'visible',
};
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.history = { replaceState() {}, pushState() {} };
globalThis.location = {
  hash: '',
  href: 'http://127.0.0.1/teacher/app.html',
  pathname: '/teacher/app.html',
  search: '',
};
globalThis.requestAnimationFrame = fn => setTimeout(fn, 0);
globalThis.BroadcastChannel = class {
  postMessage() {}
  close() {}
};
globalThis.showSyncToast = () => {};
globalThis.isDemoMode = () => false;

// ── The database, as PostgREST would answer the teacher ──
const rpcs = new Set();
const kinds = {};
function psql(sql) {
  return execFileSync(PSQL, ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', input.url, '-c', sql], {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
const lit = v =>
  v === null || v === undefined
    ? 'null'
    : typeof v === 'number' || typeof v === 'boolean'
      ? String(v)
      : "'" + (typeof v === 'string' ? v : JSON.stringify(v)).replace(/'/g, "''") + "'";
function call(name, params) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('rpc name ' + name);
  rpcs.add(name);
  if (!(name in kinds)) {
    const row = psql(
      `select coalesce(bool_or(p.proretset), false) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = ${lit(name)}`,
    ).trim();
    kinds[name] = row === 't';
  }
  const args = Object.entries(params || {})
    .filter(([k]) => /^p_[a-z0-9_]+$/.test(k))
    .map(([k, v]) => `${k} => ${lit(v)}`)
    .join(', ');
  const body = kinds[name]
    ? `select coalesce(json_agg(r), '[]')::text from public.${name}(${args}) r`
    : `select coalesce(to_json(public.${name}(${args})), 'null')::text`;
  const sql =
    `begin; set local role authenticated; select set_config('request.jwt.claim.sub', ${lit(input.teacher)}, true);` +
    ` select set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: input.teacher, role: 'authenticated' }))}, true);` +
    ` ${body}; commit;`;
  try {
    const out = psql(sql).trim().split('\n').filter(Boolean);
    return { data: JSON.parse(out[out.length - 1]), error: null };
  } catch (e) {
    const text = String((e && e.stderr) || e);
    const missing = /does not exist/.test(text) && /function/.test(text);
    return { data: null, error: { message: text.slice(0, 300), code: missing ? 'PGRST202' : 'P0001' } };
  }
}
const client = {
  rpc: (name, params) => Promise.resolve(call(name, params)),
  auth: {
    getSession: () =>
      Promise.resolve({ data: { session: { user: { id: input.teacher }, access_token: 'local', expires_at: 4e9 } } }),
    getUser: () => Promise.resolve({ data: { user: { id: input.teacher } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  from: () => ({
    select: () => Promise.resolve({ data: [], error: null }),
  }),
};
globalThis.getSupabase = () => client;

// ── The app's files, in teacher/app.html's order ──
const FILES = [
  'shared/html.js',
  'shared/build-flags.js',
  'shared/constants.js',
  'shared/reporting-term-presets.js',
  'shared/data-utilities.js',
  'shared/data-report-notes.js',
  'shared/data-scoring.js',
  'shared/score-own-total.js',
  'shared/data-shape-upgrades.js',
  'shared/data-draft-returned.js',
  'shared/data-server-rows.js',
  'shared/data-quiz-copy.js',
  'shared/data-resources.js',
  'shared/data-map-helpers.js',
  'shared/data-list-saves.js',
  'shared/data-dibels.js',
  'shared/data-write-scores.js',
  'shared/data-landing.js',
  'shared/data-class-bundle.js',
  'shared/saved-copy-cleanup.js',
  'shared/data.js',
  'shared/data-rpc-wrappers.js',
  'shared/data-learning-map.js',
  'shared/data-categories.js',
  'shared/data-rubrics.js',
  'shared/data-assessments.js',
  'shared/data-group-rows.js',
  'shared/data-group-rows-set.js',
  'shared/data-config-settings.js',
  'shared/data-observations.js',
  'shared/data-term-ratings.js',
  'shared/data-student-records.js',
  'shared/data-student-cards.js',
  'shared/data-work-until.js',
  'shared/data-work-kinds.js',
  'shared/data-student-work.js',
  'shared/data-assessment-dates.js',
  'shared/late-work.js',
  'shared/data-teacher-writing.js',
  'shared/data-handout-files.js',
  'shared/data-feedback-live.js',
  'shared/data-markup.js',
  'shared/data-markup-student.js',
  'shared/data-writing-comments.js',
  'shared/data-reflect.js',
  'shared/data-bulletins.js',
  'shared/bulletins-refusals.js',
  'shared/data-bulletins-demo.js',
  'shared/data-bulletin-files.js',
  'shared/data-revisions.js',
  'shared/data-roster.js',
  'shared/data-withdrawn.js',
  'shared/data-overrides.js',
  'shared/data-profile-summaries.js',
  'shared/data-courses-terms.js',
  'shared/photo-expiry.js',
  'shared/data-demo.js',
  'shared/data-curriculum-index.js',
  'shared/quiz-try-rules.js',
  'shared/calc.js',
  'shared/grade-state.js',
  'shared/grader.js',
  'shared/grader-quiz.js',
  'shared/quiz-piece.js',
];
for (const file of FILES) runInThisContext(appSource(resolve(root, file)), { filename: file });
runInThisContext('_useSupabase = true;');

const settle = async () => {
  for (let i = 0; i < 6; i++) {
    const before = rpcs.size;
    await new Promise(r => setTimeout(r, 30));
    if (rpcs.size === before && i > 1) break;
  }
};
const counts = {};
const pieces = {};
for (const cid of input.courses) {
  if (!UUID.test(cid)) throw new Error('course id');
  await runInThisContext('initData')(cid);
  // The reads initData starts and does not wait for: the class's work and its feedback (revisions).
  await runInThisContext('refreshStudentWork')(cid, { force: true });
  if (typeof runInThisContext('typeof _loadServerFeedback === "function" ? _loadServerFeedback : null') === 'function')
    await runInThisContext('_loadServerFeedback')(cid);
  await settle();
  const work = runInThisContext('GraderWork');
  counts[cid] = work.classWorkCounts(cid).tograde;
  pieces[cid] = {};
  for (const a of runInThisContext('getAssessments')(cid) || []) {
    if (a && a.id && !runInThisContext('isDibelsScored')(a)) pieces[cid][a.id] = work.workCounts(cid, a.id).tograde;
  }
}
process.stdout.write(JSON.stringify({ counts, pieces, rpcs: [...rpcs].sort() }));
process.exit(0);
